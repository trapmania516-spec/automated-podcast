Deno.serve(async () => {
  return new Response(JSON.stringify({
    error: "Automatic payment callbacks are disabled. Applicant adverts require manual M-Pesa review and admin approval."
  }), {
    status: 410,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" }
  });
});
