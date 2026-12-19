alter table public.photo_payout_requests
  drop constraint if exists photo_payout_requests_mpesa_phone_check;

alter table public.photo_payout_requests
  add constraint photo_payout_requests_mpesa_phone_check
  check (mpesa_phone ~ '^254[17][0-9]{8}$');

create or replace function public.photo_request_payout(
  p_user_id uuid,
  p_amount_kes numeric,
  p_mpesa_phone text
) returns jsonb
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
declare
  v_balance numeric(14,2);
  v_min numeric(12,2);
  v_request_id uuid;
begin
  if p_amount_kes is null or p_amount_kes < 100 then
    raise exception 'The minimum M-Pesa withdrawal is KSh 100.';
  end if;
  if p_mpesa_phone !~ '^254[17][0-9]{8}$' then
    raise exception 'Enter a valid Kenyan M-Pesa number.';
  end if;
  select minimum_payout_kes into v_min
  from public.photo_earn_program where id is true;
  if p_amount_kes < coalesce(v_min, 100) then
    raise exception 'Your withdrawal is below the current minimum.';
  end if;
  insert into public.photo_wallets (user_id)
  values (p_user_id) on conflict (user_id) do nothing;
  select available_balance_kes into v_balance
  from public.photo_wallets where user_id = p_user_id for update;
  if coalesce(v_balance, 0) < p_amount_kes then
    raise exception 'Your available photo earnings are not enough for this withdrawal.';
  end if;
  update public.photo_wallets
  set available_balance_kes = available_balance_kes - p_amount_kes,
      updated_at = now()
  where user_id = p_user_id;
  insert into public.photo_payout_requests (user_id, amount_kes, mpesa_phone)
  values (p_user_id, p_amount_kes, p_mpesa_phone)
  returning id into v_request_id;
  insert into public.photo_wallet_ledger (
    user_id, entry_type, amount_kes, payout_id, note
  ) values (
    p_user_id, 'payout_reserved', -p_amount_kes, v_request_id, 'M-Pesa payout request'
  );
  return jsonb_build_object('success', true, 'payout_id', v_request_id, 'amount_kes', p_amount_kes);
end;
$$;
revoke all on function public.photo_request_payout(uuid,numeric,text) from public, anon, authenticated;
grant execute on function public.photo_request_payout(uuid,numeric,text) to service_role;
