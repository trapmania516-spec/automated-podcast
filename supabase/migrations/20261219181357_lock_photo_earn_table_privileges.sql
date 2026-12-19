revoke all privileges on
  public.photo_earn_program,
  public.photo_posts,
  public.photo_creator_viewers,
  public.photo_views,
  public.photo_wallets,
  public.photo_payout_requests,
  public.photo_wallet_ledger,
  public.photo_earn_funding_events
from public, anon, authenticated;

grant select on public.photo_posts to anon, authenticated;
grant select on public.photo_wallets, public.photo_wallet_ledger, public.photo_payout_requests to authenticated;

grant select, insert, update, delete on
  public.photo_earn_program,
  public.photo_posts,
  public.photo_creator_viewers,
  public.photo_views,
  public.photo_wallets,
  public.photo_payout_requests,
  public.photo_wallet_ledger,
  public.photo_earn_funding_events
to service_role;
