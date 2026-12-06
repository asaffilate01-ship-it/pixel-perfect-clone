import { drill, levels, newRound, nextPack, packReview, recentPacks, sports, validRound } from "./drills.js";
import { prepareOffline } from "./offline.js";

const $ = (id) => document.getElementById(id);
const rounds = new Map();
let retryIndex = null;
let sport = "cricket";
try {
  const last = localStorage.getItem("fanzeno:drills:last");
  if (sports.includes(last)) sport = last;
} catch {
  /* Current-tab play is still available. */
}
function round() {
  if (!rounds.has(sport)) {
    let saved;
    try {
      saved = JSON.parse(localStorage.getItem(`fanzeno:drills:v1:${sport}`));
    } catch {}
    rounds.set(sport, validRound(saved) ? saved : newRound());
  }
  return rounds.get(sport);
}
function save() {
  try {
    localStorage.setItem("fanzeno:drills:last", sport);
    localStorage.setItem(`fanzeno:drills:v1:${sport}`, JSON.stringify(round()));
  } catch {
    $("save-status").textContent = "Progress is available in this tab only.";
  }
}
function renderHistory() {
  const packs = recentPacks(sport, round());
  const scores = packs.map(mask => levels.filter((_, index) => mask & (1 << index)).length);
  const total = scores.reduce((sum, score) => sum + score, 0);
  $("history-summary").textContent = scores.length
    ? total + " of " + (scores.length * levels.length) + " drills correct first time"
    : "Finish a pack to record your first result.";
  const misses = levels.map((_, index) => packs.filter(mask => !(mask & (1 << index))).length);
  const most = Math.max(...misses);
  $("history-focus").hidden = most === 0;
  $("history-focus").textContent = most
    ? "Most missed: " + levels.filter((_, index) => misses[index] === most).join(", ") + "."
    : "";
  $("history-list").replaceChildren(...scores.map((score, index) => {
    const item = document.createElement("li");
    const value = document.createElement("strong");
    value.textContent = score + " / " + levels.length;
    item.append(index === 0 ? "Latest pack" : index + (index === 1 ? " pack ago" : " packs ago"), value);
    return item;
  }));
}
$("history").ontoggle = () => {
  if ($("history").open) renderHistory();
};
function render() {
  if ($("history").open) renderHistory();
  const { seed, answers, reviewed } = round();
  const done = reviewed === levels.length;
  const answered = answers.length > reviewed;
  $("sport").value = sport;
  $("pack-progress").value = answers.length;
  $("pack-progress").hidden = retryIndex !== null;
  $("stage").textContent = done
    ? "Pack complete"
    : `Drill ${reviewed + 1} of 3 · ${levels[reviewed]}`;
  $("entry").hidden = done || answered;
  $("next").hidden = !done && !answered;
  $("answer").value = "";
  $("review").hidden = !done || retryIndex !== null;
  $("retry-drill").hidden = true;
  $("back-review").hidden = retryIndex === null;
  if (done) {
    const rows = packReview(sport, round());
    if (retryIndex !== null) {
      $("stage").textContent = "Practice retry · " + levels[retryIndex];
      $("prompt").textContent = drill(sport, seed, retryIndex).prompt;
      $("entry").hidden = false;
      $("next").hidden = true;
      $("result").textContent = "";
      return;
    }
    const score = rows.filter(row => row.status === "Correct first time").length;
    $("prompt").textContent = score + " of 3 correct first time";
    $("review-list").replaceChildren(...rows.map(row => {
      const item = document.createElement("li");
      const status = document.createElement("strong");
      status.textContent = row.status;
      item.append(row.label, status);
      return item;
    }));
    const remaining = rows.filter(row => row.status === "To practise").length;
    $("retry-drill").hidden = remaining === 0;
    $("result").textContent = remaining ? "Revisit the drills you missed." : "All three drills mastered.";
    $("next").textContent = "New round";
    return;
  }
  const question = drill(sport, seed, reviewed);
  $("prompt").textContent = question.prompt;
  $("result").textContent = answered
    ? `${answers[reviewed] === question.answer ? "Correct." : "Your answer: " + answers[reviewed] + "."} ${question.working}`
    : "";
  $("next").textContent = reviewed === levels.length - 1 ? "See result" : "Next drill";
}
$("sport").onchange = () => {
  retryIndex = null;
  sport = $("sport").value;
  save();
  render();
};
$("entry").onsubmit = (event) => {
  event.preventDefault();
  const r = round();
  if (retryIndex !== null) {
    if (!$("entry").reportValidity()) return;
    const question = drill(sport, r.seed, retryIndex);
    if (Number($("answer").value) !== question.answer) {
      $("result").textContent = "Try again. " + question.working;
      $("answer").select();
      return;
    }
    const recovered = Array.isArray(r.recovered) ? r.recovered : [];
    r.recovered = [...new Set([...recovered, retryIndex])];
    retryIndex = null;
    save();
    render();
    $("prompt").focus();
    return;
  }
  if (
    r.answers.length !== r.reviewed ||
    r.reviewed === levels.length ||
    !$("entry").reportValidity()
  )
    return;
  r.answers.push(Number($("answer").value));
  save();
  render();
  $("next").focus();
};
$("retry-drill").onclick = () => {
  const missed = packReview(sport, round()).find(row => row.status === "To practise");
  if (!missed) return;
  retryIndex = missed.index;
  render();
  $("prompt").focus();
};
$("back-review").onclick = () => {
  retryIndex = null;
  render();
  $("retry-drill").focus();
};
$("next").onclick = () => {
  const r = round();
  if (r.reviewed === levels.length) rounds.set(sport, nextPack(sport, r));
  else if (r.answers.length > r.reviewed) r.reviewed++;
  save();
  render();
  $("prompt").focus();
};
window.addEventListener("storage", event => {
  const changed = sports.find(name => event.key === "fanzeno:drills:v1:" + name);
  if (changed) rounds.delete(changed);
  else if (event.key === null) rounds.clear();
  else return;
  if (changed === sport || event.key === null) {
    retryIndex = null;
    render();
  }
});
render();
void prepareOffline($("offline"));
