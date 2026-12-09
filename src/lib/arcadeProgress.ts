/** Server-recorded arcade progression, never a client-side scoring or award writer. */
export type ArcadeProgressRow = {
  xp: number;
  rank_points: number;
  answered: number;
  correct_answers: number;
  best_answer_streak: number;
  best_daily_streak: number;
  last_correct_date: string | null;
};

const XP_MILESTONES = [100, 500, 1000, 2500, 5000, 10000, 25000, 50000] as const;
const safeCount = (value: number) => Number.isSafeInteger(value) && value >= 0 ? value : null;

export function arcadeProgressSummary(row: ArcadeProgressRow) {
  const xp = safeCount(row.xp);
  const points = safeCount(row.rank_points);
  const answered = safeCount(row.answered);
  const correct = safeCount(row.correct_answers);
  const bestAnswer = safeCount(row.best_answer_streak);
  const bestDays = safeCount(row.best_daily_streak);
  if (xp === null || points === null || answered === null || correct === null || bestAnswer === null || bestDays === null || correct > answered || bestAnswer > correct || bestDays > correct) {
    throw new Error("Arcade progression record is inconsistent");
  }
  const next = XP_MILESTONES.find(target => target > xp) ?? null;
  const previous = [...XP_MILESTONES].reverse().find(target => target <= xp) ?? 0;
  const milestones = [
    { id: "first-correct", label: "First correct answer", current: correct, target: 1 },
    { id: "ten-correct", label: "Ten correct answers", current: correct, target: 10 },
    { id: "fifty-correct", label: "Fifty correct answers", current: correct, target: 50 },
    { id: "five-streak", label: "Five-answer streak", current: bestAnswer, target: 5 },
    { id: "three-days", label: "Three-day answer streak", current: bestDays, target: 3 },
    { id: "thousand-xp", label: "1,000 arcade XP", current: xp, target: 1000 },
  ].map(m => ({ ...m, earned: m.current >= m.target, percent: Math.min(100, Math.round(m.current / m.target * 100)) }));
  return {
    xp, points, answered, correct, bestAnswer, bestDays,
    accuracy: answered ? Math.round(correct / answered * 100) : null,
    next, previous, remaining: next === null ? 0 : next-xp,
    percent: next === null ? 100 : Math.round((xp-previous)/(next-previous)*100),
    milestones,
    // Historical record, not a claim that today's streak is still active.
    lastCorrectDate: typeof row.last_correct_date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(row.last_correct_date) ? row.last_correct_date : null,
  };
}

/** Display-only personal mission based on a recorded date. UTC display boundary;
 * it grants no rewards and does not write to the database. */
export function dailyAnswerMission(lastCorrectDate:string|null,correct:number,now:number):"complete"|"open"|"unknown"{
  if(!Number.isFinite(now)||Math.abs(now)>8.64e15||!Number.isSafeInteger(correct)||correct<0)return "unknown";
  if(lastCorrectDate===null)return correct===0?"open":"unknown";
  if(!/^\d{4}-\d{2}-\d{2}$/.test(lastCorrectDate)||!Number.isFinite(Date.parse(lastCorrectDate))||
    new Date(lastCorrectDate).toISOString().slice(0,10)!==lastCorrectDate||correct===0)return "unknown";
  const today=new Date(now).toISOString().slice(0,10);
  return lastCorrectDate>today?"unknown":lastCorrectDate===today?"complete":"open";
}
