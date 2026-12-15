-- Job listings never expire automatically. last_refreshed_at remains the
-- freshness signal; the two-day refresh interval must not hide or close jobs.
create or replace function public.apply_job_listing_freshness_defaults()
returns trigger
language plpgsql
as $function$
declare
  paid_source boolean;
begin
  paid_source :=
    lower(coalesce(new.source_type,'')) = 'manual'
    or coalesce(new.company,'') ilike '%EMJ Limited%'
    or coalesce(new.company,'') ilike '%Pacific Overseas Recruits%'
    or coalesce(new.advertiser,'') ilike '%EMJ Limited%'
    or coalesce(new.advertiser,'') ilike '%Pacific Overseas Recruits%';

  if paid_source then
    new.is_premium := true;
  end if;

  if coalesce(btrim(new.company),'') <> ''
     and lower(btrim(new.company)) <> 'employer not specified' then
    new.source_verified := true;
    if coalesce(new.verification_note,'') = '' then
      new.verification_note :=
        'An employer or recruiting organisation is named on this listing. The badge indicates an identified organisation in the listing data; it is not independent authentication.';
    end if;
  end if;

  if new.last_refreshed_at is null then
    new.last_refreshed_at := coalesce(new.created_at, now());
  end if;

  new.expires_at := null;
  return new;
end;
$function$;

update public.jobs
set expires_at = null
where status = 'published' and expires_at is not null;
