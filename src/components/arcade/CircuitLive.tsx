import { useState, useEffect, useRef } from "react";
import { Link } from "@tanstack/react-router";
import { Copy, ArrowLeft, Radio, Trophy } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { circuitAction } from "@/lib/circuit.functions";
import {
  dartPoints,
  titles,
  type Game,
  type Reply,
  type Pick,
} from "@/lib/circuitDuel";
import type { Request } from "@/lib/circuitStore.server";

export function CircuitLive({ game }: { game: Game }) {
  const { user, loading } = useAuth();
  if (loading) return <p role="status">Checking your account…</p>;
  if (!user)
    return (
      <div className="panel mx-auto my-6 max-w-lg p-6">
        <h1>Match Circuit</h1>
        <p className="my-4">
          Sign in for live play, account XP and rank rewards.
        </p>
        <Link
          className="duel-btn"
          to="/auth"
          search={{ next: "/arcade/rooms?circuit=" + game }}
        >
          Sign in to play
        </Link>{" "}
        <a className="duel-btn" href={"/practice/circuit.html?game=" + game}>
          Free practice
        </a>
      </div>
    );
  return <DuelPanel key={user.id + game} initial={game} />;
}
function Darts({
  submit,
  disabled,
  target,
  choices,
}: {
  submit: (p: Pick) => void;
  disabled: boolean;
  target: number;
  choices: string[];
}) {
  const [answer, setAnswer] = useState("");
  const [marks, setMarks] = useState<number[]>([]);
  const [ring, setRing] = useState(1);
  const left = target - marks.reduce((s, n) => s + dartPoints(n), 0);
  const ready = left <= 1 || marks.length === 3;
  const [svg, setSvg] = useState("");
  useEffect(() => {
    let live = true;
    const url = "/practice/board.js";
    void import(/* @vite-ignore */ url)
      .then((mod) => {
        if (live) setSvg(mod.board(marks));
      })
      .catch(() => {
        if (live) setSvg("");
      });
    return () => {
      live = false;
    };
  }, [marks]);
  function add(n: number) {
    if (!disabled && !ready) setMarks((m) => [...m, n]);
  }
  return (
    <>
      {choices.length > 0 && (
        <fieldset disabled={disabled} className="mb-4">
          <legend className="mb-2 font-semibold">Who won this edition?</legend>
          <div className="grid grid-cols-2 gap-2">
            {choices.map((n) => (
              <button
                key={n}
                aria-pressed={answer === n}
                className="min-h-12 break-words"
                onClick={() => setAnswer(n)}
              >
                {n}
              </button>
            ))}
          </div>
        </fieldset>
      )}
      {(!choices.length || answer) && (
        <>
          <h3 className="mb-2 text-xl">
            Check out {target} · Double or inner bull
          </h3>
          <div className="grid items-center gap-3 sm:grid-cols-2">
            {svg && (
              <div
                className="mx-auto w-full max-w-80"
                onClick={(e) => {
                  const hit = (e.target as Element).closest("[data-hit]");
                  if (hit) add(Number(hit.getAttribute("data-hit")));
                }}
                dangerouslySetInnerHTML={{ __html: svg }}
              />
            )}
            <div>
              <div role="status" className="my-3 font-bold">
                {marks
                  .map((n) =>
                    n <= 50
                      ? n
                      : ["", "S", "D", "T"][Math.floor(n / 100)]! + (n % 100),
                  )
                  .join(" · ") || "Choose your darts"}{" "}
                ·{" "}
                {left < 0 ||
                left === 1 ||
                (left === 0 &&
                  marks.at(-1) !== 50 &&
                  Math.floor(marks.at(-1)! / 100) !== 2)
                  ? "Bust"
                  : left + " left"}
              </div>
              <fieldset disabled={disabled || ready}>
                <div className="grid grid-cols-3 gap-1">
                  {["Single", "Double", "Treble"].map((x, i) => (
                    <button
                      key={x}
                      aria-pressed={ring === i + 1}
                      onClick={() => setRing(i + 1)}
                    >
                      {x}
                    </button>
                  ))}
                </div>
                <div className="my-2 grid grid-cols-5 gap-1">
                  {Array.from({ length: 20 }, (_, i) => (
                    <button key={i} onClick={() => add(100 * ring + i + 1)}>
                      {i + 1}
                    </button>
                  ))}
                </div>
                <button onClick={() => add(25)}>Outer 25</button>{" "}
                <button onClick={() => add(50)}>Bull 50</button>
              </fieldset>
              <button
                disabled={disabled || !marks.length}
                onClick={() => setMarks((m) => m.slice(0, -1))}
              >
                Undo
              </button>{" "}
              <button
                className="go"
                disabled={disabled || !ready}
                onClick={() =>
                  submit(choices.length ? { answer, darts: marks } : marks)
                }
              >
                {choices.length ? "Lock answer and visit" : "Lock visit"}
              </button>
            </div>
          </div>
        </>
      )}
    </>
  );
}
export function DuelPanel({ initial }: { initial: Game }) {
  const [game, setGame] = useState(initial),
    [code, setCode] = useState(""),
    [data, setData] = useState<Reply | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [copy, setCopy] = useState(false);
  const gate = useRef(false),
    serial = useRef(0),
    retry = useRef<Request>({ op: "profile" });
  const match = data?.match,
    summary = data?.summary,
    live = match?.stage === "playing" || match?.stage === "waiting";
  async function run(request: Request, quiet = false) {
    if (gate.current) return;
    if (!quiet) {
      gate.current = true;
      setBusy(true);
    }
    const seq = ++serial.current;
    try {
      const response = await circuitAction({ data: request });
      if (seq === serial.current) {
        setData(response);
        setError("");
        if (!quiet) setCopy(false);
      }
    } catch {
      if (seq === serial.current) {
        retry.current =
          request.op === "answer" || request.op === "cancel"
            ? { op: "read", code: request.code }
            : request.op === "create"
              ? { op: "profile" }
              : request;
        setError(
          request.op === "join"
            ? "Check the code and confirm the room is still open."
            : "Could not confirm the match. Reconnect to check the latest score.",
        );
      }
    } finally {
      if (!quiet) {
        gate.current = false;
        setBusy(false);
      }
    }
  }
  useEffect(() => {
    void run({ op: "profile" });
    return () => {
      serial.current++;
      gate.current = false;
    };
  }, []);
  useEffect(() => {
    if (!live || !match) return;
    let stopped = false,
      timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      if (!document.hidden) await run({ op: "read", code: match.code }, true);
      if (!stopped) timer = setTimeout(poll, 1500);
    };
    timer = setTimeout(poll, 1400);
    const refresh = () => {
      if (!document.hidden) void run({ op: "read", code: match.code }, true);
    };
    document.addEventListener("visibilitychange", refresh);
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [live, match?.code]);
  const submit = (pick: Pick) => {
    if (match)
      void run({ op: "answer", code: match.code, turn: match.round, pick });
  };
  const selected = match?.game ?? game;
  return (
    <section className="fz-duel mx-auto w-full max-w-3xl px-3 py-5">
      <div className="mb-4 flex items-center justify-between">
        <a href="/arcade/rooms" className="duel-btn">
          <ArrowLeft size={16} /> Rooms
        </a>
        <span className="flex items-center gap-2 text-sm font-bold text-primary">
          <Radio size={16} /> Live · 2 players
        </span>
      </div>
      <div className="panel overflow-hidden p-4 sm:p-6">
        <div className="flex items-center justify-between">
          <div>
            <p className="eyebrow">Match Circuit</p>
            <h1 className="text-4xl">{titles[selected]}</h1>
          </div>
          <img
            className="h-20 w-1/3 object-contain"
            src={"/practice/" + selected + ".svg"}
            alt=""
          />
        </div>
        {error && (
          <div role="alert" className="my-3 text-gold">
            {error}{" "}
            <button disabled={busy} onClick={() => run(retry.current)}>
              Reconnect
            </button>
          </div>
        )}
        {summary && (
          <div className="my-4 flex flex-wrap gap-4 rounded-xl bg-primary/10 p-4 text-sm font-bold">
            <span className="flex items-center gap-2 text-gold">
              <Trophy size={18} />
              {summary.rank >= 30
                ? "Gold"
                : summary.rank >= 12
                  ? "Silver"
                  : summary.rank >= 3
                    ? "Bronze"
                    : "Rookie"}
            </span>
            <span>{summary.xp} Circuit XP</span>
            <span>{summary.rank} rank points</span>
            <span>{summary.wins} wins</span>
            <span>{summary.today}/5 today</span>
          </div>
        )}
        {!match && (
          <>
            {data?.resume && (
              <button
                className="go mb-3 w-full"
                disabled={busy}
                onClick={() => run({ op: "read", code: data.resume })}
              >
                Resume {data.resume}
              </button>
            )}
            <div className="grid grid-cols-3 gap-2">
              {(Object.keys(titles) as Game[]).map((g) => (
                <button
                  key={g}
                  aria-pressed={g === game}
                  onClick={() => setGame(g)}
                >
                  {titles[g]}
                </button>
              ))}
            </div>
            <p className="my-4">
              {game === "final"
                ? "Pick the champion for the year shown."
                : game === "rare"
                  ? "Pick a champion with the fewest titles in the stated period."
                  : "Finish in three darts or fewer. End on a double or inner bull."}{" "}
              Three shared rounds · 60 seconds each.
            </p>
            <button
              className="go w-full"
              disabled={busy || !data || !!data.resume}
              onClick={() => run({ op: "create", game })}
            >
              Create live room
            </button>
            <form
              className="mt-5 grid gap-2 sm:grid-cols-[1fr_auto]"
              onSubmit={(e) => {
                e.preventDefault();
                void run({ op: "join", code });
              }}
            >
              <input
                className="min-w-0 rounded-xl border bg-background p-3 uppercase"
                aria-label="Circuit code"
                placeholder="Circuit code"
                value={code}
                maxLength={12}
                autoComplete="off"
                onChange={(e) =>
                  setCode(e.target.value.toUpperCase().replace(/[\s-]/g, ""))
                }
              />
              <button disabled={busy || !/^C[A-F0-9]{8}$/.test(code)}>
                Join room
              </button>
            </form>
          </>
        )}
        {match?.stage === "waiting" && (
          <div className="my-4 text-center">
            <p>
              Share this code with one friend. Both players start when they
              join.
            </p>
            <h2 className="my-4 text-4xl tracking-widest">{match.code}</h2>
            <button
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(match.code);
                  setCopy(true);
                } catch {
                  setError("Copy the code above manually.");
                }
              }}
            >
              <Copy size={16} />
              {copy ? "Copied" : "Copy code"}
            </button>
            <p className="my-4" role="status">
              Waiting for a player · {match.seconds}s
            </p>
            <button
              disabled={busy}
              onClick={() => run({ op: "cancel", code: match.code })}
            >
              Cancel invitation
            </button>
          </div>
        )}
        {match && match.stage !== "waiting" && (
          <>
            <div className="my-4 grid grid-cols-3 items-center rounded-xl bg-primary/10 p-3 text-center">
              <strong>You · {match.mine}</strong>
              <b className="text-gold">
                {match.stage === "playing"
                  ? match.seconds + "s"
                  : match.stage === "expired"
                    ? "Expired"
                    : match.mine > match.theirs
                      ? "You won"
                      : match.mine === match.theirs
                        ? "Draw"
                        : "Rival won"}
              </b>
              <strong>Rival · {match.theirs}</strong>
            </div>
            {match.question && (
              <div key={match.round}>
                <p className="eyebrow">
                  Round {match.round} of 3 ·{" "}
                  {match.rivalLocked ? "Rival ready" : "Rival playing"}
                </p>
                <h2 className="my-2 text-2xl">{match.question.label}</h2>
                {match.locked ? (
                  <p role="status">Locked in. Waiting for the other player…</p>
                ) : (
                  <>
                    <p className="mb-3 text-sm text-muted-foreground">
                      {selected === "rare"
                        ? "Choose the fewest titles in this period."
                        : selected === "final"
                          ? "Who won? Use edition years for international cups and final years for leagues."
                          : match.question.choices.length
                            ? "Pick a winner for 50 points. A correct pick unlocks another 50 for a double-out in three darts. Lock both together."
                            : "Finish exactly on a double or bull. Tap the board or use the keypad."}
                    </p>
                    {match.question.target ? (
                      <Darts
                        target={match.question.target}
                        choices={match.question.choices}
                        disabled={busy || !!error}
                        submit={submit}
                      />
                    ) : (
                      <div className="grid gap-2 sm:grid-cols-2">
                        {match.question.choices.map((n) => (
                          <button
                            key={n}
                            disabled={busy || !!error}
                            onClick={() => submit(n)}
                          >
                            {n}
                          </button>
                        ))}
                      </div>
                    )}
                    <button
                      disabled={busy || !!error}
                      className="my-3"
                      onClick={() => submit(null)}
                    >
                      Pass
                    </button>
                  </>
                )}
              </div>
            )}
            {summary && (
              <p className="mb-3 font-semibold text-primary">
                {summary.earned
                  ? "+" +
                    summary.earned +
                    " XP · +" +
                    summary.gain +
                    " rank points"
                  : "No ranked award this match. See reward rules below."}
              </p>
            )}
            {!live && (
              <button
                className="go mb-4"
                disabled={busy}
                onClick={() => run({ op: "profile" })}
              >
                Back to lobby
              </button>
            )}
            {[...match.history].reverse().map((h) => (
              <article key={h.label} className="border-t py-3">
                <strong>
                  {h.label} · {h.mine} – {h.theirs}
                </strong>
                <p className="text-sm text-muted-foreground">{h.solution}</p>
              </article>
            ))}
          </>
        )}
        <details className="mt-4 text-sm">
          <summary className="min-h-11 cursor-pointer py-3 font-semibold text-primary">
            Circuit XP &amp; rank rules
          </summary>
          Both players must answer all three rounds and score above zero. Earn
          one XP per ten points. A win adds three rank points and a draw adds
          one. Only the first eligible match per opponent per game each UTC day
          counts, up to five matches a day. Bronze at 3, Silver at 12 and Gold
          at 30. Circuit badges have no cash value. Practice scores stay on your
          device.
        </details>
        <a
          className="duel-btn"
          href={"/practice/circuit.html?game=" + selected}
        >
          Practise offline
        </a>
      </div>
    </section>
  );
}
