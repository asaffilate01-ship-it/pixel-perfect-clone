import {test} from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {gridIdOrUndefined,gridDifficulty,validGridCriteria,gameSessionKey,createGameOperationGate,BATTLE_STALEMATE_TURNS,nextUnclaimedTurns,parseGameRoomSearch} from "../src/lib/gridSessionSafety.ts";
const id="00000000-0000-4000-8000-000000000001";
test("grid and room links validate UUIDs without falling back to a different game",()=>{
 assert.equal(gridIdOrUndefined(id),id);
 assert.equal(gridIdOrUndefined("ABCDEF00-0000-4000-8000-000000000001"),"abcdef00-0000-4000-8000-000000000001");
 for(const bad of [null,42,{},[],id+"\n",id+"?room=1","../admin","room_id=eq.any",""])assert.equal(gridIdOrUndefined(bad),undefined);
 assert.deepEqual(parseGameRoomSearch({}),{});
 assert.deepEqual(parseGameRoomSearch({room:id}),{room:id});
 for(const room of ["","x",null,42,{},id+",status=eq.active"])assert.deepEqual(parseGameRoomSearch({room}),{invalidRoom:true});
 assert.deepEqual(parseGameRoomSearch({invalidRoom:true}),{invalidRoom:true});
});
test("difficulty only accepts integral supported levels",()=>{
 for(let i=1;i<=4;i++){assert.equal(gridDifficulty(i),i);assert.equal(gridDifficulty(String(i)),i);}
 for(const bad of [true,false,null,[],[2],{},0,5,-1,1.2,Infinity,NaN,"2.5","2\n","02"," 2 ","1e0"])assert.equal(gridDifficulty(bad),undefined);
});
test("incomplete grid criteria never render as a playable board",()=>{
 const rows=["One","Two","Three"],cols=["Four","Five","Six"];
 assert.equal(validGridCriteria(rows,cols),true);
 for(const invalid of [[],["one"],["one","two","three","four"],["—","two","three"],[" ","two","three"],[null,"two","three"],["x".repeat(301),"two","three"],null])assert.equal(validGridCriteria(invalid,cols),false);
 assert.equal(validGridCriteria(rows,["One","Two","—"]),false);
});
test("match identity changes with account, mode, scope, difficulty and grid",()=>{
 const scope={sport:"football",mode:"cpu",grid:id,account:"account-a",competition:"scope-a",difficulty:2};
 const key=gameSessionKey(scope);
 assert.equal(gameSessionKey({...scope}),key);
 for(const changed of [{account:"account-b"},{mode:"pass"},{sport:"cricket"},{grid:null},{competition:"scope-b"},{difficulty:4}])assert.notEqual(gameSessionKey({...scope,...changed}),key);
});
test("duplicate actions, delayed CPU results and stale generations are rejected",async()=>{
 const gate=createGameOperationGate(),first=gate.begin();
 assert.ok(first);assert.equal(gate.begin(),null);assert.equal(gate.pending(),true);
 let release;const delayed=new Promise(resolve=>release=resolve);
 const completion=delayed.then(()=>gate.current(first)?gate.finish(first):false);
 gate.invalidate();const next=gate.begin();assert.ok(next);
 release();assert.equal(await completion,false);assert.equal(gate.current(next),true);
 assert.equal(gate.finish(first),false);assert.equal(gate.begin(),null);
 assert.equal(gate.finish(next),true);assert.equal(gate.pending(),false);assert.ok(gate.begin());
});
test("friendly no-progress turns draw at a finite bound, but claims reset the streak",()=>{
 let n=0;for(let i=0;i<BATTLE_STALEMATE_TURNS;i++)n=nextUnclaimedTurns(n,false);
 assert.equal(n,12);assert.equal(nextUnclaimedTurns(n,false),12);assert.equal(nextUnclaimedTurns(n,true),0);
 assert.equal(nextUnclaimedTurns(11,true),0);assert.equal(nextUnclaimedTurns(0,false),1);
});
test("grid loading remains read-only and generation is explicit",()=>{
 const play=fs.readFileSync(new URL("../src/routes/play.$sport.tsx",import.meta.url),"utf8");
 const endless=fs.readFileSync(new URL("../src/routes/endless.$sport.tsx",import.meta.url),"utf8");
 const query=play.slice(play.indexOf("const gridQuery = useQuery"),play.indexOf("const grid = gridQuery.data"));
 assert.ok(query.includes("fetchDailyGrid"));assert.ok(query.includes("fetchGridById"));assert.ok(query.includes("refetchOnWindowFocus:false"));assert.ok(query.includes("refetchOnReconnect:false"));
 assert.ok(!query.includes("generateEndlessGrid"));
 assert.ok(endless.includes("const generate=async()=>"));assert.ok(endless.includes("onClick={()=>void generate()}"));
 assert.ok(play.includes("Pass this turn"));assert.ok(play.includes("Confirm game change"));
});
