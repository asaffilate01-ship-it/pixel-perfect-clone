import {test} from "node:test";
import assert from "node:assert/strict";
import {leagueActionSchema,leagueSeasonSchema,leagueEnabled,leagueStandings,canReplaceFixture,canOpenReplacement,leagueHistorySummarySchema,leagueHistoryDetailSchema,leagueHistoryPageSchema,leagueResponseSchema} from "../src/lib/privateLeagues.ts";
const id=n=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0");
const base={id:id(1),format:"single",sportId:id(10),difficulty:2,state:"active",revision:4,owner:true,rosterCurrent:true,players:[{id:id(2),nickname:"Alpha",you:true,consented:true},{id:id(3),nickname:"Bravo",you:false,consented:true}],fixtures:[{id:id(4),round:1,home:id(2),away:id(3),linked:true,roomId:id(5),outcome:null,attempt:1,roomState:"playing",retryVotes:[false,false]}]};
test("all four server feature gates are required",()=>{
 assert.equal(leagueEnabled("enabled","enabled","enabled","enabled"),true);
 for(let i=0;i<4;i++){const flags=Array(4).fill("enabled");flags[i]=undefined;assert.equal(leagueEnabled(...flags),false);}
 assert.equal(leagueEnabled("enabled"),false);
});
test("request cannot supply arbitrary actor, roster, room, score or outcome",()=>{
 const input={action:"settle",clubId:id(1),seasonId:id(6),fixtureId:id(4),revision:4};
 assert.equal(leagueActionSchema.safeParse(input).success,true);
 for(const extra of [{actor:id(2)},{roomId:id(5)},{outcome:"home"},{score:100},{players:[]},{tenantId:id(7)}])assert.equal(leagueActionSchema.safeParse({...input,...extra}).success,false);
});
test("projection denies missing consent, malformed fixtures and private fields",()=>{
 assert.equal(leagueSeasonSchema.safeParse(base).success,true);
 for(const altered of [{...base,players:base.players.map(p=>({...p,actor:id(8)}))},{...base,players:base.players.map(p=>({...p,you:false}))},{...base,players:base.players.map(p=>({...p,consented:false}))},{...base,fixtures:[]},{...base,state:"complete"},{...base,fixtures:[{...base.fixtures[0],home:id(9)}]},{...base,fixtures:[{...base.fixtures[0],linked:false,roomId:id(5)}]}])assert.equal(leagueSeasonSchema.safeParse(altered).success,false);
});
test("friendly standings use only final persisted outcomes",()=>{
 assert.deepEqual(leagueStandings(base).map(p=>p.points),[0,0]);
 const final={...base,state:"complete",fixtures:[{...base.fixtures[0],outcome:"away",roomState:"settled"}]};
 assert.equal(leagueSeasonSchema.safeParse(final).success,true);
 assert.deepEqual(leagueStandings(final).map(p=>[p.nickname,p.played,p.wins,p.losses,p.points]),[["Bravo",1,1,0,3],["Alpha",1,0,1,0]]);
});

test("only fixture participants may consent and only home can open after mutual consent",()=>{
 const f={...base.fixtures[0],roomState:"retryable",retryVotes:[true,false]};
 const season=leagueSeasonSchema.parse({...base,fixtures:[f]});
 assert.equal(canReplaceFixture(season,season.fixtures[0]),true);
 assert.equal(canOpenReplacement(season,season.fixtures[0]),false);
 const agreed=leagueSeasonSchema.parse({...base,fixtures:[{...f,retryVotes:[true,true]}]});
 assert.equal(canOpenReplacement(agreed,agreed.fixtures[0]),true);
 const away=leagueSeasonSchema.parse({...agreed,players:agreed.players.map(p=>({...p,you:!p.you}))});
 assert.equal(canOpenReplacement(away,away.fixtures[0]),false);
 assert.equal(canReplaceFixture(away,away.fixtures[0]),true);
 const exhausted=leagueSeasonSchema.parse({...base,fixtures:[{...f,attempt:3,retryVotes:[false,false]}]});
 assert.equal(canReplaceFixture(exhausted,exhausted.fixtures[0]),false);
 assert.equal(leagueSeasonSchema.safeParse({...base,fixtures:[{...f,roomState:"playing"}]}).success,false);
 assert.equal(leagueSeasonSchema.safeParse({...base,fixtures:[{...f,attempt:0}]}).success,false);
 const action={action:"retry_vote",clubId:id(1),seasonId:id(6),fixtureId:id(4),revision:4,ready:true};
 assert.equal(leagueActionSchema.safeParse(action).success,true);
 assert.equal(leagueActionSchema.safeParse({...action,roomId:id(5)}).success,false);
});

const history={id:id(20),format:"single",sportId:id(10),difficulty:2,state:"complete",createdAt:"2026-12-13T09:00:00+00:00",players:2,fixtures:1,settled:1};
test("archive actions are read-only and reject client-supplied actor and cursor timestamps",()=>{
 assert.equal(leagueActionSchema.safeParse({action:"history",clubId:id(1),beforeSeasonId:id(2)}).success,true);
 assert.equal(leagueActionSchema.safeParse({action:"read_history",clubId:id(1),seasonId:id(20)}).success,true);
 for(const extra of [{actor:id(5)},{before:"2026-12-13"},{state:"active"},{outcome:"home"}])assert.equal(leagueActionSchema.safeParse({action:"history",clubId:id(1),...extra}).success,false);
});
test("archive summary and cursor only represent bounded closed seasons",()=>{
 assert.equal(leagueHistorySummarySchema.safeParse(history).success,true);
 for(const altered of [{...history,state:"active"},{...history,players:17},{...history,settled:2},{...history,settled:0},{...history,createdAt:"bad"},{...history,actor:id(4)}])assert.equal(leagueHistorySummarySchema.safeParse(altered).success,false);
 const page=Array.from({length:8},(_,i)=>({...history,id:id(20+i)}));
 assert.equal(leagueHistoryPageSchema.safeParse({history:page,nextCursor:id(27)}).success,true);
 assert.equal(leagueHistoryPageSchema.safeParse({history:page,nextCursor:id(25)}).success,false);
 assert.equal(leagueHistoryPageSchema.safeParse({history:Array(8).fill(history),nextCursor:null}).success,false);
 assert.equal(leagueHistoryPageSchema.safeParse({history:page.slice(0,2),nextCursor:id(21)}).success,false);
 assert.equal(leagueResponseSchema.safeParse({history:[history]}).success,false);
 assert.equal(leagueResponseSchema.safeParse({history:[history],nextCursor:null}).success,true);
});
test("archive details reveal confirmed results but no private room or actor identities",()=>{
 const detail={id:history.id,format:history.format,sportId:history.sportId,difficulty:history.difficulty,state:history.state,createdAt:history.createdAt,
 players:[{id:id(2),nickname:"Alpha",you:true},{id:id(3),nickname:"Bravo",you:false}],
 fixtures:[{id:id(8),round:1,home:id(2),away:id(3),outcome:"home"}]};
 const parsed=leagueHistoryDetailSchema.parse(detail);
 assert.deepEqual(leagueStandings(parsed).map(p=>p.points),[3,0]);
 for(const altered of [{...detail,state:"draft"},{...detail,players:detail.players.map(p=>({...p,actor:id(99)}))},{...detail,fixtures:[{...detail.fixtures[0],roomId:id(9)}]},{...detail,fixtures:[{...detail.fixtures[0],outcome:null}]},{...detail,fixtures:[{...detail.fixtures[0],away:id(99)}]}])assert.equal(leagueHistoryDetailSchema.safeParse(altered).success,false);
 const cancelled=leagueHistoryDetailSchema.parse({...detail,state:"cancelled",fixtures:[{...detail.fixtures[0],outcome:null}]});
 assert.deepEqual(leagueStandings(cancelled).map(p=>p.points),[0,0]);
});

import {knockoutCreationEnabled} from "../src/lib/privateLeagues.ts";
import {projectKnockout} from "../src/lib/knockoutResults.ts";
test("knockout creation is explicitly gated and accepts only the server-owned setup contract",()=>{
 assert.equal(knockoutCreationEnabled(true,"enabled"),true);
 for(const [ready,flag] of [[false,"enabled"],[true,undefined],[true,"true"]])assert.equal(knockoutCreationEnabled(ready,flag),false);
 const setup={action:"create",clubId:id(1),requestId:id(5),format:"knockout",sportId:id(10),difficulty:2};
 assert.equal(leagueActionSchema.safeParse(setup).success,true);
 for(const extra of [{roster:[id(2),id(3)]},{winner:id(2)},{seeds:[id(3),id(2)]}])assert.equal(leagueActionSchema.safeParse({...setup,...extra}).success,false);
});
test("knockout server responses validate actual bracket progress, including odd roster and archive",()=>{
 const players=Array.from({length:5},(_,i)=>({id:id(30+i),nickname:"Player "+i,you:i===0,consented:true}));
 const roster=players.map(p=>p.id),fixtures=[],receipts=[];
 const snapshot=()=>({...base,format:"knockout",players,fixtures,state:receipts.length===4?"complete":"active"});
 const archived=()=>({id:history.id,format:"knockout",sportId:history.sportId,difficulty:history.difficulty,createdAt:history.createdAt,state:receipts.length===4?"complete":"cancelled",players:players.map(({consented,...p})=>p),fixtures:fixtures.map(({id,round,home,away,outcome})=>({id,round,home,away,outcome}))});
 while(true){
  const view=projectKnockout(roster,receipts);
  const ready=view.rounds.flat().filter(m=>m.status==="ready");
  for(const m of ready)if(!fixtures.some(f=>f.home===m.home&&f.away===m.away)){
   fixtures.push({id:id(50+fixtures.length),round:Number(m.id[1]),home:m.home,away:m.away,linked:false,roomId:null,outcome:null,attempt:0,roomState:"unlinked",retryVotes:[false,false]});
  }
  assert.equal(leagueSeasonSchema.safeParse(snapshot()).success,true);
  assert.equal(leagueHistoryDetailSchema.safeParse(archived()).success,true);
  assert.equal(leagueSeasonSchema.safeParse({...snapshot(),fixtures:fixtures.slice(1)}).success,false);
  const summary={...history,format:"knockout",players:5,fixtures:fixtures.length,settled:receipts.length,state:receipts.length===4?"complete":"cancelled"};
  assert.equal(leagueHistorySummarySchema.safeParse(summary).success,true);
  if(view.champion){
   assert.equal(leagueSeasonSchema.safeParse({...snapshot(),state:"active"}).success,false);
   assert.equal(leagueHistoryDetailSchema.safeParse({...archived(),state:"cancelled"}).success,false);
   break;
  }
  const m=ready.at(-1),f=fixtures.find(f=>f.home===m.home&&f.away===m.away);
  const room=id(100+receipts.length);
  Object.assign(f,{outcome:"away",linked:true,attempt:1,roomState:"settled",roomId:[f.home,f.away].includes(roster[0])?room:null});
  receipts.push({fixtureId:m.id,roomId:room,home:m.home,away:m.away,winner:m.away});
 }
});
