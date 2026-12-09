import {arcadeAnswerCorrect} from "./answerMatching.ts";
/** Provider-neutral English question draft. Structural checks do not verify sporting facts. */
export const DRAFT_MAX_CHARS = 24_000;
export const QUESTION_DRAFT_TEMPLATE = JSON.stringify({
  sport: "football",
  questionType: "typed_single",
  prompt: "",
  canonicalAnswer: "",
  aliases: [],
  explanation: "",
  asOfDate: "",
  sources: [{ url: "", title: "", evidence: "" }],
}, null, 2);

export const CHOICE_DRAFT_TEMPLATE = JSON.stringify({...JSON.parse(QUESTION_DRAFT_TEMPLATE),questionType:"single_choice",options:["","","",""]},null,2);

type DraftReport = { readyForHumanReview: boolean; issues: string[]; warnings: string[] };
const normalise = (s: string) => s.normalize("NFKD").toLowerCase().replace(/\p{M}/gu, "").replace(/[^\p{L}\p{N}]/gu, "");
const text = (v: unknown, min: number, max: number): v is string => typeof v === "string" && v.trim().length >= min && v.length <= max;
const object = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

export function preflightQuestionDraft(raw: string): DraftReport {
  const issues: string[] = [];
  const warnings: string[] = [];
  const result = () => ({ readyForHumanReview: issues.length === 0, issues, warnings });
  if (raw.length > DRAFT_MAX_CHARS) { issues.push("Draft exceeds the 24,000-character limit."); return result(); }
  let draft: unknown;
  try { draft = JSON.parse(raw); } catch { issues.push("Paste one valid JSON object."); return result(); }
  if (!object(draft)) { issues.push("A single draft object is required."); return result(); }
  const allowed = new Set(["sport", "prompt", "canonicalAnswer", "aliases", "explanation", "sources", "asOfDate", "questionType", "options"]);
  if (Object.keys(draft).some(key => !allowed.has(key))) issues.push("Unexpected fields: use the draft-only template, not publication or scoring fields.");
  if (!text(draft["sport"], 1, 48) || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(draft["sport"])) issues.push("Use a valid lowercase sport slug.");
  if (!text(draft["prompt"], 12, 500)) issues.push("Question prompt must contain 12–500 characters.");
  if (!text(draft["canonicalAnswer"], 1, 120) || !normalise(draft["canonicalAnswer"])) issues.push("Canonical answer must contain a meaningful name or value (1–120 characters).");
  if (!text(draft["explanation"], 12, 1000)) issues.push("Explain why the answer is correct (12–1,000 characters).");
  const date = draft["asOfDate"];
  if (date !== undefined && date !== "") {
    if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
        !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0,10) !== date) issues.push("Use a real YYYY-MM-DD evidence date.");
  }
  if (typeof draft["prompt"] === "string" && /\b(current(?:ly)?|latest|today|right now|reigning|all[- ]time|record holder|most goals|highest scorer)\b/i.test(draft["prompt"])) {
    if (!date) issues.push("Time-sensitive records require an explicit asOfDate.");
    warnings.push("Time-sensitive claim: include the date/season and competition scope in the question itself; independently verify the record before publishing.");
  }
  const seen = new Set<string>();
  if (typeof draft["canonicalAnswer"] === "string") seen.add(normalise(draft["canonicalAnswer"]));
  if (!Array.isArray(draft["aliases"]) || draft["aliases"].length > 12) issues.push("Provide an aliases array with at most 12 entries; use [] when none are needed.");
  else for (const alias of draft["aliases"]) {
    if (!text(alias, 1, 120) || !normalise(alias)) { issues.push("Every alias must be meaningful text, at most 120 characters."); continue; }
    const key = normalise(alias);
    if (seen.has(key)) warnings.push("An alias is equivalent to another accepted spelling after normalisation; review whether it is needed.");
    seen.add(key);
  }
  const kind=draft["questionType"]??"typed_single";
  if(kind!=="typed_single"&&kind!=="single_choice")issues.push("Choose typed_single or single_choice.");
  if(kind==="typed_single"&&draft["options"]!==undefined)issues.push("Typed questions must not have answer choices.");
  if(kind==="single_choice"){
    const options=draft["options"];
    const canonical=draft["canonicalAnswer"];
    if(!Array.isArray(options)||options.length<2||options.length>6||!options.every(o=>text(o,1,90)&&o===o.trim())){
      issues.push("Provide 2–6 nonblank, distinct answer choices, each at most 90 characters, without padding.");
    }else{
      const aliases=Array.isArray(draft["aliases"])?draft["aliases"].filter(a=>typeof a==="string"):[];
      const accepted=[canonical,...aliases].filter(a=>typeof a==="string");
      // Require the literal offered canonical label, as the private-room SQL does;
      // also check the stricter general arcade matcher for accent/punctuation collisions.
      const key=(s:string)=>s.trim().toLowerCase();
      const direct=options.filter(o=>accepted.some(a=>key(a)===key(o)));
      const arcade=options.filter(o=>arcadeAnswerCorrect(o,"single_choice",{accepted,options}));
      if(typeof canonical!=="string"||!options.includes(canonical)||new Set(options.map(key)).size!==options.length||direct.length!==1||arcade.length!==1||direct[0]!==canonical||arcade[0]!==canonical)
        issues.push("Single-choice answers must have exactly one unambiguous offered canonical label; check duplicate options and conflicting aliases.");
      if(options.some(o=>/^(all|none) of (the )?above$/i.test(o)))warnings.push("Avoid positional choices such as all/none of the above: options are shuffled in multiplayer.");
    }
  }
  if (!Array.isArray(draft["sources"]) || draft["sources"].length < 1 || draft["sources"].length > 4) issues.push("Provide 1–4 source records with a public HTTPS URL, title and supporting evidence.");
  else {
    const links = new Set<string>();
    for (const source of draft["sources"]) {
      if (!object(source) || Object.keys(source).some(key => !["url","title","evidence"].includes(key))) { issues.push("Each source must contain only url, title and evidence."); continue; }
      if (!text(source["title"], 3, 200) || !text(source["evidence"], 12, 1500)) issues.push("Every source needs a title and a specific supporting evidence excerpt or reference.");
      try {
        if (!text(source["url"], 9, 2000)) throw Error();
        const url = new URL(source["url"]);
        if (url.protocol !== "https:" || url.username || url.password || !url.hostname.includes(".") || url.hostname.endsWith(".localhost") || url.hostname.endsWith(".local") || /^\d+(?:\.\d+){3}$/.test(url.hostname) || url.hostname.startsWith("[") || url.port !== "") throw Error();
        url.hash = "";
        if (links.has(url.href)) issues.push("Duplicate source link; include distinct supporting sources.");
        links.add(url.href);
      } catch { issues.push("Use a public HTTPS source URL without embedded credentials."); }
    }
  }
  if (text(draft["prompt"], 12, 500) && text(draft["canonicalAnswer"], 1, 120)) {
    const answer = normalise(draft["canonicalAnswer"]);
    if (answer.length >= 4 && normalise(draft["prompt"]).includes(answer)) warnings.push("The prompt may reveal the answer. Check the question wording.");
    if (kind==="typed_single" && /\bwhich of (?:the )?following\b/i.test(draft["prompt"])) warnings.push("This is a typed-answer draft. Check whether the question needs explicit choices instead.");
  }
  if (issues.length === 0) warnings.push("Human review is required: open each source, verify the sporting fact and aliases, check rights and ambiguity, and use the existing editorial approval process. URLs and evidence have not been fetched or verified.");
  return result();
}

/** Bounded preflight of a draft or a batch; no model calls, source fetching or publication. */
export function preflightQuestionBatch(raw: string): DraftReport {
  if (raw.length > DRAFT_MAX_CHARS) return preflightQuestionDraft(raw);
  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch { return preflightQuestionDraft(raw); }
  if (!Array.isArray(parsed)) return preflightQuestionDraft(raw);
  if (!parsed.length || parsed.length > 20) return { readyForHumanReview: false, issues: ["Provide 1–20 question drafts within the character limit."], warnings: [] };
  const issues: string[] = [];
  const warnings: string[] = [];
  const seen = new Map<string, { answer: string; row: number }>();
  for (const [index, draft] of parsed.entries()) {
    const report = preflightQuestionDraft(JSON.stringify(draft));
    const row = index + 1;
    issues.push(...report.issues.map(issue => "Draft " + row + ": " + issue));
    warnings.push(...report.warnings.filter(w => !w.startsWith("Human review is required")).map(warning => "Draft " + row + ": " + warning));
    if (!object(draft) || !text(draft["sport"],1,48) || !text(draft["prompt"],12,500) || !text(draft["canonicalAnswer"],1,120)) continue;
    const key = draft["sport"] + "/" + normalise(draft["prompt"]);
    const answer = normalise(draft["canonicalAnswer"]);
    const previous = seen.get(key);
    if (previous) issues.push("Draft " + row + " duplicates draft " + previous.row + (previous.answer === answer ? ": repeated prompt." : ": conflicting answer keys."));
    else seen.set(key,{answer,row});
  }
  warnings.push("Batch checks only compare the submitted drafts. Human review is required: compare against the existing bank, open sources and verify facts, rights and aliases. Nothing has been published.");
  return {readyForHumanReview: issues.length === 0,issues,warnings};
}
