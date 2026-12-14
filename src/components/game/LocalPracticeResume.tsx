import {useEffect,useState} from "react";
import {Link} from "@tanstack/react-router";
import {History} from "lucide-react";
import {Button} from "@/components/ui/button";
import {decodeLocalSave,localSaveKey,type LocalSeries} from "@/lib/localTacticalSeries";
import type {LocalTacticalMode} from "@/lib/localTactical";
type Offer={mode:LocalTacticalMode;session:LocalSeries;savedAt:number};
/** Account/guest-scoped, read-only discovery. Never show saved player names
 * outside the explicitly opened local match. No storage writes or network. */
export function LocalPracticeResume({accountId}:{accountId?:string|undefined}){
 const [offers,setOffers]=useState<Offer[]>([]);
 useEffect(()=>{
  const refresh=()=>{
   try{
    const now=Date.now();
    const next=(["connect-four","tic-tac-toe"] as const).flatMap(mode=>{
     const item=decodeLocalSave(window.localStorage.getItem(localSaveKey(accountId,mode)),mode,now);
     return item?[{mode,...item}]:[];
    });
    setOffers(next.sort((a,b)=>b.savedAt-a.savedAt));
   }catch{setOffers([]);}
  };
  refresh();window.addEventListener("storage",refresh);window.addEventListener("focus",refresh);
  return()=>{window.removeEventListener("storage",refresh);window.removeEventListener("focus",refresh);};
 },[accountId]);
 if(!offers.length)return null;
 return <section aria-label="Resume local practice" className="panel mt-4 space-y-3 p-4 sm:p-5">
  <div className="flex items-center gap-2"><History className="size-5 text-primary" aria-hidden/><h2 className="text-lg font-semibold">Continue on this device</h2></div>
  <p className="text-xs text-muted-foreground">Your saved same-device practice. Separate from account points and online matches.</p>
  <div className="grid gap-2 sm:grid-cols-2">{offers.map(({mode,session})=><div key={mode} className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-xl border border-border p-3">
   <div><p className="font-semibold text-sm">{mode==="connect-four"?"Connect Four":"Tic-Tac-Toe"}</p><p className="text-xs text-muted-foreground">Round {session.game.roundKey} · {session.game.finished?"Ready for rematch":"Turn "+session.game.turn}</p></div>
   <Button asChild variant="outline" className="min-h-11"><Link to="/arcade/connect-four" search={{session:"local",game:mode}}>Resume</Link></Button>
  </div>)}</div>
 </section>;
}
