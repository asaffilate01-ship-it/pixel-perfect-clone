export type InboxFilter = "all" | "unread" | "turn" | "room" | "result" | "reviews";

export function inboxSearch(raw: Record<string, unknown>): { filter?: InboxFilter } {
  const { filter } = raw;
  if (
    filter === "unread" ||
    filter === "turn" ||
    filter === "room" ||
    filter === "result" ||
    filter === "reviews"
  )
    return { filter };
  return {};
}

type ColumnError = { code: string; message: string };

export async function supportsMatchResults(
  row: object | null,
  probe: () => PromiseLike<{ error: ColumnError | null }>,
) {
  if (row) return Object.hasOwn(row, "match_results");
  const { error } = await probe();
  if (!error) return true;
  if (["42703", "PGRST204"].includes(error.code) && /\bmatch_results\b/.test(error.message)) {
    return false;
  }
  throw error;
}
