async function handle(request: Request) {
  const { getAuth } = await import("../../../auth/server");
  const auth = getAuth();
  if (!auth)
    return Response.json(
      { message: "Account services are not configured." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  return auth.handler(request);
}

export { handle as GET, handle as POST };
