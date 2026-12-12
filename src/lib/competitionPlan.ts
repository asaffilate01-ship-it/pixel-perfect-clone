import {draftRoundRobin} from "./clubPolicy.ts";

export type LeagueFormat="single"|"double";
export type PlannedFixture={id:string;round:number;home:string;away:string};
export type PlannedRound={round:number;fixtures:PlannedFixture[];bye:string|null};
export type LeaguePlan={format:LeagueFormat;roster:string[];rounds:PlannedRound[]};

/** Draft only. Membership IDs must come from one club roster snapshot. */
export function planLeague(roster:readonly string[],format:LeagueFormat):LeaguePlan|null{
 if(format!=="single"&&format!=="double")return null;
 const first=draftRoundRobin(roster);
 if(!first.length)return null;
 const rounds=first.map(r=>({...r,fixtures:r.fixtures.map((f,i)=>({...f,round:r.round,id:`r${r.round}-m${i+1}`}))}));
 if(format==="double")for(const r of first){
  const round=r.round+first.length;
  rounds.push({round,bye:r.bye,fixtures:r.fixtures.map((f,i)=>({id:`r${round}-m${i+1}`,round,home:f.away,away:f.home}))});
 }
 return {format,roster:[...roster],rounds};
}

export type KnockoutPair={id:string;home:string|null;away:string|null;bye:string|null};
export type KnockoutDraft={size:number;rounds:number;firstRound:KnockoutPair[];laterRounds:{round:number;matches:number}[]};
/** Input order supplies draft seeds; no claim that it is a merit ranking. */
export function planKnockout(roster:readonly string[]):KnockoutDraft|null{
 if(!draftRoundRobin(roster).length)return null;
 let size=2;while(size<roster.length)size*=2;
 let seeds=[1,2];
 while(seeds.length<size){const next=seeds.length*2;seeds=seeds.flatMap(s=>[s,next+1-s]);}
 const firstRound:KnockoutPair[]=[];
 for(let i=0;i<seeds.length;i+=2){
  const home=roster[seeds[i]!-1]??null,away=roster[seeds[i+1]!-1]??null;
  firstRound.push({id:`k1-m${i/2+1}`,home,away,bye:home===null?away:away===null?home:null});
 }
 const rounds=Math.log2(size);
 return {size,rounds,firstRound,laterRounds:Array.from({length:rounds-1},(_,i)=>({round:i+2,matches:size/2**(i+2)}))};
}

/** Must be populated by a trusted persistence adapter AFTER checking actual
 * room membership, final server outcome and one-to-one fixture linkage.
 * This arithmetic helper cannot authenticate a receipt and is not a scoring API. */
export type SettledFixture={fixtureId:string;roomId:string;home:string;away:string;outcome:"home"|"away"|"draw"};
export type Standing={memberId:string;played:number;wins:number;draws:number;losses:number;points:number;rank:number};
export type LeagueTable={standings:Standing[];settled:number;total:number;complete:boolean};

/** Fixed friendly league scoring: three points for a win, one for a draw.
 * Reject all malformed or duplicate receipts instead of silently dropping them.
 * Ties share rank; no arbitrary seeding or time-based winner is inferred. */
export function projectLeagueTable(roster:readonly string[],format:LeagueFormat,receipts:readonly SettledFixture[]):LeagueTable|null{
 const plan=planLeague(roster,format);if(!plan)return null;
 const fixtures=plan.rounds.flatMap(r=>r.fixtures),byId=new Map(fixtures.map(f=>[f.id,f]));
 const usedFixtures=new Set<string>(),usedRooms=new Set<string>();
 const rows=new Map<string,Standing>(roster.map(memberId=>[memberId,{memberId,played:0,wins:0,draws:0,losses:0,points:0,rank:0}]));
 for(const result of receipts){
  const fixture=byId.get(result.fixtureId);
  if(!fixture||typeof result.roomId!=="string"||!result.roomId.trim()||result.roomId.length>128||
     usedFixtures.has(result.fixtureId)||usedRooms.has(result.roomId)||
     result.home!==fixture.home||result.away!==fixture.away||
     !["home","away","draw"].includes(result.outcome))return null;
  const home=rows.get(fixture.home)!,away=rows.get(fixture.away)!;
  usedFixtures.add(fixture.id);usedRooms.add(result.roomId);
  home.played++;away.played++;
  if(result.outcome==="draw"){home.draws++;away.draws++;home.points++;away.points++;}
  else{const winner=result.outcome==="home"?home:away,loser=result.outcome==="home"?away:home;winner.wins++;winner.points+=3;loser.losses++;}
 }
 const standings=[...rows.values()].sort((a,b)=>b.points-a.points||b.wins-a.wins||roster.indexOf(a.memberId)-roster.indexOf(b.memberId));
 for(let i=0;i<standings.length;i++){
  const row=standings[i]!,previous=standings[i-1];
  row.rank=previous&&previous.points===row.points&&previous.wins===row.wins?previous.rank:i+1;
 }
 return {standings,settled:usedFixtures.size,total:fixtures.length,complete:usedFixtures.size===fixtures.length};
}
