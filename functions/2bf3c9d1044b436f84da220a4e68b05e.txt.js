export async function onRequestGet() {
  return new Response("2bf3c9d1044b436f84da220a4e68b05e", {
    status: 200,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=300",
      "X-Content-Type-Options": "nosniff"
    }
  });
}
