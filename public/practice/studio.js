import {
  packs,
  studioDeck,
  accepts,
  clean,
  archives,
} from "./studio-engine.js";
import { board } from "./board.js";
import { label, hits, value } from "./circuit-engine.js";
import { prepareOffline } from "./offline.js";

const $ = (s) => document.querySelector(s);
const root = $("#studio");
const modes = {
  spotlight: [
    "Spotlight",
    "Find the score or name the player.",
    "M12 3a9 9 0 1 0 .1 0 M12 6v6l4 2 M3 3l3 3 M21 3l-3 3",
  ],
  clash: [
    "Stat Clash",
    "Compare goals, runs, points or medals.",
    "M4 21V9h5v12zM15 21V3h5v18z",
  ],
  darts: [
    "Quiz Darts",
    "Answer to earn a dart. Hit the called bed for a bonus.",
    "M3 12a9 9 0 1 0 9-9 M7 12a5 5 0 1 0 5-5 M12 12 22 2 M17 7V3 M17 7h4",
  ],
  sprint: [
    "Flash Round",
    "Pick the answer. Build a streak against the clock.",
    "M13 2 4 14h7l-1 8 10-13h-8Z",
  ],
  recall: [
    "Name Drop",
    "Type each answer from memory. Skip if stuck.",
    "M3 17 16 4l4 4L7 21H3Z M13 7l4 4 M12 21h9",
  ],
  rewind: [
    "Rewind",
    "Match a champion or host to the right year.",
    "M3 11a9 9 0 1 1 2 7 M3 4v7h7 M12 7v6l4 2",
  ],
};
const icon = (path) =>
  '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="' + path + '"/></svg>';
const params = new URLSearchParams(location.search);
let mode = Object.hasOwn(modes, params.get("mode"))
  ? params.get("mode")
  : "darts";
let players = params.get("local") === "1" ? 2 : 1;
let sweep = false,
  reviewing = false;
function textSize(large) {
  document.documentElement.classList.toggle("large", large);
  $("#type").setAttribute("aria-pressed", String(large));
  $("#type").textContent = large ? "Aa −" : "Aa +";
  try {
    localStorage.setItem("fz-large", large ? "1" : "0");
  } catch {}
}
try {
  textSize(localStorage.getItem("fz-large") === "1");
} catch {}
$("#type").onclick = () =>
  textSize(!document.documentElement.classList.contains("large"));
function resumeGame() {
  if (phase !== "paused") return;
  deadline += Date.now() - current().paused;
  phase = "question";
  $("#rest").close();
  root.querySelector("input")?.focus();
}
$("#resume").onclick = resumeGame;
$("#rest").oncancel = (event) => {
  event.preventDefault();
  resumeGame();
};
let level = ["0", "1", "2", "3"].includes(params.get("level"))
    ? Number(params.get("level"))
    : 1,
  timed = true,
  sport = "",
  pack = null,
  search = params.get("q")?.slice(0, 120) || "",
  deck,
  player,
  runs,
  interval,
  deadline,
  phase;
const archival = () => mode === "clash" || mode === "spotlight";
const all = [...packs, ...archives];
const hybrid = () => ["darts", "sprint"].includes(mode);
const catalogue = () => (hybrid() ? all : archival() ? archives : packs);
const typed = () =>
  mode === "recall" ||
  (level === 3 &&
    mode !== "rewind" &&
    !archival() &&
    !selected().some((p) => p.rows));
const sports = () => [...new Set(catalogue().map((p) => p.sport))].sort();
const pool = () =>
  catalogue().filter(
    (p) =>
      (!sport || sport === p.sport) &&
      search
        .trim()
        .split(/\s+/)
        .map(clean)
        .every((t) => p.search.includes(t)),
  );
const selected = () => (pack ? [pack] : pool());
const duration = () => (timed ? [120, 90, 60, 45][level] : 0);
const render = (html) => {
  root.innerHTML = html;
  root.focus({ preventScroll: true });
  window.scrollTo(0, 0);
};
const btn = (key, text, cls = "") =>
  '<button type="button" class="' +
  cls +
  '" data-act="' +
  key +
  '">' +
  text +
  "</button>";
const toggles = (key, list, index) =>
  '<div class="tabs">' +
  list
    .map(
      (t, i) =>
        '<button data-act="' +
        key +
        ":" +
        i +
        '" aria-pressed="' +
        (i === index) +
        '">' +
        t +
        "</button>",
    )
    .join("") +
  "</div>";
function lobby() {
  clearInterval(interval);
  phase = "lobby";
  render(
    '<div class="hero"><div><small>Sports Studio</small><h1>Fanzeno</h1><p>' +
      catalogue().length +
      " packs · " +
      sports().length +
      " categories · " +
      (hybrid()
        ? "All sports"
        : archival()
          ? "Match archive"
          : "Sports history") +
      '</p></div><img alt="" src="./' +
      (mode === "darts"
        ? "oche"
        : archival()
          ? "podium"
          : mode === "rewind"
            ? "rare"
            : "final") +
      '.svg"></div>' +
      '<div class="games">' +
      ["darts", "sprint", "recall", "rewind", "spotlight", "clash"]
        .map((id) => [id, modes[id]])
        .map(
          ([id, [title, copy, path]]) =>
            '<button data-act="mode:' +
            id +
            '" aria-pressed="' +
            (mode === id) +
            '">' +
            icon(path) +
            "<b>" +
            title +
            "</b><span>" +
            copy +
            "</span></button>",
        )
        .join("") +
      "</div>" +
      '<div class="layout"><section class="selection"><small>Competition</small><button class="pack-trigger" id="choose" data-act="choose" aria-haspopup="dialog"><span id="chosen"></span><b>Change ›</b></button><div id="recent"></div><p id="hint"></p>' +
      '<dialog aria-labelledby="picktitle" id="picker"><div class="bar"><h2 id="picktitle">Find a pack</h2>' +
      btn("close", "Done") +
      '</div><div class="filters"><input type="search" aria-label="Find a competition" placeholder="Team, player or league" id="find"><select aria-label="Sport" id="sport"><option value="">All sports</option>' +
      sports()
        .map((s) => "<option>" + s + "</option>")
        .join("") +
      "</select></div>" +
      '<div id="list" aria-label="Competition packs"></div><p>Selected records. Edition or season end year for historical titles. Archive games use match start dates or Olympic years. Search matches whole packs.</p></dialog></section>' +
      '<section class="settings"><small>Match settings</small>' +
      (mode === "recall"
        ? toggles("order", ["One at a time", "Any order"], +sweep)
        : "") +
      toggles("players", ["Solo", "Pass & play"], players - 1) +
      toggles("level", ["Easy", "Medium", "Hard", "Expert"], level) +
      toggles("clock", ["Timed", "Untimed"], +!timed) +
      '<p id="rules"></p><button id="start" class="primary" data-act="start">Play ' +
      modes[mode][0] +
      ' →</button><a class="live" id="online">Online duel · Account XP ↗</a>' +
      (mode === "darts"
        ? '<a class="alt" href="./circuit.html?game=oche&drill=1' +
          (players === 2 ? "&local=1" : "") +
          '">Practise double-out checkouts ›</a>'
        : "") +
      "</section></div>",
  );
  $("#find").value = search;
  $("#hint").textContent = modes[mode][1];
  $("#picker").onclose = () => $("#choose").focus({ preventScroll: true });
  $("#sport").value = sport;
  $("#find").oninput = (e) => {
    search = e.target.value;
    $("#list").scrollTop = 0;
    pack = null;
    list();
  };
  $("#sport").onchange = (e) => {
    sport = e.target.value;
    $("#list").scrollTop = 0;
    pack = null;
    list();
  };
  list();
}
function list() {
  const rows = pool();
  const oldScroll = $("#list").scrollTop;
  $("#list").innerHTML = rows.length
    ? [
        [null, "Mixed draw", rows.length + " packs"],
        ...rows.map((p) => [
          p,
          p.title,
          p.sport + " · " + p.years[0] + "–" + p.years.at(-1),
        ]),
      ]
        .map(
          ([p, title, sub]) =>
            '<button data-act="pack:' +
            (p?.id ?? "all") +
            '" aria-pressed="' +
            (pack === p) +
            '"><b>' +
            title +
            "</b><span>" +
            sub +
            "</span></button>",
        )
        .join("")
    : "<p>No packs found. Try a different sport.</p>" +
      btn("reset", "Clear filters");
  $("#list").scrollTop = oldScroll;
  $("#chosen").textContent = pack?.title || sport || "Mixed draw";
  const count = Math.min(
    10,
    selected().reduce((n, p) => n + p.years.length, 0),
  );
  $("#rules").textContent =
    count +
    " questions" +
    (players === 2 ? " each" : "") +
    " · " +
    (duration() ? duration() + " seconds" : "No timer") +
    (typed() ? " · Type the name" : " · Up to " + (level + 2) + " choices") +
    (mode === "darts" ? " · Clock pauses to aim" : "");
  if (mode === "recall" && sweep && count)
    $("#rules").textContent =
      "Name every " +
      (pack?.kind.toLowerCase() || "answer") +
      " in one " +
      (pack ? "" : "random ") +
      "pack. Each guess fills all matching editions. " +
      (duration() ? duration() + " seconds." : "No timer.");
  $("#start").disabled = !count;
  const link = $("#online");
  const selectedPack = pack ?? (rows.length === 1 ? rows[0] : null);
  link.dataset.onlineHref =
    "/arcade/rooms?circuit=" +
    mode +
    (selectedPack ? "&pack=" + selectedPack.id : "");
  if (navigator.onLine) link.href = link.dataset.onlineHref;
  else link.removeAttribute("href");
  link.textContent = navigator.onLine
    ? "Online duel · " +
      (selectedPack ? "This pack" : "Mixed draw") +
      " · XP ↗"
    : "Online duels require internet";
  $("#chosen").textContent =
    selectedPack?.title ||
    (count
      ? (sport || "Mixed draw") + " · " + rows.length + " packs"
      : "Change filters");
  $("#recent").innerHTML = "";
  try {
    const ids = JSON.parse(localStorage.getItem("fz-recent-packs") || "[]");
    const recent = ids
      .map((id) => catalogue().find((p) => p.id === id))
      .filter((p) => p && p !== pack)
      .slice(0, 3);
    if (recent.length)
      $("#recent").innerHTML =
        "<small>Recent</small>" +
        recent.map((p) => btn("recent:" + p.id, p.title)).join("");
  } catch {}
  if (mode === "clash" && count)
    $("#rules").textContent =
      count +
      " comparisons · " +
      (duration() ? duration() + " seconds" : "No timer") +
      " · Two choices each";
  if (mode === "spotlight" && count)
    $("#hint").textContent =
      "Find the score, batter, quarterback or gold medallist. A hint costs 5 points on a correct answer.";
}
const current = () => runs[player];
const question = () => deck[current().answers.length];
const timer = () => Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
function scorebar() {
  return (
    '<div class="bar">' +
    btn("exit", "‹ Exit") +
    (phase === "question" ? btn("pause", "Pause") : "") +
    "<b>" +
    (players === 2 ? "P" + (player + 1) + " · " : "") +
    current().score +
    ' pts</b><b id="clock">' +
    (duration() ? timer() + "s" : "∞") +
    "</b></div>" +
    '<progress aria-label="Questions answered" value="' +
    current().answers.length +
    '" max="' +
    deck.length +
    '"></progress>'
  );
}
function tick() {
  if (phase !== "question" || !duration()) return;
  $("#clock").textContent = timer() + "s";
  if (!timer()) finish();
}
function begin() {
  deadline = Date.now() + duration() * 1000;
  interval = setInterval(tick, 150);
  if (mode === "recall" && sweep) return freeRecall();
  ask();
}
function freeRecall() {
  const p = deck[0].pack,
    r = current();
  phase = "question";
  render(
    scorebar() +
      '<section class="round"><small>' +
      p.sport +
      " / Name Drop</small><h1>" +
      p.title +
      "</h1><p>" +
      p.kind +
      " · Name all " +
      p.names.length +
      " in any order. Each edition is worth 10 points.</p>" +
      '<form><input maxlength="100" aria-label="Your answer" autocomplete="off" placeholder="Type a name" required><button class="primary">Check name</button></form>' +
      '<div class="bar">' +
      btn("giveup", "End turn") +
      '<span role="status">0 / ' +
      deck.length +
      " editions</span></div>" +
      '<div class="choices">' +
      deck
        .map(
          (q) =>
            "<article><b>" +
            q.year +
            '</b><span id="y' +
            q.year +
            '">—</span></article>',
        )
        .join("") +
      "</div></section>",
  );
  const field = $("input");
  field.focus();
  $("form").onsubmit = (e) => {
    e.preventDefault();
    if (phase !== "question") return;
    if (duration() && !timer()) return finish();
    let found = 0,
      duplicate = false;
    deck.forEach((q, i) => {
      if (!accepts(q, field.value)) return;
      if (r.answers[i]) {
        duplicate = true;
        return;
      }
      r.answers[i] = { q, correct: true, points: 10 };
      $("#y" + q.year).textContent = q.answer;
      r.score += 10;
      found++;
    });
    const done = r.answers.filter(Boolean).length;
    if (done === deck.length) return finish();
    $("progress").value = done;
    $(".bar b").textContent =
      (players === 2 ? "P" + (player + 1) + " · " : "") + r.score + " pts";
    $('[role="status"]').textContent =
      (found ? "+" + found * 10 : duplicate ? "Already found" : "Try again") +
      " · " +
      done +
      " / " +
      deck.length;
    if (found || duplicate) field.value = "";
    else field.select();
    field.focus();
  };
}
function ask() {
  const q = question();
  if (!q || (duration() && !timer())) return finish();
  phase = "question";
  render(
    scorebar() +
      '<section class="round"><small>' +
      modes[mode][0] +
      " / " +
      (current().answers.length + 1) +
      " of " +
      deck.length +
      " · " +
      q.pack.sport +
      "</small><h1>" +
      q.pack.title +
      "</h1><h2>" +
      q.prompt +
      "</h2>" +
      (typed()
        ? '<form><input maxlength="100" aria-label="Your answer" placeholder="Type a name" autocomplete="off" required><button class="primary">Submit</button></form>'
        : '<div class="choices">' +
          q.choices
            .map((a, i) =>
              btn(
                "pick:" + i,
                "<em>" + String.fromCharCode(65 + i) + "</em>" + a,
              ),
            )
            .join("") +
          "</div>") +
      '<div class="bar">' +
      btn("skip", "Skip") +
      (mode === "spotlight" && q.choices.length > 2
        ? btn("hint", "Remove one · −5 pts")
        : "") +
      '<span role="status">' +
      (current().note || "10 pts per answer · streak bonus") +
      "</span></div></section>",
  );
  if (typed()) {
    $("form").onsubmit = (e) => {
      e.preventDefault();
      answer($("input").value);
    };
    $("input").focus();
  }
}
function answer(input) {
  if (phase !== "question") return;
  if (duration() && !timer()) return finish();
  const q = question(),
    r = current(),
    correct = accepts(q, input);
  r.streak = correct ? r.streak + 1 : 0;
  const points = correct ? (r.hinted ? 5 : 10) + Math.min(5, r.streak - 1) : 0;
  r.hinted = false;
  r.score += points;
  r.note = correct
    ? "Correct +" + points + " · " + r.streak + " in a row"
    : "Answer · " + q.answer;
  r.answers.push({ q, correct, points });
  if (mode === "darts" && correct) aim();
  else if (mode === "darts") {
    phase = "miss";
    r.paused = Date.now();
    render(
      scorebar() +
        "<section><small>No dart this turn</small><h2>" +
        q.answer +
        "</h2>" +
        btn("next", "Continue →", "primary") +
        "</section>",
    );
  } else ask();
}
function aim() {
  phase = "aim";
  const r = current();
  r.paused = Date.now();
  const target = r.answers.at(-1).q.target;
  render(
    scorebar() +
      '<section class="aim"><div id="face">' +
      board() +
      "</div><div><small>Correct · Dart earned · Clock paused</small><h1>Aim for " +
      label(target) +
      "</h1><p>" +
      [
        "Single",
        "Double · outer ring",
        "Treble · inner ring",
        "Treble · inner ring",
      ][level] +
      " " +
      (target % 100) +
      '. Score the bed value plus 30 for the called target.</p><label>Tap the board or select a bed<select id="hit"><option value="">Choose a bed</option>' +
      hits
        .map(
          (h) =>
            '<option value="' +
            h +
            '">' +
            label(h) +
            " · " +
            value(h) +
            "</option>",
        )
        .join("") +
      '</select></label><p role="status" id="preview">One dart ready</p><button class="primary" disabled id="throw">Throw dart</button></div></section>',
  );
  function preview(hit) {
    $("#face").innerHTML = board(hit ? [hit] : []);
    $("#hit").value = hit || "";
    $("#throw").disabled = !hit;
    $("#preview").textContent = hit
      ? label(hit) + " · " + value(hit) + " points"
      : "One dart ready";
  }
  $("#face").onclick = (e) => {
    if (e.target.dataset.hit) preview(Number(e.target.dataset.hit));
  };
  $("#hit").onchange = (e) => preview(Number(e.target.value));
  $("#throw").onclick = () => {
    const hit = Number($("#hit").value);
    if (phase !== "aim" || !hits.includes(hit)) return;
    const bonus = value(hit) + (hit === target ? 30 : 0);
    r.score += bonus;
    r.answers.at(-1).points += bonus;
    phase = "miss";
    render(
      scorebar() +
        '<section class="aim"><div>' +
        board([hit]) +
        "</div><div><small>" +
        label(hit) +
        (hit === target ? " · Target bonus" : "") +
        "</small><h1>+" +
        bonus +
        " points</h1>" +
        btn("next", "Continue →", "primary") +
        "</div></section>",
    );
  };
}
function finish() {
  clearInterval(interval);
  if (++player < players) {
    phase = "handover";
    render(
      "<section><small>Half time</small><h1>Pass to player 2</h1><p>Same questions. The clock starts when you’re ready.</p>" +
        btn("ready", "I’m ready →", "primary") +
        "</section>",
    );
    return;
  }
  phase = "result";
  let best = reviewing ? "Practice review · Personal best unchanged" : "";
  const missed = deck.filter((q, i) => !runs[0].answers[i]?.correct);
  if (players === 1 && !reviewing) {
    try {
      const key = [
        "fz-studio-v1",
        mode,
        level,
        duration(),
        mode === "recall" && sweep
          ? "any-" + deck[0].pack.id
          : selected().map((p) => p.id),
      ].join("/");
      const high = Math.max(
        runs[0].score,
        Number(localStorage.getItem(key)) || 0,
      );
      localStorage.setItem(key, String(high));
      best = "Personal best · " + high;
    } catch {
      best = "Best unavailable on this device";
    }
  }
  const title =
    players === 1
      ? runs[0].score + " points"
      : runs[0].score === runs[1].score
        ? "Draw"
        : "Player " + (runs[0].score > runs[1].score ? 1 : 2) + " wins";
  render(
    "<section><small>Full time / " +
      modes[mode][0] +
      "</small><h1>" +
      title +
      "</h1><p>" +
      best +
      "</p>" +
      runs
        .map(
          (r, i) =>
            "<h2>" +
            (players === 2 ? "P" + (i + 1) + " · " : "") +
            r.score +
            " pts · " +
            r.answers.filter((a) => a.correct).length +
            " / " +
            deck.length +
            " correct</h2>",
        )
        .join("") +
      (players === 1 && missed.length && !(mode === "recall" && sweep)
        ? btn(
            "retry",
            "Practise missed questions (" + missed.length + ")",
            "retry",
          )
        : "") +
      '<div class="tabs">' +
      btn("again", "Play again", "primary") +
      btn("exit", "Change game") +
      "</div></section>" +
      "<section><small>Answer review</small>" +
      deck
        .map(
          (q, i) =>
            "<article><span>" +
            q.pack.sport +
            " · " +
            q.pack.title +
            " · " +
            q.pack.kind +
            "</span><b>" +
            q.year +
            " — " +
            q.name +
            "</b><span>" +
            runs
              .map(
                (r, j) =>
                  (players === 2 ? "P" + (j + 1) + " " : "") +
                  (r.answers[i]
                    ? r.answers[i].correct
                      ? "Correct · +" + r.answers[i].points + " pts"
                      : "Missed"
                    : "Unanswered"),
              )
              .join(" / ") +
            "</span></article>",
        )
        .join("") +
      "</section>",
  );
}
root.onclick = (e) => {
  const button = e.target.closest("[data-act]");
  if (!button || !root.contains(button)) return;
  const [action, arg] = button.dataset.act.split(":");
  switch (action) {
    case "pause":
      if (phase !== "question") return;
      if (duration() && !timer()) return finish();
      phase = "paused";
      current().paused = Date.now();
      $("#rest").showModal();
      return;
    case "retry":
      if (phase !== "result" || players !== 1) return;
      deck = deck.filter((q, i) => !runs[0].answers[i]?.correct);
      if (!deck.length) return;
      reviewing = true;
      runs = [{ score: 0, streak: 0, answers: [] }];
      player = 0;
      return begin();
    case "choose":
      $("#picker").showModal();
      $("#find").focus();
      return;
    case "close":
      $("#picker").close();
      return;
    case "recent":
      search = sport = "";
      $("#find").value = $("#sport").value = "";
      pack = catalogue().find((p) => p.id === Number(arg));
      list();
      $("#choose").focus();
      return;
    case "pack":
      pack = [...packs, ...archives][arg] || null;
      list();
      $("#picker").close();
      return;
    case "reset":
      sport = search = "";
      pack = null;
      $("#find").value = $("#sport").value = "";
      list();
      $("#find").focus();
      return;
    case "giveup":
      return finish();
    case "order":
      sweep = arg === "1";
      break;
    case "mode":
      mode = arg;
      if ((pack && !catalogue().includes(pack)) || !pool().length) {
        pack = null;
        sport = search = "";
      }
      break;
    case "players":
      players = Number(arg) + 1;
      break;
    case "level":
      level = Number(arg);
      break;
    case "clock":
      timed = arg === "0";
      break;
    case "again":
    case "start":
      reviewing = false;
      if (pack)
        try {
          const key = "fz-recent-packs",
            ids = JSON.parse(localStorage.getItem(key) || "[]");
          localStorage.setItem(
            key,
            JSON.stringify(
              [pack.id, ...ids.filter((i) => i !== pack.id)].slice(0, 6),
            ),
          );
        } catch {}
      deck = studioDeck(selected(), mode, level).map((q) => ({
        ...q,
        target:
          [100, 200, 300, 300][level] + 1 + Math.floor(Math.random() * 20),
      }));
      if (mode === "recall" && sweep) {
        const p = deck[0].pack;
        deck = p.years.map((year) => ({
          pack: p,
          year,
          name: p.results[year],
          answer: p.results[year],
        }));
      }
      runs = Array.from({ length: players }, () => ({
        score: 0,
        streak: 0,
        answers: [],
      }));
      player = 0;
      return begin();
    case "ready":
      return begin();
    case "pick":
      return answer(question().choices[arg]);
    case "hint": {
      const q = question();
      if (phase !== "question" || mode !== "spotlight" || current().hinted)
        return;
      const wrong = q.choices
        .map((c, i) => (c === q.answer ? -1 : i))
        .filter((i) => i >= 0);
      const ix = wrong[Math.floor(Math.random() * wrong.length)];
      $('[data-act="pick:' + ix + '"]').disabled = true;
      current().hinted = true;
      button.disabled = true;
      return;
    }
    case "skip":
      return answer("");
    case "next":
      deadline += Date.now() - current().paused;
      return ask();
    case "exit":
      if (
        phase !== "result" &&
        !confirm("Leave this match and lose the current score?")
      )
        return;
      break;
  }
  const y = window.scrollY;
  lobby();
  window.scrollTo(0, action === "exit" ? 0 : y);
  if (action !== "exit")
    root
      .querySelector('[data-act="' + button.dataset.act + '"]')
      ?.focus({ preventScroll: true });
};
lobby();
if (location.hash === "#sources") $("#sources").open = true;
for (const event of ["online", "offline"])
  window.addEventListener(event, () => {
    if (phase === "lobby") list();
  });
prepareOffline($("#offline"));
