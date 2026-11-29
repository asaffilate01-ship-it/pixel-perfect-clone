import type { CellState } from "./fanzeno";

export function rejectedGuesses(board: CellState[], failed: Record<number, string[]>) {
  return board.flatMap((square, cell) => {
    const attempts = new Set(failed[cell] ?? []);
    if (square.status === "wrong" && square.guess) attempts.add(square.guess);
    return [...attempts].filter((guess) => guess.trim()).map((guess) => ({ cell, guess }));
  });
}

// Retries, refreshes and concurrent tabs must resolve to the same report.
export async function gridReportId(user: string, grid: string, cell: number, guess: string) {
  const input = JSON.stringify([user, grid, cell, guess.normalize("NFKC").trim().toLowerCase()]);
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
