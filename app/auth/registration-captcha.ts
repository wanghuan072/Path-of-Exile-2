import {
  createHmac,
  randomInt,
  randomUUID,
  timingSafeEqual,
} from "node:crypto";
import {
  APIError,
  createAuthEndpoint,
  createAuthMiddleware,
} from "better-auth/api";
import sharp from "sharp";

export function reservedReviewer(email: unknown) {
  const reserved = process.env.WAFFO_REVIEW_EMAIL?.trim().toLowerCase();
  return Boolean(reserved && typeof email === "string" && email.trim().toLowerCase() === reserved);
}

const cookie = "exile_registration_captcha";
const ttl = 300;
// Draw in a 16 × 24 grid. Serverless images may have no system fonts.
const glyphs: Record<string, string> = {
  A: "M0 24L8 0L16 24M3 16H13",
  B: "M0 0V24H9C19 24 18 12 9 12H0H8C17 12 17 0 8 0Z",
  C: "M16 4C12 -3 0 -2 0 12S12 27 16 20",
  D: "M0 0V24H5Q16 24 16 12T5 0Z",
  E: "M16 0H0V24H16M0 12H12",
  F: "M16 0H0V24M0 12H12",
  G: "M16 4C10 -4 0 0 0 12S9 27 16 21V13H9",
  H: "M0 0V24M16 0V24M0 12H16",
  J: "M5 0H16M14 0V17C14 26 0 27 0 17",
  K: "M0 0V24M16 0L0 15M6 10L16 24",
  L: "M0 0V24H16",
  M: "M0 24V0L8 14L16 0V24",
  N: "M0 24V0L16 24V0",
  P: "M0 24V0H9C19 0 19 13 9 13H0",
  Q: "M16 12A8 12 0 1 1 0 12A8 12 0 1 1 16 12M9 17L17 25",
  R: "M0 24V0H9C19 0 19 13 9 13H0M8 13L16 24",
  S: "M15 4C12 -3 1 -1 1 6C1 13 15 10 15 18C15 25 4 27 0 20",
  T: "M0 0H16M8 0V24",
  U: "M0 0V16C0 27 16 27 16 16V0",
  V: "M0 0L8 24L16 0",
  W: "M0 0L3 24L8 11L13 24L16 0",
  X: "M0 0L16 24M16 0L0 24",
  Y: "M0 0L8 12L16 0M8 12V24",
  Z: "M0 0H16L0 24H16",
  2: "M0 6C2 -4 16 -1 16 6Q16 10 0 24H16",
  3: "M0 3C7 -4 22 2 12 10L7 12C22 12 16 30 0 22",
  4: "M12 24V0L0 16H16",
  5: "M16 0H2L1 11C20 3 21 31 0 22",
  6: "M14 1Q0 -1 0 16A8 8 0 1 0 16 16A8 8 0 1 0 0 16",
  7: "M0 0H16L5 24",
  8: "M8 11A6 5.5 0 1 1 8.1 11A8 6.5 0 1 1 8 11",
  9: "M2 23Q16 25 16 8A8 8 0 1 0 0 8A8 8 0 1 0 16 8",
};
const alphabet = Object.keys(glyphs);

export function registrationCaptcha(secret: string, secure: boolean) {
  const digest = (id: string, text: string) =>
    createHmac("sha256", secret)
      .update(id)
      .update(":")
      .update(text)
      .digest("hex");
  return {
    id: "registration-captcha",
    endpoints: {
      registrationCaptcha: createAuthEndpoint(
        "/registration-captcha",
        { method: "GET" },
        async (ctx) => {
          const id = randomUUID();
          const letters = Array.from(
            { length: 6 },
            () => alphabet[randomInt(alphabet.length)],
          );
          const ink = letters
            .map((letter, i) => {
              const x = 17 + 30 * i, y = randomInt(14, 25);
              return `<path d="${glyphs[letter]}" transform="translate(${x} ${y}) rotate(${randomInt(-13, 14)} 8 12)"/>`;
            })
            .join("");
          const noise = Array.from(
            { length: 42 },
            () =>
              `<circle cx="${randomInt(0, 200)}" cy="${randomInt(0, 62)}" r="1" fill="#776340" opacity=".42"/>`,
          ).join("");
          const png = await sharp(
            Buffer.from(
              `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="62"><rect width="200" height="62" fill="#eee3c9"/>${noise}<path d="M0 ${randomInt(18, 35)} Q 100 ${randomInt(4, 60)} 200 ${randomInt(28, 54)}" fill="none" stroke="#74674e" opacity=".4"/><g fill="none" stroke="#342e26" stroke-width="3.6" stroke-linejoin="round" stroke-linecap="round">${ink}</g></svg>`,
            ),
          )
            .png()
            .toBuffer();
          const previous = ctx.getCookie(cookie);
          if (previous && /^[a-f0-9-]{36}$/.test(previous)) {
            await ctx.context.internalAdapter.deleteVerificationByIdentifier(
              `registration-captcha:${previous}`,
            );
          }
          await ctx.context.internalAdapter.createVerificationValue({
            identifier: `registration-captcha:${id}`,
            value: digest(id, letters.join("")),
            expiresAt: new Date(Date.now() + ttl * 1000),
          });
          return new Response(new Uint8Array(png), {
            headers: {
              "Content-Type": "image/png",
              "Cache-Control": "private, no-store",
              "Set-Cookie": `${cookie}=${id}; Path=/api/auth; Max-Age=${ttl}; HttpOnly; SameSite=Lax${secure ? "; Secure" : ""}`,
            },
          });
        },
      ),
    },
    hooks: {
      before: [
        {
          matcher: (ctx: { path?: string }) => ctx.path === "/sign-up/email",
          handler: createAuthMiddleware(async (ctx) => {
            if (typeof ctx.body?.username !== "string" || !ctx.body.username) {
              throw new APIError("BAD_REQUEST", {
                message: "Enter a username.",
              });
            }
            if (reservedReviewer(ctx.body?.email)) {
              throw new APIError("BAD_REQUEST", {
                message: "Please use Continue with Google for this address.",
              });
            }
            const id = ctx.getCookie(cookie);
            const answer =
              ctx.headers?.get("x-exile-captcha")?.trim().toUpperCase() ?? "";
            const challenge =
              id && /^[a-f0-9-]{36}$/.test(id)
                ? await ctx.context.internalAdapter.consumeVerificationValue(
                    `registration-captcha:${id}`,
                  )
                : null;
            if (
              !id ||
              !challenge ||
              !/^[A-Z0-9]{6}$/.test(answer) ||
              !/^[a-f0-9]{64}$/.test(challenge.value) ||
              !timingSafeEqual(
                Buffer.from(challenge.value, "hex"),
                Buffer.from(digest(id, answer), "hex"),
              )
            ) {
              throw new APIError("BAD_REQUEST", {
                message:
                  "The image code is incorrect or expired. Try the new code.",
              });
            }
          }),
        },
      ],
    },
  };
}
