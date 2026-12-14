export const DIFFICULTY_RULES = {
  1: { label: "Easy", basePoints: 100, turnSeconds: 45 },
  2: { label: "Medium", basePoints: 200, turnSeconds: 35 },
  3: { label: "Hard", basePoints: 350, turnSeconds: 30 },
  4: { label: "Expert", basePoints: 550, turnSeconds: 25 },
} as const;

export function scoreQuestion(
  difficulty: number,
  streak = 0,
  usedClue = false,
  passed = false,
): number {
  if (passed) return 0;
  const rule = DIFFICULTY_RULES[difficulty as keyof typeof DIFFICULTY_RULES] ?? DIFFICULTY_RULES[2];
  const clueMultiplier = usedClue ? 0.6 : 1;
  return Math.round((rule.basePoints + Math.max(0, streak) * 15) * clueMultiplier);
}

