export async function onRequestGet() {
  return new Response("1886391a268c413a8ed70ee647da0932", {
    status: 200,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=300",
      "X-Content-Type-Options": "nosniff"
    }
  });
}
