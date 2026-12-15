-- Allow visitors who are not signed in to post comments.
-- RLS remains enabled; the existing INSERT policy validates display name,
-- comment body length, and requires user_id to be null or auth.uid().
-- Anonymous users still cannot update or delete comments.
grant insert on table public.ai_learning_video_comments to anon;
