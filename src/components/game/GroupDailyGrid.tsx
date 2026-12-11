import {useEffect,useRef,useState} from "react";
import {useQuery} from "@tanstack/react-query";
import {Check,Clock,Search,Trophy,X} from "lucide-react";
import {Button} from "@/components/ui/button";
import {searchAthletes,type AthleteOption} from "@/lib/fanzeno";
import {canSubmitGridCell,type GroupAction,type GroupRoom} from "@/lib/groupRace";

export function GroupDailyGrid({room,seconds,disabled,submit}:{room:GroupRoom;seconds:number;disabled:boolean;submit:(action:GroupAction)=>Promise<boolean>}){
 const [cell,setCell]=useState<number|null>(null);
 const [query,setQuery]=useState("");
 const [debounced,setDebounced]=useState("");
 const [chosen,setChosen]=useState<AthleteOption|null>(null);
 const request=useRef<{key:string;id:string}|null>(null);
 const gate=useRef(false);
 const active=room.status==="active"&&room.seat>0&&room.seats[room.seat-1]==="ready"&&seconds>0;
 const selected=cell!==null&&canSubmitGridCell(room,cell);
 useEffect(()=>{const t=setTimeout(()=>setDebounced(query.trim()),250);return()=>clearTimeout(t);},[query]);
 useEffect(()=>{if(cell!==null&&!canSubmitGridCell(room,cell)){setCell(null);setQuery("");setChosen(null);request.current=null;}},[room,cell]);
 const results=useQuery({queryKey:["group-grid-athletes",room.sportId,debounced],queryFn:()=>searchAthletes(debounced,room.sportId),enabled:active&&selected&&!chosen&&debounced.length>=2&&debounced===query.trim(),staleTime:60_000,retry:1});
 const chooseCell=(i:number)=>{
  if(disabled||gate.current||!active||!canSubmitGridCell(room,i))return;
  setCell(i);setQuery("");setDebounced("");setChosen(null);request.current=null;
 };
 const answer=async()=>{
  if(gate.current||disabled||!active||cell===null||!chosen||!canSubmitGridCell(room,cell))return;
  const key=room.id+":"+cell+":"+chosen.id;
  if(request.current?.key!==key)request.current={key,id:crypto.randomUUID()};
  gate.current=true;
  try{if(await submit({action:"grid_answer",roomId:room.id,cell,athleteId:chosen.id,requestId:request.current.id})){
   request.current=null;setCell(null);setChosen(null);setQuery("");
  }}finally{gate.current=false;}
 };
 if(room.status==="finished"&&room.reason==="cancelled")return <div className="game-card mt-4 p-4"><h4 className="text-xl font-semibold">Lobby cancelled</h4><p className="mt-2 text-sm text-muted-foreground">No completed match or score was recorded.</p></div>;
 if(!room.grid)return <div role="status" className="game-card mt-4 p-4 text-sm">No published board was started for this room.</div>;
 const grid=room.grid,score=room.board.filter(v=>v===2).length,attempted=room.board.filter(v=>v!==0).length;
 return <section className="mt-4 grid items-start gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]" aria-label="Simultaneous Daily 9 battle">
  <div className="min-w-0 rounded-2xl border border-border bg-gradient-to-b from-surface to-background p-3 shadow-lg sm:p-5">
   <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><div><p className="eyebrow">Shared grid · {grid.date}</p><h4 className="text-xl font-semibold">Your nine squares</h4><p className="text-xs text-muted-foreground">{attempted}/9 attempts · {score} correct</p></div><div className="rounded-xl border border-border bg-background px-3 py-2 text-right"><p className="flex items-center gap-1 text-xs text-muted-foreground"><Clock className="size-3" aria-hidden/> Shared clock</p><p className={`font-mono text-xl font-bold tabular-nums ${seconds<=15&&active?"text-destructive":"text-primary"}`}>{room.status==="finished"?"Closed":`${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,"0")}`}</p></div></div>
   <div className="grid grid-cols-[minmax(0,.85fr)_repeat(3,minmax(0,1fr))] items-stretch gap-1.5 sm:gap-2" role="group" aria-label="Daily 9 board">
    <div className="grid min-h-14 place-items-center rounded-lg border border-border bg-surface text-[.65rem] font-bold uppercase text-muted-foreground">Match both</div>
    {grid.cols.map((label,i)=><div key={"col"+i} className="grid min-h-14 place-items-center break-words rounded-lg border border-border bg-surface p-1.5 text-center text-[.68rem] font-semibold leading-tight sm:text-sm">{label}</div>)}
    {grid.rows.map((label,row)=><div key={"row"+row} className="contents"><div className="grid min-h-14 place-items-center break-words rounded-lg border border-border bg-surface p-1.5 text-center text-[.68rem] font-semibold leading-tight sm:text-sm">{label}</div>{[0,1,2].map(col=>{
     const i=row*3+col,value=room.board[i],on=cell===i;
     return <button type="button" key={i} aria-label={`${label} and ${grid.cols[col]}: ${value===2?"Correct":value===1?"Incorrect":"Unanswered"}`} aria-pressed={on} disabled={disabled||!active||value!==0} onClick={()=>chooseCell(i)} className={`grid aspect-square min-h-14 min-w-0 place-items-center rounded-xl border p-1 text-xs font-semibold focus-visible:outline-2 focus-visible:outline-primary sm:text-sm ${value===2?"border-primary/60 bg-primary/20 text-primary":value===1?"border-destructive/50 bg-destructive/10 text-destructive":on?"border-primary bg-primary/10 ring-2 ring-primary":"border-border bg-background hover:border-primary"}`}>{value===2?<Check className="size-6" aria-hidden/>:value===1?<X className="size-6" aria-hidden/>:on?"Selected":"Choose"}</button>;
    })}</div>)}
   </div>
   <p className="mt-3 text-xs text-muted-foreground">Each square can be answered once. Your individual board is private; the group sees only scores and attempt counts.</p>
  </div>
  <div className="game-card min-w-0 p-4">
   {room.status==="finished"?<><Trophy className="size-8 text-gold" aria-hidden/><p className="eyebrow mt-2">Battle complete</p><h4 className="mt-1 text-3xl font-semibold">{room.seats[room.seat-1]==="forfeited"?"You forfeited":room.winner===0?"Draw":room.winner===room.seat?"You win!":`Player ${room.winner} wins`}</h4><p className="mt-3 font-display text-3xl text-primary">{score}/9</p><p className="mt-2 text-sm text-muted-foreground">Highest correct score wins. Equal best scores draw. No global ranking or reward points.</p></>:!active?<p role="status" className="text-sm">{room.seats[room.seat-1]==="forfeited"?"You forfeited. You can watch the group scores.":"The common clock has ended. Await the server result."}</p>:attempted===9?<div role="status"><h4 className="text-xl font-semibold">Board complete</h4><p className="mt-2 text-sm text-muted-foreground">Your answers are locked. Wait for the remaining players or the shared deadline.</p></div>:cell===null?<><Search className="size-6 text-primary" aria-hidden/><h4 className="mt-2 text-xl font-semibold">Choose a square</h4><p className="mt-2 text-sm text-muted-foreground">Find a verified athlete who matches both criteria. Choose the exact athlete from search results, then submit.</p></>:<>
    <p className="eyebrow">Selected square</p><h4 className="mt-2 break-words text-lg font-semibold">{grid.rows[Math.floor(cell/3)]} × {grid.cols[cell%3]}</h4>
    <label className="mt-4 block text-sm font-semibold">Search athlete<input value={query} disabled={disabled||gate.current} maxLength={120} autoComplete="off" spellCheck={false} className="mt-1 min-h-12 w-full rounded-xl border border-border bg-background px-3 text-base" placeholder="Type at least 2 characters" onChange={e=>{setQuery(e.target.value);setChosen(null);request.current=null;}}/></label>
    {chosen?<div className="mt-3 rounded-xl border border-primary/30 bg-primary/10 p-3"><p className="font-semibold">{chosen.name}</p><p className="text-xs text-muted-foreground">Selected verified athlete</p></div>:query.trim().length>=2&&<div className="mt-3 space-y-2" aria-label="Athlete search results">{results.isError?<p role="alert" className="text-sm">Search unavailable. <button type="button" className="min-h-11 underline" onClick={()=>void results.refetch()}>Retry</button></p>:debounced!==query.trim()||results.isFetching?<p role="status" className="text-sm">Searching…</p>:results.data?.filter(a=>a.verified).length?results.data.filter(a=>a.verified).map(a=><Button key={a.id} type="button" variant="outline" disabled={disabled} className="min-h-11 h-auto w-full justify-start whitespace-normal text-left" onClick={()=>{setChosen(a);request.current=null;}}>{a.name}{a.countryCode?" · "+a.countryCode:""}</Button>):<p className="text-sm text-muted-foreground">No verified athlete found. Try another spelling.</p>}</div>}
    <div className="mt-4 flex flex-wrap gap-2"><Button className="min-h-12 flex-1" disabled={disabled||!chosen||!selected} onClick={()=>void answer()}>Submit answer</Button><Button variant="outline" disabled={disabled} onClick={()=>{setCell(null);setChosen(null);setQuery("");request.current=null;}}>Cancel</Button></div>
   </>}
   <p className="mt-4 border-t border-border pt-3 text-xs text-muted-foreground">Friendly unranked battle on an existing public puzzle. Players may have seen the puzzle before; this is not a protected tournament question set.</p>
  </div>
 </section>;
}
