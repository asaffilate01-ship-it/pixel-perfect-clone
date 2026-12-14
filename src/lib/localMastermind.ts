import {gridIdOrUndefined} from "./gridSessionSafety.ts";
import {LOCAL_SAVE_MAX_BYTES,LOCAL_SAVE_TTL_MS} from "./localTacticalSeries.ts";

export const MASTERMIND_ROUND_MS=180000;
export const MASTERMIND_ANSWER_LIMIT=180;
const AVATARS=["captain","playmaker","striker","champion","ace","racer","legend","challenger","veteran","maverick","rookie","allstar"];
export type MastermindSeat={name:string;avatar:string;sportId:string};
export type MastermindPlayer=MastermindSeat&{points:number;passes:number;correct:number;categoryKey:null};
export type MastermindAnswer="correct"|"wrong"|"pass";
export type MastermindEvent={kind:"start";at:number}|{kind:"answer";at:number;outcome:MastermindAnswer}|{kind:"end";at:number};
export type MastermindSnapshot={version:1;id:string;seats:MastermindSeat[];sports:string[];events:MastermindEvent[]};
export type LocalMastermind={snapshot:MastermindSnapshot;players:MastermindPlayer[];turn:number;question:number;deadline:number|null;finished:boolean};
export type MastermindStamp={id:string;step:number};
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==="object"&&!Array.isArray(v);
const exact=(v:Record<string,unknown>,keys:string[])=>Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const idOk=(v:unknown):v is string=>typeof v==="string"&&gridIdOrUndefined(v)===v;
const timeOk=(v:unknown):v is number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=0&&v<=8640000000000000-MASTERMIND_ROUND_MS;
const answerOk=(v:unknown):v is MastermindAnswer=>v==="correct"||v==="wrong"||v==="pass";
function parseSeat(v:unknown):MastermindSeat|null{
 if(!record(v)||!exact(v,["name","avatar","sportId"])||typeof v["name"]!=="string"||v["name"].length<1||v["name"].length>24||
 v["name"]!==v["name"].trim()||/[\u0000-\u001f\u007f]/.test(v["name"])||typeof v["avatar"]!=="string"||!AVATARS.includes(v["avatar"])||!idOk(v["sportId"]))return null;
 return {name:v["name"],avatar:v["avatar"],sportId:v["sportId"]};
}
function initial(id:string,seats:MastermindSeat[],sports:string[]):LocalMastermind{
 return {snapshot:{version:1,id,seats,sports,events:[]},players:seats.map(s=>({...s,points:0,passes:0,correct:0,categoryKey:null})),turn:0,question:1,deadline:null,finished:false};
}
export function mastermindStamp(s:LocalMastermind):MastermindStamp{return {id:s.snapshot.id,step:s.snapshot.events.length};}
function validAction(s:LocalMastermind,stamp:MastermindStamp,at:number){
 return !s.finished&&s.snapshot.id===stamp.id&&s.snapshot.events.length===stamp.step&&timeOk(at)&&at>=(s.snapshot.events.at(-1)?.at??0);
}
function append(s:LocalMastermind,event:MastermindEvent,change:Partial<Omit<LocalMastermind,"snapshot">>):LocalMastermind{
 return {...s,...change,snapshot:{...s.snapshot,events:[...s.snapshot.events,event]}};
}
export function mastermindSeat(s:LocalMastermind){return s.turn%s.players.length;}
export function mastermindPhase(s:LocalMastermind):1|2{return s.turn>=s.players.length?2:1;}
export function mastermindSport(s:LocalMastermind):string|null{
 if(s.finished)return null;
 if(mastermindPhase(s)===1)return s.players[mastermindSeat(s)]?.sportId??null;
 return s.snapshot.sports[(mastermindSeat(s)+s.question-1)%s.snapshot.sports.length]??null;
}
export function mastermindRemaining(s:LocalMastermind,now:number):number{
 if(s.finished)return 0;
 if(s.deadline===null)return MASTERMIND_ROUND_MS/1000;
 if(!timeOk(now))return 0;
 return Math.max(0,Math.min(MASTERMIND_ROUND_MS/1000,Math.ceil((s.deadline-now)/1000)));
}
export function startMastermindTurn(s:LocalMastermind,stamp:MastermindStamp,at:number):LocalMastermind{
 if(!validAction(s,stamp,at)||s.deadline!==null)return s;
 return append(s,{kind:"start",at},{deadline:at+MASTERMIND_ROUND_MS,question:1});
}
function nextTurn(s:LocalMastermind):Pick<LocalMastermind,"turn"|"question"|"deadline"|"finished">{
 const finished=s.turn+1>=s.players.length*2;
 return {turn:finished?s.turn:s.turn+1,question:1,deadline:null,finished};
}
export function answerMastermind(s:LocalMastermind,stamp:MastermindStamp,outcome:MastermindAnswer,at:number):LocalMastermind{
 if(!validAction(s,stamp,at)||s.deadline===null||at>=s.deadline||!answerOk(outcome))return s;
 const players=s.players.map((p,i)=>i===mastermindSeat(s)?{...p,points:p.points+(outcome==="correct"?100:0),correct:p.correct+Number(outcome==="correct"),passes:p.passes+Number(outcome==="pass")}:p);
 return append(s,{kind:"answer",outcome,at},{players,...(s.question>=MASTERMIND_ANSWER_LIMIT?nextTurn(s):{question:s.question+1})});
}
export function endMastermindTurn(s:LocalMastermind,stamp:MastermindStamp,at:number):LocalMastermind{
 if(!validAction(s,stamp,at)||s.deadline===null)return s;
 return append(s,{kind:"end",at},nextTurn(s));
}
/** A running deadline continues during reload/disconnection. Only that turn
 * expires; the following player always waits at the deliberate ready screen. */
export function expireMastermind(s:LocalMastermind,now:number):LocalMastermind{
 return s.deadline!==null&&now>=s.deadline?endMastermindTurn(s,mastermindStamp(s),now):s;
}
function parseRoster(seats:unknown,sports:unknown){
 if(!Array.isArray(seats)||seats.length<2||seats.length>4||!Array.isArray(sports)||sports.length<1||sports.length>128||!sports.every(idOk)||new Set(sports).size!==sports.length)return null;
 const clean=seats.map(parseSeat);
 if(!clean.every((v):v is MastermindSeat=>v!==null)||clean.some(s=>!sports.includes(s.sportId)))return null;
 return {seats:clean,sports:[...sports] as string[]};
}
export function createLocalMastermind(id:string,seats:readonly MastermindSeat[],sports:readonly string[]):LocalMastermind|null{
 if(!idOk(id))return null;
 const clean=seats.map((s,i)=>({...s,name:s.name.trim().replace(/[\u0000-\u001f\u007f]/g,"").slice(0,24).trim()||"Player "+(i+1)}));
 const roster=parseRoster(clean,[...new Set(sports)].sort());
 return roster?initial(id,roster.seats,roster.sports):null;
}
export function replayLocalMastermind(raw:unknown):LocalMastermind|null{
 if(!record(raw)||!exact(raw,["version","id","seats","sports","events"])||raw["version"]!==1||!idOk(raw["id"])||!Array.isArray(raw["events"])||raw["events"].length>8*(MASTERMIND_ANSWER_LIMIT+2))return null;
 const roster=parseRoster(raw["seats"],raw["sports"]);if(!roster)return null;
 let s=initial(raw["id"],roster.seats,roster.sports);
 for(const v of raw["events"]){
  if(!record(v)||!timeOk(v["at"])||s.finished)return null;
  let next=s;
  if(v["kind"]==="start"&&exact(v,["kind","at"]))next=startMastermindTurn(s,mastermindStamp(s),v["at"]);
  else if(v["kind"]==="end"&&exact(v,["kind","at"]))next=endMastermindTurn(s,mastermindStamp(s),v["at"]);
  else if(v["kind"]==="answer"&&exact(v,["kind","at","outcome"])&&answerOk(v["outcome"]))next=answerMastermind(s,mastermindStamp(s),v["outcome"],v["at"]);
  if(next===s)return null;s=next;
 }
 return s;
}
export function mastermindSaveKey(account:string|undefined){return "fanzeno:mastermind:v1:"+(account?"account:"+encodeURIComponent(account):"guest");}
export function encodeMastermindSave(snapshot:MastermindSnapshot,now:number){return JSON.stringify({savedAt:now,snapshot});}
export function decodeMastermindSave(raw:string|null,now:number):{session:LocalMastermind;savedAt:number}|null{
 if(!raw||raw.length>LOCAL_SAVE_MAX_BYTES||!timeOk(now))return null;
 try{
  const data:unknown=JSON.parse(raw);
  if(!record(data)||!exact(data,["savedAt","snapshot"])||!timeOk(data["savedAt"])||data["savedAt"]>now+300000||now-data["savedAt"]>=LOCAL_SAVE_TTL_MS)return null;
  const session=replayLocalMastermind(data["snapshot"]);
  if(!session||(session.snapshot.events.at(-1)?.at??0)>data["savedAt"])return null;
  return {session,savedAt:data["savedAt"]};
 }catch{return null;}
}
export function mastermindStandings<T extends {points:number;passes:number;correct:number}>(players:readonly T[]){
 const score=(a:T,b:T)=>b.points-a.points||a.passes-b.passes||b.correct-a.correct;
 const rows=players.map((p,seat)=>({...p,seat})).sort((a,b)=>score(a,b)||a.seat-b.seat);
 return rows.map((p,i)=>({...p,rank:rows.findIndex(row=>score(row,p)===0)+1||i+1}));
}
