/** Recent completed daily/endless grids only. Never blends XP, room points or offline drills. */
export type TrainingGrid = {
  id: string;
  score: number;
  sport: { slug: string; name: string };
};
export const TRAINING_SAMPLE_SIZE = 30;
export const MIN_FOCUS_SAMPLE = 3;

export function summarizeTraining(rows: readonly TrainingGrid[]) {
  const seen = new Set<string>();
  const valid: TrainingGrid[] = [];
  for (const row of rows) {
    if (!row.id || seen.has(row.id) || !row.sport?.slug || !row.sport.name ||
        !Number.isInteger(row.score) || row.score < 0 || row.score > 9) continue;
    seen.add(row.id);
    valid.push(row);
    if (valid.length === TRAINING_SAMPLE_SIZE) break;
  }
  const bySport = new Map<string, { slug: string; name: string; played: number; correct: number; best: number }>();
  let correct = 0;
  let perfect = 0;
  for (const row of valid) {
    const bucket = bySport.get(row.sport.slug) ?? { ...row.sport, played: 0, correct: 0, best: 0 };
    bucket.played += 1;
    bucket.correct += row.score;
    bucket.best = Math.max(bucket.best, row.score);
    bySport.set(bucket.slug, bucket);
    correct += row.score;
    if (row.score === 9) perfect++;
  }
  const sports = [...bySport.values()].map(row => ({ ...row, accuracy: Math.round(row.correct / (row.played * 9) * 100) }))
    .sort((a,b) => b.played - a.played || a.slug.localeCompare(b.slug));
  const focus = sports.filter(sport => sport.played >= MIN_FOCUS_SAMPLE && sport.correct < sport.played * 9)
    .sort((a,b) => a.correct / a.played - b.correct / b.played || b.played - a.played || a.slug.localeCompare(b.slug))[0] ?? null;
  return {
    played: valid.length,
    accuracy: valid.length ? Math.round(correct / (valid.length * 9) * 100) : null,
    perfect,
    best: valid.length ? Math.max(...valid.map(row => row.score)) : null,
    sports,
    focus,
  };
}
