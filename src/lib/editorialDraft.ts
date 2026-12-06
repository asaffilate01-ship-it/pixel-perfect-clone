/** Provider-neutral English text-question draft. Structural checks do not verify sporting facts. */
export const DRAFT_MAX_CHARS = 24_000;
export const QUESTION_DRAFT_TEMPLATE = JSON.stringify({
  sport: "football",
  prompt: "",
  canonicalAnswer: "",
  aliases: [],
  explanation: "",
  sources: [{ url: "", title: "", evidence: "" }],
}, null, 2);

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
  const allowed = new Set(["sport", "prompt", "canonicalAnswer", "aliases", "explanation", "sources"]);
  if (Object.keys(draft).some(key => !allowed.has(key))) issues.push("Unexpected fields: use the draft-only template, not publication or scoring fields.");
  if (!text(draft["sport"], 1, 48) || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(draft["sport"])) issues.push("Use a valid lowercase sport slug.");
  if (!text(draft["prompt"], 12, 500)) issues.push("Question prompt must contain 12–500 characters.");
  if (!text(draft["canonicalAnswer"], 1, 120) || !normalise(draft["canonicalAnswer"])) issues.push("Canonical answer must contain a meaningful name or value (1–120 characters).");
  if (!text(draft["explanation"], 12, 1000)) issues.push("Explain why the answer is correct (12–1,000 characters).");
  const seen = new Set<string>();
  if (typeof draft["canonicalAnswer"] === "string") seen.add(normalise(draft["canonicalAnswer"]));
  if (!Array.isArray(draft["aliases"]) || draft["aliases"].length > 12) issues.push("Provide an aliases array with at most 12 entries; use [] when none are needed.");
  else for (const alias of draft["aliases"]) {
    if (!text(alias, 1, 120) || !normalise(alias)) { issues.push("Every alias must be meaningful text, at most 120 characters."); continue; }
    const key = normalise(alias);
    if (seen.has(key)) warnings.push("An alias is equivalent to another accepted spelling after normalisation; review whether it is needed.");
    seen.add(key);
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
        if (url.protocol !== "https:" || url.username || url.password || !url.hostname.includes(".") || url.hostname.endsWith(".localhost")) throw Error();
        url.hash = "";
        if (links.has(url.href)) issues.push("Duplicate source link; include distinct supporting sources.");
        links.add(url.href);
      } catch { issues.push("Use a public HTTPS source URL without embedded credentials."); }
    }
  }
  if (text(draft["prompt"], 12, 500) && text(draft["canonicalAnswer"], 1, 120)) {
    const answer = normalise(draft["canonicalAnswer"]);
    if (answer.length >= 4 && normalise(draft["prompt"]).includes(answer)) warnings.push("The prompt may reveal the answer. Check the question wording.");
  }
  if (issues.length === 0) warnings.push("Human review is required: open each source, verify the sporting fact and aliases, check rights and ambiguity, and use the existing editorial approval process. URLs and evidence have not been fetched or verified.");
  return result();
}
