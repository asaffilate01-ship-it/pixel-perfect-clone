// Edition years (including postponed tournaments). Keep v1 ordering stable for saved daily games.
export const cups = [
  [
    "Football",
    "Men’s World Cup",
    "1930–2022",
    {
      Brazil: [1958, 1962, 1970, 1994, 2002],
      Germany: [1954, 1974, 1990, 2014],
      Italy: [1934, 1938, 1982, 2006],
      Argentina: [1978, 1986, 2022],
      Uruguay: [1930, 1950],
      France: [1998, 2018],
      England: [1966],
      Spain: [2010],
    },
    ["Netherlands", "Croatia", "Portugal", "Belgium", "Sweden"],
  ],
  [
    "Football",
    "Women’s World Cup",
    "1991–2023",
    {
      USA: [1991, 1999, 2015, 2019],
      Germany: [2003, 2007],
      Japan: [2011],
      Norway: [1995],
      Spain: [2023],
    },
    ["Brazil", "England", "Sweden", "China", "Netherlands", "Canada"],
  ],
  [
    "Cricket",
    "Men’s ODI World Cup",
    "1975–2023",
    {
      Australia: [1987, 1999, 2003, 2007, 2015, 2023],
      India: [1983, 2011],
      "West Indies": [1975, 1979],
      Pakistan: [1992],
      "Sri Lanka": [1996],
      England: [2019],
    },
    ["New Zealand", "South Africa", "Bangladesh", "Zimbabwe", "Afghanistan"],
  ],
  [
    "Cricket",
    "Men’s T20 World Cup",
    "2007–2024",
    {
      India: [2007, 2024],
      Pakistan: [2009],
      England: [2010, 2022],
      "West Indies": [2012, 2016],
      "Sri Lanka": [2014],
      Australia: [2021],
    },
    ["New Zealand", "South Africa", "Bangladesh", "Afghanistan", "Netherlands"],
  ],
  [
    "Rugby union",
    "Men’s World Cup",
    "1987–2023",
    {
      "New Zealand": [1987, 2011, 2015],
      Australia: [1991, 1999],
      "South Africa": [1995, 2007, 2019, 2023],
      England: [2003],
    },
    ["France", "Wales", "Ireland", "Scotland", "Argentina", "Fiji", "Japan"],
  ],
  [
    "Football",
    "Men’s European Championship",
    "1960–2024",
    {
      Spain: [1964, 2008, 2012, 2024],
      Germany: [1972, 1980, 1996],
      Italy: [1968, 2020],
      France: [1984, 2000],
      "Soviet Union": [1960],
      Czechoslovakia: [1976],
      Netherlands: [1988],
      Denmark: [1992],
      Greece: [2004],
      Portugal: [2016],
    },
    ["England", "Belgium", "Croatia", "Sweden", "Austria"],
  ],
  [
    "Football",
    "Men’s Copa América",
    "1993–2024",
    {
      Argentina: [1993, 2021, 2024],
      Uruguay: [1995, 2011],
      Brazil: [1997, 1999, 2004, 2007, 2019],
      Colombia: [2001],
      Chile: [2015, 2016],
    },
    ["Peru", "Paraguay", "Mexico", "Ecuador", "Bolivia", "Venezuela"],
  ],
  [
    "Football",
    "Men’s Africa Cup of Nations",
    "1990–2023",
    {
      Algeria: [1990, 2019],
      "Ivory Coast": [1992, 2015, 2023],
      Nigeria: [1994, 2013],
      "South Africa": [1996],
      Egypt: [1998, 2006, 2008, 2010],
      Cameroon: [2000, 2002, 2017],
      Tunisia: [2004],
      Zambia: [2012],
      Senegal: [2021],
    },
    ["Ghana", "Morocco", "Mali", "DR Congo", "Burkina Faso"],
  ],
];

export function draw(seed) {
  let n = seed >>> 0;
  function shuffle(items) {
    const a = [...items];
    for (let i = a.length - 1; i > 0; i--) {
      n = (Math.imul(1664525, n) + 1013904223) >>> 0;
      const j = Math.floor((n / 4294967296) * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  return shuffle(cups)
    .slice(0, 3)
    .map(([sport, title, period, wins, others]) => {
      const winners = shuffle(Object.keys(wins)).slice(0, 5);
      return {
        sport,
        title,
        period,
        wins,
        options: shuffle([
          ...winners,
          ...shuffle(others).slice(0, 8 - winners.length),
        ]),
      };
    });
}
export function points(round, name, star) {
  const count = round.wins[name]?.length;
  return (
    (!count ? 0 : count === 1 ? 30 : count === 2 ? 20 : 10) *
    (name === star ? 2 : 1)
  );
}
export function score(round, { picks, star }) {
  return picks.reduce((sum, name) => sum + points(round, name, star), 0);
}
export function ceiling(round) {
  const best = [...round.options]
    .sort((a, b) => points(round, b) - points(round, a))
    .slice(0, 3);
  return score(round, { picks: best, star: best[0] });
}
export function validRun(rounds, run) {
  return (
    Array.isArray(run) &&
    run.length <= 3 &&
    run.every(
      (r, i) =>
        Array.isArray(r?.picks) &&
        r.picks.length <= 3 &&
        new Set(r.picks).size === r.picks.length &&
        r.picks.every((p) => rounds[i].options.includes(p)) &&
        (r.star === null || r.picks.includes(r.star)) &&
        typeof r.locked === "boolean" &&
        (!(r.locked || i < run.length - 1) ||
          (r.locked && r.picks.length === 3 && r.star !== null)),
    )
  );
}
