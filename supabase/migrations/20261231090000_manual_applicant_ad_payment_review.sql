alter table public.candidate_promotion_settings
  add column if not exists merchant_name text not null default 'SASAPAY';

alter table public.candidate_promotions
  add column if not exists admin_reviewed_at timestamptz,
  add column if not exists admin_review_note text;

update public.candidate_promotion_settings
set price_kes = 500,
    paybill = '756756',
    account_reference = '357501',
    merchant_name = 'SASAPAY',
    updated_at = now()
where id = 'default';
