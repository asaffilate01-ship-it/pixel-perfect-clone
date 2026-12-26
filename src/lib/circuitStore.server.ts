import {
  createCipheriv,
  createDecipheriv,
  hkdfSync,
  randomBytes,
} from "node:crypto";
import {
  newDuel,
  step,
  project,
  rewards,
  type Game,
  type Command,
  type Duel,
  type Reply,
} from "./circuitDuel.ts";
import type { Database } from "../integrations/supabase/types";
type Row = Database["public"]["Tables"]["arcade_rooms"]["Row"];
type Client =
  typeof import("../integrations/supabase/client.server").supabaseAdmin;
export const mode = "match-circuit-v1";
// Host-readable room settings must not reveal a rival's pending mark. Untrusted
// inserts must never count as matches. Bind every sealed snapshot to its row.
function key() {
  const secret =
    process.env["FANZENO_CIRCUIT_SECRET"] ||
    process.env["SUPABASE_SERVICE_ROLE_KEY"];
  if (!secret) throw Error("Circuit unavailable");
  return Buffer.from(hkdfSync("sha256", secret, "fanzeno", "circuit-v1", 32));
}
const bind = (r: Pick<Row, "id" | "host_id" | "code" | "version" | "status">) =>
  Buffer.from(
    JSON.stringify([mode, r.id, r.host_id, r.code, r.version, r.status]),
  );
export function seal(r: Duel) {
  const base = {
    id: r.id,
    host_id: r.host,
    mode_slug: mode,
    code: r.code,
    version: r.version,
    visibility: "private" as const,
    difficulty: 3,
    status:
      r.stage === "complete"
        ? "complete"
        : r.stage === "expired"
          ? "cancelled"
          : "active",
    round_no: r.history.length,
    turn_ends_at: new Date(r.deadline).toISOString(),
  };
  const nonce = randomBytes(12),
    cipher = createCipheriv("aes-256-gcm", key(), nonce);
  cipher.setAAD(bind(base));
  const body = Buffer.concat([
    cipher.update(JSON.stringify(r), "utf8"),
    cipher.final(),
  ]);
  return {
    ...base,
    settings: {
      rival: r.guest,
      snapshot: Buffer.concat([nonce, cipher.getAuthTag(), body]).toString(
        "base64",
      ),
    },
  };
}
export function open(row: ReturnType<typeof seal> | Row): Duel | null {
  if (row.mode_slug !== mode || row.visibility !== "private") return null;
  const s = row.settings as { snapshot?: string; rival?: string };
  if (typeof s?.snapshot !== "string" || s.snapshot.length > 16000) return null;
  const secret = key();
  try {
    const bytes = Buffer.from(s.snapshot, "base64");
    const decipher = createDecipheriv(
      "aes-256-gcm",
      secret,
      bytes.subarray(0, 12),
    );
    decipher.setAAD(bind(row));
    decipher.setAuthTag(bytes.subarray(12, 28));
    const r: Duel = JSON.parse(
      Buffer.concat([
        decipher.update(bytes.subarray(28)),
        decipher.final(),
      ]).toString("utf8"),
    );
    return r.guest === s.rival ? r : null;
  } catch {
    return null;
  }
}
import { drawStudio, reserve } from "./studioRounds.server.ts";
import { studioGame, acceptsPack } from "./circuitDuel.ts";
import { packLabels, archiveStart } from "./studioLabels.ts";
export type Request =
  | { op: "profile" | "create"; game?: Game; pack?: number | undefined }
  | (Command & { code: string });
export async function perform(
  db: Client,
  u: string,
  input: Request,
): Promise<Reply> {
  const history = async (status: string, account = u) => {
    const all: Duel[] = [];
    for (let offset = 0; ; offset += 100) {
      const { data, error } = await db
        .from("arcade_rooms")
        .select("*")
        .eq("mode_slug", mode)
        .eq("status", status)
        .or("host_id.eq." + account + ",settings->>rival.eq." + account)
        .order("created_at", { ascending: false })
        .order("id")
        .range(offset, offset + 99);
      if (error || !data) throw Error("Could not load your matches");
      for (const row of data) {
        const r = open(row);
        if (!r || (r.host !== account && r.guest !== account))
          throw Error("Match history unavailable");
        all.push(r);
      }
      if (data.length < 100) return all;
    }
  };
  const reply = async (r: Duel): Promise<Reply> => ({
    match: project(r, u, Date.now()),
    resume: "",
    summary:
      r.stage === "complete"
        ? rewards(await history("complete"), u, Date.now(), r.code)
        : null,
  });
  if (input.op === "profile" || input.op === "create") {
    const active = (await history("active")).find(
      (r) => r.deadline > Date.now(),
    );
    if (input.op === "profile")
      return {
        match: null,
        resume: active?.code ?? "",
        summary: rewards(await history("complete"), u, Date.now()),
      };
    if (active) return reply(active);
    const { count, error } = await db
      .from("arcade_rooms")
      .select("id", { count: "exact", head: true })
      .eq("mode_slug", mode)
      .eq("host_id", u)
      .gte("created_at", new Date(Date.now() - 3600000).toISOString());
    if (error || count === null || count >= 15)
      throw Error("Room limit reached or service unavailable");
    const r = newDuel(u, input.game!, Date.now());
    if (input.pack !== undefined) {
      if (
        !studioGame(r.game) ||
        !Number.isInteger(input.pack) ||
        !packLabels[input.pack] ||
        !acceptsPack(r.game, input.pack >= archiveStart)
      )
        throw Error("Invalid pack");
      r.pack = input.pack;
    }
    const saved = await db.from("arcade_rooms").insert(seal(r));
    if (saved.error) throw Error("Could not create a Circuit room");
    return reply(r);
  }
  if (!("code" in input)) throw Error("Room required");
  for (let retry = 0; retry < 5; retry++) {
    const { data, error } = await db
      .from("arcade_rooms")
      .select("*")
      .eq("code", input.code)
      .eq("mode_slug", mode)
      .maybeSingle();
    if (error || !data) throw Error("Room unavailable");
    const prior = open(data);
    if (!prior) throw Error("Room unavailable");
    if (
      input.op === "join" &&
      prior.stage === "waiting" &&
      prior.host !== u &&
      prior.deadline > Date.now() &&
      studioGame(prior.game)
    ) {
      const matches = await Promise.all([
        history("complete", prior.host),
        history("complete", u),
      ]);
      prior.upcoming = reserve(prior, matches.flat());
    }
    const r = step(prior, u, input, Date.now(), drawStudio);
    if (prior.version === r.version) return reply(r);
    const { settings, status, version, round_no, turn_ends_at } = seal(r);
    const changed = await db
      .from("arcade_rooms")
      .update({ settings, status, version, round_no, turn_ends_at })
      .eq("mode_slug", mode)
      .eq("id", prior.id)
      .eq("version", prior.version)
      .select("id")
      .maybeSingle();
    if (changed.error) throw Error("Could not confirm this round");
    if (changed.data) return reply(r);
  }
  throw Error("Match updated. Reconnect to check your turn.");
}
