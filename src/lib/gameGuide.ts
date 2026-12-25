import {gridSportOrDefault} from "./playerJourney.ts";

/** Source routes, not proof of live backend availability or membership. */
export const ARCADE_LAUNCHES={
 "higher-lower":{to:"/arcade/higher-lower"},
 "crossword-quiz":{to:"/arcade/crossword"},
 "tic-tac-toe":{to:"/modes/$sport",params:{sport:"football"}},
 "connect-four":{to:"/arcade/connect-four"},
 "quiz-ludo":{to:"/arcade/quiz-race",search:{game:"ludo"}},
 "quiz-snakes-ladders":{to:"/arcade/quiz-race",search:{game:"snakes"}},
 "sports-mastermind":{to:"/arcade/mastermind"},
 territory:{to:"/arcade/board",search:{mode:"territory"}},
 "sports-501":{to:"/arcade/board",search:{mode:"501"}},
 connections:{to:"/arcade/board",search:{mode:"connections"}},
 "draft-xi":{to:"/arcade/board",search:{mode:"draft"}},
 bingo:{to:"/arcade/board",search:{mode:"bingo"}},
 "category-tower":{to:"/arcade/board",search:{mode:"tower"}},
 "stat-cards":{to:"/arcade/board",search:{mode:"cards"}}
} as const;
export type ArcadeSlug=keyof typeof ARCADE_LAUNCHES;
export type PlayStyle="solo"|"board"|"local"|"live";
export type Guide={styles:readonly PlayStyle[];label:string;tags:string};
const guides:Record<ArcadeSlug,Guide>={
 "higher-lower":{styles:["solo"],label:"Solo · compare records",tags:"higher lower same statistics comparison"},
 "crossword-quiz":{styles:["solo"],label:"Solo · word puzzle",tags:"crossword across down letters"},
 "tic-tac-toe":{styles:["solo","board","local"],label:"Grid battle · CPU or two players",tags:"noughts crosses tic tac toe grid pass play"},
 "connect-four":{styles:["solo","board","local"],label:"CPU or two players",tags:"connect four 4 in a row token pass play"},
 "quiz-ludo":{styles:["board","local","live"],label:"Same device or online rooms",tags:"ludo race four tokens board multiplayer"},
 "quiz-snakes-ladders":{styles:["board","local","live"],label:"Same device or online rooms",tags:"snakes and ladders race multiplayer"},
 "sports-mastermind":{styles:["local","live"],label:"Timed quiz · local or online",tags:"mastermind hot seat trivia timed multiplayer"},
 territory:{styles:["solo","board"],label:"Solo · claim zones",tags:"territory hex capture"},
 "sports-501":{styles:["solo","board"],label:"Solo · darts checkout",tags:"sports 501 darts double checkout"},
 connections:{styles:["solo"],label:"Solo · group of four puzzle",tags:"connections groups puzzle"},
 "draft-xi":{styles:["solo","board"],label:"Solo · sign five athletes",tags:"draft xi squad team five"},
 bingo:{styles:["solo","board"],label:"Solo · complete a line",tags:"bingo grid line"},
 "category-tower":{styles:["solo"],label:"Solo · eight levels",tags:"tower climb quiz"},
 "stat-cards":{styles:["solo"],label:"Solo · collect ten cards",tags:"stat cards survival quiz"}
};
export function arcadeGuide(slug:unknown):Guide|undefined{
 return typeof slug==="string"&&Object.hasOwn(guides,slug)?guides[slug as ArcadeSlug]:undefined;
}
export function arcadeLaunch(slug:unknown,sport:unknown){
 if(typeof slug!=="string"||!Object.hasOwn(ARCADE_LAUNCHES,slug))return undefined;
 if(slug==="tic-tac-toe")return {to:"/modes/$sport",params:{sport:gridSportOrDefault(sport)}} as const;
 return ARCADE_LAUNCHES[slug as ArcadeSlug];
}
export function gameMatchesSearch(query:string,...values:(string|undefined|null)[]):boolean{
 const terms=query.trim().toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
 const words=values.filter(Boolean).join(" ").toLowerCase().replace(/[^a-z0-9]+/g," ");
 return terms.every(term=>words.includes(term));
}
/** Rules-page destinations use only the allowlisted routes; never interpolate
 * a database slug into a URL. External/unknown keys do not launch anything. */
export function guideLaunchHref(slug:string,sport:unknown="football"):string|undefined{
 const selected=gridSportOrDefault(sport);
 if(slug==="daily-nine")return "/play/"+selected;
 if(slug==="endless-grid")return "/endless/"+selected;
 if(slug==="clue-ladder")return "/clue/"+selected;
 if(slug==="final-call")return "/practice/circuit.html?game=final";
 if(slug==="rare-honour")return "/practice/circuit.html?game=rare";
 if(slug==="oche-rush")return "/practice/circuit.html?game=oche";
 if(slug==="podium-picks")return "/practice/podium.html";
 if(slug==="kit-pairs")return "/practice/index.html";
 if(slug==="score-school")return "/practice/training.html";
 if(slug==="private-arena")return "/compete";
 if(slug==="local-tic-tac-toe")return "/arcade/connect-four?session=local&game=tic-tac-toe";
 const launch=arcadeLaunch(slug,selected);
 if(!launch)return undefined;
 if("params" in launch)return launch.to.replace("$sport",launch.params.sport);
 if("search" in launch)return launch.to+"?"+new URLSearchParams(launch.search).toString();
 return launch.to;
}
