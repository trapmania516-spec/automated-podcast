import { createClient } from "npm:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const CALLBACK_SECRET = Deno.env.get("MPESA_CALLBACK_SECRET") ?? "";
const adminDb = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false }
});

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" }
  });
}
function safeEqual(a: string, b: string) {
  let diff = a.length ^ b.length;
  const size = Math.max(a.length, b.length);
  for (let i = 0; i < size; i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return json({ ResultCode: 1, ResultDesc: "Method not allowed" }, 405);
  if (!CALLBACK_SECRET) return json({ ResultCode: 1, ResultDesc: "Callback is not configured" }, 503);
  const supplied = new URL(req.url).searchParams.get("token") || "";
  if (!safeEqual(supplied, CALLBACK_SECRET)) return json({ ResultCode: 1, ResultDesc: "Unauthorized callback" }, 401);

  try {
    const payload = await req.json();
    const row = payload?.Body?.stkCallback || payload;
    const transactionCode = String(row?.TransID || row?.MpesaReceiptNumber || "").trim().toUpperCase();
    const shortcode = String(row?.BusinessShortCode || row?.BusinessShortcode || "").trim();
    const amount = Number(row?.TransAmount ?? row?.Amount);
    const billReference = String(row?.BillRefNumber || row?.AccountReference || "").trim().toUpperCase();
    const transactionTime = String(row?.TransTime || row?.TransactionDate || "").trim();

    const { data: settings, error: settingsError } = await adminDb.from("candidate_promotion_settings")
      .select("paybill,account_reference,price_kes").eq("id", "default").single();
    if (settingsError) throw settingsError;
    if (!settings.paybill || shortcode !== String(settings.paybill) ||
        amount !== Number(settings.price_kes) || billReference !== String(settings.account_reference).toUpperCase() ||
        !/^[A-Z0-9]{8,12}$/.test(transactionCode)) {
      return json({ ResultCode: 1, ResultDesc: "Payment details did not match the applicant promotion request" }, 400);
    }

    const { error: receiptError } = await adminDb.from("candidate_promotion_receipts").upsert({
      transaction_code: transactionCode,
      shortcode,
      amount_kes: amount,
      bill_reference: billReference,
      transaction_time: transactionTime || null
    }, { onConflict: "transaction_code", ignoreDuplicates: true });
    if (receiptError) throw receiptError;

    const { data: promotion, error: lookupError } = await adminDb.from("candidate_promotions")
      .select("id").eq("payment_code", transactionCode).eq("status", "pending_payment").maybeSingle();
    if (lookupError) throw lookupError;
    if (promotion) {
      const now = new Date().toISOString();
      const { error: updateError } = await adminDb.from("candidate_promotions").update({
        payment_status: "verified",
        status: "live",
        paid_amount_kes: amount,
        paid_at: now,
        verified_at: now,
        updated_at: now
      }).eq("id", promotion.id);
      if (updateError) throw updateError;
      await adminDb.from("candidate_promotion_receipts")
        .update({ matched_at: now, promotion_id: promotion.id })
        .eq("transaction_code", transactionCode);
    }
    return json({ ResultCode: 0, ResultDesc: "Accepted" });
  } catch (error) {
    console.error("M-Pesa applicant promotion callback failed:", error instanceof Error ? error.message : String(error));
    return json({ ResultCode: 1, ResultDesc: "Could not process payment confirmation" }, 500);
  }
});
