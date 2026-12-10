import {useState} from "react";
import {Button} from "@/components/ui/button";
import {LudoBoard,SnakesBoard} from "@/components/game/RaceBoards";
import {legalTacticalTarget,type TacticalRoom} from "@/lib/tacticalRooms";
import {LOCAL_LUDO_HOME} from "@/lib/localRaceRules";
import {ShieldCheck} from "lucide-react";

const COLORS=["#e45353","#36a36c"] as const;
const cells=Array.from({length:100},(_,i)=>{
 const row=9-Math.floor(i/10),col=i%10;
 return row*10+(row%2===0?col+1:10-col);
});
export function PrivateRaceBoard({room,canMove,onReserve}:{room:TacticalRoom;canMove:boolean;onReserve:(target:number,stride:5|6)=>void}){
 const [stride,setStride]=useState<5|6>(6);
 const ludo=room.mode==="ludo-four";
 if(!ludo&&room.mode!=="snakes-race")return null;
 const players=([0,1] as const).map(i=>{
   const tokens=ludo?room.board.slice(i*4,i*4+4):[room.board[i]!];
   return {seat:i,tokens,position:Math.max(...tokens),tokenStyle:"pawn" as const,tokenColor:COLORS[i]};
 });
 const mine=players[room.seat-1]!;
 const name=(seat:number)=>seat===room.seat?"You":"Opponent";
 const selected=room.question?room.question.target-1:null;
 return <section className="min-w-0 rounded-2xl border border-border bg-gradient-to-b from-surface to-background p-3 shadow-xl sm:p-5" aria-label="Secure race board">
  <div className="mb-4 flex items-center justify-between gap-2"><div><p className="eyebrow">Answer-powered race</p><h4 className="text-lg font-semibold">{ludo?"Race all four tokens home":"Race to square 100"}</h4></div><ShieldCheck className="size-5 shrink-0 text-primary" aria-hidden/></div>
  <div className="mx-auto max-w-lg">{ludo?<LudoBoard players={players} online={false}/>:<SnakesBoard cells={cells} players={players}/>}</div>
  <div className="mt-4 grid gap-2 sm:grid-cols-2">{players.map((p,i)=>{
   const home=p.tokens.filter(t=>t===LOCAL_LUDO_HOME).length;
   return <div key={i} className={`rounded-xl border p-3 ${room.status==="active"&&room.activeSeat===i+1?"border-primary/60 bg-primary/10":"border-border bg-background/60"}`}><div className="flex items-center justify-between gap-2"><p className="flex items-center gap-2 text-sm font-semibold"><span className="size-3 rounded-full" style={{background:p.tokenColor}} aria-hidden/>{name(i+1)}</p><span className="text-xs text-muted-foreground">{room.status==="active"&&room.activeSeat===i+1?"Active turn":"—"}</span></div><p className="mt-2 font-display text-2xl tabular-nums">{ludo?`${home}/4 home`:`${p.position}/100`}</p>{ludo&&<div className="mt-2 grid grid-cols-4 gap-1">{p.tokens.map((t,j)=><span key={j} title={`Token ${j+1}: ${t===0?"yard":t===57?"home":t}`} className={`rounded-lg border px-1 py-1.5 text-center text-xs ${t===57?"border-primary/40 text-primary":"border-border text-muted-foreground"}`}>{t===0?"Yard":t===57?"Home":t}</span>)}</div>}<div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary motion-safe:transition-all" style={{width:`${ludo?home*25:p.position}%`}}/></div></div>;
  })}</div>
  {room.status==="active"&&<div className="mt-4 rounded-xl border border-border p-3"><p className="text-sm font-semibold">{room.activeSeat===room.seat?ludo?"Choose your token":"Reserve your race question":"Waiting for your opponent"}</p><p className="mt-1 text-xs text-muted-foreground">{ludo?"Select five or six spaces before answering; a six is needed to enter from the yard. Safe squares protect rivals; excess movement at home is discarded.":"Select five or six spaces before answering; one snake or ladder is applied on landing."} Wrong answers or passes move zero. Turns always alternate.</p>
  {room.activeSeat===room.seat&&<><div className="mt-3 flex flex-wrap items-center gap-2" role="group" aria-label="Choose movement before answering"><span className="text-xs text-muted-foreground">Movement on a correct answer:</span>{([5,6] as const).map(n=><Button key={n} type="button" size="sm" variant={(room.question?.stride??stride)===n?"default":"outline"} aria-pressed={(room.question?.stride??stride)===n} disabled={!canMove||!!room.question} className="min-h-11" onClick={()=>setStride(n)}>{n} spaces</Button>)}</div><div className={`mt-3 grid gap-2 ${ludo?"grid-cols-2 sm:grid-cols-4":"grid-cols-1"}`}>{mine.tokens.map((pos,i)=><Button key={i} type="button" variant={selected===(ludo?(room.seat-1)*4+i:room.seat-1)?"default":"outline"} className="h-auto min-h-12 flex-col whitespace-normal py-2" disabled={!canMove||!legalTacticalTarget(room,i,stride)} onClick={()=>onReserve(i,stride)}>{ludo?<><span>Token {i+1}</span><span className="text-xs">{pos===0?stride===6?"Enter track":"Needs six":pos===57?"Home":`Square ${pos}`}</span></>:"Answer to advance"}</Button>)}</div></>}</div>}
 </section>;
}
