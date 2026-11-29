import { drill, levels, newRound, sports, validRound } from "./drills.js";
import { prepareOffline } from "./offline.js";

const $ = (id) => document.getElementById(id);
const rounds = new Map();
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
function render() {
  const { seed, answers, reviewed } = round();
  const done = reviewed === levels.length;
  const answered = answers.length > reviewed;
  $("sport").value = sport;
  $("stage").textContent = done
    ? "Pack complete"
    : `Drill ${reviewed + 1} of 3 · ${levels[reviewed]}`;
  $("entry").hidden = done || answered;
  $("next").hidden = !done && !answered;
  $("answer").value = "";
  if (done) {
    const score = answers.filter((n, i) => n === drill(sport, seed, i).answer).length;
    $("prompt").textContent = `${score} of 3 correct`;
    $("result").textContent = "Play another round or choose a different sport.";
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
  sport = $("sport").value;
  save();
  render();
};
$("entry").onsubmit = (event) => {
  event.preventDefault();
  const r = round();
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
$("next").onclick = () => {
  const r = round();
  if (r.reviewed === levels.length) rounds.set(sport, newRound());
  else if (r.answers.length > r.reviewed) r.reviewed++;
  save();
  render();
  $("prompt").focus();
};
render();
void prepareOffline($("offline"), "training.html");
