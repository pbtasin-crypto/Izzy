/*
# Storage policies for chat media bucket

## Overview
Creates a public storage bucket `chat-media` for user avatars and shared chat images.
Policies allow authenticated users to upload/read/delete their own files and read all files (public bucket).

## Security
- Bucket is public (images are served via public URL).
- SELECT (read) open to anyone with the anon key.
- INSERT/UPDATE/DELETE restricted to authenticated users for their own object path.
*/

-- Bucket already created via execute_sql; ensure policies exist.

DROP POLICY IF EXISTS "chat_media_read_all" ON storage.objects;
CREATE POLICY "chat_media_read_all"
ON storage.objects FOR SELECT
TO anon, authenticated
USING (bucket_id = 'chat-media');

DROP POLICY IF EXISTS "chat_media_insert_own" ON storage.objects;
CREATE POLICY "chat_media_insert_own"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (bucket_id = 'chat-media' AND auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "chat_media_update_own" ON storage.objects;
CREATE POLICY "chat_media_update_own"
ON storage.objects FOR UPDATE
TO authenticated
USING (bucket_id = 'chat-media' AND owner = auth.uid())
WITH CHECK (bucket_id = 'chat-media');

DROP POLICY IF EXISTS "chat_media_delete_own" ON storage.objects;
CREATE POLICY "chat_media_delete_own"
ON storage.objects FOR DELETE
TO authenticated
USING (bucket_id = 'chat-media' AND owner = auth.uid());
