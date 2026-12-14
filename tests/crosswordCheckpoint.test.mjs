import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {offlineCrossword} from "../src/lib/offlineCrosswords.ts";
import {crosswordScore,crosswordHint} from "../src/lib/crosswordPlay.ts";
import {crosswordPracticePuzzle,createCrosswordSnapshot,parseCrosswordSnapshot,crosswordSaveKey,encodeCrosswordSave,decodeCrosswordSave} from "../src/lib/crosswordCheckpoint.ts";
import {LOCAL_SAVE_TTL_MS,LOCAL_SAVE_MAX_BYTES,updateLocalSave} from "../src/lib/localTacticalSeries.ts";
const now=Date.parse("2026-12-14T19:05:00Z");
const make=(index=0,level=2,source="bundled")=>{
 const board=offlineCrossword(index);
 return crosswordPracticePuzzle(board.entries,board.size,board.label,level,source);
};
test("crossword checkpoint restores exact layout, filled letters, hint deduction and check state",()=>{
 for(const index of [0,1,2]){
  const puzzle=make(index);
  assert.ok(puzzle);
  const hint=crosswordHint(puzzle.layout,0,{},new Set());
  const letters={[hint.key]:hint.letter},hints=new Set([0]);
  const saved=createCrosswordSnapshot(puzzle,letters,hints,true);
  const restored=decodeCrosswordSave(encodeCrosswordSave(saved,now),now);
  assert.deepEqual(restored.session.snapshot,saved);
  assert.deepEqual(restored.session.puzzle,puzzle);
  assert.equal(restored.session.filled,1);
  assert.equal(restored.session.complete,false);
  assert.equal(crosswordScore(restored.session.puzzle.layout,restored.session.snapshot.letters,restored.session.snapshot.hints.length).score,0);
 }
});
test("completed catalogue practice recalculates score, never trusts a stored score or user",()=>{
 const puzzle=make(1,4,"catalogue");
 const all=Object.fromEntries([...puzzle.layout.cells].map(([k,v])=>[k,v.letter]));
 const saved=createCrosswordSnapshot(puzzle,all,new Set([1,0]),true);
 assert.deepEqual(saved.hints,[0,1]);
 const restored=parseCrosswordSnapshot(saved);
 assert.equal(restored.complete,true);
 assert.equal(crosswordScore(restored.puzzle.layout,restored.snapshot.letters,2).score,puzzle.layout.cells.size*100-300);
 for(const extra of [{score:10000},{userId:"other"},{ranked:true}])assert.equal(parseCrosswordSnapshot({...saved,...extra}),null);
 assert.equal(parseCrosswordSnapshot({...saved,checked:false}).complete,false);
});
test("checkpoint rejects foreign cells, invalid letters, duplicate hints and broken layouts",()=>{
 const puzzle=make(),base=createCrosswordSnapshot(puzzle,{},new Set(),false),key=[...puzzle.layout.cells.keys()][0];
 for(const altered of [
  {...base,version:2},{...base,letters:{"9:9":"A"}},{...base,letters:{[key]:"AA"}},
  {...base,letters:{[key]:"a"}},{...base,letters:{[key]:1}},{...base,hints:[0,0]},
  {...base,hints:[-1]},{...base,hints:[99]},{...base,hints:[1.5]},{...base,checked:"true"},
  {...base,puzzle:{...base.puzzle,size:100}},{...base,puzzle:{...base.puzzle,entries:[base.puzzle.entries[0]]}},
  {...base,puzzle:{...base.puzzle,label:"Bad\nlabel"}},{...base,puzzle:{...base.puzzle,difficulty:0}},
  {...base,puzzle:{...base.puzzle,source:"ranked"}}
 ])assert.equal(parseCrosswordSnapshot(altered),null);
 assert.deepEqual(createCrosswordSnapshot(puzzle,{[key]:""},new Set(),false).letters,{});
});
test("expired, oversized, future and wrong-format saves are rejected",()=>{
 const saved=createCrosswordSnapshot(make(),{},new Set(),false),raw=encodeCrosswordSave(saved,now);
 assert.ok(decodeCrosswordSave(raw,now+LOCAL_SAVE_TTL_MS-1));
 assert.equal(decodeCrosswordSave(raw,now+LOCAL_SAVE_TTL_MS),null);
 assert.equal(decodeCrosswordSave(raw,now-300001),null);
 assert.equal(decodeCrosswordSave("x".repeat(LOCAL_SAVE_MAX_BYTES+1),now),null);
 assert.equal(decodeCrosswordSave("{bad",now),null);
 assert.equal(decodeCrosswordSave(JSON.stringify({savedAt:now,snapshot:saved,score:0}),now),null);
});
test("device checkpoints are account-scoped and reject observed storage conflicts",()=>{
 const keys=[crosswordSaveKey(undefined),crosswordSaveKey("a"),crosswordSaveKey("b")];
 assert.equal(new Set(keys).size,3);
 const map=new Map(),storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
 const raw=encodeCrosswordSave(createCrosswordSnapshot(make(),{},new Set(),false),now);
 assert.equal(updateLocalSave(storage,keys[0],null,raw),"saved");
 assert.equal(updateLocalSave(storage,keys[0],null,"new"),"conflict");
 assert.equal(updateLocalSave(storage,keys[0],raw,null),"saved");
 assert.equal(map.get(keys[0]),undefined);
});
test("crossword reservation is deliberate and local resume does not request another puzzle",()=>{
 const route=readFileSync(new URL("../src/routes/arcade_.crossword.tsx",import.meta.url),"utf8");
 const effect=route.slice(route.indexOf("useEffect(()=>()=>gate.current.invalidate()"),route.indexOf("const load=async"));
 const resume=route.slice(route.indexOf("const resume=()=>"),route.indexOf("const result=crosswordScore"));
 assert.ok(!effect.includes("reserveCrossword"));
 assert.ok(!resume.includes("reserveCrossword"));
 assert.ok(route.includes("checkpoint.resume()"));
 assert.ok(route.includes("onClick={()=>void load(difficulty)}"));
});
