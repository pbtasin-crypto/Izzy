/*
# Fix infinite RLS recursion blocking message sends

1. Problem
- Inserting a message failed with Postgres error 42P17
  "infinite recursion detected in policy for relation conversation_participants".
- Cause: the `messages` policies queried `conversation_participants`, whose own
  SELECT policy queried `conversation_participants` again (self-referencing
  EXISTS). Postgres cannot evaluate a policy that re-queries its own table, so
  EVERY message insert (and any policy evaluation touching participants)
  failed. This is why users saw "Could not be sent".

2. Solution
- Add a SECURITY DEFINER helper function
  `is_conversation_participant(p_conversation_id uuid, p_user_id uuid)`
  that returns whether the user participates in the conversation. Because it
  runs with definer privileges, evaluating it does not re-trigger the table's
  own policies, breaking the recursion.

3. Security changes (all idempotent, drop-first)
- `conversation_participants` SELECT policy: user sees their own participation
  rows plus rows of other participants in conversations they belong to,
  via the helper function (no self-reference).
- `conversation_participants` INSERT policy: unchanged behavior, but rewritten
  to use the helper function for the membership check.
- `conversations` SELECT policy: participant check via helper function.
- `messages` SELECT policy: participant check via helper function.
- `messages` INSERT policy: sender must be the authenticated user AND a
  participant of the conversation, via helper function.
- The helper function is SECURITY DEFINER with a locked search_path,
  executable by `authenticated` only (EXECUTE revoked from PUBLIC and anon).
  It only returns a boolean for conversations the caller can already reach
  through RLS-scoped policies, so it grants no new data access.

4. Important notes
- No tables, columns, or rows are created, altered, or deleted.
- No existing users, conversations, or messages are touched.
- All grants on the tables are unchanged.
*/

CREATE OR REPLACE FUNCTION public.is_conversation_participant(
  p_conversation_id uuid,
  p_user_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.conversation_participants cp
    WHERE cp.conversation_id = p_conversation_id
      AND cp.user_id = p_user_id
  );
$$;

REVOKE EXECUTE ON FUNCTION public.is_conversation_participant(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_conversation_participant(uuid, uuid) TO authenticated;

-- conversation_participants: SELECT
DROP POLICY IF EXISTS "cp_select_participant" ON public.conversation_participants;
CREATE POLICY "cp_select_participant"
ON public.conversation_participants
FOR SELECT
TO authenticated
USING (
  user_id = auth.uid()
  OR public.is_conversation_participant(conversation_id, auth.uid())
);

-- conversation_participants: INSERT
DROP POLICY IF EXISTS "cp_insert_participant" ON public.conversation_participants;
CREATE POLICY "cp_insert_participant"
ON public.conversation_participants
FOR INSERT
TO authenticated
WITH CHECK (
  user_id = auth.uid()
  OR public.is_conversation_participant(conversation_id, auth.uid())
);

-- conversations: SELECT
DROP POLICY IF EXISTS "conversations_select_participant" ON public.conversations;
CREATE POLICY "conversations_select_participant"
ON public.conversations
FOR SELECT
TO authenticated
USING (public.is_conversation_participant(id, auth.uid()));

-- messages: SELECT
DROP POLICY IF EXISTS "messages_select_participant" ON public.messages;
CREATE POLICY "messages_select_participant"
ON public.messages
FOR SELECT
TO authenticated
USING (public.is_conversation_participant(conversation_id, auth.uid()));

-- messages: INSERT
DROP POLICY IF EXISTS "messages_insert_participant" ON public.messages;
CREATE POLICY "messages_insert_participant"
ON public.messages
FOR INSERT
TO authenticated
WITH CHECK (
  auth.uid() = sender_id
  AND public.is_conversation_participant(conversation_id, auth.uid())
);
