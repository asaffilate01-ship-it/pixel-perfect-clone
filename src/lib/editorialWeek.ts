export const dailySports = ["football", "cricket", "nba"] as const;
export type DailySport = (typeof dailySports)[number];

export function editorialDates(today: string) {
  const date = new Date(today + "T00:00:00Z");
  return Array.from({ length: 7 }, () => {
    const day = date.toISOString().slice(0, 10);
    date.setUTCDate(date.getUTCDate() + 1);
    return day;
  });
}

export function slotStatus(
  row: { published_at: string | null } | undefined,
  day: string,
  today: string,
) {
  if (!row) return "Missing";
  if (!row.published_at) return "Draft";
  return day === today ? "Published" : "Scheduled";
}

export function completeClues(clues: string[]) {
  return (
    clues.length === 5 &&
    clues.every((clue) => clue.trim().length > 0) &&
    new Set(clues.map((clue) => clue.trim().toLowerCase())).size === 5
  );
}
