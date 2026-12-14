import {createFileRoute,Link} from "@tanstack/react-router";
import {useEffect,useMemo,useRef,useState} from "react";
import {Check,ChevronLeft,Lightbulb,LoaderCircle,Puzzle,RefreshCw,RotateCcw,Trophy} from "lucide-react";
import {Button} from "@/components/ui/button";
import {Chip} from "@/components/game/ArcadeSetup";
import {QuickGameGuide} from "@/components/game/QuickGameGuide";
import {SideAdRail,TopAdBanner} from "@/components/site/AdSlots";
import {reserveCrossword} from "@/lib/arcadeContent";
import {DIFFICULTIES} from "@/lib/fanzeno";
import {useAuth} from "@/hooks/useAuth";
import {useDeviceCheckpoint} from "@/hooks/useDeviceCheckpoint";
import {createGameOperationGate} from "@/lib/gridSessionSafety";
import {crosswordPracticePuzzle,createCrosswordSnapshot,crosswordSaveKey,encodeCrosswordSave,decodeCrosswordSave,type CrosswordPracticePuzzle} from "@/lib/crosswordCheckpoint";
import {offlineCrossword} from "@/lib/offlineCrosswords";
import {crosswordCellKey,crosswordEntryCells,chooseCrosswordEntry,nextCrosswordCell,arrowCrosswordCell,crosswordHint,crosswordScore} from "@/lib/crosswordPlay";

export const Route=createFileRoute("/arcade_/crossword")({
 head:()=>({meta:[{title:"Sports Crossword — Fanzeno Arcade"},{name:"description",content:"Solve intersecting sports clues with keyboard or touch."}]}),
 component:CrosswordPage,
});
const codec={encode:encodeCrosswordSave,decode:decodeCrosswordSave};
function fallback(version:number,difficulty:number){
 const puzzle=offlineCrossword(version),parsed=crosswordPracticePuzzle(puzzle.entries,puzzle.size,puzzle.label,difficulty,"bundled");
 if(!parsed)throw Error("Bundled practice puzzle invalid");
 return parsed;
}
function CrosswordPage(){
 const {user,loading}=useAuth();
 if(loading)return <main className="mx-auto max-w-xl p-6"><p role="status">Checking local puzzle setup…</p></main>;
 return <CrosswordSession key={user?.id??"guest"} accountId={user?.id}/>;
}
function CrosswordSession({accountId}:{accountId?:string|undefined}){
 const [difficulty,setDifficulty]=useState(2);
 const [puzzle,setPuzzle]=useState<CrosswordPracticePuzzle>(()=>fallback(0,2));
 const [started,setStarted]=useState(false);
 const [loading,setLoading]=useState(false),[notice,setNotice]=useState("");
 const version=useRef(0),gate=useRef(createGameOperationGate());
 const [letters,setLetters]=useState<Record<string,string>>({}),[checked,setChecked]=useState(false);
 const [hints,setHints]=useState<Set<number>>(new Set());
 const hintGuard=useRef(new Set<number>());
 const [selected,setSelected]=useState<number|null>(null),[focused,setFocused]=useState<string|null>(null);
 const [confirmation,setConfirmation]=useState<{action:"reset"|"next"|"level"|"bundled"|"discard"|"disable";level?:number}|null>(null);
 const inputs=useRef(new Map<string,HTMLInputElement>());
 const {layout}=puzzle;
 const snapshot=useMemo(()=>started?createCrosswordSnapshot(puzzle,letters,hints,checked):null,[started,puzzle,letters,hints,checked]);
 const checkpoint=useDeviceCheckpoint(crosswordSaveKey(accountId),snapshot,codec);
 const clear=()=>{
  setLetters({});setChecked(false);setHints(new Set());hintGuard.current.clear();setSelected(null);setFocused(null);setConfirmation(null);
 };
 useEffect(()=>()=>gate.current.invalidate(),[]);
 const load=async(level:number,bundled=false)=>{
  if(!checkpoint.ready||checkpoint.offer)return;
  const token=gate.current.begin();if(!token)return;
  setLoading(true);setNotice("");setConfirmation(null);
  let next:CrosswordPracticePuzzle|null=null;
  try{
   if(!bundled){
    const result=await reserveCrossword(level);
    if(result&&result.difficulty===level)next=crosswordPracticePuzzle(result.entries,result.size,result.sportLabel,level,"catalogue");
   }
  }catch{/* validated bundled fallback */}
  if(!gate.current.current(token))return;
  try{
   if(!next){next=fallback(version.current++,level);setNotice("Bundled practice puzzle. The selected difficulty is not independently calibrated.");}
   clear();setPuzzle(next);setDifficulty(level);setStarted(true);
  }catch{setNotice("Puzzle unavailable. Retry or return to the arcade.");}
  finally{if(gate.current.finish(token))setLoading(false);}
 };
 const resume=()=>{
  if(loading)return;
  const result=checkpoint.resume();if(!result)return;
  const saved=result.snapshot;
  clear();setPuzzle(result.puzzle);setDifficulty(result.puzzle.difficulty);
  setLetters(saved.letters);setChecked(saved.checked);setHints(new Set(saved.hints));hintGuard.current=new Set(saved.hints);
  setStarted(true);setNotice("Restored device-local practice puzzle. Results are local only.");
 };
 const result=crosswordScore(layout,letters,hints.size);
 const selectedCells=useMemo(()=>new Set(selected===null?[]:layout.entries[selected]?crosswordEntryCells(layout.entries[selected]!):[]),[layout,selected]);
 const focusCell=(key:string,entry:number|null)=>{
  if(!layout.cells.has(key))return;
  setSelected(entry);setFocused(key);inputs.current.get(key)?.focus();
 };
 const selectClue=(index:number)=>{
  const entry=layout.entries[index];if(!entry||loading)return;
  const keys=crosswordEntryCells(entry);
  const key=keys.find(k=>!letters[k])??keys[0];
  if(key)focusCell(key,index);
 };
 const edit=(key:string,value:string)=>{
  if(loading)return;
  const next=value.toUpperCase().replace(/[^A-Z]/g,"").slice(-1);
  setLetters(old=>({...old,[key]:next}));setChecked(false);
  if(next){const n=nextCrosswordCell(layout,key,selected,1);if(n)focusCell(n,chooseCrosswordEntry(layout,key,selected));}
 };
 const hint=(index:number)=>{
  if(loading||hintGuard.current.has(index))return;
  const move=crosswordHint(layout,index,letters,hintGuard.current);if(!move)return;
  hintGuard.current.add(index);setHints(new Set(hintGuard.current));
  setLetters(old=>({...old,[move.key]:move.letter}));setChecked(false);focusCell(move.key,index);
 };
 const change=(action:"reset"|"next"|"level"|"bundled",level?:number)=>{
  if(loading||action==="level"&&level===difficulty)return;
  if(result.filled>0||hints.size>0){setConfirmation({action,...(level!==undefined?{level}:{})});return;}
  applyChange(action,level);
 };
 const applyChange=(action:"reset"|"next"|"level"|"bundled"|"discard"|"disable",level?:number)=>{
  if(loading)return;
  if(action==="discard"||action==="disable"){checkpoint.discard();checkpoint.setSave(false);setConfirmation(null);return;}
  if(action==="reset"){clear();return;}
  void load(level??difficulty,action==="bundled");
 };
 const saveControl=<div className="mt-4 rounded-xl border border-border p-3 space-y-1">
  <label className="flex min-h-11 items-center gap-3 text-sm font-medium"><input type="checkbox" className="size-5" checked={checkpoint.save} disabled={!checkpoint.ready||!checkpoint.available||loading} onChange={e=>{
   if(e.target.checked)checkpoint.setSave(true);
   else if(checkpoint.hasPrevious&&started)setConfirmation({action:"disable"});
   else checkpoint.setSave(false);
  }}/>Save this puzzle on this device</label>
  <p className="text-xs text-muted-foreground">Optional. The practice puzzle, its answer key, letters and hints stay in this browser. Resume for seven days after the last checkpoint; delete the checkpoint or clear browser storage to remove it. No ranked result or account XP.</p>
  {checkpoint.save&&started&&checkpoint.savedAt!==null&&<p role="status" className="text-xs text-primary">Checkpoint saved · {new Date(checkpoint.savedAt).toLocaleTimeString("en-GB",{hour:"2-digit",minute:"2-digit"})}</p>}
 </div>;
 const confirmControl=confirmation&&<div className="mt-4 rounded-xl border border-destructive/40 p-3" role="group" aria-label="Confirm puzzle change">
  <p className="text-sm">{confirmation.action==="discard"?"Delete this device’s saved puzzle?":confirmation.action==="disable"?"Turn off saving and remove the checkpoint? You can keep playing.":"Discard the current puzzle progress and hints?"}</p>
  <div className="mt-3 flex flex-wrap gap-2"><Button variant="destructive" disabled={loading} onClick={()=>applyChange(confirmation.action,confirmation.level)}>Confirm</Button><Button variant="outline" onClick={()=>setConfirmation(null)}>Keep puzzle</Button></div>
 </div>;

 const clue=selected===null?undefined:layout.entries[selected];
 return <main className="mx-auto w-full max-w-5xl px-3 py-6 sm:px-4 sm:py-9">
  <SideAdRail placement="arcade-crossword"/>
  <header className="flex items-center gap-3">
   <Button variant="ghost" size="icon" aria-label="Back to arcade" asChild><Link to="/arcade"><ChevronLeft className="size-5"/></Link></Button>
   <div className="min-w-0 flex-1"><p className="eyebrow">Fanzeno arcade</p><h1 className="mt-1 text-3xl sm:text-5xl">Sports Crossword</h1></div>
   <Puzzle className="size-8 shrink-0 text-primary" aria-hidden/>
  </header>
  <QuickGameGuide game="crossword-quiz"/><TopAdBanner placement="arcade-crossword"/>
  {checkpoint.notice&&<p role="status" className="panel mt-4 p-3 text-sm">{checkpoint.notice}</p>}
  {!checkpoint.ready?<p role="status" className="mt-4">Checking saved local puzzles…</p>:!started?<section className="panel mt-6 space-y-3 p-4 sm:p-6">
   {checkpoint.offer?<><h2 className="text-xl font-semibold">Continue saved crossword</h2><p className="text-sm text-muted-foreground">{checkpoint.offer.session.filled}/{checkpoint.offer.session.puzzle.layout.cells.size} letters filled · {checkpoint.offer.session.complete?"Completed":"In progress"}</p><div className="flex flex-wrap gap-2"><Button onClick={resume}>Resume puzzle</Button><Button variant="outline" onClick={()=>setConfirmation({action:"discard"})}>Discard saved puzzle</Button></div></>:<>
    <h2 className="text-xl font-semibold">Choose your puzzle</h2><p className="text-sm text-muted-foreground">Start a catalogue puzzle at your selected difficulty, or choose bundled practice. All scores are local.</p>
    <div className="flex flex-wrap gap-2">{DIFFICULTIES.map(d=><Chip key={d.level} on={difficulty===d.level} disabled={loading} onClick={()=>setDifficulty(d.level)}>{d.label}</Chip>)}</div>
    {checkpoint.hasPrevious&&checkpoint.available&&<Button variant="outline" disabled={loading} onClick={()=>setConfirmation({action:"discard"})}>Clear previous checkpoint</Button>}
    {saveControl}
    <div className="flex flex-wrap gap-2"><Button disabled={loading} onClick={()=>void load(difficulty)}>{loading?"Loading puzzle…":"Start crossword"}</Button><Button disabled={loading} variant="outline" onClick={()=>void load(difficulty,true)}>Bundled practice</Button></div>
   </>}{notice&&<p role="status" className="text-sm">{notice}</p>}{confirmControl}
  </section>:<div className="mt-6 grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
   <section className="panel min-w-0 p-3 sm:p-5">
    <div className="flex flex-wrap items-center justify-between gap-2">
     <div><p className="text-sm font-bold">{puzzle.label} · {puzzle.source==="bundled"?"Bundled practice":DIFFICULTIES.find(d=>d.level===difficulty)?.label??"Selected level"}</p>
     <p className="text-xs text-muted-foreground">Choose a clue or a square. Type letters; arrow keys move between adjacent squares.</p></div>
     <p role="status" className="font-semibold tabular-nums">{checked?result.score+" points":result.filled+"/"+layout.cells.size+" filled"}</p>
    </div>
    <div className="mt-4 flex flex-wrap items-center gap-2" aria-label="Puzzle setup">
     {DIFFICULTIES.map(d=><Chip key={d.level} on={difficulty===d.level} disabled={loading} onClick={()=>change("level",d.level)}>{d.label}</Chip>)}
     <Button variant="outline" disabled={loading} onClick={()=>change("next")}><RefreshCw className="size-4" aria-hidden/>New puzzle</Button>
     <Button variant="ghost" disabled={loading} onClick={()=>change("bundled")}>Bundled practice</Button>
    </div>
    {notice&&<p role="status" className="mt-3 text-sm text-muted-foreground">{notice}</p>}
    {loading&&<p role="status" className="mt-3 flex items-center gap-2 text-sm"><LoaderCircle className="size-4 motion-safe:animate-spin"/>Loading puzzle…</p>}
    {clue&&selected!==null&&<div className="mt-4 rounded-xl border border-primary/40 bg-primary/5 p-3"><p className="text-xs font-semibold text-primary">{layout.clueNumbers[selected]} {clue.vertical?"Down":"Across"}</p><p className="mt-1 text-sm font-semibold">{clue.clue} ({clue.answer.length})</p><Button variant="ghost" className="mt-1 min-h-11" disabled={loading||hints.has(selected)} onClick={()=>hint(selected)}><Lightbulb className="size-4" aria-hidden/>{hints.has(selected)?"Hint used":"Reveal one letter · −150 points"}</Button></div>}
    <div className="mt-4 overflow-x-auto rounded-xl border border-border p-2 sm:p-3">
     <div className="mx-auto grid max-w-xl gap-1" role="group" aria-label="Crossword squares" style={{gridTemplateColumns:"repeat("+layout.size+",minmax(0,1fr))",minWidth:Math.max(270,layout.size*28)}}>
      {Array.from({length:layout.size*layout.size},(_,i)=>{
       const row=Math.floor(i/layout.size),col=i%layout.size,key=crosswordCellKey(row,col),cell=layout.cells.get(key);
       if(!cell)return <div key={key} className="aspect-square rounded-sm bg-surface-strong" aria-hidden/>;
       const starts=cell.entries.filter(n=>layout.entries[n]?.row===row&&layout.entries[n]?.col===col);
       const number=starts.length?layout.clueNumbers[starts[0]!]:0;
       const correct=checked&&letters[key]===cell.letter,wrong=checked&&!!letters[key]&&!correct;
       return <div key={key} className="relative aspect-square min-w-0">
        {number? <span aria-hidden className="pointer-events-none absolute left-0.5 top-0.5 z-10 text-[9px] font-bold leading-none text-foreground">{number}</span>:null}
        <input ref={el=>{if(el)inputs.current.set(key,el);else inputs.current.delete(key);}} disabled={loading} value={letters[key]??""} maxLength={1}
         autoComplete="off" autoCapitalize="characters" spellCheck={false} inputMode="text"
         aria-label={(number?"Clue "+number+", ":"")+"Row "+(row+1)+", column "+(col+1)+(correct?", correct":wrong?", incorrect":"")}
         onFocus={e=>{setFocused(key);setSelected(old=>chooseCrosswordEntry(layout,key,old));e.currentTarget.select();}}
         onChange={e=>edit(key,e.target.value)}
         onKeyDown={e=>{
          const k=e.key;
          if(k==="ArrowUp"||k==="ArrowDown"||k==="ArrowLeft"||k==="ArrowRight"){e.preventDefault();const n=arrowCrosswordCell(layout,key,k);if(n)focusCell(n.key,n.entry);return;}
          if(k==="Backspace"&&!letters[key]){const n=nextCrosswordCell(layout,key,selected,-1);if(n){e.preventDefault();focusCell(n,selected);}}
          if(k==="Enter"&&cell.entries.length>1){e.preventDefault();const n=cell.entries.find(i=>i!==selected);if(n!==undefined)setSelected(n);}
         }}
         className={"size-full min-w-0 rounded-sm border bg-background text-center text-base font-bold uppercase focus-visible:outline-2 focus-visible:outline-primary sm:text-xl "+(correct?"border-primary bg-primary/15":wrong?"border-destructive bg-destructive/15":focused===key?"border-primary ring-2 ring-primary":selectedCells.has(key)?"border-primary/60 bg-primary/5":"border-border")}/>
       </div>;
      })}
     </div>
    </div>
    <p className="mt-2 text-xs text-muted-foreground">Enter switches direction at an intersection. Backspace on an empty square moves to the previous letter. Tap a clue to move directly to its word.</p>
    <div className="mt-4 flex flex-wrap gap-2"><Button disabled={loading} onClick={()=>setChecked(true)}><Check className="size-4" aria-hidden/>Check answers</Button><Button variant="outline" disabled={loading} onClick={()=>change("reset")}><RotateCcw className="size-4" aria-hidden/>Reset</Button></div>
    {saveControl}{confirmControl}
    {checked&&<div role="status" className="mt-4 rounded-xl border border-primary/30 p-4"><p className="flex items-center gap-2 font-semibold">{result.complete&&<Trophy className="size-5 text-gold"/>}{result.complete?"Crossword complete!":result.correct+" of "+layout.cells.size+" letters correct"}</p><p className="mt-1 text-xs text-muted-foreground">{hints.size} hints used · 150 points each. Practice score only.</p></div>}
   </section>
   <aside className="space-y-4" aria-label="Crossword clues">
    {([false,true] as const).map(vertical=><section key={String(vertical)} className="panel p-3"><h2 className="mb-2 font-semibold">{vertical?"Down":"Across"}</h2>
     {layout.entries.map((entry,index)=>({entry,index})).filter(x=>Boolean(x.entry.vertical)===vertical).map(({entry,index})=><div key={index} className={"mb-2 flex min-w-0 items-start gap-1 rounded-lg border p-1 "+(selected===index?"border-primary bg-primary/5":"border-border")}>
      <button type="button" disabled={loading} aria-pressed={selected===index} onClick={()=>selectClue(index)} className="min-h-11 min-w-0 flex-1 rounded-md p-2 text-left focus-visible:outline-2 focus-visible:outline-primary"><span className="font-bold text-primary">{layout.clueNumbers[index]}. </span><span className="text-sm">{entry.clue} ({entry.answer.length})</span></button>
      <Button size="icon" variant="ghost" className="min-h-11 min-w-11" disabled={loading||hints.has(index)} aria-label={"Hint for "+layout.clueNumbers[index]+(vertical?" Down":" Across")} onClick={()=>hint(index)}><Lightbulb className="size-4" aria-hidden/></Button>
     </div>)}
    </section>)}
   </aside>
  </div>}
 </main>;
}
