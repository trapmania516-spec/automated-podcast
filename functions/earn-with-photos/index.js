export async function onRequest(context) {
  const url = new URL(context.request.url);
  return Response.redirect(new URL("/promote-your-skills/" + url.search, url.origin).toString(), 301);
}
