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

const cookie = "exile_registration_captcha";
const ttl = 300;
const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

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
              const x = 19 + 29 * i,
                y = randomInt(40, 50);
              return `<text x="${x}" y="${y}" transform="rotate(${randomInt(-18, 19)} ${x} ${y})">${letter}</text>`;
            })
            .join("");
          const noise = Array.from(
            { length: 42 },
            () =>
              `<circle cx="${randomInt(0, 200)}" cy="${randomInt(0, 62)}" r="1" fill="#776340" opacity=".42"/>`,
          ).join("");
          const png = await sharp(
            Buffer.from(
              `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="62"><rect width="200" height="62" fill="#eee3c9"/>${noise}<path d="M0 ${randomInt(18, 35)} Q 100 ${randomInt(4, 60)} 200 ${randomInt(28, 54)}" fill="none" stroke="#74674e" opacity=".4"/><g font-family="monospace" font-size="29" font-weight="bold" fill="#342e26">${ink}</g></svg>`,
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
