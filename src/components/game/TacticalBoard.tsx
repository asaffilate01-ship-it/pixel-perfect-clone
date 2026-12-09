import {useState} from "react";
import {ChevronDown} from "lucide-react";
import {Button} from "@/components/ui/button";
import {tacticalLanding,tacticalWinningCells,type TacticalBoardMode,type TacticalToken} from "@/lib/tacticalBoard";
type Props={mode:TacticalBoardMode;board:readonly TacticalToken[];names:readonly [string,string];active:1|2;canSelect:boolean;selectedCell?:number|null;onSelect:(target:number)=>void};
export function TacticalBoard({mode,board,names,active,canSelect,selectedCell=null,onSelect}:Props){
 const [hover,setHover]=useState<number|null>(null);
 const four=mode==="connect-four",cols=four?7:3;
 const wins=new Set(tacticalWinningCells(board,mode));
 const preview=canSelect&&hover!==null?tacticalLanding(board,mode,hover):null;
 const legal=(target:number)=>canSelect&&tacticalLanding(board,mode,target)!==null;
 return <div className="rounded-2xl border border-border bg-gradient-to-b from-surface to-background p-3 shadow-xl sm:p-5">
  <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{four?"Connect Four":"Tic-Tac-Toe"}</p><div className="flex gap-3 text-xs"><span className="flex items-center gap-1.5"><span className="text-primary font-black">{four?"●":"X"}</span>{names[0]}</span><span className="flex items-center gap-1.5"><span className="text-gold font-black">{four?"◆":"O"}</span>{names[1]}</span></div></div>
  {four&&<div className="mb-2 grid grid-cols-7 gap-1.5" role="group" aria-label="Choose column">{Array.from({length:7},(_,i)=><Button type="button" key={i} variant="outline" className="min-h-11 min-w-0 p-0 focus-visible:ring-2" aria-label={`Drop in column ${i+1}`} disabled={!legal(i)} onMouseEnter={()=>setHover(i)} onMouseLeave={()=>setHover(null)} onFocus={()=>setHover(i)} onBlur={()=>setHover(null)} onClick={()=>{setHover(null);onSelect(i);}}><ChevronDown className="size-3.5" aria-hidden/>{i+1}</Button>)}</div>}
  <div className={`grid gap-1.5 rounded-xl border p-2 sm:gap-2 sm:p-3 ${four?"grid-cols-7 border-primary/25 bg-gradient-to-b from-[#25415d] to-[#14263e]":"grid-cols-3 border-border bg-background"}`} role="group" aria-label={four?"Connect Four board":"Tic-Tac-Toe board"}>
   {board.map((token,i)=>{
    const won=wins.has(i),selected=selectedCell===i,ghost=preview===i&&token===0;
    const owner=token===0?"Empty":names[token-1];
    const label=`Row ${Math.floor(i/cols)+1}, column ${i%cols+1}: ${owner}${won?", winning cell":""}${selected?", selected":""}`;
    const mark=token===1?(four?"●":"X"):token===2?(four?"◆":"O"):ghost?(active===1?(four?"●":"X"):(four?"◆":"O")):"";
    const cls=`relative grid aspect-square min-w-0 place-items-center border font-black tabular-nums motion-safe:transition-colors ${four?"rounded-full text-lg sm:text-3xl":"rounded-xl text-3xl sm:text-5xl"} ${token===1?"border-primary/70 bg-primary/25 text-primary shadow-inner":token===2?"border-gold/70 bg-gold/25 text-gold shadow-inner":four?"border-[#35516c] bg-[#101d30]":"border-border bg-surface"} ${won?"ring-2 ring-primary ring-offset-2 ring-offset-background":selected?"ring-2 ring-gold":ghost?"border-primary/80 text-muted-foreground":""}`;
    return four?<div key={i} role="img" aria-label={label} className={cls}>{mark}</div>:<button key={i} type="button" aria-label={label} aria-pressed={selected} disabled={!legal(i)} className={cls+" focus-visible:outline-2 focus-visible:outline-primary"} onFocus={()=>setHover(i)} onBlur={()=>setHover(null)} onMouseEnter={()=>setHover(i)} onMouseLeave={()=>setHover(null)} onClick={()=>{setHover(null);onSelect(i);}}>{mark}</button>;
   })}
  </div>
  <p className="mt-3 text-xs text-muted-foreground">{wins.size?"Winning line highlighted.":selectedCell!==null?"Answer the reserved question to claim the highlighted position.":canSelect?four?"Choose a column to reserve the lowest open position.":"Choose an empty square.":"Board is read-only until your next turn."}</p>
 </div>;
}
