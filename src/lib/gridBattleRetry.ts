/** Local battle rejection history. Server answer verification remains authoritative. */
type RejectedAnswers = Record<number, string[]>;
export const battleAnswerKey = (value: string) => value.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
export function hasRejectedAnswer(history: RejectedAnswers, cell: number, attempt: string): boolean {
  const key = battleAnswerKey(attempt);
  return !!key && (history[cell] ?? []).some(answer => battleAnswerKey(answer) === key);
}
export function rememberRejectedAnswer(history: RejectedAnswers, cell: number, attempt: string): RejectedAnswers {
  const value = attempt.trim();
  if (!Number.isInteger(cell) || cell < 0 || cell > 8 || !battleAnswerKey(value) || hasRejectedAnswer(history, cell, value)) return history;
  return { ...history, [cell]: [...(history[cell] ?? []), value] };
}
