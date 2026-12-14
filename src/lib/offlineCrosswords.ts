import {buildCrosswordLayout,type CrosswordEntry} from "./crosswordPlay.ts";
export type OfflineCrossword={size:number;label:string;entries:CrosswordEntry[]};
/** Small authored practice boards; each crossing is explicitly numbered and
 * no hidden adjacent word is required. No online/ranked score is recorded. */
export const OFFLINE_CROSSWORDS:OfflineCrossword[]=[
 {size:9,label:"Mixed sports",entries:[
  {answer:"WICKET",clue:"A dismissal target in cricket",row:3,col:1},
  {answer:"SKI",clue:"Equipment used to glide across snow",row:2,col:4,vertical:true},
  {answer:"TENNIS",clue:"Sport played at Wimbledon",row:3,col:6,vertical:true},
  {answer:"RINK",clue:"A prepared surface for ice skating",row:5,col:4},
 ]},
 {size:9,label:"Sports basics",entries:[
  {answer:"RUGBY",clue:"Sport with tries and scrums",row:3,col:2},
  {answer:"RUN",clue:"A cricket score or a sprint",row:3,col:2,vertical:true},
  {answer:"GOAL",clue:"A scoring target in football",row:3,col:4,vertical:true},
  {answer:"YARD",clue:"Three-foot distance unit in gridiron football",row:3,col:6,vertical:true},
 ]},
 {size:9,label:"Race day",entries:[
  {answer:"TRACK",clue:"Surface used for a running or motor race",row:2,col:3},
  {answer:"TRY",clue:"Five-point score in rugby union",row:2,col:3,vertical:true},
  {answer:"ACE",clue:"A serve the opponent cannot touch in tennis",row:2,col:5,vertical:true},
  {answer:"KICK",clue:"A strike of a ball with the foot",row:2,col:7,vertical:true},
 ]}
];
export function offlineCrossword(version:number):OfflineCrossword{
 const puzzle=OFFLINE_CROSSWORDS[Math.abs(Math.trunc(version))%OFFLINE_CROSSWORDS.length]??OFFLINE_CROSSWORDS[0]!;
 if(!buildCrosswordLayout(puzzle.entries,puzzle.size))throw Error("Invalid bundled crossword");
 return puzzle;
}
