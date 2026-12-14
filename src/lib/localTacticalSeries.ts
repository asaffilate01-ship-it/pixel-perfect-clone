import {newLocalTactical,chooseLocalTarget,resolveLocalTarget,passLocalTurn,localSeriesAfter,type LocalTacticalMode,type LocalTacticalState} from "./localTactical.ts";
import {gridIdOrUndefined} from "./gridSessionSafety.ts";

export const LOCAL_SERIES_MAX_ROUNDS=20;
export const LOCAL_SAVE_TTL_MS=7*24*60*60*1000;
export const LOCAL_SAVE_MAX_BYTES=150000;
export type LocalMove={kind:"pass"}|{kind:"answer";target:number;correct:boolean};
export type LocalSnapshot={version:1;id:string;mode:LocalTacticalMode;sportId:string;names:[string,string];rounds:LocalMove[][]};
export type LocalSeries={snapshot:LocalSnapshot;game:LocalTacticalState;series:{first:number;second:number;draws:number}};
export type LocalTurnStamp={id:string;round:number;turn:number};
const plain=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==="object"&&!Array.isArray(v);
const exact=(v:Record<string,unknown>,keys:readonly string[])=>Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const validMode=(v:unknown):v is LocalTacticalMode=>v==="connect-four"||v==="tic-tac-toe";
const validName=(v:unknown):v is string=>typeof v==="string"&&v.length>=1&&v.length<=24&&v===v.trim()&&!/[\u0000-\u001f\u007f]/.test(v);
const validId=(v:unknown):v is string=>typeof v==="string"&&gridIdOrUndefined(v)===v;
function parseMove(v:unknown):LocalMove|null{
 if(!plain(v))return null;
 if(v["kind"]==="pass"&&exact(v,["kind"]))return {kind:"pass"};
 if(v["kind"]==="answer"&&exact(v,["kind","target","correct"])&&typeof v["target"]==="number"&&Number.isInteger(v["target"])&&v["target"]>=0&&v["target"]<9&&typeof v["correct"]==="boolean")return {kind:"answer",target:v["target"],correct:v["correct"]};
 return null;
}
const fresh=(mode:LocalTacticalMode,round:number)=>newLocalTactical(mode,round%2===1?"me":"them",round);

/** Restore only a replayable bounded history. Board, winner and series totals
 * are derived, never trusted from storage. No user identity or server score. */
export function replayLocalSeries(raw:unknown):LocalSeries|null{
 if(!plain(raw)||!exact(raw,["version","id","mode","sportId","names","rounds"])||raw["version"]!==1||
 !validId(raw["id"])||!validMode(raw["mode"])||!validId(raw["sportId"])||!Array.isArray(raw["names"])||
 raw["names"].length!==2||!validName(raw["names"][0])||!validName(raw["names"][1])||
 !Array.isArray(raw["rounds"])||raw["rounds"].length<1||raw["rounds"].length>LOCAL_SERIES_MAX_ROUNDS)return null;
 const mode=raw["mode"],rounds:LocalMove[][]=[];
 let game=fresh(mode,1),series={first:0,second:0,draws:0};
 for(let index=0;index<raw["rounds"].length;index++){
  const log:unknown=raw["rounds"][index];
  if(!Array.isArray(log)||log.length>120)return null;
  game=fresh(mode,index+1);
  const clean:LocalMove[]=[];
  for(const item of log){
   const move=parseMove(item);
   if(!move||game.finished)return null;
   if(move.kind==="pass"){const next=passLocalTurn(game);if(next===game)return null;game=next;}
   else {
    const chosen=chooseLocalTarget(game,move.target);
    if(chosen===game)return null;
    const next=resolveLocalTarget(chosen,game.turn,move.correct,game.roundKey);
    if(next===chosen)return null;
    game=next;
   }
   clean.push(move);
  }
  if(index<raw["rounds"].length-1&&!game.finished)return null;
  if(game.finished)series=localSeriesAfter(series,game);
  rounds.push(clean);
 }
 return {snapshot:{version:1,id:raw["id"],mode,sportId:raw["sportId"],names:[raw["names"][0],raw["names"][1]],rounds},game,series};
}
export function createLocalSeries(id:string,mode:LocalTacticalMode,sportId:string,names:readonly string[]):LocalSeries|null{
 const clean=[0,1].map(i=>names[i]?.trim().replace(/[\u0000-\u001f\u007f]/g,"").slice(0,24).trim()||"Player "+(i+1));
 return replayLocalSeries({version:1,id,mode,sportId,names:clean,rounds:[[]]});
}
export function localTurnStamp(s:LocalSeries):LocalTurnStamp{return {id:s.snapshot.id,round:s.game.roundKey,turn:s.game.turn};}
function matches(s:LocalSeries,stamp:LocalTurnStamp){return s.snapshot.id===stamp.id&&s.game.roundKey===stamp.round&&s.game.turn===stamp.turn;}
export function selectLocalSeries(s:LocalSeries,stamp:LocalTurnStamp,target:number):LocalSeries{
 if(!matches(s,stamp))return s;
 const game=chooseLocalTarget(s.game,target);
 return game===s.game?s:{...s,game};
}
function appendMove(s:LocalSeries,game:LocalTacticalState,move:LocalMove):LocalSeries{
 const rounds=s.snapshot.rounds.map((log,i)=>i===s.snapshot.rounds.length-1?[...log,move]:log);
 return {...s,game,snapshot:{...s.snapshot,rounds},series:game.finished?localSeriesAfter(s.series,game):s.series};
}
export function answerLocalSeries(s:LocalSeries,stamp:LocalTurnStamp,target:number,correct:boolean):LocalSeries{
 if(!matches(s,stamp)||s.game.target!==target||typeof correct!=="boolean")return s;
 const game=resolveLocalTarget(s.game,stamp.turn,correct,stamp.round);
 return game===s.game?s:appendMove(s,game,{kind:"answer",target,correct});
}
export function passLocalSeries(s:LocalSeries,stamp:LocalTurnStamp):LocalSeries{
 if(!matches(s,stamp))return s;
 const game=passLocalTurn(s.game);
 return game===s.game?s:appendMove(s,game,{kind:"pass"});
}
export function rematchLocalSeries(s:LocalSeries,stamp:LocalTurnStamp):LocalSeries{
 if(!matches(s,stamp)||!s.game.finished||s.snapshot.rounds.length>=LOCAL_SERIES_MAX_ROUNDS)return s;
 return {...s,snapshot:{...s.snapshot,rounds:[...s.snapshot.rounds,[]]},game:fresh(s.snapshot.mode,s.game.roundKey+1)};
}
export function localSaveKey(account:string|undefined,mode:LocalTacticalMode):string{
 return "fanzeno:local-tactical:v1:"+(account?"account:"+encodeURIComponent(account):"guest")+":"+mode;
}
export function encodeLocalSave(s:LocalSeries,now:number):string{
 // Transient selected question, answer text and in-flight work are not saved.
 return JSON.stringify({savedAt:now,snapshot:s.snapshot});
}
export function decodeLocalSave(raw:string|null,mode:LocalTacticalMode,now:number):{session:LocalSeries;savedAt:number}|null{
 if(!raw||raw.length>LOCAL_SAVE_MAX_BYTES||!Number.isSafeInteger(now)||now<0)return null;
 try{
  const data:unknown=JSON.parse(raw);
  if(!plain(data)||!exact(data,["savedAt","snapshot"])||typeof data["savedAt"]!=="number"||
  !Number.isSafeInteger(data["savedAt"])||data["savedAt"]<0||data["savedAt"]>now+300000||now-data["savedAt"]>=LOCAL_SAVE_TTL_MS)return null;
  const session=replayLocalSeries(data["snapshot"]);
  return session&&session.snapshot.mode===mode?{session,savedAt:data["savedAt"]}:null;
 }catch{return null;}
}
/** Best-effort same-device conflict protection. Browser localStorage is not
 * a transactional database; do not replace an observed newer checkpoint. */
export type LocalStoragePort={getItem(key:string):string|null;setItem(key:string,value:string):void;removeItem(key:string):void};
export function updateLocalSave(storage:LocalStoragePort,key:string,expected:string|null,next:string|null):"saved"|"conflict"|"unavailable"{
 try{
  if(storage.getItem(key)!==expected)return "conflict";
  if(next===null)storage.removeItem(key);else storage.setItem(key,next);
  return "saved";
 }catch{return "unavailable";}
}
