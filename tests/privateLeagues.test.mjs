import {test} from "node:test";
import assert from "node:assert/strict";
import {leagueActionSchema,leagueSeasonSchema,leagueEnabled,leagueStandings,canReplaceFixture,canOpenReplacement} from "../src/lib/privateLeagues.ts";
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
