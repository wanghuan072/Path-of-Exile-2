// Publish only a verified direct account supplied by the operator.
export function GET() {
  const id = process.env.ADSENSE_PUBLISHER_ID?.trim();
  if (!id || !/^pub-(?!0{16}$)\d{16}$/.test(id)) {
    return new Response(null, {
      status: 404,
      headers: { "Cache-Control": "no-store" },
    });
  }
  return new Response(`google.com, ${id}, DIRECT, f08c47fec0942fa0\n`, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=300",
    },
  });
}
