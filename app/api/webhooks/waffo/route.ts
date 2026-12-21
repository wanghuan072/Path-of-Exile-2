import {
  applyWaffoEvent,
  billingConfig,
  verifyWaffo,
} from "../../../billing/waffo";

export async function POST(req: Request) {
  const config = billingConfig();
  if (!config) return new Response(null, { status: 503 });
  let event;
  try {
    event = verifyWaffo(
      config,
      await req.text(),
      req.headers.get("x-waffo-signature"),
    );
  } catch {
    return new Response(null, { status: 400 });
  }
  try {
    await applyWaffoEvent(config, event);
    return new Response(null, { status: 204 });
  } catch {
    return new Response(null, { status: 500 });
  }
}
