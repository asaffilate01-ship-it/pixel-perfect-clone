import {useEffect,useState} from "react";
import {Link} from "@tanstack/react-router";
import {History} from "lucide-react";
import {Button} from "@/components/ui/button";
import {decodeLocalSave,localSaveKey} from "@/lib/localTacticalSeries";
import {decodeRaceSave,localRaceSaveKey} from "@/lib/localRaceSession";
import {decodeCrosswordSave,crosswordSaveKey} from "@/lib/crosswordCheckpoint";
import {decodeMastermindSave,mastermindSaveKey,mastermindPhase,mastermindRemaining} from "@/lib/localMastermind";
import {decodeComparisonSave,comparisonSaveKey} from "@/lib/comparisonSession";
import {connectionsSaveKey,decodeConnectionsSave} from "@/lib/connectionsSession";
import {QUESTION_BOARD_MODES,BOARD_MODE_NAMES,boardSaveKey,decodeBoardSave,boardResumeSummary,type BoardMode} from "@/lib/boardSession";
import type {LocalTacticalMode} from "@/lib/localTactical";
import type {LocalRaceMode} from "@/lib/localRaceSession";
type Offer=({kind:"tactical";mode:LocalTacticalMode}|{kind:"race";mode:LocalRaceMode}|{kind:"crossword";mode:"crossword"}|{kind:"mastermind";mode:"mastermind"}|{kind:"comparison";mode:"comparison"}|{kind:"connections";mode:"connections"}|{kind:"board";mode:BoardMode})&{savedAt:number;summary:string};
/** Account/guest-scoped, read-only discovery. Saved names never enter the
 * resume cards. No storage writes or network. Entitlements checked at launch. */
export function LocalPracticeResume({accountId}:{accountId?:string|undefined}){
 const [offers,setOffers]=useState<Offer[]>([]);
 useEffect(()=>{
  const refresh=()=>{
   try{
    const now=Date.now(),next:Offer[]=[];
    for(const mode of ["connect-four","tic-tac-toe"] as const){
     const item=decodeLocalSave(window.localStorage.getItem(localSaveKey(accountId,mode)),mode,now);
     if(item)next.push({kind:"tactical",mode,savedAt:item.savedAt,summary:"Round "+item.session.game.roundKey+" · "+(item.session.game.finished?"Ready for rematch":"Turn "+item.session.game.turn)});
    }
    for(const mode of ["ludo","snakes"] as const){
     const item=decodeRaceSave(window.localStorage.getItem(localRaceSaveKey(accountId,mode)),mode,now);
     if(item)next.push({kind:"race",mode,savedAt:item.savedAt,summary:item.session.players.length+" players · "+(item.session.finished?"Finished":item.session.pendingMove!==null?"Choose earned token":"Turn "+item.session.turnNumber)});
    }
    const crossword=decodeCrosswordSave(window.localStorage.getItem(crosswordSaveKey(accountId)),now);
    if(crossword)next.push({kind:"crossword",mode:"crossword",savedAt:crossword.savedAt,summary:crossword.session.filled+"/"+crossword.session.puzzle.layout.cells.size+" letters · "+(crossword.session.complete?"Completed":"In progress")});
    const mm=decodeMastermindSave(window.localStorage.getItem(mastermindSaveKey(accountId)),now);
    if(mm){const s=mm.session;next.push({kind:"mastermind",mode:"mastermind",savedAt:mm.savedAt,summary:s.players.length+" players · "+(s.finished?"Completed":s.deadline!==null&&mastermindRemaining(s,now)===0?"Turn expired — ready to continue":"Round "+mastermindPhase(s)+"/2")});}
    const comparison=decodeComparisonSave(window.localStorage.getItem(comparisonSaveKey(accountId)),now);
    if(comparison){const s=comparison.session;next.push({kind:"comparison",mode:"comparison",savedAt:comparison.savedAt,summary:s.finished?"Completed · "+s.score+" pts":"Comparison "+(s.round+1)+"/"+s.snapshot.pairs.length+" · "+s.lives+" lives"});}
    const connections=decodeConnectionsSave(window.localStorage.getItem(connectionsSaveKey(accountId)),now);
    if(connections){const s=connections.session;next.push({kind:"connections",mode:"connections",savedAt:connections.savedAt,summary:s.solved.length+"/4 groups · "+(s.finished?"Completed":(4-s.misses)+" tries left")});}
    for(const mode of QUESTION_BOARD_MODES){
     const item=decodeBoardSave(window.localStorage.getItem(boardSaveKey(accountId,mode)),mode,now);
     if(item)next.push({kind:"board",mode,savedAt:item.savedAt,summary:boardResumeSummary(item.session)+" · "+item.session.snapshot.events.length+" questions"});
    }
    setOffers(next.sort((a,b)=>b.savedAt-a.savedAt));
   }catch{setOffers([]);}
  };
  refresh();window.addEventListener("storage",refresh);window.addEventListener("focus",refresh);
  return()=>{window.removeEventListener("storage",refresh);window.removeEventListener("focus",refresh);};
 },[accountId]);
 if(!offers.length)return null;
 return <section aria-label="Resume local practice" className="panel mt-4 space-y-3 p-4 sm:p-5">
  <div className="flex items-center gap-2"><History className="size-5 text-primary" aria-hidden/><h2 className="text-lg font-semibold">Continue on this device</h2></div>
  <p className="text-xs text-muted-foreground">Your saved local practice games and puzzles. Separate from account points and online matches. Pro games still require verified membership.</p>
  <div className="grid gap-2 sm:grid-cols-2">{offers.map(item=><div key={item.mode} className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-xl border border-border p-3">
   <div><p className="font-semibold text-sm">{item.kind==="board"?BOARD_MODE_NAMES[item.mode]:item.mode==="connect-four"?"Connect Four":item.mode==="tic-tac-toe"?"Tic-Tac-Toe":item.mode==="ludo"?"Quiz Ludo":item.mode==="snakes"?"Snakes & Ladders":item.mode==="mastermind"?"Sports Mastermind":item.mode==="comparison"?"Higher, Same or Lower":item.mode==="connections"?"Sports Connections":"Sports Crossword"}</p><p className="text-xs text-muted-foreground">{item.summary}</p></div>
   <Button asChild variant="outline" className="min-h-11">{item.kind==="tactical"?<Link to="/arcade/connect-four" search={{session:"local",game:item.mode}}>Resume</Link>:item.kind==="race"?<Link to="/arcade/quiz-race" search={{game:item.mode}}>Resume</Link>:item.kind==="mastermind"?<Link to="/arcade/mastermind">Resume</Link>:item.kind==="comparison"?<Link to="/arcade/higher-lower">Resume</Link>:item.kind==="connections"?<Link to="/arcade/board" search={{mode:"connections"}}>Resume</Link>:item.kind==="board"?<Link to="/arcade/board" search={{mode:item.mode}}>Resume</Link>:<Link to="/arcade/crossword">Resume</Link>}</Button>
  </div>)}</div>
 </section>;
}
