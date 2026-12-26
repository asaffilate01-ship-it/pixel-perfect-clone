import { packLabels, archiveStart } from "@/lib/studioLabels";
import { useState, useEffect, useRef } from "react";
import { Link } from "@tanstack/react-router";
import { Copy, ArrowLeft, Radio, Trophy } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { circuitAction } from "@/lib/circuit.functions";
import {
  dartPoints,
  studioGame,
  archiveGame,
  acceptsPack,
  titles,
  type Game,
  type Reply,
  type Pick,
} from "@/lib/circuitDuel";
import type { Request } from "@/lib/circuitStore.server";

function matchesCompetition(label: string, query: string) {
  const words = (s: string) =>
    s
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter(Boolean);
  const tokens = words(label);
  return words(query).every((t) =>
    tokens.some((word) => word === t || (t.length >= 3 && word.startsWith(t))),
  );
}
const instructions: Record<Game, string> = {
  final: "Pick the champion for the year shown.",
  rare: "Find a champion with the fewest titles.",
  oche: "Pick a winner, then finish on a double or inner bull.",
  sprint: "Pick the champion, host, score or player.",
  recall: "Type the full name. Accents and punctuation are optional.",
  rewind: "Match the name to one of the listed years.",
  darts:
    "Choose an answer for 50 points. Hit the called bed for another 50 with a correct answer.",
  spotlight: "Identify the score, driver, player or gold-winning delegation.",
  clash: "Compare match stats, gold medals, opening goals or starting grids.",
};
export function CircuitLive({
  game,
  initialPack,
}: {
  game: Game;
  initialPack?: number | undefined;
}) {
  const pack =
    initialPack !== undefined &&
    studioGame(game) &&
    packLabels[initialPack] &&
    acceptsPack(game, initialPack >= archiveStart)
      ? initialPack
      : -1;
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
          search={{
            next:
              "/arcade/rooms?circuit=" +
              game +
              (pack >= 0 ? "&pack=" + pack : ""),
          }}
        >
          Sign in to play
        </Link>{" "}
        <a
          className="duel-btn"
          href={
            studioGame(game)
              ? "/practice/studio.html?mode=" +
                game +
                (pack >= 0 ? "&pack=" + pack : "")
              : "/practice/circuit.html?game=" + game
          }
        >
          Free practice
        </a>
      </div>
    );
  return (
    <DuelPanel key={user.id + game + pack} initial={game} initialPack={pack} />
  );
}
function Darts({
  submit,
  disabled,
  target,
  choices,
  single,
}: {
  submit: (p: Pick) => void;
  disabled: boolean;
  target: number;
  choices: string[];
  single: boolean;
}) {
  const [answer, setAnswer] = useState("");
  const [marks, setMarks] = useState<number[]>([]);
  const [ring, setRing] = useState(1);
  const left = target - marks.reduce((s, n) => s + dartPoints(n), 0);
  const ready = single ? marks.length === 1 : left <= 1 || marks.length === 3;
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
          <legend className="mb-2 font-semibold">
            {single ? "Pick your answer" : "Who won this edition?"}
          </legend>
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
            {single
              ? "Aim for " +
                ["", "single", "double", "treble"][Math.floor(target / 100)] +
                " " +
                (target % 100)
              : "Check out " + target + " · Double or inner bull"}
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
                {single
                  ? ready
                    ? "Ready"
                    : "One dart"
                  : left < 0 ||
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
export function DuelPanel({
  initial,
  initialPack = -1,
}: {
  initial: Game;
  initialPack?: number;
}) {
  const [pack, setPack] = useState(initialPack);
  const [filter, setFilter] = useState("");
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
            src={
              "/practice/" +
              (studioGame(selected)
                ? selected === "darts"
                  ? "oche"
                  : archiveGame(selected)
                    ? "podium"
                    : "final"
                : selected) +
              ".svg"
            }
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
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {(Object.keys(titles) as Game[]).map((g) => (
                <button
                  key={g}
                  aria-pressed={g === game}
                  onClick={() => {
                    setGame(g);
                    setFilter("");
                    if (!acceptsPack(g, pack >= archiveStart)) setPack(-1);
                  }}
                >
                  {titles[g]}
                </button>
              ))}
            </div>
            {studioGame(game) && (
              <div className="mt-4">
                <input
                  type="search"
                  aria-label="Filter competitions"
                  className="w-full rounded-xl border bg-background p-3"
                  placeholder="Filter by sport or competition"
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                />
                <label className="mt-2 block">
                  Competition
                  <select
                    className="mt-1 block w-full min-w-0 rounded-xl border bg-background p-3"
                    value={pack}
                    onChange={(e) => setPack(Number(e.target.value))}
                  >
                    <option value={-1}>Mixed draw</option>
                    {packLabels.map((label, i) =>
                      acceptsPack(game, i >= archiveStart) &&
                      (i === pack || matchesCompetition(label, filter)) ? (
                        <option key={i} value={i}>
                          {label}
                        </option>
                      ) : null,
                    )}
                  </select>
                </label>
                {filter.trim() && (
                  <p role="status">
                    {
                      packLabels.filter(
                        (label, i) =>
                          acceptsPack(game, i >= archiveStart) &&
                          matchesCompetition(label, filter),
                      ).length
                    }{" "}
                    matching packs · select one above
                  </p>
                )}
              </div>
            )}
            <p className="my-4">
              {instructions[game]} Three shared rounds · 60 seconds each.
            </p>
            <button
              className="go w-full"
              disabled={busy || !data || !!data.resume}
              onClick={() =>
                run({ op: "create", game, ...(pack >= 0 ? { pack } : {}) })
              }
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
                      {studioGame(selected)
                        ? instructions[selected]
                        : selected === "rare"
                          ? "Choose the fewest titles in this period."
                          : selected === "final"
                            ? "Who won? Use edition years for international cups and final years for leagues."
                            : match.question.choices.length
                              ? "Pick a winner for 50 points. A correct pick unlocks another 50 for a double-out in three darts. Lock both together."
                              : "Finish exactly on a double or bull. Tap the board or use the keypad."}
                    </p>
                    {match.question.target ? (
                      <Darts
                        single={selected === "darts"}
                        target={match.question.target}
                        choices={match.question.choices}
                        disabled={busy || !!error}
                        submit={submit}
                      />
                    ) : selected === "recall" ? (
                      <form
                        className="grid gap-2"
                        onSubmit={(e) => {
                          e.preventDefault();
                          const s = String(
                            new FormData(e.currentTarget).get("answer") ?? "",
                          ).trim();
                          if (s) submit(s);
                        }}
                      >
                        <input
                          name="answer"
                          aria-label="Your answer"
                          placeholder="Type the full name"
                          autoComplete="off"
                          required
                          maxLength={100}
                          className="rounded-xl border bg-background p-3"
                        />
                        <button className="go" disabled={busy || !!error}>
                          Lock answer
                        </button>
                      </form>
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
            {[...match.history].reverse().map((h, i) => (
              <article key={h.label + i} className="border-t py-3">
                <strong>
                  {h.label} · {h.mine} – {h.theirs}
                </strong>
                <p className="text-sm text-muted-foreground">{h.solution}</p>
              </article>
            ))}
          </>
        )}
        {acceptsPack(selected, true) && (
          <p className="mt-4 text-xs text-muted-foreground">
            Match data from{" "}
            <a className="underline" href="https://cricsheet.org/">
              Cricsheet
            </a>{" "}
            under{" "}
            <a
              className="underline"
              href="https://opendatacommons.org/licenses/by/1-0/"
            >
              ODC-By 1.0
            </a>{" "}
            and OpenFootball (public domain). NFL data adapted from{" "}
            <a href="https://github.com/nflverse/nfldata">nflverse</a> (
            <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>
            ). Olympic results from rgriffin and Olympedia. Opening goals via
            martj42. Scores via ESPN. F1 results and grids adapted from{" "}
            <a href="https://github.com/f1db/f1db">F1DB</a> (
            <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>
            ).{" "}
            <a className="underline" href="/practice/studio.html#sources">
              Data sources
            </a>
          </p>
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
          href={
            studioGame(selected)
              ? "/practice/studio.html?mode=" + selected
              : "/practice/circuit.html?game=" + selected
          }
        >
          Practise offline
        </a>
      </div>
    </section>
  );
}
