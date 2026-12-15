alter table public.ai_learning_videos
  alter column storage_path drop not null,
  alter column file_type drop not null,
  alter column file_size drop not null;

create unique index if not exists ai_learning_videos_youtube_source_idx
  on public.ai_learning_videos (source_video_id)
  where source_platform = 'youtube' and source_video_id is not null;

create table if not exists public.ai_learning_video_comments (
  id uuid primary key default gen_random_uuid(),
  video_id uuid not null references public.ai_learning_videos(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  display_name text not null default 'Member',
  body text not null check (char_length(body) between 2 and 1000),
  created_at timestamptz not null default now()
);

create index if not exists ai_learning_video_comments_video_created_idx
  on public.ai_learning_video_comments (video_id, created_at desc);

alter table public.ai_learning_video_comments enable row level security;
drop policy if exists "Anyone can read AI video comments" on public.ai_learning_video_comments;
create policy "Anyone can read AI video comments" on public.ai_learning_video_comments for select to anon, authenticated using (true);
drop policy if exists "Signed-in members can post AI video comments" on public.ai_learning_video_comments;
create policy "Signed-in members can post AI video comments" on public.ai_learning_video_comments for insert to authenticated
  with check (user_id = (select auth.uid()) and char_length(btrim(body)) between 2 and 1000);
grant select on public.ai_learning_video_comments to anon, authenticated;
grant insert on public.ai_learning_video_comments to authenticated;

create or replace function public.prepare_ai_learning_video_comment()
returns trigger language plpgsql security definer set search_path = public
as $$
declare member_name text; recent_count integer;
begin
  if auth.uid() is null or new.user_id is distinct from auth.uid() then raise exception 'Sign in before posting a comment.'; end if;
  new.body := btrim(new.body);
  if char_length(new.body) < 2 or char_length(new.body) > 1000 then raise exception 'Comments must be between 2 and 1,000 characters.'; end if;
  select nullif(btrim(p.full_name), '') into member_name from public.profiles p where p.id = new.user_id;
  new.display_name := left(coalesce(member_name, 'Member'), 80);
  select count(*) into recent_count from public.ai_learning_video_comments c where c.user_id = new.user_id and c.created_at > now() - interval '10 minutes';
  if recent_count >= 5 then raise exception 'Please wait before posting another comment. The limit is 5 comments every 10 minutes.'; end if;
  return new;
end;
$$;
drop trigger if exists prepare_ai_learning_video_comment on public.ai_learning_video_comments;
create trigger prepare_ai_learning_video_comment before insert on public.ai_learning_video_comments for each row execute function public.prepare_ai_learning_video_comment();
revoke all on function public.prepare_ai_learning_video_comment() from public, anon, authenticated;
