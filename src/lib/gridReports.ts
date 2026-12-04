import type { CellState } from "./fanzeno";

export const reviewNoteLimit = 500;

export function gridReportReason(row: string, column: string, note: string) {
  const criteria = `Player requested review: ${row} × ${column}`;
  const trimmed = note.trim().slice(0, reviewNoteLimit);
  return trimmed ? `${criteria}\n\nPlayer note: ${trimmed}` : criteria;
}

export function reportSquare(value: unknown): number | undefined {
  if (typeof value !== "number" && !(typeof value === "string" && /^[1-9]$/.test(value))) return;
  const square = Number(value);
  return Number.isInteger(square) && square >= 1 && square <= 9 ? square : undefined;
}

export function reportGuessKey(guess: string) {
  return guess.normalize("NFKC").trim().toLowerCase();
}

export function rejectedGuesses(board: CellState[], failed: Record<number, string[]>) {
  return board.flatMap((square, cell) => {
    const guesses = [...(failed[cell] ?? [])];
    if (square.status === "wrong" && square.guess) guesses.push(square.guess);
    const unique = new Map<string, string>();
    for (const guess of guesses) {
      const key = reportGuessKey(guess);
      if (key && !unique.has(key)) unique.set(key, guess);
    }
    return Array.from(unique.values(), guess => ({ cell, guess }));
  });
}

// Retries, refreshes and concurrent tabs must resolve to the same report.
export async function gridReportId(user: string, grid: string, cell: number, guess: string) {
  const input = JSON.stringify([user, grid, cell, reportGuessKey(guess)]);
  const bytes = new Uint8Array(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input)),
  ).slice(0, 16);
  bytes[6] = (bytes[6]! & 15) | 128;
  bytes[8] = (bytes[8]! & 63) | 128;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join("-");
}
