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

/**
 * Candidate ranked tactical duel transition engine. Seat "me"/"them" is stable
 * server seat 0/1, NOT the requesting viewer's perspective.
 * Not connected to public endpoints: the future persistence adapter must lock
 * the match, validate the authenticated actor, reserve a private verified
 * question and commit state + unique receipt + scoring atomically.
 */
export type DuelMode = "tic-tac-toe" | "connect-four";
export type DuelState = {
  id: string; mode: DuelMode; players: readonly [string,string];
  board: (Side|null)[]; activeSeat: 0|1; revision: number; turn: number;
  deadline: number; turnMs: number; result: {winner:0|1|null;reason:"line"|"board_full"|"timeout"|"turn_limit"}|null;
  pending: {reservationId:string;questionId:string;target:number;actorId:string}|null;
  receipt: {reservationId:string;questionId:string;actorId:string;correct:boolean}|null;
};
const duelId=(v:string)=>typeof v==="string"&&v.length>0&&v.length<=128;
const validTime=(v:number)=>Number.isSafeInteger(v)&&v>=0;
const seatSide=(seat:0|1):Side=>seat===0?"me":"them";
const otherSeat=(seat:0|1):0|1=>seat===0?1:0;

export function newTacticalDuel(id:string,mode:DuelMode,players:readonly [string,string],now:number,turnMs=30000):DuelState{
  if(!duelId(id)||!duelId(players[0])||!duelId(players[1])||players[0]===players[1]||
      (mode!=="tic-tac-toe"&&mode!=="connect-four")||!validTime(now)||!Number.isSafeInteger(turnMs)||turnMs<10000||turnMs>120000||!validTime(now+turnMs))throw Error("Invalid duel setup");
  return {id,mode,players:[players[0],players[1]],board:Array(mode==="tic-tac-toe"?9:COLS*ROWS).fill(null),activeSeat:0,revision:0,turn:1,deadline:now+turnMs,turnMs,result:null,pending:null,receipt:null};
}
function ensureDuelTurn(state:DuelState,actorId:string,revision:number,now:number){
  if(state.result||state.revision!==revision)throw Error("Duel revision changed");
  if(actorId!==state.players[state.activeSeat])throw Error("Not the active seat");
  if(!validTime(now)||now>=state.deadline)throw Error("Turn expired");
}
function duelPlacement(state:DuelState,target:number){
  if(!Number.isInteger(target))return null;
  const side=seatSide(state.activeSeat);
  if(state.mode==="connect-four")return dropToken(state.board,target,side)?.board??null;
  if(target<0||target>=9||state.board[target]!==null)return null;
  const board=[...state.board];board[target]=side;return board;
}
export function reserveDuelQuestion(state:DuelState,actorId:string,revision:number,now:number,target:number,reservationId:string,questionId:string):DuelState{
  ensureDuelTurn(state,actorId,revision,now);
  if(state.pending)throw Error("Question already reserved");
  if(!duelId(reservationId)||!duelId(questionId)||state.receipt?.reservationId===reservationId||!duelPlacement(state,target))throw Error("Invalid duel reservation");
  return {...state,revision:state.revision+1,pending:{reservationId,questionId,target,actorId}};
}
/** Only an authoritative verified-question settlement may provide correct here.
 * Never expose this function as a client-callable RPC accepting a correctness flag. */
export function settleDuelQuestion(state:DuelState,actorId:string,revision:number,now:number,proof:{reservationId:string;questionId:string;correct:boolean}):DuelState{
  if(state.receipt?.reservationId===proof.reservationId&&state.receipt.actorId===actorId&&state.receipt.questionId===proof.questionId&&state.receipt.correct===proof.correct)return state;
  ensureDuelTurn(state,actorId,revision,now);
  const pending=state.pending;
  if(!pending||pending.actorId!==actorId||pending.reservationId!==proof.reservationId||pending.questionId!==proof.questionId||typeof proof.correct!=="boolean")throw Error("Settlement does not match reservation");
  const placement=duelPlacement(state,pending.target);
  if(!placement)throw Error("Illegal reserved target");
  const board=proof.correct?placement:[...state.board];
  const winner=state.mode==="connect-four"?connectWinner(board):ticWinner(board);
  const result:DuelState["result"]=winner?{winner:winner==="me"?0:1,reason:"line"}:board.every(Boolean)?{winner:null,reason:"board_full"}:state.turn>=120?{winner:null,reason:"turn_limit"}:null;
  return {...state,board,result,revision:state.revision+1,turn:state.turn+1,activeSeat:otherSeat(state.activeSeat),deadline:now+state.turnMs,pending:null,receipt:{reservationId:proof.reservationId,questionId:proof.questionId,actorId,correct:proof.correct}};
}
export function expireDuelTurn(state:DuelState,revision:number,now:number):DuelState{
  if(state.result||state.revision!==revision||!validTime(now)||now<state.deadline)throw Error("No expired active turn");
  return {...state,revision:state.revision+1,result:{winner:otherSeat(state.activeSeat),reason:"timeout"},pending:null};
}
/** Public projection intentionally excludes reserved question identity and receipt. */
export function publicDuelState(state:DuelState){
  return {id:state.id,mode:state.mode,board:[...state.board],activeSeat:state.activeSeat,revision:state.revision,turn:state.turn,deadline:state.deadline,result:state.result?{...state.result}:null,awaitingAnswer:state.pending!==null};
}
