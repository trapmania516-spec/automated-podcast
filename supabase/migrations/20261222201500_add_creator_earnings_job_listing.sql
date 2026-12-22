-- First-party creator earnings opportunity, published as a pinned contractor listing.
-- It is clearly described as performance-based pay, not a fixed salary.
insert into public.jobs (
  id,title,company,location,is_remote,employment_type,category,currency,
  summary,responsibilities,requirements,company_info,status,
  source_type,country_code,region,advertiser,listing_owner_type,
  source_verified,verification_note,is_premium,is_pinned,source_posted_at
) values (
  'd8f71e29-6c3e-4f55-9a10-5e9bd9e7c741',
  'Photo & Video Content Creator — Earn Per View',
  'Casual Jobs Kenya',
  'Remote, Kenya',
  true,
  'Contract',
  'Creator Earnings',
  'KES',
  'Create and share original photos or short videos for the Casual Jobs Kenya creator programme. Earn KSh 1 for each verified eligible unique view while creator rewards are enabled and funded. This is a performance-based contractor opportunity: earnings depend on approved content and genuine qualifying views, with no fixed salary or guaranteed income.',
  array[
    'Create original photos or short MP4/WebM videos that you own or have permission to publish.',
    'Submit your photos and videos for moderation and publish only after approval.',
    'Share approved content to reach genuine viewers and build your audience.',
    'Follow the creator programme rules; do not buy views, use bots, generate self-views or join fake-view groups.',
    'Keep your account and Kenyan M-Pesa payout details accurate.'
  ],
  array[
    'Free to join. No application, registration or recruitment fee is required.',
    'Use a Casual Jobs account to submit original photos or short videos.',
    'Photos qualify after remaining visible for at least 10 seconds.',
    'Videos qualify after at least 10 seconds of active playback while visible.',
    'Only eligible unique views count. Self-views, repeat daily views from the same visitor and automated or purchased traffic are excluded.',
    'The reward is KSh 1 per eligible view only while the programme is enabled and funded. Earnings vary and are not guaranteed.'
  ],
  'Casual Jobs Kenya operates this creator earnings programme directly. It is a remote, performance-based contractor opportunity, not a fixed-salary position. Approved photos and short videos can earn KSh 1 per eligible unique view while creator rewards are enabled and funded. Photos must remain visible for at least 10 seconds. Videos must receive at least 10 seconds of active playback while visible. Self-views, repeat daily views from the same visitor, bots, purchased traffic and fake-view groups do not qualify. How to join: visit https://casualjobskenya.co.ke/earn-with-photos/, sign in or create a free Casual Jobs account, read the programme rules and submit original content for review. Approved content can then earn from qualifying genuine views. Payout requests are made through the creator wallet to Kenyan M-Pesa when the account meets the current wallet threshold. Joining is free; there is no fixed salary or guaranteed income.',
  'published',
  'manual',
  'KE',
  'Kenya',
  'Casual Jobs Kenya',
  'publisher',
  true,
  'First-party creator earnings programme operated by Casual Jobs Kenya. The live programme page and reward configuration were checked on 22 December 2026; reward rate is KSh 1 per eligible unique view while rewards are enabled and funded.',
  false,
  true,
  current_date
)
on conflict (id) do update set
  title=excluded.title,
  company=excluded.company,
  location=excluded.location,
  is_remote=excluded.is_remote,
  employment_type=excluded.employment_type,
  category=excluded.category,
  currency=excluded.currency,
  summary=excluded.summary,
  responsibilities=excluded.responsibilities,
  requirements=excluded.requirements,
  company_info=excluded.company_info,
  status=excluded.status,
  source_type=excluded.source_type,
  country_code=excluded.country_code,
  region=excluded.region,
  advertiser=excluded.advertiser,
  listing_owner_type=excluded.listing_owner_type,
  source_verified=excluded.source_verified,
  verification_note=excluded.verification_note,
  is_premium=excluded.is_premium,
  is_pinned=excluded.is_pinned,
  source_posted_at=excluded.source_posted_at,
  last_refreshed_at=now();
