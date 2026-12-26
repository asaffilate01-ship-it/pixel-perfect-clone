import {arcadeGuide,arcadeLaunch,gameMatchesSearch} from "./gameGuide.ts";

export const OFFLINE_PRACTICE = [
  {slug:"final-call",title:"Final Call",href:"/practice/circuit.html?game=final",description:"Find the champion from 20 competitions. Choose your league or mix sports.",tags:"football premier league champions league wnba nba nfl super bowl wimbledon nhl mlb f1 tennis rugby cricket darts snooker ice hockey baseball basketball world cup quiz",board:false},
  {slug:"rare-honour",title:"Rare Honour",href:"/practice/circuit.html?game=rare",description:"Find the least frequent champions. Three rounds of sports history.",tags:"football cricket rugby tennis nba f1 darts baseball nhl snooker basketball ice hockey rarity",board:false},
  {slug:"oche-rush",title:"Oche Rush",href:"/practice/circuit.html?game=oche",description:"Answer sports questions to earn darts or practise double-out checkouts.",tags:"darts dartboard double treble darts board",board:true},
  {slug:"podium-picks",title:"Podium Picks",href:"/practice/podium.html",description:"Pick three champions and double one score. Solo · 3 rounds · About 2 minutes.",tags:"football cricket rugby union daily trivia archive world cup",board:false},
  {slug:"kit-pairs",title:"Kit Pairs",href:"/practice/index.html",description:"Match the shirts. Play solo or share one device with a second player.",tags:"football memory two players pass and play board",board:true},
  {slug:"score-school",title:"Score School",href:"/practice/training.html",description:"Practise scoring in cricket, basketball and darts with three drills per pack.",tags:"solo training maths",board:false}
] as const;
export type CatalogueFilter="all"|"free"|"pro"|"solo"|"board"|"local"|"live"|"new"|"offline"|"saved";
export function practiceMatches(filter:CatalogueFilter,query:string,saved:readonly string[]){
 return OFFLINE_PRACTICE.filter(game=>
  ((filter==="new"&&(game.slug==="podium-picks"||game.href.includes("circuit.html")))||["all","free","solo","offline"].includes(filter)||(filter==="saved"&&saved.includes(game.slug))||(filter==="board"&&game.board)||(filter==="local"&&(game.board||game.href.includes("circuit.html"))))&&
  gameMatchesSearch(query,game.title,game.description,game.tags,"offline practice free"));
}
export function accessDecision(tier:unknown,known:boolean,pro:boolean,pending:boolean,failed:boolean){
 if(!known||!(tier==="free"||tier==="pro"))return "unavailable" as const;
 if(tier==="free")return "play" as const;
 if(pending)return "checking" as const;
 if(failed)return "retry" as const;
 return pro?"play" as const:"membership" as const;
}
type SecondaryLaunch =
 | {kind:"same-device"; game:"tic-tac-toe"|"connect-four";label:string}
 | {kind:"online";mode:"quiz-ludo"|"quiz-snakes-ladders"|"sports-mastermind";label:string};
export function secondaryArcadeLaunch(slug:unknown):SecondaryLaunch|undefined{
 if(slug==="tic-tac-toe"||slug==="connect-four")return {kind:"same-device",game:slug,label:"Play on one device"};
 if(slug==="quiz-ludo"||slug==="quiz-snakes-ladders"||slug==="sports-mastermind")return {kind:"online",mode:slug,label:"Find or host online room"};
 return undefined;
}
export function savedCatalogueCount(rows:readonly {slug:string}[],saved:readonly string[],sport:unknown){
 return OFFLINE_PRACTICE.filter(g=>saved.includes(g.slug)).length+
  new Set(rows.filter(row=>saved.includes(row.slug)&&arcadeGuide(row.slug)&&arcadeLaunch(row.slug,sport)).map(row=>row.slug)).size;
}
