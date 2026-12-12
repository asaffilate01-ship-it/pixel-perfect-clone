import {test} from "node:test";
import assert from "node:assert/strict";
import {planLeague,planKnockout,projectLeagueTable} from "../src/lib/competitionPlan.ts";
const members=n=>Array.from({length:n},(_,i)=>`p${i+1}`);
const games=p=>p.rounds.flatMap(r=>r.fixtures);
test("double round-robin schedules every directed pairing exactly once, including odd rosters",()=>{
 for(let n=2;n<=16;n++){
  const roster=members(n),single=planLeague(roster,"single"),double=planLeague(roster,"double");
  assert.equal(games(single).length,n*(n-1)/2);
  assert.equal(games(double).length,n*(n-1));
  assert.equal(double.rounds.length,single.rounds.length*2);
  const pairs=new Set(games(double).map(f=>`${f.home}:${f.away}`));
  assert.equal(pairs.size,n*(n-1));
  const fixtureIds=new Set(games(double).map(f=>f.id));assert.equal(fixtureIds.size,pairs.size);
  for(const round of double.rounds){const used=round.fixtures.flatMap(f=>[f.home,f.away]);assert.equal(new Set(used).size,used.length);assert.equal(used.length+(round.bye?1:0),n);}
  for(let i=0;i<games(single).length;i++){const a=games(double)[i],b=games(double)[i+games(single).length];assert.equal(a.home,b.away);assert.equal(a.away,b.home);}
 }
});
test("knockout drafts have correct seed coverage and byes for every roster size",()=>{
 for(let n=2;n<=16;n++){
  const roster=members(n),draft=planKnockout(roster);
  const participants=draft.firstRound.flatMap(f=>[f.home,f.away]).filter(Boolean);
  assert.deepEqual([...participants].sort(),[...roster].sort());
  assert.equal(draft.firstRound.filter(f=>f.bye).length,draft.size-n);
  assert.ok(draft.firstRound.every(f=>f.home||f.away));
  assert.equal(draft.firstRound.filter(f=>!f.bye).length+draft.laterRounds.reduce((a,r)=>a+r.matches,0),n-1);
  assert.equal(draft.rounds,Math.ceil(Math.log2(n)));
  assert.deepEqual(draft,planKnockout(roster));
 }
});
test("league table derives points only from settled fixture receipts",()=>{
 const roster=members(3),plan=planLeague(roster,"single"),fixtures=games(plan);
 const empty=projectLeagueTable(roster,"single",[]);assert.equal(empty.complete,false);assert.ok(empty.standings.every(s=>s.points===0&&s.played===0&&s.rank===1));
 const receipts=fixtures.map((f,i)=>({fixtureId:f.id,roomId:`room-${i}`,home:f.home,away:f.away,outcome:i===0?"draw":"home"}));
 const table=projectLeagueTable(roster,"single",receipts);
 assert.equal(table.complete,true);assert.equal(table.settled,3);
 assert.equal(table.standings.reduce((n,s)=>n+s.points,0),8);
 assert.ok(table.standings.every(s=>s.played===2&&s.wins+s.draws+s.losses===s.played));
 assert.deepEqual(table,projectLeagueTable(roster,"single",[...receipts].reverse()));
});
test("duplicate rooms, duplicate fixtures, altered participants and invalid outcomes fail closed",()=>{
 const roster=members(4),fixtures=games(planLeague(roster,"single"));
 const receipt=(f,id)=>({fixtureId:f.id,roomId:id,home:f.home,away:f.away,outcome:"home"});
 const first=receipt(fixtures[0],"room1"),second=receipt(fixtures[1],"room2");
 for(const bad of [[first,first],[first,{...second,roomId:"room1"}],[{...first,home:"outsider"}],[{...first,fixtureId:"missing"}],[{...first,outcome:"timeout"}],[{...first,roomId:" "}]])assert.equal(projectLeagueTable(roster,"single",bad),null);
 for(const ids of [[],["a"],["a","a"],members(17)]){assert.equal(planLeague(ids,"single"),null);assert.equal(planKnockout(ids),null);}
 assert.equal(planLeague(roster,"invalid"),null);
});
