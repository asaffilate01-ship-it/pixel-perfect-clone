/** Local Quiz Ludo rules. Online rooms currently use the server-owned single-counter variant. */
export const LOCAL_LUDO_HOME=57;
const TRACK=52;
const OFFSETS=[0,13,26,39] as const;
export type RaceMove=5|6;
export function ludoTrackIndex(seat:number,position:number):number|null{
  if(!Number.isInteger(seat)||seat<0||seat>3||!Number.isInteger(position)||position<1||position>51)return null;
  return (OFFSETS[seat]!+position-1)%TRACK;
}
export function localLudoChoices(tokens:readonly number[],move:RaceMove):number[]{
  if(tokens.length!==4||tokens.some(v=>!Number.isInteger(v)||v<0||v>LOCAL_LUDO_HOME)||(move!==5&&move!==6))return [];
  return tokens.flatMap((v,i)=>(v===0?move===6:v<LOCAL_LUDO_HOME)?[i]:[]);
}
export type LocalLudoPlayer={tokens:number[];position:number};
export function applyLocalLudoMove<T extends LocalLudoPlayer>(players:readonly T[],seat:number,tokenIndex:number,move:RaceMove,safeTrack:ReadonlySet<number>):{players:T[];captured:number;landed:number}|null{
  if(players.length<2||players.length>4||!Number.isInteger(seat)||seat<0||seat>=players.length||!Number.isInteger(tokenIndex))return null;
  if(players.some(p=>p.tokens.length!==4||p.tokens.some(v=>!Number.isInteger(v)||v<0||v>LOCAL_LUDO_HOME)))return null;
  const player=players[seat]!;
  if(!localLudoChoices(player.tokens,move).includes(tokenIndex))return null;
  const before=player.tokens[tokenIndex]!;
  // Answer-powered movement is capped at home. Unused movement is discarded.
  // Exact dice-style finishing with only 5/6 awards could strand a token forever.
  const landed=before===0?1:Math.min(LOCAL_LUDO_HOME,before+move);
  const cell=ludoTrackIndex(seat,landed);
  let captured=0;
  const next=players.map((p,i)=>{
    let tokens=[...p.tokens];
    if(i===seat)tokens[tokenIndex]=landed;
    else if(cell!==null&&!safeTrack.has(cell+1)){
      tokens=tokens.map(v=>{
        if(ludoTrackIndex(i,v)===cell){captured++;return 0;}
        return v;
      });
    }
    return {...p,tokens,position:Math.max(...tokens)};
  });
  return {players:next,captured,landed};
}
export function snakesLanding(position:number,move:0|RaceMove,jumps:Readonly<Record<number,number>>):number{
  if(!Number.isInteger(position)||position<0||position>100||(move!==0&&move!==5&&move!==6))throw Error("Invalid race move");
  if(!move||position===100)return position;
  const landing=Math.min(100,position+move);
  const jump=jumps[landing];
  return typeof jump==="number"&&Number.isInteger(jump)&&jump>=1&&jump<=100?jump:landing;
}
