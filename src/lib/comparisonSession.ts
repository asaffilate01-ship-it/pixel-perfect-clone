import {gridIdOrUndefined,gridDifficulty} from "./gridSessionSafety.ts";
import {scoreQuestion} from "./arcadeScoring.ts";
import type {ComparisonCard,ComparisonPair} from "./higherLower.ts";
import {LOCAL_SAVE_TTL_MS,LOCAL_SAVE_MAX_BYTES} from "./localTacticalSeries.ts";
export type ComparisonGuess="higher"|"same"|"lower";
export type ComparisonEvent={kind:"guess";guess:ComparisonGuess}|{kind:"next"};
export type ComparisonSnapshot={version:1;id:string;difficulty:number;source:"bundled"|"catalogue";pairs:ComparisonPair<ComparisonCard>[];events:ComparisonEvent[]};
export type ComparisonSession={snapshot:ComparisonSnapshot;round:number;lives:number;score:number;streak:number;bestStreak:number;revealed:boolean;lastCorrect:boolean|null;finished:boolean};
export type ComparisonStamp={id:string;step:number};
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==="object"&&!Array.isArray(v);
const exact=(v:Record<string,unknown>,keys:string[])=>Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const idOk=(v:unknown):v is string=>typeof v==="string"&&gridIdOrUndefined(v)===v;
const guessOk=(v:unknown):v is ComparisonGuess=>v==="higher"||v==="same"||v==="lower";
const label=(v:unknown,max:number):v is string=>typeof v==="string"&&v.length>0&&v.length<=max&&v===v.trim()&&!/[\u0000-\u001f\u007f]/.test(v);
function card(v:unknown):ComparisonCard|null{
 if(!record(v)||!label(v["name"],120)||!label(v["display"],80)||!label(v["metric"],120)||!label(v["sport"],80)||typeof v["value"]!=="number"||!Number.isFinite(v["value"])||v["value"]<0||v["value"]>Number.MAX_SAFE_INTEGER)return null;
 // Do not persist provider identifiers, extra catalogue columns or metadata.
 return {name:v["name"],display:v["display"],metric:v["metric"],sport:v["sport"],value:v["value"]};
}
function normalized(v:string){return v.trim().toLowerCase();}
function parsePairs(raw:unknown):ComparisonPair<ComparisonCard>[]|null{
 if(!Array.isArray(raw)||raw.length<1||raw.length>15)return null;
 const seen=new Set<string>(),out:ComparisonPair<ComparisonCard>[]=[],known=new Map<string,ComparisonCard>();
 for(const item of raw){
  if(!record(item)||!exact(item,["a","b","gap"]))return null;
  const a=card(item["a"]),b=card(item["b"]);if(!a||!b||normalized(a.name)===normalized(b.name)||normalized(a.sport)!==normalized(b.sport)||normalized(a.metric)!==normalized(b.metric))return null;
  const gap=Math.abs(a.value-b.value)/Math.max(a.value,b.value,1);
  if(item["gap"]!==gap)return null;
  const scope=[normalized(a.sport),normalized(a.metric)];
  const key=JSON.stringify([...scope,...[normalized(a.name),normalized(b.name)].sort()]);
  if(seen.has(key))return null;seen.add(key);
  for(const c of [a,b]){
   const id=JSON.stringify([...scope,normalized(c.name)]),previous=known.get(id);
   if(previous&&(previous.value!==c.value||previous.display!==c.display))return null;
   known.set(id,c);
  }
  out.push({a,b,gap});
 }
 return out;
}
function initial(id:string,difficulty:number,source:ComparisonSnapshot["source"],pairs:ComparisonSnapshot["pairs"]):ComparisonSession{
 return {snapshot:{version:1,id,difficulty,source,pairs,events:[]},round:0,lives:3,score:0,streak:0,bestStreak:0,revealed:false,lastCorrect:null,finished:false};
}
export function createComparisonSession(id:string,difficulty:number,source:ComparisonSnapshot["source"],pairs:unknown):ComparisonSession|null{
 const clean=parsePairs(pairs),level=gridDifficulty(difficulty);
 return idOk(id)&&level!==undefined&&(source==="bundled"||source==="catalogue")&&clean?initial(id,level,source,clean):null;
}
export function comparisonStamp(s:ComparisonSession):ComparisonStamp{return {id:s.snapshot.id,step:s.snapshot.events.length};}
function matches(s:ComparisonSession,t:ComparisonStamp){return !s.finished&&s.snapshot.id===t.id&&s.snapshot.events.length===t.step;}
function append(s:ComparisonSession,event:ComparisonEvent,change:Partial<Omit<ComparisonSession,"snapshot">>):ComparisonSession{
 return {...s,...change,snapshot:{...s.snapshot,events:[...s.snapshot.events,event]}};
}
export function chooseComparison(s:ComparisonSession,t:ComparisonStamp,guess:ComparisonGuess):ComparisonSession{
 const pair=s.snapshot.pairs[s.round];
 if(!matches(s,t)||s.revealed||s.lives<=0||!guessOk(guess)||!pair)return s;
 const comparison=Math.sign(pair.b.value-pair.a.value),correct=guess==="higher"?comparison>0:guess==="same"?comparison===0:comparison<0;
 const streak=correct?s.streak+1:0;
 return append(s,{kind:"guess",guess},{revealed:true,lastCorrect:correct,streak,bestStreak:Math.max(s.bestStreak,streak),score:s.score+(correct?scoreQuestion(s.snapshot.difficulty,streak):0),lives:s.lives-Number(!correct)});
}
export function advanceComparison(s:ComparisonSession,t:ComparisonStamp):ComparisonSession{
 if(!matches(s,t)||!s.revealed)return s;
 const round=s.round+1;
 return append(s,{kind:"next"},{round,revealed:false,lastCorrect:null,finished:s.lives===0||round>=s.snapshot.pairs.length});
}
export function replayComparison(raw:unknown):ComparisonSession|null{
 if(!record(raw)||!exact(raw,["version","id","difficulty","source","pairs","events"])||raw["version"]!==1||!idOk(raw["id"])||!Array.isArray(raw["events"])||raw["events"].length>30||
 typeof raw["difficulty"]!=="number"||(raw["source"]!=="bundled"&&raw["source"]!=="catalogue"))return null;
 const initial=createComparisonSession(raw["id"],raw["difficulty"],raw["source"],raw["pairs"]);if(!initial)return null;
 let s:ComparisonSession=initial;
 for(const v of raw["events"]){
  if(!record(v))return null;
  let next:ComparisonSession=s;
  if(v["kind"]==="guess"&&exact(v,["kind","guess"])&&guessOk(v["guess"]))next=chooseComparison(s,comparisonStamp(s),v["guess"]);
  else if(v["kind"]==="next"&&exact(v,["kind"]))next=advanceComparison(s,comparisonStamp(s));
  if(next===s)return null;s=next;
 }
 return s;
}
export function comparisonSaveKey(account:string|undefined){return "fanzeno:comparison:v1:"+(account?"account:"+encodeURIComponent(account):"guest");}
export function comparisonBestKey(account:string|undefined,difficulty:number){return "fanzeno:comparison-best:v1:"+(account?"account:"+encodeURIComponent(account):"guest")+":"+difficulty;}
export function encodeComparisonSave(snapshot:ComparisonSnapshot,now:number){return JSON.stringify({savedAt:now,snapshot});}
export function decodeComparisonSave(raw:string|null,now:number):{session:ComparisonSession;savedAt:number}|null{
 if(!raw||raw.length>LOCAL_SAVE_MAX_BYTES||!Number.isSafeInteger(now)||now<0)return null;
 try{
  const data:unknown=JSON.parse(raw);
  if(!record(data)||!exact(data,["savedAt","snapshot"])||typeof data["savedAt"]!=="number"||!Number.isSafeInteger(data["savedAt"])||data["savedAt"]<0||data["savedAt"]>now+300000||now-data["savedAt"]>=LOCAL_SAVE_TTL_MS)return null;
  const session=replayComparison(data["snapshot"]);
  return session?{session,savedAt:data["savedAt"]}:null;
 }catch{return null;}
}
