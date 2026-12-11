const displayNames = new Intl.DisplayNames(["en"], { type: "region" });

/** English country name for an ISO 3166-1 alpha-2 code, or "Unknown". */
export function countryName(code: string) {
  if (!code) return "Unknown";
  try {
    return displayNames.of(code) ?? code;
  } catch {
    return code;
  }
}

/** Flag emoji for an ISO 3166-1 alpha-2 code. */
export function flag(code: string) {
  if (!/^[A-Z]{2}$/.test(code)) return "🌐";
  return String.fromCodePoint(...[...code].map((c) => 0x1f1a5 + c.charCodeAt(0)));
}
