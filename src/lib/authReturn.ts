/** Keep authentication continuation inside this app, including invitation query strings. */
export function safeReturnPath(value: unknown): string | undefined {
  if (typeof value !== "string" || value.length > 2048 || !value.startsWith("/") ||
      value.startsWith("//") || /[\\\s\u0000-\u001f\u007f]/.test(value)) return undefined;
  try {
    const origin = "https://fanzeno.invalid";
    const parsed = new URL(value, origin);
    const decodedPath = decodeURIComponent(parsed.pathname);
    if (parsed.origin !== origin || decodedPath.startsWith("//") || /[\\\u0000-\u001f\u007f]/.test(decodedPath)) return undefined;
    return value;
  } catch {
    return undefined;
  }
}
