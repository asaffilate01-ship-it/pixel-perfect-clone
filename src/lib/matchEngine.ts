export type Side = "me" | "them";
export type EndReason = "line" | "board_full" | "passes" | "timeout" | "resigned" | "agreed_draw";
export type MatchResult = { outcome: "win" | "loss" | "draw"; reason: EndReason };

export const COLS = 7;
export const ROWS = 6;

/** Finds a four-in-a-row owner on a gravity board, or null. */
export function connectWinner(board: (Side | null)[], cols = COLS, rows = ROWS): Side | null {
  const at = (r: number, c: number) => board[r * cols + c];
  const dirs: [number, number][] = [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1],
  ];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const v = at(r, c);
      if (!v) continue;
      for (const [dr, dc] of dirs) {
        let ok = true;
        for (let k = 1; k < 4; k++) {
          const rr = r + dr * k;
          const cc = c + dc * k;
          if (rr < 0 || rr >= rows || cc < 0 || cc >= cols || at(rr, cc) !== v) {
            ok = false;
            break;
          }
        }
        if (ok) return v;
      }
    }
  }
  return null;
}

/** Drops a token into a column; returns the new board and landing index, or null when full. */
export function dropToken(
  board: (Side | null)[],
  column: number,
  side: Side,
  cols = COLS,
  rows = ROWS,
): { board: (Side | null)[]; index: number } | null {
  if (!Number.isInteger(column) || !Number.isInteger(cols) || !Number.isInteger(rows) ||
      cols < 4 || rows < 4 || column < 0 || column >= cols || board.length !== cols * rows) {
    return null;
  }
  const next = [...board];
  for (let row = rows - 1; row >= 0; row--) {
    const i = row * cols + column;
    if (!next[i]) {
      next[i] = side;
      return { board: next, index: i };
    }
  }
  return null;
}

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

export function ticWinner(owners: (Side | null)[]): Side | null {
  const line = LINES.find((l) => l.every((i) => owners[i] && owners[i] === owners[l[0]!]));
  return line ? owners[line[0]!]! : null;
}

export const reasonText: Record<EndReason, string> = {
  line: "Winning line completed",
  board_full: "The board is full",
  passes: "Both players passed consecutively",
  timeout: "Turn timer expired",
  resigned: "A player resigned",
  agreed_draw: "Draw agreed by both players",
};

export type CpuLevel = "rookie" | "club" | "expert";
export const CPU_LEVELS = [
  { key: "rookie", label: "Rookie", description: "Random legal moves" },
  { key: "club", label: "Club", description: "Wins and blocks immediate threats" },
  { key: "expert", label: "Expert", description: "Avoids immediate traps and looks for forks" },
] as const;

/** Local practice strategy only. Never used to generate a ranked result. */
export function chooseConnectFourMove(board: (Side | null)[], level: CpuLevel, random = Math.random): number | null {
  if (board.length !== COLS * ROWS || board.some(v => v !== null && v !== "me" && v !== "them") || connectWinner(board)) return null;
  // Reject floating tokens: the CPU must not optimise an impossible position.
  for (let c = 0; c < COLS; c++) {
    let emptyBelow = false;
    for (let r = ROWS - 1; r >= 0; r--) {
      const v = board[r * COLS + c];
      if (v === null) emptyBelow = true;
      else if (emptyBelow) return null;
    }
  }
  const legal = (position: (Side | null)[], side: Side) =>
    Array.from({ length: COLS }, (_, c) => c).flatMap(c => {
      const move = dropToken(position, c, side);
      return move ? [{ c, board: move.board }] : [];
    });
  const options = legal(board, "them");
  if (!options.length) return null;
  const pick = (moves: typeof options) => {
    const roll = random();
    const index = Number.isFinite(roll) ? Math.max(0, Math.min(moves.length - 1, Math.floor(roll * moves.length))) : 0;
    return moves[index]!.c;
  };
  if (level === "rookie") return pick(options);
  const wins = options.filter(move => connectWinner(move.board) === "them");
  if (wins.length) return pick(wins);
  const threats = new Set(legal(board, "me").filter(move => connectWinner(move.board) === "me").map(move => move.c));
  const blocks = options.filter(move => threats.has(move.c));
  if (level === "club") return pick(blocks.length ? blocks : options);
  const score = (move: typeof options[number]) => {
    const replies = legal(move.board, "me");
    const immediateLosses = replies.filter(reply => connectWinner(reply.board) === "me").length;
    // Reward forcing forks after every non-losing opponent reply, not a hypothetical
    // second consecutive CPU turn. Centre preference is only a tie-break.
    let guaranteedWins = replies.length ? Infinity : 0;
    for (const reply of replies) {
      if (connectWinner(reply.board) === "me") { guaranteedWins = 0; break; }
      const nextWins = legal(reply.board, "them").filter(next => connectWinner(next.board) === "them").length;
      guaranteedWins = Math.min(guaranteedWins, nextWins);
    }
    return -10000 * immediateLosses + 100 * guaranteedWins + 3 - Math.abs(move.c - 3);
  };
  const scored = options.map(move => ({ move, score: score(move) }));
  const best = Math.max(...scored.map(entry => entry.score));
  return pick(scored.filter(entry => entry.score === best).map(entry => entry.move));
}
