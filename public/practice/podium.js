import { draw, points, score, ceiling, validRun } from "./podium-engine.js";
import { prepareOffline } from "./offline.js";
const byId = (id) => document.getElementById(id);
const game = byId("game"),
  feedback = byId("feedback");
const today = () => Math.floor(Date.now() / 86400000);
const date = (d) => new Date(d * 86400000).toISOString().slice(0, 10);
const key = (d) => "fanzeno:podium:v1:" + d;
const memory = new Map();
let day, rounds, run;
function noStorage() {
  byId("storage").textContent =
    "Storage unavailable. Progress lasts until this page closes.";
}
function read(d) {
  if (memory.has(d)) return memory.get(d);
  let raw;
  try {
    raw = localStorage.getItem(key(d));
  } catch {
    noStorage();
  }
  if (raw) {
    try {
      const data = JSON.parse(raw);
      if (validRun(draw(d), data)) return data;
    } catch {}
    byId("storage").textContent = "A damaged save could not be restored.";
  }
  return [];
}
function save() {
  if (day === null) return;
  memory.set(day, run);
  try {
    localStorage.setItem(key(day), JSON.stringify(run));
  } catch {
    noStorage();
  }
}
function mode(id) {
  feedback.textContent = "";
  for (const b of document.querySelectorAll("nav button"))
    b.setAttribute("aria-pressed", String(b.id === id));
}
function start(d, focus = true) {
  day = d;
  rounds = draw(d ?? crypto.getRandomValues(new Uint32Array(1))[0]);
  run = d === null ? [] : read(d);
  if (!run.length) next();
  mode(d === null ? "practice" : d === today() ? "daily" : "archive");
  render(focus);
}
function next() {
  run.push({ picks: [], star: null, locked: false });
}
const total = (rs, plays) =>
  plays.reduce((s, r, i) => s + (r.locked ? score(rs[i], r) : 0), 0);
function archive() {
  mode("archive");
  game.innerHTML =
    "<h2>Previous seven days</h2>" +
    Array.from({ length: 7 }, (_, i) => {
      const d = today() - i - 1,
        plays = read(d),
        done = plays.filter((r) => r.locked).length;
      return (
        '<button class="row" data-day="' +
        d +
        '">' +
        date(d) +
        "<span>" +
        (done === 3
          ? total(draw(d), plays) + " pts"
          : plays.length
            ? "Resume · " + done + "/3"
            : "Play") +
        " ›</span></button>"
      );
    }).join("");
  game.focus();
}
function render(focus = false) {
  const i = run.length - 1,
    r = run[i],
    cup = rounds[i],
    sum = total(rounds, run);
  const ended = r.locked && i === 2;
  const label = day === null ? "Practice" : date(day) + " UTC";
  const maximum = rounds.reduce((s, c) => s + ceiling(c), 0);
  let body =
    '<div class="bar"><small>' +
    label +
    " · " +
    (ended ? "Full time" : "Round " + (i + 1) + " / 3") +
    "</small><strong>" +
    sum +
    " pts</strong></div>";
  if (ended) {
    body +=
      "<h2>" +
      (sum === maximum ? "Perfect game!" : "Final score") +
      " · " +
      sum +
      " / " +
      maximum +
      "</h2><p>" +
      rounds.map((c, j) => c.sport + " " + score(c, run[j])).join(" · ") +
      '</p><div class="actions"><button class="primary" id="again">New practice</button><button id="share">Share score</button></div><p id="copy"></p>';
  }
  body +=
    "<h2>" +
    cup.title +
    '</h2><p class="sport">' +
    cup.sport +
    " · " +
    cup.period +
    " editions</p>";
  if (!r.locked) {
    body +=
      '<p class="prompt">Which teams won? <b>' +
      r.picks.length +
      '/3 selected</b></p><div class="teams">' +
      cup.options
        .map((name, j) => {
          const chosen = r.picks.includes(name);
          return (
            '<button data-pick="' +
            j +
            '" aria-pressed="' +
            chosen +
            '"><i aria-hidden="true">' +
            (chosen ? "✓" : j + 1) +
            "</i>" +
            name +
            "</button>"
          );
        })
        .join("") +
      '</div><p class="key">1 title <b>30</b> &nbsp; 2 titles <b>20</b> &nbsp; 3+ titles <b>10</b> &nbsp; Miss <b>0</b></p>';
    body +=
      '<div class="boost"><b>★ Double one pick</b><div class="stars">' +
      Array.from({ length: 3 }, (_, j) => {
        const name = r.picks[j];
        return name
          ? '<button data-star="' +
              j +
              '" aria-pressed="' +
              (r.star === name) +
              '">★ ' +
              name +
              "</button>"
          : "<span>Pick " + (j + 1) + "</span>";
      }).join("") +
      '</div></div><button class="primary" id="lock" ' +
      (r.picks.length !== 3 || !r.star ? "disabled" : "") +
      ">Lock in picks →</button>";
  } else {
    body +=
      '<p class="prompt">Round ' +
      (i + 1) +
      " <b>+" +
      score(cup, r) +
      " / " +
      ceiling(cup) +
      "</b></p>";
    body += r.picks
      .map(
        (name) =>
          '<div class="row"><div>' +
          (name === r.star ? "★ ×2 " : "") +
          name +
          "<p>" +
          (cup.wins[name]?.join(" · ") ?? "No titles in these editions") +
          "</p></div><strong>+" +
          points(cup, name, r.star) +
          "</strong></div>",
      )
      .join("");
    body +=
      "<details><summary>All champions in this period</summary>" +
      Object.entries(cup.wins)
        .map(
          ([name, years]) => "<p>" + name + " · " + years.join(", ") + "</p>",
        )
        .join("") +
      "</details>";
    if (!ended)
      body += '<button class="primary" id="next">Next round →</button>';
  }
  game.innerHTML = body;
  if (focus) game.focus();
}
game.addEventListener("click", async (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  feedback.textContent = "";
  const i = run.length - 1,
    r = run[i],
    cup = rounds[i];
  if (b.dataset.day) return start(Number(b.dataset.day));
  if (b.id === "again") return start(null);
  if (b.id === "share") {
    const message =
      "Fanzeno · Podium Picks · " +
      (day === null ? "Practice" : date(day)) +
      " · " +
      total(rounds, run) +
      "/" +
      rounds.reduce((s, c) => s + ceiling(c), 0) +
      " pts\n" +
      run
        .map((p, j) =>
          p.picks.map((name) => (rounds[j].wins[name] ? "🟩" : "⬜")).join(""),
        )
        .join(" ") +
      "\n" +
      location.origin +
      location.pathname +
      (day === null ? "" : "?day=" + day);
    try {
      if (navigator.share) await navigator.share({ text: message });
      else {
        await navigator.clipboard.writeText(message);
        byId("copy").textContent = "Score copied.";
      }
    } catch (err) {
      if (err.name !== "AbortError" && byId("copy"))
        byId("copy").textContent = message;
    }
    return;
  }
  if (b.id === "next" && r.locked && i < 2) {
    next();
    save();
    return render(true);
  }
  if (r.locked) return;
  if (b.id === "lock" && r.picks.length === 3 && r.star) {
    r.locked = true;
    save();
    return render(true);
  }
  let selector;
  if (b.hasAttribute("data-pick")) {
    const name = cup.options[Number(b.dataset.pick)];
    if (r.picks.includes(name)) {
      r.picks = r.picks.filter((p) => p !== name);
      if (r.star === name) r.star = null;
    } else if (r.picks.length < 3) r.picks.push(name);
    else {
      feedback.textContent =
        "Three picks selected. Remove one before adding another.";
      return;
    }
    selector = '[data-pick="' + b.dataset.pick + '"]';
    feedback.textContent =
      r.picks.length === 3 && !r.star
        ? "Choose a star below to double one pick."
        : r.picks.length + " of 3 selected.";
  } else if (b.hasAttribute("data-star")) {
    r.star = r.picks[Number(b.dataset.star)];
    selector = '[data-star="' + b.dataset.star + '"]';
    feedback.textContent = r.star + " will score double.";
  } else return;
  save();
  render();
  game.querySelector(selector).focus({ preventScroll: true });
});
byId("daily").onclick = () => start(today());
byId("practice").onclick = () => {
  if (day !== null || byId("practice").getAttribute("aria-pressed") === "false")
    start(null);
};
byId("archive").onclick = archive;
byId("help").onclick = () => byId("rules").closest("dialog").showModal();
const sharedDay = Number(new URLSearchParams(location.search).get("day"));
start(
  Number.isInteger(sharedDay) &&
    sharedDay >= today() - 7 &&
    sharedDay <= today()
    ? sharedDay
    : today(),
  false,
);
prepareOffline(byId("offline"));
