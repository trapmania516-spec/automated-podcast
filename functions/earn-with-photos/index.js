export async function onRequest(context) {
  const url = new URL(context.request.url);
  const destination = new URL("/creator-studio/" + url.search, url.origin);
  destination.hash = url.hash;
  return Response.redirect(destination.toString(), 301);
}
