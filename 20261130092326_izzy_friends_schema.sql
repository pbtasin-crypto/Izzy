/*
# IZZY Friend Requests Schema

## Overview
Adds a friend request system to IZZY. Users can send, accept, and reject friend requests.
Once accepted, the pair are friends and can start private conversations.
A SECURITY DEFINER function handles acceptance atomically (updates status + creates conversation + adds both participants).

## New Tables
1. `friends` - Tracks friend relationships and requests.
   - `id` (uuid PK)
   - `requester_id` (uuid FK to auth.users, cascade delete) - who sent the request
   - `addressee_id` (uuid FK to auth.users, cascade delete) - who received the request
   - `status` (text, NOT NULL, default 'pending') - 'pending' | 'accepted' | 'declined'
   - `created_at` (timestamptz, default now())
   - `updated_at` (timestamptz, default now())
   - Unique constraint on (requester_id, addressee_id) to prevent duplicate requests.

## Security (RLS + Grants)
- RLS enabled on `friends`.
- SELECT: users can see rows where they are the requester OR the addressee.
- INSERT: users can only insert rows where they are the requester.
- UPDATE: users can update rows where they are the addressee (to accept/decline). The status column is the only writable column via the grant.
- DELETE: users can delete rows where they are the requester (cancel sent request) or addressee (remove friend).
- A SECURITY DEFINER function `accept_friend_request` atomically sets status to 'accepted' and creates a conversation with both users as participants.

## New Function
- `accept_friend_request(p_friend_row_id uuid)` - SECURITY DEFINER. Verifies the caller is the addressee of the request, sets status to 'accepted', then creates a conversation and adds both users as participants. Returns the conversation id.
- `get_friendship_status(p_other_user_id uuid)` - Returns the status of the friendship between the caller and another user, or NULL if none. Useful for the search screen.

## Important Notes
1. The unique constraint on (requester_id, addressee_id) prevents duplicate friend requests.
2. The accept function is SECURITY DEFINER so it can insert into conversations and conversation_participants on behalf of the user (RLS still applies to the caller check).
3. Both functions use auth.uid() to verify the caller — they are safe to expose to authenticated users only.
*/

-- ============================================================
-- Create friends table
-- ============================================================
CREATE TABLE IF NOT EXISTS friends (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  requester_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  addressee_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (requester_id, addressee_id)
);

-- ============================================================
-- Indexes
-- ============================================================
CREATE INDEX IF NOT EXISTS idx_friends_addressee ON friends (addressee_id, status);
CREATE INDEX IF NOT EXISTS idx_friends_requester ON friends (requester_id, status);

-- ============================================================
-- Enable RLS
-- ============================================================
ALTER TABLE friends ENABLE ROW LEVEL SECURITY;

-- ============================================================
-- Grants
-- ============================================================
GRANT SELECT, INSERT, UPDATE (status, updated_at), DELETE ON friends TO authenticated;

-- ============================================================
-- Policies: friends
-- ============================================================
DROP POLICY IF EXISTS "friends_select_involved" ON friends;
CREATE POLICY "friends_select_involved"
ON friends FOR SELECT
TO authenticated
USING (requester_id = auth.uid() OR addressee_id = auth.uid());

DROP POLICY IF EXISTS "friends_insert_requester" ON friends;
CREATE POLICY "friends_insert_requester"
ON friends FOR INSERT
TO authenticated
WITH CHECK (requester_id = auth.uid());

DROP POLICY IF EXISTS "friends_update_addressee" ON friends;
CREATE POLICY "friends_update_addressee"
ON friends FOR UPDATE
TO authenticated
USING (addressee_id = auth.uid())
WITH CHECK (addressee_id = auth.uid());

DROP POLICY IF EXISTS "friends_delete_involved" ON friends;
CREATE POLICY "friends_delete_involved"
ON friends FOR DELETE
TO authenticated
USING (requester_id = auth.uid() OR addressee_id = auth.uid());

-- ============================================================
-- accept_friend_request function
-- Atomically: verifies caller is addressee, sets status to accepted,
-- creates a conversation, and adds both users as participants.
-- Returns the conversation id.
-- ============================================================
CREATE OR REPLACE FUNCTION public.accept_friend_request(p_friend_row_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row friends%ROWTYPE;
  v_conversation_id uuid;
BEGIN
  SELECT * INTO v_row FROM friends WHERE id = p_friend_row_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Friend request not found';
  END IF;

  IF v_row.addressee_id != auth.uid() THEN
    RAISE EXCEPTION 'Only the addressee can accept a friend request';
  END IF;

  IF v_row.status != 'pending' THEN
    RAISE EXCEPTION 'This request has already been handled';
  END IF;

  -- Update the friend request status
  UPDATE friends SET status = 'accepted', updated_at = now() WHERE id = p_friend_row_id;

  -- Check if a conversation already exists between these two users
  SELECT c.id INTO v_conversation_id
  FROM conversations c
  WHERE
    (SELECT count(*) FROM conversation_participants cp WHERE cp.conversation_id = c.id) = 2
    AND EXISTS (
      SELECT 1 FROM conversation_participants cp
      WHERE cp.conversation_id = c.id AND cp.user_id = v_row.requester_id
    )
    AND EXISTS (
      SELECT 1 FROM conversation_participants cp
      WHERE cp.conversation_id = c.id AND cp.user_id = v_row.addressee_id
    )
  LIMIT 1;

  -- If no existing conversation, create one
  IF v_conversation_id IS NULL THEN
    INSERT INTO conversations (created_by) VALUES (auth.uid())
    RETURNING id INTO v_conversation_id;

    INSERT INTO conversation_participants (conversation_id, user_id) VALUES
      (v_conversation_id, v_row.requester_id),
      (v_conversation_id, v_row.addressee_id);
  END IF;

  RETURN v_conversation_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.accept_friend_request(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.accept_friend_request(uuid) TO authenticated;

-- ============================================================
-- get_friendship_status function
-- Returns the status of the friendship between the caller and another user.
-- Returns 'accepted', 'pending', 'declined', or NULL if no friendship exists.
-- Also indicates direction: 'pending_sent' (caller is requester), 'pending_received' (caller is addressee).
-- ============================================================
CREATE OR REPLACE FUNCTION public.get_friendship_status(p_other_user_id uuid)
RETURNS text
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    CASE
      WHEN status = 'accepted' THEN 'accepted'
      WHEN status = 'pending' AND requester_id = auth.uid() THEN 'pending_sent'
      WHEN status = 'pending' AND addressee_id = auth.uid() THEN 'pending_received'
      WHEN status = 'declined' AND requester_id = auth.uid() THEN 'declined_sent'
      WHEN status = 'declined' AND addressee_id = auth.uid() THEN 'declined_received'
      ELSE status
    END
  FROM friends
  WHERE (requester_id = auth.uid() AND addressee_id = p_other_user_id)
     OR (requester_id = p_other_user_id AND addressee_id = auth.uid())
  LIMIT 1;
$$;

REVOKE EXECUTE ON FUNCTION public.get_friendship_status(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_friendship_status(uuid) TO authenticated;
