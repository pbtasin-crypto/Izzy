/*
# IZZY Voice Message Support

## Overview
Adds voice message support to the messages table. A voice message is stored as an
audio file in the chat-media storage bucket, with its URL and duration in the message row.

## Modified Tables
- `messages`: adds two new columns:
  - `voice_url` (text, nullable) - public URL of the uploaded audio file.
  - `voice_duration_ms` (integer, nullable) - duration of the recording in milliseconds.

## Security
- No new tables, no new policies. The existing `messages_select_participant` /
  `messages_insert_participant` / `messages_delete_own` policies continue to apply.
- Column grants: adds `voice_url` and `voice_duration_ms` to the INSERT/UPDATE grant
  for `messages` so authenticated users can write these columns.
- Storage: voice notes are uploaded to the existing public `chat-media` bucket under
  the `voice/` folder; existing chat-media policies already cover insert/read/delete.

## Important Notes
1. Existing message rows are unaffected (new columns are nullable).
2. A message can carry text, an image, a voice note, or a combination of text + voice.
*/

-- Add voice message columns (idempotent conditional adds)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'messages' AND column_name = 'voice_url'
  ) THEN
    ALTER TABLE messages ADD COLUMN voice_url text;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'messages' AND column_name = 'voice_duration_ms'
  ) THEN
    ALTER TABLE messages ADD COLUMN voice_duration_ms integer;
  END IF;
END $$;

-- Grant access to the new columns for INSERT and UPDATE
GRANT INSERT (conversation_id, sender_id, content, image_url, voice_url, voice_duration_ms) ON messages TO authenticated;
GRANT UPDATE (content, image_url, voice_url, voice_duration_ms) ON messages TO authenticated;
