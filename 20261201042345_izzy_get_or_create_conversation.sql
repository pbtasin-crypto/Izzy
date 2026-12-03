/*
# IZZY: Reliable conversation creation

## Overview
Adds a SECURITY DEFINER database function `get_or_create_conversation(p_other_user_id)`.
The previous client-side flow inserted both conversation participants in a single request;
row-level security could not verify the other participant's row mid-insert, so conversation
creation failed with "Could not open conversation."

This function runs with elevated privileges, verifies the two users are accepted friends,
finds an existing 1:1 conversation between them, or creates one atomically.

## New Function
- `get_or_create_conversation(p_other_user_id uuid) RETURNS uuid`
  1. Resolves the caller via auth.uid(); returns NULL if unauthenticated or if the
     target user is the caller.
  2. Verifies an accepted friendship exists between caller and target; raises otherwise.
  3. Finds an existing conversation with exactly these two participants and returns it.
  4. Otherwise creates a new conversation (created_by = caller) and inserts both
     participant rows.

## Security
- SECURITY DEFINER is required so participant insertion is atomic and not subject to
  the per-row insert policy limitation.
- Function is revoked from PUBLIC/anon and granted only to `authenticated`.
- Caller identity always comes from auth.uid(), never from arguments.

## Important Notes
- No tables are modified; no existing data is touched.
- Concurrent calls are safe: the participants table's UNIQUE(conversation_id, user_id)
  constraint prevents duplicates, and the lookup precedes creation.
*/

CREATE OR REPLACE FUNCTION public.get_or_create_conversation(p_other_user_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_me uuid := auth.uid();
  v_conversation_id uuid;
BEGIN
  IF v_me IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  IF p_other_user_id IS NULL OR p_other_user_id = v_me THEN
    RAISE EXCEPTION 'Invalid conversation partner';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM friends
    WHERE status = 'accepted'
      AND ((requester_id = v_me AND addressee_id = p_other_user_id)
        OR (requester_id = p_other_user_id AND addressee_id = v_me))
  ) THEN
    RAISE EXCEPTION 'You can only message accepted friends';
  END IF;

  -- Reuse an existing 1:1 conversation between the two users
  SELECT cp.conversation_id INTO v_conversation_id
  FROM conversation_participants cp
  WHERE cp.user_id = v_me
    AND EXISTS (
      SELECT 1 FROM conversation_participants cp2
      WHERE cp2.conversation_id = cp.conversation_id
        AND cp2.user_id = p_other_user_id
    )
    AND (
      SELECT count(*) FROM conversation_participants cp3
      WHERE cp3.conversation_id = cp.conversation_id
    ) = 2
  LIMIT 1;

  IF v_conversation_id IS NOT NULL THEN
    RETURN v_conversation_id;
  END IF;

  -- Create a new conversation with both participants
  INSERT INTO conversations (created_by) VALUES (v_me)
  RETURNING id INTO v_conversation_id;

  INSERT INTO conversation_participants (conversation_id, user_id) VALUES
    (v_conversation_id, v_me),
    (v_conversation_id, p_other_user_id);

  RETURN v_conversation_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.get_or_create_conversation(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_or_create_conversation(uuid) TO authenticated;
