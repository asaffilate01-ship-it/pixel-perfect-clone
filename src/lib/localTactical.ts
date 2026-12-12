import { connectWinner, dropToken, ticWinner, type Side } from "./matchEngine.ts";
export type LocalTacticalMode="connect-four"|"tic-tac-toe";
export type LocalTacticalState={mode:LocalTacticalMode;roundKey:number;board:(Side|null)[];seat:Side;turn:number;target:number|null;finished:boolean;winner:Side|null};
export function newLocalTactical(mode:LocalTacticalMode,startingSeat:Side="me",roundKey=0):LocalTacticalState{return {mode,roundKey,board:Array(mode==="connect-four"?42:9).fill(null),seat:startingSeat,turn:1,target:null,finished:false,winner:null};}
export function chooseLocalTarget(s:LocalTacticalState,target:number):LocalTacticalState{
 if(s.finished||s.target!==null||!Number.isInteger(target)||target<0)return s;
 const legal=s.mode==="connect-four"?!!dropToken(s.board,target,s.seat):target<9&&s.board[target]===null;
 return legal?{...s,target}:s;
}
export function resolveLocalTarget(s:LocalTacticalState,turn:number,correct:boolean,roundKey=s.roundKey):LocalTacticalState{
 if(s.finished||s.roundKey!==roundKey||s.turn!==turn||s.target===null)return s;
 let board=s.board;
 if(correct){
   if(s.mode==="connect-four"){const next=dropToken(board,s.target,s.seat);if(!next)return s;board=next.board;}
   else {if(board[s.target]!==null)return s;board=[...board];board[s.target]=s.seat;}
 }
 const winner=s.mode==="connect-four"?connectWinner(board):ticWinner(board);
 return {...s,board,target:null,seat:s.seat==="me"?"them":"me",turn:s.turn+1,finished:!!winner||board.every(Boolean)||s.turn>=120,winner};
}
export function passLocalTurn(s:LocalTacticalState):LocalTacticalState{
 if(s.finished||s.target!==null)return s;
 return {...s,seat:s.seat==="me"?"them":"me",turn:s.turn+1,finished:s.turn>=120};
}

export function localSeriesAfter(series:{first:number;second:number;draws:number},state:LocalTacticalState){
 if(!state.finished)return series;
 return {first:series.first+Number(state.winner==="me"),second:series.second+Number(state.winner==="them"),draws:series.draws+Number(state.winner===null)};
}
