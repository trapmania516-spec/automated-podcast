-- Make applicant advert pricing configurable and set the current price to KSh 200.
alter table public.candidate_promotion_settings
  drop constraint candidate_promotion_settings_price_kes_check;

alter table public.candidate_promotion_settings
  add constraint candidate_promotion_settings_price_kes_check
  check (price_kes > 0);

update public.candidate_promotion_settings
set price_kes = 200, updated_at = now()
where id = 'default';
