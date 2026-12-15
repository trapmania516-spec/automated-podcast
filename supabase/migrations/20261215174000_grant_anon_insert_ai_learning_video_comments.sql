-- Allow visitors who are not signed in to post video comments.
-- RLS remains enabled and the existing INSERT policy validates the row.
grant insert on table public.ai_learning_video_comments to anon;

-- Keep signed-in ownership checks, but permit guest comments with a
-- visitor-supplied display name. Apply the same basic rate limit to guests
-- (by normalized display name) and authenticated users (by user_id).
create or replace function public.prepare_ai_learning_video_comment()
returns trigger
language plpgsql
security definer
set search_path to pg_catalog, public, auth
as $function$
declare
  member_name text;
  recent_count integer;
begin
  new.body := btrim(coalesce(new.body, ''));
  if char_length(new.body) < 2 or char_length(new.body) > 1000 then
    raise exception 'Comments must be between 2 and 1,000 characters.';
  end if;

  if auth.uid() is not null then
    if new.user_id is distinct from auth.uid() then
      raise exception 'You can only post comments for your own account.';
    end if;

    select nullif(btrim(p.full_name), '')
      into member_name
      from public.profiles p
      where p.id = new.user_id;

    member_name := coalesce(member_name, 'Member');
    if char_length(member_name) < 2 then
      member_name := 'Member';
    end if;
    new.display_name := left(member_name, 40);

    select count(*) into recent_count
      from public.ai_learning_video_comments c
      where c.user_id = new.user_id
        and c.created_at > now() - interval '10 minutes';
  else
    if new.user_id is not null then
      raise exception 'A guest comment cannot claim a signed-in user account.';
    end if;

    new.display_name := btrim(coalesce(new.display_name, ''));
    if char_length(new.display_name) < 2 or char_length(new.display_name) > 40 then
      raise exception 'Your name must be between 2 and 40 characters.';
    end if;

    select count(*) into recent_count
      from public.ai_learning_video_comments c
      where c.user_id is null
        and lower(btrim(c.display_name)) = lower(new.display_name)
        and c.created_at > now() - interval '10 minutes';
  end if;

  if recent_count >= 5 then
    raise exception 'Please wait before posting another comment. The limit is 5 comments every 10 minutes.';
  end if;

  return new;
end;
$function$;
