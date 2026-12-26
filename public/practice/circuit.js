import { competitions } from "./honours.js";
import {
  levels,
  multipliers,
  games,
  draw,
  freshDraw,
  grade,
  match,
  label,
  visit,
  route,
  decode,
  value,
} from "./circuit-engine.js";
import { board } from "./board.js";
import { prepareOffline } from "./offline.js";

const $ = (id) => document.getElementById(id),
  app = $("app");
const button = (id, text, cls = "") =>
  '<button id="' + id + '" class="' + cls + '">' + text + "</button>";
const display = (html) => {
  app.innerHTML = html;
  app.focus({ preventScroll: true });
  window.scrollTo(0, 0);
};
const card = (title, html) => {
  $("title").textContent = title;
  $("body").innerHTML = html;
  $("modal").showModal();
};
const intro = [
  "Pick the champion for each year. Up to five rounds. Aim for a perfect run.",
  "Name a winner in each of three competitions. The fewest titles in the period earns 100. Each extra title costs 20, down to 20.",
  "Play Quiz Darts to earn throws with sports answers, or practise five double-out checkouts.",
];
const instructions = [
  ["Two choices", "Three choices", "Four choices", "Type the winner"],
  [
    "All winners shown",
    "First letters shown",
    "One initial for a top answer",
    "No clues",
  ],
  ["Direct doubles", "Two-dart routes", "High finishes", "130–170 finishes"],
];
const art = ["final", "rare", "oche"];
const key = "fz:circuit:stats:v1";
let stats = { xp: 0, played: 0, best: [0, 0, 0], perfect: 0 };
function warn() {
  $("storage").textContent = "Storage unavailable · Session only";
}
try {
  const s = JSON.parse(localStorage.getItem(key));
  if (
    s &&
    Array.isArray(s.best) &&
    s.best.length === 3 &&
    [s.xp, s.played, s.perfect, ...s.best].every(
      (n) => Number.isSafeInteger(n) && n >= 0,
    )
  )
    stats = s;
} catch {
  warn();
}
function badge() {
  const rank = Math.floor(stats.xp / 500) + 1;
  document.body.classList.toggle("gold", stats.xp >= 500);
  $("stats").textContent = "Lv " + rank + " · " + stats.xp + " XP";
}
badge();
$("stats").onclick = () =>
  card(
    "Your trophy room",
    "<p>" +
      stats.played +
      " matches · " +
      stats.perfect +
      ' perfect scores</p><progress max="500" value="' +
      (stats.xp % 500) +
      '"></progress><p>' +
      (500 - (stats.xp % 500)) +
      " XP to level " +
      (Math.floor(stats.xp / 500) + 2) +
      "</p>" +
      games
        .map(
          (g, i) =>
            '<div class="line">' +
            g +
            "<b>" +
            stats.best[i] +
            " / " +
            (i === 1 ? 300 : 500) +
            "</b></div>",
        )
        .join("") +
      "<p>" +
      (stats.played ? "✓" : "○") +
      " First finish<br>" +
      (stats.perfect ? "✓" : "○") +
      " Perfect match<br>" +
      (stats.best.every((n) => n > 0) ? "✓" : "○") +
      " All-rounder<br>" +
      (stats.xp >= 500 ? "✓ Gold trim unlocked" : "○ Gold trim at 500 XP") +
      "</p><p>Shared in this browser. A match earns the best player’s points divided by ten, times the difficulty multiplier. No ranked points.</p>",
  );
const params = new URLSearchParams(location.search);
let config = decode(location.hash) ?? {
  game: Math.max(0, art.indexOf(params.get("game"))),
  players: params.get("local") === "1" ? 2 : 1,
  level: 1,
  category: -1,
};
let deck, index, scores, review, phase, throws, selected, ring;
const options = (list, active, field) =>
  '<div class="choices">' +
  list
    .map(
      (n, i) =>
        '<button data-field="' +
        field +
        '" data-index="' +
        i +
        '" aria-pressed="' +
        (active === i) +
        '">' +
        n +
        "</button>",
    )
    .join("") +
  "</div>";
function menu() {
  phase = "setup";
  const { game, level, category, players, goal } = config;
  const challenge = goal !== undefined;
  const groups = [...new Set(competitions.map((c) => c.sport))];
  const picker =
    '<label>Competition<select id="category"><option value="-1">All sports · Mixed draw</option>' +
    groups
      .map(
        (s) =>
          '<optgroup label="' +
          s +
          '">' +
          competitions
            .filter((c) => c.sport === s)
            .map(
              (c) =>
                '<option value="' +
                c.id +
                '" ' +
                (c.id === category ? "selected" : "") +
                ">" +
                c.title +
                " · " +
                c.period +
                "</option>",
            )
            .join("") +
          "</optgroup>",
      )
      .join("") +
    "</select></label>";
  display(
    '<section class="hero ' +
      art[game] +
      '"><div><small>' +
      (challenge ? "Friend challenge" : "Match circuit · Free") +
      "</small><h1>" +
      games[game] +
      "</h1><p>" +
      intro[game] +
      '</p></div><img alt="" src="./' +
      art[game] +
      '.svg"></section>' +
      (challenge
        ? '<section class="panel"><h2>Beat ' +
          goal +
          " points</h2><p>Same draw · " +
          levels[level] +
          " · " +
          (category < 0
            ? game === 2
              ? "Checkout targets"
              : "Mixed competitions"
            : competitions[category].title) +
          "</p><p>Asynchronous challenge. Your friend’s score is self-reported.</p>" +
          button("start", "Take challenge →", "primary") +
          button("leave", "Choose another game") +
          "</section>"
        : options(games, game, "game") +
          '<section class="panel"><div class="setup"><div><h2>Who’s playing?</h2>' +
          options(["Solo", "Pass & play"], players - 1, "players") +
          "<p>" +
          (players === 2
            ? "Two players alternate on this screen."
            : "Share your draw after the match.") +
          (game === 2
            ? "</p></div><div><h2>Drill difficulty · ×"
            : "</p></div><div><h2>Difficulty · ×") +
          multipliers[level] +
          " XP</h2>" +
          options(levels, level, "level") +
          "<p>" +
          (game === 2 ? "Checkout practice · " : "") +
          instructions[game][level] +
          "</p></div></div>" +
          (game === 0 ? picker : "") +
          (game === 2 && params.get("drill") !== "1"
            ? '<a class="primary quiz-link" id="start" href="./studio.html?mode=darts' +
              (players === 2 ? "&local=1" : "") +
              "&level=" +
              level +
              '">Play Quiz Darts →</a>' +
              button("drill", "Practise checkouts only")
            : button(
                "start",
                players === 2 ? "Start two-player match →" : "Play solo →",
                "primary",
              )) +
          '<a class="live-link" href="/arcade/rooms?circuit=' +
          art[game] +
          '" data-online-href="/arcade/rooms?circuit=' +
          art[game] +
          '">Live duel · ' +
          (game === 2 ? "Quiz & checkout" : "Play on separate devices") +
          " →</a></section>") +
      (location.hash && !challenge
        ? '<p role="alert">Invalid or expired challenge. Start a fresh match.</p>'
        : ""),
  );
}
function start() {
  if (config.goal === undefined) {
    const k = "fz-circuit-seen-v1";
    let recent = [];
    try {
      const list = JSON.parse(localStorage.getItem(k) || "[]");
      if (Array.isArray(list)) recent = list.slice(-600);
    } catch {}
    const fresh = freshDraw(
      config,
      recent,
      () => crypto.getRandomValues(new Uint32Array(1))[0],
    );
    config.seed = fresh.seed;
    deck = fresh.deck;
    try {
      localStorage.setItem(
        k,
        JSON.stringify([
          ...recent.filter((id) => !fresh.keys.includes(id)),
          ...fresh.keys,
        ]),
      );
    } catch {}
  } else deck = draw(config);
  scores = Array(config.players).fill(0);
  review = [];
  index = 0;
  turn();
}
const player = () => index % config.players;
const banner = () =>
  '<div class="line">' +
  button("exit", "‹ Exit") +
  "<small>" +
  levels[config.level] +
  " · " +
  (Math.floor(index / config.players) + 1) +
  " / " +
  deck.length / config.players +
  "</small><b>" +
  scores
    .map((s, i) => (config.players === 2 ? "P" + (i + 1) + " " : "") + s)
    .join(" : ") +
  "</b></div>";
function turn() {
  throws = [];
  selected = null;
  ring = 1;
  phase = "turn";
  const q = deck[index],
    { game, level } = config;
  const top =
    banner() +
    '<progress value="' +
    (index + 1) +
    '" max="' +
    deck.length +
    '"></progress><small>' +
    games[game] +
    (config.players === 2 ? " · Player " + (player() + 1) : "") +
    "</small>";
  if (game === 2) {
    display(
      top +
        '<div class="pitch"><div id="face"></div><section class="panel"><h2 id="left"></h2><p>Finish on a double or inner bull.</p><p id="marks"></p><div id="rings"></div><div class="pad">' +
        Array.from({ length: 20 }, (_, i) =>
          button("bed" + (i + 1), i + 1),
        ).join("") +
        '</div><div class="choices">' +
        button("outer", "Outer 25") +
        button("bull", "Bull 50") +
        '</div><p role="status" id="aim"></p>' +
        button("throw", "Throw dart", "primary") +
        "</section></div>",
    );
    paint();
    return;
  }
  const { c } = q;
  let body = "";
  if (game === 0 && level < 3)
    body =
      '<div class="answers">' +
      q.options.map((n, i) => button("pick" + i, n)).join("") +
      "</div>";
  else if (game === 1 && level === 0)
    body =
      '<div class="answers">' +
      Object.keys(c.wins)
        .sort()
        .map((n, i) => button("pick" + i, n))
        .join("") +
      "</div>";
  else {
    let hint = "";
    if (game === 1 && level === 1)
      hint =
        "First letters · " +
        Object.keys(c.wins)
          .map((n) => n[0])
          .sort()
          .join(" · ");
    if (game === 1 && level === 2)
      hint =
        "One top answer starts with " +
        Object.keys(c.wins).sort(
          (a, b) => c.wins[a].length - c.wins[b].length,
        )[0][0];
    body =
      "<p>" +
      hint +
      '</p><form id="entry"><label>Your answer<input required maxlength="80" autocomplete="off" id="guess" placeholder="Team or champion"></label><p id="error" role="alert"></p><button class="primary">Lock answer</button></form>';
  }
  display(
    top +
      '<section class="panel quiz"><small>' +
      c.sport +
      " · " +
      c.title +
      "</small><h1>" +
      (game === 0
        ? "Who won " +
          (c.edition ? "the " + q.year + " edition?" : "in " + q.year + "?")
        : "Name a champion · " + c.period) +
      "</h1><p>" +
      (game === 1 ? "Fewest titles scores highest. " : "") +
      (c.edition
        ? "Tournament edition years." +
          (c.wins.Germany?.some((y) => y < 1990)
            ? " Germany includes West Germany."
            : "")
        : "Years refer to the final or season end.") +
      "</p>" +
      body +
      button("pass", "Pass") +
      "</section>",
  );
}
function paint() {
  const state = visit(deck[index].target, throws);
  $("face").innerHTML = board(throws);
  $("marks").textContent =
    throws.map(label).join(" · ") || "Tap the board or select a number";
  $("left").textContent =
    state.left + " left · Dart " + (throws.length + 1) + "/3";
  $("rings").innerHTML = options(
    ["Single", "Double", "Treble"],
    ring - 1,
    "ring",
  );
  $("aim").textContent = selected
    ? label(selected) + " · " + value(selected) + " points"
    : "Choose a target";
  $("throw").disabled = !selected;
}
function submit(answer) {
  if (phase !== "turn") return;
  const q = deck[index],
    { game, players } = config;
  const points = grade(q, game, answer);
  scores[player()] += points;
  let detail = "",
    source = "";
  if (game === 2) {
    const state = visit(q.target, answer);
    detail =
      state.status +
      " · " +
      answer.map(label).join(" → ") +
      "<br>" +
      q.target +
      " in " +
      route(q.target).map(label).join(" → ");
  } else {
    const c = q.c;
    const winner = game === 0 ? q.name : match(c, answer);
    detail =
      c.sport +
      " · " +
      c.title +
      " · " +
      (q.year ?? c.period) +
      "<br>" +
      (winner
        ? winner + " · " + c.wins[winner].join(", ")
        : "No matching champion");
    if (game === 0) {
      const chosen = match(c, answer);
      detail +=
        "<br>Your pick · " +
        (chosen ?? (answer ? "No matching champion" : "Passed"));
    }
    if (game === 1) {
      const min = Math.min(...Object.values(c.wins).map((a) => a.length));
      detail +=
        "<br>Top answers · " +
        Object.keys(c.wins)
          .filter((n) => c.wins[n].length === min)
          .join(", ");
    }
    if (c.source && navigator.onLine)
      source =
        '<a target="_blank" rel="noopener noreferrer" href="' +
        c.source +
        '">Check history</a>';
  }
  review.push({
    detail,
    source,
    points,
    player: player(),
    marks: game === 2 ? answer : null,
  });
  phase = "review";
  const hide = players === 2 && player() === 0;
  display(
    '<section class="panel"><small>' +
      games[game] +
      "</small><h1>" +
      (hide
        ? "Pass to player 2"
        : points
          ? "+" + points + " points"
          : "No points") +
      "</h1>" +
      (hide
        ? "<p>Both results appear after the next turn.</p>"
        : review
            .slice(-players)
            .map(
              (item) =>
                "<article>" +
                (players === 2
                  ? "Player " + (item.player + 1) + " · " + item.points + " pts"
                  : "") +
                (item.marks
                  ? '<div class="finish-board">' + board(item.marks) + "</div>"
                  : "") +
                "<p>" +
                item.detail +
                "</p>" +
                item.source +
                "</article>",
            )
            .join("")) +
      button(
        "next",
        index === deck.length - 1
          ? "See results"
          : hide
            ? "Player 2 ready →"
            : players === 2
              ? "Pass to player 1 →"
              : "Next round →",
        "primary",
      ) +
      "</section>",
  );
}
function finish() {
  phase = "done";
  const { game, level, players, goal } = config;
  const best = Math.max(...scores),
    earned = Math.floor(best / 10) * multipliers[level];
  stats.played++;
  stats.xp += earned;
  stats.best[game] = Math.max(stats.best[game], best);
  if (best === (deck.length / players) * 100) stats.perfect++;
  try {
    localStorage.setItem(key, JSON.stringify(stats));
  } catch {
    warn();
  }
  badge();
  const opponent = goal ?? scores[1];
  let title =
    opponent === undefined
      ? "Full time"
      : scores[0] === opponent
        ? "Draw"
        : players === 2
          ? "Player " + (scores[0] > opponent ? 1 : 2) + " wins"
          : scores[0] > goal
            ? "Challenge won"
            : "Target missed";
  display(
    '<section class="panel"><small>' +
      games[game] +
      " · " +
      levels[level] +
      "</small><h1>" +
      title +
      "</h1><h2>" +
      scores.join(" – ") +
      (goal !== undefined ? " vs " + goal : "") +
      " pts · +" +
      earned +
      " XP</h2><p>Best on this browser · " +
      stats.best[game] +
      " pts</p>" +
      button("replay", "Play again", "primary") +
      (players === 1 ? button("share", "Challenge a friend") : "") +
      button("leave", "All games") +
      '<p id="notice" role="status"></p><details><summary>Review answers</summary>' +
      review
        .map(
          (r) =>
            "<article>P" +
            (r.player + 1) +
            " · " +
            r.points +
            " pts<p>" +
            r.detail +
            "</p>" +
            r.source +
            "</article>",
        )
        .join("") +
      "</details></section>",
  );
}
function leave() {
  config = { ...config, goal: undefined, seed: undefined };
  history.replaceState(
    null,
    "",
    location.pathname + "?game=" + art[config.game],
  );
  menu();
}
app.onsubmit = (e) => {
  e.preventDefault();
  if (phase !== "turn") return;
  const answer = $("guess").value.trim();
  if (
    ((answer.toLowerCase() === "williams" && deck[index].c.id === 10) ||
      (answer.toLowerCase() === "rams" && deck[index].c.id === 11)) &&
    !match(deck[index].c, answer)
  ) {
    $("error").textContent =
      "More than one champion shares that name. Enter the full name.";
    return;
  }
  if (!answer) {
    $("error").textContent = "Enter a name or pass.";
    return;
  }
  submit(answer);
};
app.onchange = (e) => {
  if (e.target.id === "category") config.category = Number(e.target.value);
};
app.onclick = async (e) => {
  const hit = e.target.closest("[data-hit]");
  if (hit && phase === "turn" && config.game === 2) {
    selected = Number(hit.dataset.hit);
    paint();
    return;
  }
  const b = e.target.closest("button");
  if (!b) return;
  const {
    id,
    dataset: { field, index: i },
  } = b;
  if (id === "drill") return start();
  if (field === "ring") {
    ring = Number(i) + 1;
    selected = selected >= 100 ? ring * 100 + (selected % 100) : null;
    paint();
    $("rings")
      .querySelector("[aria-pressed=true]")
      .focus({ preventScroll: true });
    return;
  }
  if (field && phase === "setup") {
    config[field] = Number(i) + (field === "players" ? 1 : 0);
    if (field === "game") config.category = -1;
    menu();
    app
      .querySelector('[data-field="' + field + '"][aria-pressed=true]')
      .focus({ preventScroll: true });
    return;
  }
  if (id === "exit") {
    if (confirm("Leave this match? Unfinished points will be lost.")) leave();
    return;
  }
  if (id === "leave") return leave();
  if (id === "start" || id === "replay") return start();
  if (id === "next" && phase === "review") {
    index++;
    return index === deck.length ? finish() : turn();
  }
  if (id === "share" && phase === "done") {
    const { game, level, category, seed } = config;
    const url =
      location.origin +
      location.pathname +
      "#v1." +
      [game, level, category, seed, scores[0]].join(".");
    const text =
      "Beat my " +
      scores[0] +
      " in Fanzeno " +
      games[game] +
      " · " +
      levels[level];
    try {
      if (navigator.share) await navigator.share({ text, url });
      else {
        await navigator.clipboard.writeText(text + " " + url);
        if ($("notice")) $("notice").textContent = "Challenge copied.";
      }
    } catch (err) {
      if (err.name !== "AbortError" && $("notice"))
        $("notice").textContent = url;
    }
    return;
  }
  if (phase !== "turn") return;
  if (id === "pass") return submit("");
  if (id.startsWith("pick")) return submit(b.textContent);
  if (config.game !== 2) return;
  if (id === "throw" && selected) {
    throws.push(selected);
    selected = null;
    if (visit(deck[index].target, throws).status) return submit(throws);
  } else if (id.startsWith("bed")) selected = ring * 100 + Number(id.slice(3));
  else if (id === "outer" || id === "bull") selected = id === "bull" ? 50 : 25;
  paint();
};
menu();
prepareOffline($("offline"));
