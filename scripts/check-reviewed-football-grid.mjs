// Read-only release acceptance for the two published Chelsea squares repaired in PR #54.
const project = "https://hcncbiufgcodempoapbf.supabase.co";
if (process.env.VITE_SUPABASE_URL !== project || !process.env.VITE_SUPABASE_PUBLISHABLE_KEY) {
  throw new Error("Expected the public Fanzeno project configuration.");
}
async function read(path, body) {
  const response = await fetch(project + "/rest/v1/" + path, {
    method: body ? "POST" : "GET",
    headers: {
      apikey: process.env.VITE_SUPABASE_PUBLISHABLE_KEY,
      "Content-Type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error(`Public scorer returned HTTP ${response.status}.`);
  return response.json();
}
const grids = await read(
  "grids?select=id,scheduled_for,row_criteria,column_criteria,sports!inner(slug)&sports.slug=eq.football&scheduled_for=in.(2026-09-01,2026-09-02)&published_at=not.is.null",
);
for (const date of ["2026-09-01", "2026-09-02"]) {
const grid = grids.find((candidate) => candidate.scheduled_for === date);
if (!grid) throw new Error("The published football grid was unavailable.");
const ids = [...grid.row_criteria, ...grid.column_criteria];
const labels = new Map(
  (await read("criteria?select=id,label&id=in.(" + ids.join(",") + ")")).map((c) => [
    c.id,
    c.label,
  ]),
);
const tests = date === "2026-09-01" ? [
  ["Won the Champions League", "Managed by Jose Mourinho", true],
  ["100+ Premier League appearances", "Managed by Jose Mourinho", true],
  ["Won the Champions League", "Represented France", false],
] : [
  ["Played for Chelsea", "Won the Champions League", true],
  ["Played for Chelsea", "100+ Premier League appearances", true],
  ["Represented France", "Won the Champions League", false],
];
for (const [row, col, expected] of tests) {
  const r = grid.row_criteria.findIndex((id) => labels.get(id) === row);
  const c = grid.column_criteria.findIndex((id) => labels.get(id) === col);
  if (r < 0 || c < 0) throw new Error("Expected grid criteria were missing.");
  for (const guess of ["Drogba", "Didier Drogba"]) {
    const [answer] = await read("rpc/fz_check_answer", {
      p_grid: grid.id,
      p_cell: r * 3 + c,
      p_guess: guess,
    });
    const passed =
      answer?.accepted === expected && (!expected || answer.athlete_name === "Didier Drogba");
    console.log(
      `${passed ? "PASS" : "FAIL"} | ${date} | ${row} × ${col} | ${guess} | expected ${expected}, received ${answer?.accepted}`,
    );
    if (!passed) process.exitCode = 1;
  }
}
}
