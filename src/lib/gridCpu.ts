export type Owner = "p1" | "p2";
const LINES = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];
/** Grid Battle win check: three claimed squares in a row, column or diagonal. */
export function hasLine(owners: (Owner | undefined)[], who: Owner): boolean {
  return LINES.some((line) => line.every((i) => owners[i] === who));
}
/** Simple tactical pick: win if possible, otherwise block, otherwise centre/random. */
export function pickCpuAnswer(
  owners: (Owner | undefined)[],
  answers: Record<number, string[]>,
  tactical: boolean,
): { cell: number; athlete: string } | null {
  if(owners.length!==9||owners.some(owner=>owner!==undefined&&owner!=="p1"&&owner!=="p2"))return null;
  const candidates = owners.flatMap((owner, cell) => {
    const pool=answers[cell];
    const athlete=Array.isArray(pool)?pool.find(name=>typeof name==="string"&&name.trim().length>0&&name.length<=120):undefined;
    return !owner && athlete ? [{ cell, athlete }] : [];
  });
  if (!candidates.length) return null;
  if (tactical) {
    for (const side of ["p2", "p1"] as const) {
      for (const line of LINES) {
        if (line.filter((cell) => owners[cell] === side).length !== 2) continue;
        const choice = candidates.find((candidate) => line.includes(candidate.cell));
        if (choice) return choice;
      }
    }
    const centre = candidates.find((candidate) => candidate.cell === 4);
    if (centre) return centre;
  }
  return candidates[Math.floor(Math.random() * candidates.length)]!;
}
