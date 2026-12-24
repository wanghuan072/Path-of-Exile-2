// Keep export identity separate from acquisition. RePoE's "released" flag alone
// does not establish that an item can be obtained in this game.
export const unavailableCurrency = [
  ["CurrencyRerollMagic", "Orb of Alteration", "us/Orb_of_Alteration"],
  ["CurrencyConvertToNormal", "Orb of Scouring", "us/Orb_of_Scouring"],
  ["CurrencyAtlasPassiveRefund", "Orb of Unmaking", "us/Orb_of_Unmaking"],
  ["CurrencyPassiveRefund", "Orb of Regret", "th/Orb_of_Regret"],
  ["CurrencyPortal", "Portal Scroll", "jp/Portal_Scroll"],
  ["CurrencyRerollSocketColours", "Chromatic Orb", "sp/Chromatic_Orb"],
  ["CurrencyRerollSocketLinks", "Orb of Fusing", "sp/Orb_of_Fusing"],
  ["CurrencyRerollImplicit", "Blessed Orb", "us/Blessed_Orb"],
  ["CurrencyRerollDefences", "Sacred Orb", "kr/Sacred_Orb"],
  ["CurrencyMapQuality", "Cartographer's Chisel", "us/Cartographers_Chisel"],
].map(([key, name, path]) => ({
  id: "base:Metadata/Items/Currency/" + key,
  name,
  source: "https://poe2db.tw/" + path,
}));
const verified = new Set([
  "Orb of Alchemy",
  "Orb of Chance",
  "Exalted Orb",
  "Divine Orb",
  "Vaal Orb",
  "Chaos Orb",
  "Regal Orb",
  "Mirror of Kalandra",
  "Orb of Transmutation",
  "Orb of Augmentation",
  "Gemcutter's Prism",
]);
export function currencyStatus(entry) {
  const name = entry.name.trim().toLowerCase();
  if (
    unavailableCurrency.some(
      (r) => r.name.toLowerCase() === name || entry.id.endsWith(r.id.slice(5)),
    )
  )
    return "Unavailable";
  return verified.has(entry.name) ? "Available" : "Unverified";
}
export function publicCurrency(entry) {
  if (entry.kind !== "currency") return true;
  const status = currencyStatus(entry);
  if (status === "Unavailable") return false;
  entry.props.Availability = status;
  return true;
}
