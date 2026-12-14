import {buildCrosswordLayout,crosswordScore,type CrosswordEntry,type CrosswordLayout} from "./crosswordPlay.ts";
import {gridDifficulty} from "./gridSessionSafety.ts";
import {LOCAL_SAVE_TTL_MS,LOCAL_SAVE_MAX_BYTES} from "./localTacticalSeries.ts";

export type CrosswordPracticePuzzle={layout:CrosswordLayout;label:string;difficulty:number;source:"bundled"|"catalogue"};
export type CrosswordSnapshot={version:1;puzzle:{size:number;entries:CrosswordEntry[];label:string;difficulty:number;source:"bundled"|"catalogue"};letters:Record<string,string>;hints:number[];checked:boolean};
export type CrosswordCheckpoint={snapshot:CrosswordSnapshot;puzzle:CrosswordPracticePuzzle;filled:number;complete:boolean};
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==="object"&&!Array.isArray(v);
const exact=(v:Record<string,unknown>,keys:readonly string[])=>Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const labelOk=(v:unknown):v is string=>typeof v==="string"&&v.length>0&&v.length<=100&&v===v.trim()&&!/[\u0000-\u001f\u007f]/.test(v);
export function crosswordPracticePuzzle(entries:unknown,size:unknown,label:unknown,difficulty:unknown,source:unknown):CrosswordPracticePuzzle|null{
 const layout=buildCrosswordLayout(entries,size),level=gridDifficulty(difficulty);
 if(!layout||!labelOk(label)||level===undefined||(source!=="bundled"&&source!=="catalogue"))return null;
 return {layout,label,difficulty:level,source};
}
/** Only a local practice checkpoint, not a verified server receipt. Restore
 * exact layout and recompute scores. Stored entries include the answer key
 * already delivered to the local crossword client. No account data. */
export function parseCrosswordSnapshot(value:unknown):CrosswordCheckpoint|null{
 if(!record(value)||!exact(value,["version","puzzle","letters","hints","checked"])||value["version"]!==1||
 !record(value["puzzle"])||!exact(value["puzzle"],["size","entries","label","difficulty","source"])||
 !record(value["letters"])||!Array.isArray(value["hints"])||typeof value["checked"]!=="boolean")return null;
 const raw=value["puzzle"];
 const puzzle=crosswordPracticePuzzle(raw["entries"],raw["size"],raw["label"],raw["difficulty"],raw["source"]);
 if(!puzzle)return null;
 const letters:Record<string,string>={};
 for(const [key,v] of Object.entries(value["letters"])){
  if(!puzzle.layout.cells.has(key)||typeof v!=="string"||v.length!==1||!/^[A-Z]$/.test(v))return null;
  letters[key]=v;
 }
 const hints:number[]=[];
 for(const h of value["hints"]){
  if(typeof h!=="number"||!Number.isInteger(h)||h<0||h>=puzzle.layout.entries.length||hints.includes(h))return null;
  hints.push(h);
 }
 hints.sort((a,b)=>a-b);
 const result=crosswordScore(puzzle.layout,letters,hints.length);
 return {snapshot:{version:1,puzzle:{size:puzzle.layout.size,entries:puzzle.layout.entries,label:puzzle.label,difficulty:puzzle.difficulty,source:puzzle.source},letters,hints,checked:value["checked"]},puzzle,filled:result.filled,complete:result.complete&&value["checked"]};
}
export function createCrosswordSnapshot(puzzle:CrosswordPracticePuzzle,letters:Readonly<Record<string,string>>,hints:ReadonlySet<number>,checked:boolean):CrosswordSnapshot{
 const clean=Object.fromEntries(Object.entries(letters).filter(([,v])=>v!==""));
 const result=parseCrosswordSnapshot({version:1,puzzle:{size:puzzle.layout.size,entries:puzzle.layout.entries,label:puzzle.label,difficulty:puzzle.difficulty,source:puzzle.source},letters:clean,hints:[...hints],checked});
 if(!result)throw Error("Invalid local crossword state");
 return result.snapshot;
}
export function crosswordSaveKey(account:string|undefined):string{
 return "fanzeno:crossword:v1:"+(account?"account:"+encodeURIComponent(account):"guest");
}
export function encodeCrosswordSave(snapshot:CrosswordSnapshot,now:number){return JSON.stringify({savedAt:now,snapshot});}
export function decodeCrosswordSave(raw:string|null,now:number):{session:CrosswordCheckpoint;savedAt:number}|null{
 if(!raw||raw.length>LOCAL_SAVE_MAX_BYTES||!Number.isSafeInteger(now)||now<0)return null;
 try{
  const data:unknown=JSON.parse(raw);
  if(!record(data)||!exact(data,["savedAt","snapshot"])||typeof data["savedAt"]!=="number"||!Number.isSafeInteger(data["savedAt"])||
  data["savedAt"]<0||data["savedAt"]>now+300000||now-data["savedAt"]>=LOCAL_SAVE_TTL_MS)return null;
  const session=parseCrosswordSnapshot(data["snapshot"]);
  return session?{session,savedAt:data["savedAt"]}:null;
 }catch{return null;}
}
