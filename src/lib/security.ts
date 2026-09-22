export function serializeJsonLd(value: unknown): string {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}

export function localRedirect(origin: string, next: string | null, fallback = "/"): URL {
  const base = new URL(origin);
  if (!next?.startsWith("/") || next.startsWith("//") || next.includes("\\")) {
    return new URL(fallback, base);
  }
  const destination = new URL(next, base);
  return destination.origin === base.origin ? destination : new URL(fallback, base);
}

export function httpUrl(value: string): URL | null {
  try {
    const url = new URL(value);
    if (!["https:", "http:"].includes(url.protocol) || url.username || url.password) return null;
    return url;
  } catch { return null; }
}
