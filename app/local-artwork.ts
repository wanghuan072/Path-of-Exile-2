export const LOCAL_ARTWORK_DIRECTORY = ".local/game-artwork/preview/";
export const LOCAL_ARTWORK_FILE = /^[a-f0-9]{64}\.webp$/;
const loopbackHost = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i;
const loopbackAddress = /^(?:::1|::ffff:127\.0\.0\.1|127\.0\.0\.1)$/i;

export function isLocalArtworkRequest(requestHeaders: Headers) {
  if (process.env.NODE_ENV !== "development") return false;
  if (!loopbackHost.test(requestHeaders.get("host") ?? "")) return false;
  const forwardedHost = requestHeaders.get("x-forwarded-host");
  const forwardedFor = requestHeaders.get("x-forwarded-for");
  return (
    (!forwardedHost || loopbackHost.test(forwardedHost)) &&
    (!forwardedFor ||
      forwardedFor
        .split(",")
        .every((address) => loopbackAddress.test(address.trim())))
  );
}

// RePoE indices can be reused between releases. Encounter and area keys
// instead encode the identity used by the independent campaign and atlas data.
export function matchesArtwork(
  id: string,
  asset: { kind: string; name: string },
  entry?: { kind: string; name: string },
) {
  if (typeof asset.name !== "string" || !asset.name) return false;
  switch (asset.kind) {
    case "campaign-bosses":
      return (
        /^campaign:[1-6]:/.test(id) &&
        id.replace(/^campaign:[1-6]:/, "").startsWith(asset.name + ":")
      );
    case "campaign-areas":
      return (
        /^campaign-area:[1-6]:/.test(id) &&
        id.replace(/^campaign-area:[1-6]:/, "") === asset.name
      );
    case "atlas-maps":
      return id === "atlas:" + asset.name;
    case "pinnacle-bosses":
      return (
        id ===
        "pinnacle:" +
          asset.name
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-|-$/g, "")
      );
    default:
      return entry?.kind === asset.kind && entry?.name === asset.name;
  }
}
