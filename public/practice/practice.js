import { newGame, boardState, challengeCode, readChallenge } from "./kit-pairs.js";

const $ = (id) => document.getElementById(id);
const invite = new URL(location.href).searchParams.get("challenge");
const challenge = readChallenge(invite);
const key = challenge ? "fanzeno:kit-pairs:challenge:v1" : "fanzeno:kit-pairs:v1";
const freshBoard = (players) =>
  challenge ? { players: 1, deck: [...challenge.deck], moves: [] } : newGame(players);
let game = freshBoard(1);
if (invite !== null && !challenge)
  $("challenge-status").textContent =
    "Invalid challenge link. You can still play a practice round.";
if (challenge) {
  $("challenge-status").textContent =
    `Friend challenge · Beat ${challenge.target} turns on this board.`;
  $("players").closest("label").hidden = true;
  $("restart").textContent = "Retry challenge";
  $("exit-challenge").hidden = false;
}
try {
  const saved = JSON.parse(localStorage.getItem(key));
  if (
    saved &&
    (!challenge ||
      (saved.invite === invite &&
        saved.players === 1 &&
        String(saved.deck) === String(challenge.deck)))
  ) {
    boardState(saved);
    game = saved;
  }
} catch {
  /* A damaged or unavailable local save can be replaced by a new board. */
}

function render() {
  const { matched, points, open, player, turns, complete } = boardState(game);
  const solo = game.players === 1;
  $("players").value = String(game.players);
  $("turn").textContent = complete
    ? "Board complete"
    : solo
      ? "Your board"
      : `Player ${player + 1}’s turn`;
  $("score").textContent = solo
    ? `${matched.size / 2}/6 pairs · ${turns} turns`
    : `P1 · ${points[0]}   /   P2 · ${points[1]}`;
  for (const [i, button] of [...$("board").children].entries()) {
    const face = matched.has(i) ? "matched" : open.includes(i) ? "up" : "down";
    button.dataset.face = face;
    button.firstElementChild.textContent = face === "down" ? "F." : String(game.deck[i]);
    button.setAttribute(
      "aria-label",
      `Card ${i + 1}, ${face === "down" ? "face down" : `shirt ${game.deck[i]}, ${face}`}`,
    );
    button.setAttribute("aria-disabled", String(face !== "down" || open.length === 2));
  }
  $("advance").hidden = open.length !== 2;
  $("share").hidden = !(complete && solo);
  if (complete && challenge) {
    const verdict =
      turns === challenge.target
        ? "You tied!"
        : turns < challenge.target
          ? "You beat the target!"
          : "Your friend took fewer turns.";
    $("feedback").textContent = `${verdict} You took ${turns} turns. Target: ${challenge.target}.`;
  } else if (complete) {
    $("feedback").textContent = solo
      ? `All six pairs in ${turns} turns.`
      : points[0] === points[1]
        ? "Three pairs each. A draw!"
        : `Player ${points[0] > points[1] ? 1 : 2} wins!`;
  } else {
    $("feedback").textContent =
      open.length === 2
        ? "Different shirts. Cover both cards to continue."
        : open.length === 1
          ? `Shirt ${game.deck[open[0]]}. Pick a second card.`
          : turns && typeof game.moves.at(-1) === "number"
            ? "A pair! Pick again."
            : "Pick two cards.";
  }
}
function save() {
  try {
    localStorage.setItem(key, JSON.stringify(challenge ? { ...game, invite } : game));
  } catch {
    $("save-status").textContent = "This browser can play, but it cannot save this round.";
  }
  render();
}
for (let i = 0; i < 12; i++) {
  const button = document.createElement("button");
  button.className = "card";
  button.append(document.createElement("span"));
  button.addEventListener("click", () => {
    if (button.getAttribute("aria-disabled") === "true") return;
    game.moves.push(i);
    save();
  });
  $("board").append(button);
}
$("advance").onclick = () => {
  game.moves.push("cover");
  save();
  $("board").querySelector('[aria-disabled="false"]')?.focus();
};
$("share").onclick = async () => {
  const url = new URL("./index.html", location.href);
  url.searchParams.set("challenge", challengeCode(game));
  const input = $("share-url");
  input.value = url.href;
  input.hidden = false;
  try {
    await navigator.clipboard.writeText(url.href);
    $("save-status").textContent = "Challenge link copied. Send it to a friend.";
  } catch {
    input.focus();
    input.select();
    $("save-status").textContent = "Copy the selected challenge link to send it to a friend.";
  }
};
function restart(players) {
  if (
    game.moves.length &&
    !boardState(game).complete &&
    !window.confirm("End this round and start a new board?")
  ) {
    render();
    return;
  }
  game = freshBoard(players);
  $("share-url").hidden = true;
  save();
}
$("restart").onclick = () => restart(game.players);
$("players").onchange = () => restart(Number($("players").value));
render();

async function prepareOffline() {
  try {
    const registration = await navigator.serviceWorker.register("./sw.js", { scope: "./" });
    if (!registration.active) {
      const worker = registration.installing ?? registration.waiting;
      if (!worker) throw new Error("Offline setup unavailable");
      await new Promise((resolve, reject) => {
        function check() {
          if (worker.state === "activated" || worker.state === "redundant") {
            worker.removeEventListener("statechange", check);
            if (worker.state === "activated") resolve();
            else reject(new Error("Offline setup failed"));
          }
        }
        worker.addEventListener("statechange", check);
        check();
      });
    }
    $("offline").textContent = "Ready offline. Bookmark this board to return without a connection.";
  } catch {
    $("offline").textContent =
      "You can play in this tab. Reopening offline is unavailable in this browser.";
  }
}
void prepareOffline();
