import { canSetupDart, legalDoubleCheckout, resolveDartVisit, type DartChoice, type DartVisit } from "./boardPlaySafety.ts";
import { gridDifficulty, gridIdOrUndefined } from "./gridSessionSafety.ts";
import { LOCAL_SAVE_MAX_BYTES, LOCAL_SAVE_TTL_MS } from "./localTacticalSeries.ts";

export const QUESTION_BOARD_MODES = ["territory","501","draft","bingo","tower","cards"] as const;
export type BoardMode = typeof QUESTION_BOARD_MODES[number];
export const BOARD_MODE_NAMES: Record<BoardMode,string> = {
  territory:"Territory", "501":"Sports 501", draft:"Draft Five", bingo:"Sports Bingo",
  tower:"Category Tower", cards:"Stat Cards",
};
export const BOARD_DART_SCORES = [25,40,50,60] as const;
/** Bound local replay and never represent an unfinished practice as a victory. */
export const BOARD_TURN_LIMIT = 1000;
export type BoardChoice = {target:number; sportId:string; difficulty:number; dart:"score"|"setup"|"checkout"|null};
export type BoardEvent = BoardChoice & {correct:boolean};
export type BoardSnapshot = {version:1;id:string;mode:BoardMode;events:BoardEvent[]};
export type BoardRun = {
  snapshot:BoardSnapshot; mine:number[]; rival:number[]; squad:number[];
  visit:DartVisit; towerLevel:number; cardWins:number; lives:number; misses:number;
  status:"playing"|"won"|"lost"|"limit"; feedback:string|null;
};
export type BoardStamp = {id:string;step:number};
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==="object"&&!Array.isArray(v);
const exact=(v:Record<string,unknown>,keys:string[])=>Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const idOk=(id:unknown):id is string=>typeof id==="string"&&gridIdOrUndefined(id)===id;
export function isBoardMode(mode:unknown):mode is BoardMode {
  return typeof mode==="string"&&(QUESTION_BOARD_MODES as readonly string[]).includes(mode);
}
export function boardHasLine(cells:readonly number[]):boolean {
  const marked=new Set(cells);
  const lines=Array.from({length:4},(_,n)=>[0,1,2,3].map(c=>n*4+c))
    .concat(Array.from({length:4},(_,n)=>[0,1,2,3].map(r=>r*4+n)),[[0,5,10,15],[3,6,9,12]]);
  return lines.some(line=>line.every(i=>marked.has(i)));
}
export function createBoardRun(id:string,mode:BoardMode):BoardRun|null {
  if(!idOk(id)||!isBoardMode(mode))return null;
  return {snapshot:{version:1,id,mode,events:[]},mine:[],rival:[],squad:[],
    visit:{remaining:501,visitStart:501,visitQuestion:0,visitScore:0},
    towerLevel:0,cardWins:0,lives:mode==="tower"?3:2,misses:0,status:"playing",feedback:null};
}
export function boardStamp(run:BoardRun):BoardStamp {
  return {id:run.snapshot.id,step:run.snapshot.events.length};
}
function dartChoice(event:BoardChoice):DartChoice|null {
  if(event.dart==="setup")return {kind:"setup"};
  if(event.dart==="checkout")return {kind:"checkout"};
  const value=BOARD_DART_SCORES[event.target];
  return event.dart==="score"&&value!==undefined?{kind:"score",value}:null;
}
export function validBoardChoice(run:BoardRun,choice:BoardChoice):boolean {
  if(run.status!=="playing"||!Number.isInteger(choice.target)||choice.target<0||
     !idOk(choice.sportId)||typeof choice.difficulty!=="number"||gridDifficulty(choice.difficulty)===undefined)return false;
  const {target,dart}=choice,mode=run.snapshot.mode;
  if(mode==="501")return target===choice.difficulty-1&&target<4&&
    (dart==="score"||dart==="setup"&&canSetupDart(run.visit.remaining)||dart==="checkout"&&legalDoubleCheckout(run.visit.remaining));
  if(dart!==null)return false;
  if(mode==="territory")return target<19&&!run.mine.includes(target)&&!run.rival.includes(target);
  if(mode==="bingo")return target<16&&!run.mine.includes(target);
  if(mode==="draft")return target<5&&!run.squad.includes(target);
  return target===run.snapshot.events.length;
}
/** Local board progression only. A correct flag here never creates or restores server XP or ranked scores. */
export function applyBoardEvent(run:BoardRun,stamp:BoardStamp,event:BoardEvent):BoardRun {
  if(stamp.id!==run.snapshot.id||stamp.step!==run.snapshot.events.length||typeof event.correct!=="boolean"||!validBoardChoice(run,event))return run;
  const mode=run.snapshot.mode,target=event.target,correct=event.correct;
  const next:BoardRun={...run,snapshot:{...run.snapshot,events:[...run.snapshot.events,{target,sportId:event.sportId,difficulty:event.difficulty,dart:event.dart,correct}]},
    misses:run.misses+Number(!correct),feedback:correct?"Correct":"Not this time"};
  if(mode==="territory") {
    if(correct)next.mine=[...run.mine,target];else next.rival=[...run.rival,target];
    next.status=next.mine.length>=10?"won":next.rival.length>=10?"lost":"playing";
  }
  if(mode==="bingo"){
    if(correct)next.mine=[...run.mine,target];
    if(boardHasLine(next.mine))next.status="won";
  }
  if(mode==="draft"){
    if(correct)next.squad=[...run.squad,target];
    if(next.squad.length===5)next.status="won";
  }
  if(mode==="tower"||mode==="cards"){
    if(correct){if(mode==="tower")next.towerLevel++;else next.cardWins++;}
    else next.lives--;
    next.status=next.towerLevel>=8||next.cardWins>=10?"won":next.lives===0?"lost":"playing";
  }
  if(mode==="501"){
    const choice=dartChoice(event);
    if(!choice)return run;
    const result=resolveDartVisit(run.visit,choice,correct);
    if(!result)return run;
    next.visit=result.state;
    next.feedback=result.kind==="checkout"?(run.visit.remaining===50?"Checkout! Bullseye — game won.":"Checkout! Double "+run.visit.remaining/2+" — game won."):
      result.kind==="bust"?"Bust — the visit returns to "+run.visit.visitStart+". Finish exactly on a double.":
      result.visitEnded?"Visit complete · "+(run.visit.visitScore+result.value)+" scored · "+result.state.remaining+" remaining.":
      result.kind==="miss"?"Miss · no score for this question.":"Correct · "+result.value+" scored.";
    if(result.state.remaining===0)next.status="won";
  }
  if(next.status==="playing"&&next.snapshot.events.length>=BOARD_TURN_LIMIT)next.status="limit";
  return next;
}
function parseEvent(value:unknown):BoardEvent|null {
  if(!record(value)||!exact(value,["target","sportId","difficulty","dart","correct"])||
     typeof value["target"]!=="number"||!idOk(value["sportId"])||typeof value["difficulty"]!=="number"||
     typeof value["correct"]!=="boolean"||!(value["dart"]===null||value["dart"]==="score"||value["dart"]==="setup"||value["dart"]==="checkout"))return null;
  return {target:value["target"],sportId:value["sportId"],difficulty:value["difficulty"],dart:value["dart"],correct:value["correct"]};
}
export function replayBoardRun(raw:unknown,mode:BoardMode):BoardRun|null {
  if(!record(raw)||!exact(raw,["version","id","mode","events"])||raw["version"]!==1||raw["mode"]!==mode||
     !idOk(raw["id"])||!Array.isArray(raw["events"])||raw["events"].length>BOARD_TURN_LIMIT)return null;
  const initial=createBoardRun(raw["id"],mode);
  if(!initial)return null;
  let run:BoardRun=initial;
  for(const rawEvent of raw["events"]){
    const event=parseEvent(rawEvent);
    if(!event)return null;
    const next=applyBoardEvent(run,boardStamp(run),event);
    if(next===run)return null;
    run=next;
  }
  return run;
}
export function boardSaveKey(accountId:string|undefined,mode:BoardMode):string {
  return "fanzeno:question-board:v1:"+(accountId?"account:"+encodeURIComponent(accountId):"guest")+":"+mode;
}
export function encodeBoardSave(snapshot:BoardSnapshot,now:number):string {
  return JSON.stringify({savedAt:now,snapshot});
}
export function decodeBoardSave(raw:string|null,mode:BoardMode,now:number):{session:BoardRun;savedAt:number}|null {
  if(!raw||raw.length>LOCAL_SAVE_MAX_BYTES||!Number.isSafeInteger(now)||now<0)return null;
  try {
    const data:unknown=JSON.parse(raw);
    if(!record(data)||!exact(data,["savedAt","snapshot"])||typeof data["savedAt"]!=="number"||
      !Number.isSafeInteger(data["savedAt"])||data["savedAt"]<0||data["savedAt"]>now+300000||
      now-data["savedAt"]>=LOCAL_SAVE_TTL_MS)return null;
    const session=replayBoardRun(data["snapshot"],mode);
    return session?{session,savedAt:data["savedAt"]}:null;
  }catch{return null;}
}
export function boardResumeSummary(run:BoardRun):string {
  if(run.status==="won")return "Completed · won";
  if(run.status==="lost")return "Completed · lost";
  if(run.status==="limit")return "Practice limit reached";
  switch(run.snapshot.mode){
    case "territory":return run.mine.length+"–"+run.rival.length+" zones";
    case "501":return run.visit.remaining+" remaining";
    case "draft":return run.squad.length+"/5 signed";
    case "bingo":return run.mine.length+"/16 marked";
    case "tower":return run.towerLevel+"/8 levels · "+run.lives+" lives";
    case "cards":return run.cardWins+"/10 cards · "+run.lives+" lives";
  }
}
