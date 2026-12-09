/** Deterministic arcade answer matching. No AI judgement or client-provided correctness. */
export const normaliseArcadeAnswer = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]/g,"");
const tokens = (value: string) => value.normalize("NFKD").replace(/\p{M}/gu,"").toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
// Keep digits, signs, decimal points, units and score punctuation significant.
// Numerical variants must be explicitly approved aliases rather than approximate matches.
const literal = (value:string) => value.normalize("NFKC").toLowerCase().trim().replace(/\s+/g," ");
const canonical = (value:string) => /\p{N}/u.test(value.normalize("NFKC")) ? literal(value) : tokens(value).join("");
function distance(a:string,b:string):number {
  let row=Array.from({length:b.length+1},(_,i)=>i);
  for(let i=1;i<=a.length;i++){
    const next=[i];
    for(let j=1;j<=b.length;j++) next[j]=Math.min(row[j]!+1,next[j-1]!+1,row[j-1]!+Number(a[i-1]!==b[j-1]));
    row=next;
  }
  return row[b.length]!;
}
const strings=(value:unknown):string[]=>Array.isArray(value)?value.filter((x):x is string=>typeof x==="string"&&x.trim().length>0&&x.length<=200):[];

export function arcadeAnswerCorrect(input:string, questionType:string, rule:{accepted?:unknown;options?:unknown}|null, passed=false):boolean {
  if(passed || typeof input!=="string" || input.length>200 || !input.trim())return false;
  const accepted=strings(rule?.accepted);
  const key=canonical(input);
  if(!key || !accepted.length)return false;
  if(questionType==="single_choice"){
    const options=strings(rule?.options);
    if(options.length<2||options.length>6||!options.includes(input))return false;
    // A choice must equal the unique accepted offered label. No spelling tolerance
    // or token reordering between distractors; corrupt/ambiguous keys fail closed.
    const keys=options.map(canonical);
    if(keys.some(x=>!x)||new Set(keys).size!==keys.length)return false;
    const valid=options.filter(option=>accepted.some(answer=>canonical(answer)===canonical(option)));
    return valid.length===1 && input===valid[0];
  }
  if(questionType!=="typed_single")return false;
  if(accepted.some(answer=>canonical(answer)===key))return true;
  const inputWords=tokens(input);
  // Do not reorder or fuzz scores, years, measurements, initials or short answers.
  if(/\p{N}/u.test(input.normalize("NFKC")))return false;
  return accepted.some(answer=>{
    if(/\p{N}/u.test(answer.normalize("NFKC")))return false;
    const answerWords=tokens(answer);
    if(!answerWords.length||answerWords.length!==inputWords.length)return false;
    if(inputWords.length>1&&[...inputWords].sort().join(" ")===[...answerWords].sort().join(" "))return true;
    // One small typo in one long word, all other words exact. Do not guess between
    // near-identical short names; editors may add reviewed aliases instead.
    let differences=0;
    for(let i=0;i<inputWords.length;i++){
      const a=inputWords[i]!,b=answerWords[i]!;
      if(a===b)continue;
      if(++differences>1||Math.min(a.length,b.length)<6||a[0]!==b[0]||distance(a,b)>1)return false;
    }
    return differences===1;
  });
}
