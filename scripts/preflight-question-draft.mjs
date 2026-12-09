import { preflightQuestionDraft, preflightQuestionBatch, DRAFT_MAX_CHARS } from "../src/lib/editorialDraft.ts";
let input = "";
for await (const chunk of process.stdin.setEncoding("utf8")) {
  input += chunk;
  if (input.length > DRAFT_MAX_CHARS) break;
}
console.log(JSON.stringify((process.argv.includes('--batch') ? preflightQuestionBatch : preflightQuestionDraft)(input)));
