/**
 * Read the release marker from the source being checked, rather than a
 * hardcoded historic date that can accidentally pass for the wrong build.
 * Kept in plain JavaScript so the Node 22 release probe needs no bundler.
 */
export function extractFanzenoReleaseMarker(source) {
  const match = source.match(/name:\s*["']fanzeno-release["']\s*,\s*content:\s*["']([a-zA-Z0-9_.-]+)["']/);
  if (!match?.[1]) {
    throw new Error("Missing Fanzeno release meta tag in src/routes/__root.tsx");
  }
  return match[1];
}

/** All public routes must render the expected application shell. */
export function isExpectedReleaseOnAllRoutes(results) {
  return results.length > 0 && results.every(
    (item) => item.ok && item.has_fanzeno_brand && item.has_release_marker &&
    item.route_matches === true && item.has_expected_title === true && item.is_html === true,
  );
}

const boardTitles = {
  territory: "Territory", "501": "Sports 501", connections: "Connections",
  draft: "Draft Five", bingo: "Sports Bingo", tower: "Category Tower", cards: "Stat Cards",
};

// Inspect the SSR document head, not arbitrary script text or a body substring.
// This is a bounded smoke parser for the app's generated HTML, not a browser DOM.
export function inspectPublishedRoute({ html, mime, requestedUrl, finalUrl, requiredMarker }) {
  const head = html.replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<(script|style|template|noscript)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, "")
    .match(/<head\b[^>]*>([\s\S]*?)<\/head\s*>/i)?.[1] ?? "";
  const markers = [];
  for (const tag of head.matchAll(/<meta\b(?:"[^"]*"|'[^']*'|[^'">])*>/gi)) {
    const attrs = new Map();
    let duplicate = false;
    for (const attr of tag[0].slice(5, -1).matchAll(/([^\s=/'"<>]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s<>"'=]+))/g)) {
      const key = attr[1].toLowerCase();
      if (attrs.has(key)) duplicate = true;
      attrs.set(key, attr[2] ?? attr[3] ?? attr[4]);
    }
    if (attrs.get("name") === "fanzeno-release") markers.push(duplicate ? null : attrs.get("content") ?? null);
  }
  const title = (head.match(/<title\b[^>]*>([^<]*)<\/title\s*>/i)?.[1] ?? "")
    .replace(/&mdash;|&#8212;|&#x2014;/gi, "—")
    .replace(/&middot;|&#183;|&#xb7;/gi, "·").replace(/&amp;|&#38;|&#x26;/gi, "&").trim();
  const requested = new URL(requestedUrl);
  const final = new URL(finalUrl);
  const cleanPath = (path) => path.replace(/\/$/, "") || "/";
  // TanStack's JSON search serializer quotes the string "501". Only accept
  // the exact logical value; no arbitrary quote stripping or default fallback.
  const normalize = (key, value) => key === "mode" && value === '"501"' ? "501" : value;
  const matchesSearch = requested.searchParams.size === final.searchParams.size && [...requested.searchParams].every(([key, value]) => {
    const values = final.searchParams.getAll(key);
    return requested.searchParams.getAll(key).length === 1 && values.length === 1 && normalize(key, values[0]) === normalize(key, value);
  });
  const route = cleanPath(requested.pathname);
  const mode = normalize("mode", requested.searchParams.get("mode"));
  const game = requested.searchParams.get("game");
  const local = requested.searchParams.get("session") === "local";
  let expectedTitle = null, titleRequired = false;
  if (route === "/arcade/board") {
    titleRequired = true;
    if (Object.hasOwn(boardTitles, mode)) expectedTitle = `${boardTitles[mode]} — Fanzeno arcade`;
  } else if (route === "/arcade/quiz-race") {
    titleRequired = true;
    if (game === "ludo") expectedTitle = "Quiz Ludo — Fanzeno Arcade";
    if (game === "snakes") expectedTitle = "Quiz Snakes & Ladders — Fanzeno Arcade";
  } else if (route === "/arcade/connect-four") {
    titleRequired = true;
    if (!local && !game) expectedTitle = "Connect Four — Fanzeno Arcade";
    if (local && game === "connect-four") expectedTitle = "Connect Four · Same-device practice — Fanzeno Arcade";
    if (local && game === "tic-tac-toe") expectedTitle = "Tic-Tac-Toe · Same-device practice — Fanzeno Arcade";
  }
  return {
    is_html: /^text\/html(?:\s*;|$)/i.test(mime ?? ""),
    observed_release_marker: markers.length === 1 ? markers[0] : null,
    has_release_marker: markers.length === 1 && markers[0] === requiredMarker,
    route_matches: requested.origin === final.origin && cleanPath(requested.pathname) === cleanPath(final.pathname) && matchesSearch,
    observed_title: title,
    expected_title: expectedTitle,
    has_expected_title: !titleRequired || (expectedTitle !== null && title === expectedTitle),
  };
}
