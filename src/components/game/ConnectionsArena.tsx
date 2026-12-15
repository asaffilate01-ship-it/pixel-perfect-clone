import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Check, ChevronLeft, Network } from "lucide-react";
import { Button } from "@/components/ui/button";
import { QuickGameGuide } from "@/components/game/QuickGameGuide";
import { useDeviceCheckpoint } from "@/hooks/useDeviceCheckpoint";
import {
  CONNECTION_PUZZLES, clearConnectionsSelection, connectionsGroups, connectionsSaveKey,
  connectionsStamp, connectionsTiles, createConnectionsSession, decodeConnectionsSave,
  encodeConnectionsSave, submitConnections, toggleConnection, type ConnectionsSession,
} from "@/lib/connectionsSession";

const codec = { encode: encodeConnectionsSave, decode: decodeConnectionsSave };

export function ConnectionsArena({ accountId }: { accountId?: string | undefined }) {
  const [session, setSession] = useState<ConnectionsSession | null>(null);
  const [puzzle, setPuzzle] = useState(0);
  const [confirm, setConfirm] = useState<"restart" | "discard" | "disable" | null>(null);
  const [error, setError] = useState("");
  const checkpoint = useDeviceCheckpoint(connectionsSaveKey(accountId), session?.snapshot ?? null, codec);
  const saved = checkpoint.offer?.session;
  const start = () => {
    if (!checkpoint.ready || saved || confirm || session) return;
    try {
      const next = createConnectionsSession(crypto.randomUUID(), puzzle);
      if (!next) { setError("This puzzle is unavailable. Choose another puzzle."); return; }
      setSession(current => current ?? next);
      setError("");
    } catch { setError("Could not start the puzzle. Please try again."); }
  };
  const resume = () => {
    if (confirm || session) return;
    const next = checkpoint.resume();
    if (next) { setPuzzle(next.snapshot.puzzle); setSession(current => current ?? next); }
  };
  const restart = () => {
    if (checkpoint.hasPrevious) checkpoint.discard();
    checkpoint.setSave(false);
    setSession(null);
    setPuzzle(current => (current + 1) % CONNECTION_PUZZLES.length);
    setConfirm(null);
  };
  const groups = session ? connectionsGroups(session.snapshot.puzzle) : [];
  const solvedItems = new Set(groups.filter(group => session?.solved.includes(group.label)).flatMap(group => [...group.items]));
  const stamp = session ? connectionsStamp(session) : null;
  const feedback = session?.feedback;
  const confirmation = confirm && (
    <section className="panel mt-4 space-y-3 p-4" aria-label="Confirm puzzle change">
      <p className="text-sm">{confirm === "restart" ? "End this puzzle and remove its saved checkpoint, if any?" : confirm === "discard" ? "Delete the saved puzzle?" : "Turn off saving and remove the checkpoint? You can keep playing."}</p>
      <div className="flex flex-wrap gap-2">
        <Button variant="destructive" onClick={() => {
          if (confirm === "restart") { restart(); return; }
          if (checkpoint.discard()) checkpoint.setSave(false);
          setConfirm(null);
        }}>Confirm</Button>
        <Button variant="outline" onClick={() => setConfirm(null)}>Keep puzzle</Button>
      </div>
    </section>
  );
  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-8">
      <header className="game-card flex items-center gap-3 border-t-4 border-primary p-4">
        <Button asChild variant="ghost" className="min-h-11 min-w-11" aria-label="Back to games"><Link to="/arcade"><ChevronLeft className="size-5"/></Link></Button>
        <h1 className="flex-1 text-3xl sm:text-4xl">Sports Connections</h1>
        <Network className="size-7 text-primary" aria-hidden/>
      </header>
      <QuickGameGuide game="connections"/>
      {checkpoint.notice && <p role="status" className="panel mt-4 p-3 text-sm">{checkpoint.notice}</p>}
      {!checkpoint.ready ? <p role="status" className="mt-5">Checking saved puzzle…</p> : !session && saved ? (
        <section className="panel mt-5 space-y-3 p-5">
          <h2 className="text-2xl">Continue saved puzzle</h2>
          <p className="text-sm text-muted-foreground">Puzzle {saved.snapshot.puzzle+1} · {saved.solved.length}/4 groups · {4-saved.misses} tries left</p>
          <div className="flex flex-wrap gap-2"><Button disabled={!!confirm} onClick={resume}>Resume puzzle</Button><Button variant="outline" disabled={!!confirm} onClick={()=>setConfirm("discard")}>Discard saved puzzle</Button></div>
        </section>
      ) : !session ? (
        <section className="panel mt-5 space-y-4 p-5">
          <h2 className="text-2xl">Choose a puzzle</h2>
          <p className="text-sm text-muted-foreground">Find four groups of four sporting names. Four incorrect guesses end the game. This is a local puzzle, not ranked play.</p>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Puzzle selection">
            {CONNECTION_PUZZLES.map((_, index)=><Button key={index} variant={puzzle===index?"default":"outline"} aria-pressed={puzzle===index} className="min-h-11" onClick={()=>setPuzzle(index)}>Puzzle {index+1}</Button>)}
          </div>
          <Button className="min-h-11 w-full" onClick={start}>Start puzzle</Button>
          {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}
        </section>
      ) : (
        <section className="mt-5 space-y-4" aria-label="Sports Connections game">
          <div className="game-panel flex flex-wrap justify-between gap-3 p-4">
            <div><p className="text-xs text-muted-foreground">Groups solved</p><strong className="font-display text-3xl text-primary">{session.solved.length}/4</strong></div>
            <div className="text-right"><p className="text-xs text-muted-foreground">Mistakes remaining</p><strong className="font-display text-3xl text-gold">{4-session.misses}</strong></div>
          </div>
          {session.solved.map(label=><div key={label} className="rounded-xl border border-primary/40 bg-primary/10 p-3"><p className="flex items-center gap-2 font-semibold text-primary"><Check className="size-4"/>{label}</p><p className="mt-1 text-sm">{groups.find(g=>g.label===label)?.items.join(" · ")}</p></div>)}
          {session.finished ? (
            <div className="game-card space-y-4 p-5">
              <h2 className="text-3xl">{session.solved.length===4?"All four connected!":"Puzzle complete — out of tries"}</h2>
              {groups.filter(g=>!session.solved.includes(g.label)).map(g=><div key={g.label} className="rounded-xl border border-border p-3"><p className="font-semibold">{g.label}</p><p className="text-sm text-muted-foreground">{g.items.join(" · ")}</p></div>)}
              <Button disabled={!!confirm} onClick={()=>setConfirm("restart")}>Choose another puzzle</Button>
            </div>
          ) : (
            <div className="game-panel space-y-3 p-3 sm:p-4">
              <p className="text-sm">Choose four names that share one connection.</p>
              <div role="group" aria-label="Unsolved names" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {connectionsTiles(session.snapshot.puzzle).filter(item=>!solvedItems.has(item)).map(item=>{
                  const selected=session.snapshot.selected.includes(item);
                  return <button key={item} type="button" aria-pressed={selected} disabled={!!confirm||(!selected&&session.snapshot.selected.length===4)}
                    onClick={()=>setSession(current=>current?toggleConnection(current,item):current)}
                    className={`min-h-14 min-w-0 break-words rounded-xl border px-2 py-2 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-60 ${selected?"border-primary bg-primary text-primary-foreground":"border-border bg-surface text-foreground"}`}>{item}</button>;
                })}
              </div>
              <p className="text-sm text-muted-foreground" aria-live="polite">{session.snapshot.selected.length}/4 selected</p>
              <div className="grid gap-2 sm:grid-cols-2">
                <Button variant="outline" className="min-h-11" disabled={!!confirm||!session.snapshot.selected.length} onClick={()=>setSession(current=>current?clearConnectionsSelection(current):current)}>Clear selection</Button>
                <Button className="min-h-11" disabled={!!confirm||session.snapshot.selected.length!==4} onClick={()=>{if(stamp)setSession(current=>current?submitConnections(current,stamp):current);}}>Check connection</Button>
              </div>
              <p role="status" className="min-h-5 text-sm">{feedback?.kind==="correct"?"Connected: "+feedback.label:feedback?.kind==="one-away"?"One away! Three of those names belong together.":feedback?.kind==="wrong"?"Not a complete group. Try a different combination.":""}</p>
              <Button variant="ghost" disabled={!!confirm} onClick={()=>setConfirm("restart")}>End puzzle</Button>
            </div>
          )}
        </section>
      )}
      {checkpoint.ready && !saved && <section className="panel mt-4 space-y-2 p-4">
        <label className="flex min-h-11 items-center gap-3 text-sm font-semibold"><input type="checkbox" className="size-5" checked={checkpoint.save} disabled={!checkpoint.available||!!confirm} onChange={e=>{
          if(e.target.checked)checkpoint.setSave(true);
          else if(checkpoint.hasPrevious)setConfirm("disable");
          else checkpoint.setSave(false);
        }}/>Save this puzzle on this device</label>
        <p className="text-xs text-muted-foreground">Optional local checkpoint includes your guesses and selected names. Resume for seven days after the last save. No account XP or online score.</p>
        {checkpoint.save&&checkpoint.savedAt!==null&&<p role="status" className="text-xs text-primary">Checkpoint saved</p>}
        {checkpoint.hasPrevious&&!checkpoint.save&&<Button variant="outline" disabled={!!confirm} onClick={()=>setConfirm("discard")}>Remove previous checkpoint</Button>}
      </section>}
      {confirmation}
    </main>
  );
}
