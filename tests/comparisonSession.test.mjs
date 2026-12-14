import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {makeHigherLowerRun} from "../src/lib/higherLower.ts";
import {scoreQuestion} from "../src/lib/arcadeScoring.ts";
import {createComparisonSession,comparisonStamp,chooseComparison,advanceComparison,replayComparison,encodeComparisonSave,decodeComparisonSave,comparisonSaveKey,comparisonBestKey} from "../src/lib/comparisonSession.ts";
import {LOCAL_SAVE_TTL_MS,LOCAL_SAVE_MAX_BYTES} from "../src/lib/localTacticalSeries.ts";
const id="00000000-0000-4000-8000-000000000001",other="00000000-0000-4000-8000-000000000002",now=Date.parse("2026-12-14T21:35:00Z");
const card=(name,value)=>({name,value,display:String(value),sport:"Tennis",metric:"Titles"});
const pair=(a,b)=>({a,b,gap:Math.abs(a.value-b.value)/Math.max(a.value,b.value,1)});
const pairs=[pair(card("A",10),card("B",15)),pair(card("C",9),card("D",9)),pair(card("E",25),card("F",20)),pair(card("G",1),card("H",2))];
const make=(level=2)=>createComparisonSession(id,level,"bundled",pairs);
const choose=(s,guess)=>chooseComparison(s,comparisonStamp(s),guess);
const next=s=>advanceComparison(s,comparisonStamp(s));
test("comparison history derives exact lives, points, streak and reveal",()=>{
 let s=make();
 s=choose(s,"higher");
 assert.equal(s.score,scoreQuestion(2,1));assert.equal(s.lives,3);assert.equal(s.lastCorrect,true);assert.equal(s.round,0);
 s=next(s);s=choose(s,"same");
 assert.equal(s.score,scoreQuestion(2,1)+scoreQuestion(2,2));assert.equal(s.streak,2);
 s=next(s);s=choose(s,"higher");
 assert.equal(s.lives,2);assert.equal(s.streak,0);assert.equal(s.bestStreak,2);assert.equal(s.lastCorrect,false);
 assert.deepEqual(replayComparison(s.snapshot),s);
});
test("repeat clicks, wrong run and stale continuations never change a newer comparison",()=>{
 const initial=make(),stamp=comparisonStamp(initial);
 const revealed=choose(initial,"higher");
 assert.equal(chooseComparison(revealed,stamp,"lower"),revealed);
 assert.equal(choose(revealed,"same"),revealed);
 assert.equal(advanceComparison(initial,stamp),initial);
 const advanced=next(revealed);
 assert.equal(advanceComparison(advanced,comparisonStamp(revealed)),advanced);
 assert.equal(chooseComparison(advanced,{id:other,step:comparisonStamp(advanced).step},"same"),advanced);
});
test("third miss and last comparison preserve their reveal before the result screen",()=>{
 let s=make();
 for(const guess of ["lower","higher"]){s=next(choose(s,guess));}
 s=choose(s,"higher");
 assert.equal(s.lives,0);assert.equal(s.revealed,true);assert.equal(s.finished,false);
 const restored=decodeComparisonSave(encodeComparisonSave(s.snapshot,now),now).session;
 assert.deepEqual(restored,s);assert.equal(choose(restored,"lower"),restored);
 s=next(restored);assert.equal(s.finished,true);assert.equal(s.round,3);
 assert.equal(next(s),s);assert.deepEqual(replayComparison(s.snapshot),s);
 let complete=make(4);
 for(const guess of ["higher","same","lower","higher"])complete=next(choose(complete,guess));
 assert.equal(complete.finished,true);assert.equal(complete.round,4);assert.equal(complete.bestStreak,4);assert.equal(complete.lives,3);
});
test("catalogue sequence is frozen, extra provider metadata is not saved",()=>{
 const cards=Array.from({length:8},(_,i)=>({...card("Athlete "+i,i+1),id:"internal-"+i,metadata:"not stored"}));
 const run=makeHigherLowerRun(cards,3,123),s=createComparisonSession(id,3,"catalogue",run);
 assert.ok(s);
 assert.equal(s.snapshot.pairs.length,run.length);
 assert.equal(JSON.stringify(s.snapshot).includes("internal-"),false);
 assert.equal(JSON.stringify(s.snapshot).includes("metadata"),false);
 assert.deepEqual(decodeComparisonSave(encodeComparisonSave(s.snapshot,now),now).session,s);
});
test("invalid pairs, repeated pair IDs, inconsistent records and impossible histories fail closed",()=>{
 const base=make().snapshot;
 for(const bad of [
  {...base,score:99},{...base,version:2},{...base,difficulty:2.5},{...base,source:"ranked"},
  {...base,pairs:[pair(card("A",1),{...card("B",2),sport:"Cricket"})]},
  {...base,pairs:[pair(card("A",1),{...card("B",2),metric:"Other"})]},
  {...base,pairs:[pair(card("A",1),card("a",2))]},
  {...base,pairs:[pairs[0],pair(pairs[0].b,pairs[0].a)]},
  {...base,pairs:[pairs[0],pair(card("A",99),card("C",1))]},
  {...base,pairs:[{...pairs[0],gap:0}]},{...base,pairs:[]},
  {...base,pairs:[pair(card("A",1),card("B",NaN))]},
  {...base,events:[{kind:"next"}]},
  {...base,events:[{kind:"guess",guess:"higher"},{kind:"guess",guess:"lower"}]},
  {...base,events:[{kind:"guess",guess:"higher",score:1000}]}
 ])assert.equal(replayComparison(bad),null);
});
test("scoped saves and best streaks reject expiry and wrong format",()=>{
 const raw=encodeComparisonSave(make().snapshot,now);
 assert.equal(decodeComparisonSave(raw,now+LOCAL_SAVE_TTL_MS),null);
 assert.equal(decodeComparisonSave(raw,now-300001),null);
 assert.equal(decodeComparisonSave("x".repeat(LOCAL_SAVE_MAX_BYTES+1),now),null);
 assert.equal(decodeComparisonSave("not json",now),null);
 assert.equal(new Set([comparisonSaveKey(undefined),comparisonSaveKey("a"),comparisonSaveKey("b")]).size,3);
 assert.equal(new Set([comparisonBestKey(undefined,2),comparisonBestKey("a",2),comparisonBestKey("a",3),comparisonBestKey("b",2)]).size,4);
});
test("resume uses frozen checkpoint data without reserving a new comparison run",()=>{
 const route=readFileSync(new URL("../src/routes/arcade_.higher-lower.tsx",import.meta.url),"utf8");
 assert.ok(route.includes("if(!checkpoint.ready||hasOffer||inRun)return;"));
 assert.ok(route.includes("const run=session?.snapshot.pairs??preparedRun"));
 const resume=route.slice(route.indexOf("const resume=()=>"),route.indexOf("const saveControl="));
 assert.ok(resume.includes("checkpoint.resume()"));assert.ok(!resume.includes("fetchHigherLowerCards"));
 assert.ok(route.includes("onClick={startPractice}"));
});
