/*
# IZZY Chat Application Schema

## Overview
Creates the full database schema for IZZY, a real-time private chat application.
Supports user profiles, private 1:1 conversations, message history, image sharing,
and online presence tracking.

## New Tables
1. `profiles` - Extends auth.users with public profile info (username, avatar, bio, online status).
2. `conversations` - Represents a chat conversation between users.
3. `conversation_participants` - Join table linking users to conversations.
4. `messages` - Individual messages within a conversation.

## Security (RLS + Grants)
- All tables have RLS enabled.
- `profiles`: any authenticated user can read all profiles; users can only update their own profile.
- `conversations`: users can read/insert conversations they participate in.
- `conversation_participants`: users can read participants of conversations they are in; users can insert themselves or be added by participants.
- `messages`: users can read/insert messages in conversations they participate in; users can delete their own messages.
- Grants scoped to `authenticated` role (the app has sign-in).

## Important Notes
1. Profile auto-creation: a trigger creates a profile row when a new auth.user signs up.
2. Presence: `is_online` and `last_seen_at` are updated by the client.
*/

-- ============================================================
-- Create all tables first (so cross-references in policies resolve)
-- ============================================================

CREATE TABLE IF NOT EXISTS profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username text UNIQUE NOT NULL,
  full_name text,
  avatar_url text,
  bio text,
  is_online boolean NOT NULL DEFAULT false,
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS conversation_participants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  joined_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (conversation_id, user_id)
);

CREATE TABLE IF NOT EXISTS messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  content text,
  image_url text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ============================================================
-- Indexes for query performance
-- ============================================================
CREATE INDEX IF NOT EXISTS idx_messages_conversation_created
  ON messages (conversation_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_cp_user ON conversation_participants (user_id);
CREATE INDEX IF NOT EXISTS idx_cp_conversation ON conversation_participants (conversation_id);
CREATE INDEX IF NOT EXISTS idx_profiles_username_lower ON profiles (lower(username));

-- ============================================================
-- Enable RLS on all tables
-- ============================================================
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE conversation_participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE messages ENABLE ROW LEVEL SECURITY;

-- ============================================================
-- Grants
-- ============================================================
GRANT SELECT ON profiles TO authenticated;
GRANT UPDATE (full_name, avatar_url, bio, is_online, last_seen_at, updated_at) ON profiles TO authenticated;

GRANT SELECT, INSERT ON conversations TO authenticated;

GRANT SELECT, INSERT, DELETE ON conversation_participants TO authenticated;

GRANT SELECT, INSERT, DELETE ON messages TO authenticated;

-- ============================================================
-- Policies: profiles
-- ============================================================
DROP POLICY IF EXISTS "profiles_select_all_authenticated" ON profiles;
CREATE POLICY "profiles_select_all_authenticated"
ON profiles FOR SELECT
TO authenticated
USING (true);

DROP POLICY IF EXISTS "profiles_update_own" ON profiles;
CREATE POLICY "profiles_update_own"
ON profiles FOR UPDATE
TO authenticated
USING (auth.uid() = id)
WITH CHECK (auth.uid() = id);

-- ============================================================
-- Policies: conversations
-- ============================================================
DROP POLICY IF EXISTS "conversations_select_participant" ON conversations;
CREATE POLICY "conversations_select_participant"
ON conversations FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM conversation_participants cp
    WHERE cp.conversation_id = conversations.id AND cp.user_id = auth.uid()
  )
);

DROP POLICY IF EXISTS "conversations_insert_own" ON conversations;
CREATE POLICY "conversations_insert_own"
ON conversations FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = created_by);

-- ============================================================
-- Policies: conversation_participants
-- ============================================================
DROP POLICY IF EXISTS "cp_select_participant" ON conversation_participants;
CREATE POLICY "cp_select_participant"
ON conversation_participants FOR SELECT
TO authenticated
USING (
  user_id = auth.uid()
  OR EXISTS (
    SELECT 1 FROM conversation_participants cp
    WHERE cp.conversation_id = conversation_participants.conversation_id AND cp.user_id = auth.uid()
  )
);

DROP POLICY IF EXISTS "cp_insert_participant" ON conversation_participants;
CREATE POLICY "cp_insert_participant"
ON conversation_participants FOR INSERT
TO authenticated
WITH CHECK (
  user_id = auth.uid()
  OR EXISTS (
    SELECT 1 FROM conversation_participants cp
    WHERE cp.conversation_id = conversation_participants.conversation_id AND cp.user_id = auth.uid()
  )
);

DROP POLICY IF EXISTS "cp_delete_own" ON conversation_participants;
CREATE POLICY "cp_delete_own"
ON conversation_participants FOR DELETE
TO authenticated
USING (user_id = auth.uid());

-- ============================================================
-- Policies: messages
-- ============================================================
DROP POLICY IF EXISTS "messages_select_participant" ON messages;
CREATE POLICY "messages_select_participant"
ON messages FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM conversation_participants cp
    WHERE cp.conversation_id = messages.conversation_id AND cp.user_id = auth.uid()
  )
);

DROP POLICY IF EXISTS "messages_insert_participant" ON messages;
CREATE POLICY "messages_insert_participant"
ON messages FOR INSERT
TO authenticated
WITH CHECK (
  auth.uid() = sender_id
  AND EXISTS (
    SELECT 1 FROM conversation_participants cp
    WHERE cp.conversation_id = messages.conversation_id AND cp.user_id = auth.uid()
  )
);

DROP POLICY IF EXISTS "messages_delete_own" ON messages;
CREATE POLICY "messages_delete_own"
ON messages FOR DELETE
TO authenticated
USING (auth.uid() = sender_id);

-- ============================================================
-- Auto-create profile on signup
-- ============================================================
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, username)
  VALUES (
    NEW.id,
    COALESCE(
      NULLIF(split_part(NEW.email, '@', 1), ''),
      'user_' || substr(replace(NEW.id::text, '-', ''), 1, 8)
    )
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.handle_new_user() TO authenticated;
