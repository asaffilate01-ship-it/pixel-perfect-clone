const numbers = [3, 7, 9, 10, 11, 23];

export function newGame(players = 1) {
  const deck = [...numbers, ...numbers];
  for (let end = deck.length - 1; end > 0; end--) {
    const pick = Math.floor(Math.random() * (end + 1));
    [deck[end], deck[pick]] = [deck[pick], deck[end]];
  }
  return { players, deck, moves: [] };
}

// Replaying the small move log also validates saved rounds after a reload.
export function boardState(game) {
  if (
    ![1, 2].includes(game?.players) ||
    !Array.isArray(game.deck) ||
    game.deck.length !== 12 ||
    !numbers.every((n) => game.deck.filter((card) => card === n).length === 2) ||
    !Array.isArray(game.moves)
  ) {
    throw new Error("Invalid board");
  }
  const matched = new Set();
  const points = [0, 0];
  let open = [],
    player = 0,
    turns = 0;
  for (const move of game.moves) {
    if (move === "cover" && open.length === 2) {
      open = [];
      player = (player + 1) % game.players;
      continue;
    }
    if (
      !Number.isInteger(move) ||
      move < 0 ||
      move >= 12 ||
      matched.has(move) ||
      open.includes(move) ||
      open.length === 2
    ) {
      throw new Error("Invalid card selection");
    }
    open.push(move);
    if (open.length === 2) {
      turns++;
      if (game.deck[open[0]] === game.deck[open[1]]) {
        open.forEach((index) => matched.add(index));
        points[player]++;
        open = [];
      }
    }
  }
  return { matched, points, open, player, turns, complete: matched.size === 12 };
}
