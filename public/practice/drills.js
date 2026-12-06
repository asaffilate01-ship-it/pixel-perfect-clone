// Keep v1 question generation stable so stored attempts replay the same questions.
export const sports = ["cricket", "basketball", "darts"];
export const levels = ["Warm-up", "Match play", "Score challenge"];

export function newRound() {
  return { seed: crypto.getRandomValues(new Uint32Array(1))[0], answers: [], reviewed: 0 };
}

export function validRound(round) {
  return (
    Number.isInteger(round?.seed) &&
    round.seed >= 0 &&
    round.seed <= 0xffffffff &&
    Array.isArray(round.answers) &&
    round.answers.length <= levels.length &&
    round.answers.every((n) => Number.isInteger(n) && n >= 0 && n <= 999) &&
    Number.isInteger(round.reviewed) &&
    round.reviewed >= 0 &&
    round.reviewed <= round.answers.length &&
    round.answers.length - round.reviewed <= 1
  );
}

export function drill(sport, seed, level) {
  let state = (seed + level) >>> 0;
  function draw(max) {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return Math.floor((state / 2 ** 32) * max) + 1;
  }
  const item = (prompt, answer, working) => ({ prompt, answer, working });
  const a = draw(4),
    b = draw(3),
    c = draw(5);
  if (sport === "cricket") {
    if (level === 0)
      return item(
        `The batter hits ${a} boundary fours. How many runs do those shots add?`,
        a * 4,
        `${a} × 4 = ${a * 4} runs.`,
      );
    if (level === 1)
      return item(
        `The innings opens with ${a} fours and ${b} sixes. What is the total?`,
        a * 4 + b * 6,
        `${a} × 4 + ${b} × 6 = ${a * 4 + b * 6} runs.`,
      );
    const target = 100 + c,
      score = 50 + a * 4;
    return item(
      `The target is ${target}. Starting on ${score}, the team hits ${b} sixes. How many runs are still needed to win?`,
      target - score - b * 6,
      `${target} − (${score} + ${b} × 6) = ${target - score - b * 6} runs.`,
    );
  }
  if (sport === "basketball") {
    if (level === 0)
      return item(
        `A guard makes ${a} three-point shots. How many points do they score?`,
        a * 3,
        `${a} × 3 = ${a * 3} points.`,
      );
    if (level === 1)
      return item(
        `A forward makes ${a} two-point shots and ${b} free throws. How many points do they add?`,
        a * 2 + b,
        `${a} × 2 + ${b} = ${a * 2 + b} points.`,
      );
    const score = 70 + c,
      opponent = score + 12;
    return item(
      `The score is ${score}–${opponent}. Your team then makes ${b} threes and one free throw. How many more points would tie the game?`,
      11 - b * 3,
      `${opponent} − (${score} + ${b} × 3 + 1) = ${11 - b * 3} points.`,
    );
  }
  if (sport === "darts") {
    const segment = 15 + c;
    if (level === 0)
      return item(
        `Your dart lands in double ${segment}. What does it score?`,
        segment * 2,
        `2 × ${segment} = ${segment * 2} points.`,
      );
    if (level === 1)
      return item(
        `You throw treble ${segment}, single ${a} and double ${b}. What is the visit worth?`,
        segment * 3 + a + b * 2,
        `3 × ${segment} + ${a} + 2 × ${b} = ${segment * 3 + a + b * 2} points.`,
      );
    const start = 60 + segment * 2;
    return item(
      `You have ${start} left and hit treble 20. Which numbered double finishes the leg?`,
      segment,
      `${start} − 60 = ${segment * 2}. Double ${segment} finishes on zero.`,
    );
  }
  throw new Error("Unknown practice pack");
}

// Keep first attempts intact when a player revisits a completed pack.
export function packReview(sport, round) {
  if (!validRound(round) || round.reviewed !== levels.length) return [];
  return levels.map((label, index) => {
    const correct = round.answers[index] === drill(sport, round.seed, index).answer;
    const recovered = Array.isArray(round.recovered) && round.recovered.includes(index);
    return { label, index, status: correct ? "Correct first time" : recovered ? "Correct on retry" : "To practise" };
  });
}

// Each bit records a correct first attempt at one of the three drill levels.
export const historyLimit = 10;

export function recentPacks(sport, round) {
  const previous = Array.isArray(round.history)
    ? round.history.filter(mask => Number.isInteger(mask) && mask >= 0 && mask < 2 ** levels.length)
    : [];
  if (round.reviewed !== levels.length) return previous.slice(0, historyLimit);
  const mask = round.answers.reduce((bits, answer, index) =>
    answer === drill(sport, round.seed, index).answer ? bits | (1 << index) : bits, 0);
  return [mask, ...previous].slice(0, historyLimit);
}

export function nextPack(sport, completed) {
  return { ...newRound(), history: recentPacks(sport, completed) };
}
