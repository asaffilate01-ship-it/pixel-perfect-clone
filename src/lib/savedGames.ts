/** Small, device-local preference store. Never grants access or records game progress. */
export const MAX_SAVED_GAMES = 40;
export function savedGameKey(userId: string | undefined): string {
  return "fanzeno:saved-games:v1:" + (userId ? "account:" + encodeURIComponent(userId) : "guest");
}
const validSlug = (value: unknown): value is string =>
  typeof value === "string" && value.length <= 64 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);
export function parseSavedGames(raw: string | null): string[] {
  if (!raw || raw.length > 6000) return [];
  try {
    const value: unknown = JSON.parse(raw);
    return Array.isArray(value) ? [...new Set(value.filter(validSlug))].slice(0, MAX_SAVED_GAMES) : [];
  } catch { return []; }
}
export function toggleSavedGame(games: string[], slug: string): string[] {
  const clean = parseSavedGames(JSON.stringify(games));
  if (!validSlug(slug)) return clean;
  return clean.includes(slug) ? clean.filter(game => game !== slug) : [slug, ...clean].slice(0, MAX_SAVED_GAMES);
}
