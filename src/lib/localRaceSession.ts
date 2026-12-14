import {applyLocalLudoMove,localLudoChoices,snakesLanding,type RaceMove} from "./localRaceRules.ts";
import {JUMPS,LUDO_HOME,LUDO_SAFE} from "./raceGeometry.ts";
import {gridIdOrUndefined} from "./gridSessionSafety.ts";
import {LOCAL_SAVE_TTL_MS,LOCAL_SAVE_MAX_BYTES} from "./localTacticalSeries.ts";

export type LocalRaceMode="ludo"|"snakes";
export const LOCAL_RACE_TURN_LIMIT=600;
export const RACE_COLORS=["#EF4444","#22C55E","#FACC15","#3B82F6","#A855F7","#F97316","#14B8A6","#EC4899"] as const;
export const RACE_STYLES=["pawn","orb","gem","crown"] as const;
const AVATAR_IDS=["captain","playmaker","striker","champion","ace","racer","legend","challenger","veteran","maverick","rookie","allstar"];
export type RaceSeat={name:string;avatar:string;sportId:string;tokenStyle:typeof RACE_STYLES[number];tokenColor:string};
export type LocalRacePlayer=RaceSeat&{position:number;tokens:number[];categoryKey:null};
export type RaceEvent={kind:"answer";move:0|RaceMove}|{kind:"token";index:number};
export type RaceSnapshot={version:1;id:string;mode:LocalRaceMode;seats:RaceSeat[];events:RaceEvent[]};
export type LocalRaceState={snapshot:RaceSnapshot;players:LocalRacePlayer[];turn:number;turnNumber:number;pendingMove:RaceMove|null;winner:number|null;finished:boolean;notice:string};
export type RaceStamp={id:string;step:number};
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==="object"&&!Array.isArray(v);
const exact=(v:Record<string,unknown>,keys:string[])=>Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const validId=(v:unknown):v is string=>typeof v==="string"&&gridIdOrUndefined(v)===v;
const modeOk=(v:unknown):v is LocalRaceMode=>v==="ludo"||v==="snakes";
const nameOk=(v:unknown):v is string=>typeof v==="string"&&v.length>=1&&v.length<=24&&v.trim()===v&&!/[\u0000-\u001f\u007f]/.test(v);
function seatFrom(v:unknown):RaceSeat|null{
 if(!record(v)||!exact(v,["name","avatar","sportId","tokenStyle","tokenColor"])||!nameOk(v["name"])||!validId(v["sportId"])||
 typeof v["avatar"]!=="string"||!AVATAR_IDS.includes(v["avatar"])||
 typeof v["tokenStyle"]!=="string"||!RACE_STYLES.some(s=>s===v["tokenStyle"])||typeof v["tokenColor"]!=="string"||!RACE_COLORS.some(c=>c===v["tokenColor"]))return null;
 return {name:v["name"],avatar:v["avatar"],sportId:v["sportId"],tokenStyle:v["tokenStyle"] as RaceSeat["tokenStyle"],tokenColor:v["tokenColor"]};
}
function initial(id:string,mode:LocalRaceMode,seats:RaceSeat[]):LocalRaceState{
 return {snapshot:{version:1,id,mode,seats,events:[]},players:seats.map(s=>({...s,categoryKey:null,position:0,tokens:[0,0,0,0]})),turn:0,turnNumber:1,pendingMove:null,winner:null,finished:false,notice:""};
}
function append(s:LocalRaceState,event:RaceEvent,change:Partial<Omit<LocalRaceState,"snapshot">>):LocalRaceState{
 return {...s,...change,snapshot:{...s.snapshot,events:[...s.snapshot.events,event]}};
}
function finishTurn(s:LocalRaceState,event:RaceEvent,players:LocalRacePlayer[],winner:number|null,again:boolean,notice:string):LocalRaceState{
 const finished=winner!==null||s.turnNumber>=LOCAL_RACE_TURN_LIMIT;
 return append(s,event,{players,winner,finished,pendingMove:null,turn:finished?s.turn:again?s.turn:(s.turn+1)%players.length,turnNumber:s.turnNumber+1,notice});
}
export function raceStamp(s:LocalRaceState):RaceStamp{return {id:s.snapshot.id,step:s.snapshot.events.length};}
function matches(s:LocalRaceState,stamp:RaceStamp){return !s.finished&&s.snapshot.id===stamp.id&&s.snapshot.events.length===stamp.step;}
export function answerRace(s:LocalRaceState,stamp:RaceStamp,move:0|RaceMove):LocalRaceState{
 if(!matches(s,stamp)||s.pendingMove!==null||![0,5,6].includes(move))return s;
 const active=s.players[s.turn];if(!active)return s;
 const event:RaceEvent={kind:"answer",move};
 if(move===0)return finishTurn(s,event,s.players,null,false,active.name+": no movement. Next player.");
 if(s.snapshot.mode==="ludo"){
  if(!localLudoChoices(active.tokens,move).length)return finishTurn(s,event,s.players,null,false,active.name+" earned "+move+", but no token can move. Next player.");
  return append(s,event,{pendingMove:move,notice:active.name+" earned "+move+". Choose a legal token."});
 }
 const landed=snakesLanding(active.position,move,JUMPS),raw=Math.min(100,active.position+move);
 const players=s.players.map((p,i)=>i===s.turn?{...p,position:landed}:p);
 return finishTurn(s,event,players,landed===100?s.turn:null,move===6,active.name+": +"+move+", square "+landed+(landed>raw?" · ladder!":landed<raw?" · snake!":"")+".");
}
export function chooseRaceToken(s:LocalRaceState,stamp:RaceStamp,index:number):LocalRaceState{
 if(!matches(s,stamp)||s.snapshot.mode!=="ludo"||s.pendingMove===null)return s;
 const move=s.pendingMove,result=applyLocalLudoMove(s.players,s.turn,index,move,LUDO_SAFE);
 if(!result)return s;
 const winner=result.players[s.turn]!.tokens.every(v=>v===LUDO_HOME)?s.turn:null;
 return finishTurn(s,{kind:"token",index},result.players,winner,move===6,s.players[s.turn]!.name+" moved token "+(index+1)+(result.captured?" · captured "+result.captured+" rival token"+(result.captured===1?"":"s"):"")+".");
}
export function createLocalRace(id:string,mode:LocalRaceMode,seats:readonly RaceSeat[]):LocalRaceState|null{
 if(!validId(id)||!modeOk(mode)||seats.length<2||seats.length>4)return null;
 const clean=seats.map((s,i)=>seatFrom({...s,name:s.name.trim().replace(/[\u0000-\u001f\u007f]/g,"").slice(0,24).trim()||"Player "+(i+1)}));
 return clean.every((s):s is RaceSeat=>s!==null)?initial(id,mode,clean):null;
}
/** Rebuild positions, captures and earned movement from events. A checkpoint
 * between an answer and Ludo token selection retains the earned move. */
export function replayLocalRace(raw:unknown):LocalRaceState|null{
 if(!record(raw)||!exact(raw,["version","id","mode","seats","events"])||raw["version"]!==1||!validId(raw["id"])||!modeOk(raw["mode"])||
 !Array.isArray(raw["seats"])||raw["seats"].length<2||raw["seats"].length>4||!Array.isArray(raw["events"])||raw["events"].length>LOCAL_RACE_TURN_LIMIT*2)return null;
 const seats=raw["seats"].map(seatFrom);
 if(!seats.every((s):s is RaceSeat=>s!==null))return null;
 let s=initial(raw["id"],raw["mode"],seats);
 for(const event of raw["events"]){
  if(!record(event)||s.finished)return null;
  let next=s;
  if(event["kind"]==="answer"&&exact(event,["kind","move"])&&(event["move"]===0||event["move"]===5||event["move"]===6))next=answerRace(s,raceStamp(s),event["move"]);
  else if(event["kind"]==="token"&&exact(event,["kind","index"])&&typeof event["index"]==="number"&&Number.isInteger(event["index"]))next=chooseRaceToken(s,raceStamp(s),event["index"]);
  if(next===s)return null;s=next;
 }
 return s;
}
export function localRaceSaveKey(account:string|undefined,mode:LocalRaceMode){return "fanzeno:local-race:v1:"+(account?"account:"+encodeURIComponent(account):"guest")+":"+mode;}
export function encodeRaceSave(s:LocalRaceState,now:number){return JSON.stringify({savedAt:now,snapshot:s.snapshot});}
export function decodeRaceSave(raw:string|null,mode:LocalRaceMode,now:number):{session:LocalRaceState;savedAt:number}|null{
 if(!raw||raw.length>LOCAL_SAVE_MAX_BYTES||!Number.isSafeInteger(now)||now<0)return null;
 try{
  const data:unknown=JSON.parse(raw);
  if(!record(data)||!exact(data,["savedAt","snapshot"])||typeof data["savedAt"]!=="number"||!Number.isSafeInteger(data["savedAt"])||data["savedAt"]<0||data["savedAt"]>now+300000||now-data["savedAt"]>=LOCAL_SAVE_TTL_MS)return null;
  const session=replayLocalRace(data["snapshot"]);
  return session&&session.snapshot.mode===mode?{session,savedAt:data["savedAt"]}:null;
 }catch{return null;}
}

/** A legacy online room's finish screen is a display-only projection. Never
 * infer a winner from incomplete, invalid or ambiguous position data. */
export function confirmedRaceWinner(mode:LocalRaceMode,players:readonly {position:number}[]):number|null{
 if(players.length<2||players.length>4)return null;
 const finish=mode==="ludo"?LUDO_HOME:100;
 if(players.some(p=>!Number.isInteger(p.position)||p.position<0||p.position>finish))return null;
 const winners=players.flatMap((p,i)=>p.position===finish?[i]:[]);
 return winners.length===1?winners[0]!:null;
}
