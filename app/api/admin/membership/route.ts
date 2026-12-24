import { getAuth, getAuthBaseURL } from "../../../auth/server";
import {
  billingConfig,
  billingUser,
  hasReviewAccess,
} from "../../../billing/waffo";
import { grantMembership, revokeMembership } from "../../../billing/store";

export async function POST(req: Request) {
  const fail = (status: number) => new Response(null, { status });
  if (
    req.headers.get("origin") !== new URL(getAuthBaseURL()).origin ||
    req.headers.get("sec-fetch-site") !== "same-origin"
  )
    return fail(403);
  if (req.headers.get("content-type")?.split(";")[0] !== "application/json")
    return fail(415);
  const admin = await billingUser(req.headers);
  const auth = getAuth();
  if (!auth || admin?.role !== "superadmin") return fail(403);
  const input = await req.json().catch(() => null);
  if (
    typeof input?.userId !== "string" ||
    !input.userId ||
    input.userId.length > 128 ||
    input.userId === admin.id
  )
    return fail(400);
  const { internalAdapter } = await auth.$context;
  const [actor, target] = await Promise.all(
    [admin.id, input.userId].map((id) => internalAdapter.findUserById(id)),
  );
  if (!actor || !("role" in actor) || actor.role !== "superadmin")
    return fail(403);
  if (!target || !("role" in target) || target.role !== "player")
    return fail(404);
  const scope = billingConfig()?.scope;
  let changed: boolean;
  if (input.action === "grant") {
    if (!Number.isInteger(input.days) || input.days < 1 || input.days > 365)
      return fail(400);
    if (await hasReviewAccess(target)) return fail(409);
    changed = await grantMembership(scope, target.id, admin.id, input.days);
  } else if (
    input.action === "revoke" &&
    typeof input.grantId === "string" &&
    input.grantId.length === 36
  ) {
    changed = await revokeMembership(scope, target.id, admin.id, input.grantId);
  } else return fail(400);
  return fail(changed ? 204 : 409);
}
