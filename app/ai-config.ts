export function getAIConfig(
  env: NodeJS.ProcessEnv = process.env,
  headers?: Headers,
) {
  const provider = env.AI_PROVIDER?.trim().toLowerCase();
  let baseURL =
    env.AI_BASE_URL?.trim() ||
    (provider === "hunyuan"
      ? "https://tokenhub.tencentmaas.com/v1"
      : provider === "openai"
        ? "https://api.openai.com/v1"
        : undefined);
  let key = env.AI_API_KEY?.trim();
  if (provider === "hunyuan" && env.AI_TOKENHUB_GLOBAL === "1") {
    baseURL = "https://tokenhub-intl.tencentcloudmaas.com/v1";
    key = env.AI_INTL_API_KEY?.trim();
  } else if (
    provider === "hunyuan" &&
    headers &&
    env.AI_TRUST_CLOUDFLARE_GEO === "1"
  ) {
    const country = headers.get("cf-ipcountry")?.trim().toUpperCase();
    const usKey = env.AI_US_API_KEY?.trim();
    if (country === "US" && usKey) {
      baseURL = "https://tokenhub-us.tencentcloudmaas.com/v1";
      key = usKey;
    } else if (country !== "CN") {
      // The global service handles other markets and unclassified locations.
      baseURL = "https://tokenhub-intl.tencentcloudmaas.com/v1";
      key = env.AI_INTL_API_KEY?.trim();
    }
  }
  const chatModel =
    env.AI_MODEL?.trim() || (provider === "hunyuan" ? "hy4-flash" : undefined);
  const vision = env.VISION_MODEL?.trim();
  const visionModel = vision === "off" ? undefined : vision ||
    (provider === "hunyuan" && (chatModel === "hy4" || chatModel === "hy4-flash") ? chatModel : undefined);

  return {
    endpoint: baseURL && baseURL.replace(/\/+$/, "") + "/chat/completions",
    key,
    chatModel,
    visionModel,
    chatEnabled: Boolean(baseURL && key && chatModel),
    visionEnabled: Boolean(baseURL && key && visionModel),
  };
}
