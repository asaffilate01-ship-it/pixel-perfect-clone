import {test} from "node:test";
import assert from "node:assert/strict";
import {buildCrosswordLayout,crosswordEntryCells,chooseCrosswordEntry,nextCrosswordCell,arrowCrosswordCell,crosswordHint,crosswordScore} from "../src/lib/crosswordPlay.ts";
import {OFFLINE_CROSSWORDS,offlineCrossword} from "../src/lib/offlineCrosswords.ts";
import {legalDoubleCheckout,canSetupDart,resolveDartVisit,createBoardActionGate,resolveConnection} from "../src/lib/boardPlaySafety.ts";

test("every bundled crossword has consistent crossings, numbered clues and a complete reachable solution",()=>{
 assert.equal(OFFLINE_CROSSWORDS.length,3);
 for(const puzzle of OFFLINE_CROSSWORDS){
  const layout=buildCrosswordLayout(puzzle.entries,puzzle.size);
  assert.ok(layout,puzzle.label);
  assert.equal(layout.clueNumbers.length,puzzle.entries.length);
  const letters=Object.fromEntries([...layout.cells].map(([key,cell])=>[key,cell.letter]));
  assert.deepEqual(crosswordScore(layout,letters,0),{correct:layout.cells.size,filled:layout.cells.size,complete:true,score:layout.cells.size*100});
  for(const entry of layout.entries)assert.equal(crosswordEntryCells(entry).map(k=>letters[k]).join(""),entry.answer);
 }
 assert.equal(offlineCrossword(3).label,OFFLINE_CROSSWORDS[0].label);
});

test("malformed, contradictory, disconnected and unnumbered crossword words fail closed",()=>{
 const entries=[{answer:"RUGBY",clue:"Sport",row:3,col:2},{answer:"RUN",clue:"Sprint",row:3,col:2,vertical:true}];
 assert.ok(buildCrosswordLayout(entries,9));
 for(const invalid of [null,[],[null,{}],[entries[0],{...entries[1],answer:"SUN"}],[entries[0],{...entries[1],row:0,col:0}], [...entries,{answer:"CAR",clue:"Vehicle",row:4,col:3,vertical:true}], [...entries,{...entries[0]}],[entries[0],{...entries[1],row:3.5}],[entries[0],{...entries[1],col:8,answer:"LONGWORD"}],[entries[0],{...entries[1],vertical:"true"}]]){
  assert.equal(buildCrosswordLayout(invalid,9),null);
 }
 for(const size of [null,6,16,9.5,"9"])assert.equal(buildCrosswordLayout(entries,size),null);
});

test("crossword navigation preserves selected direction at crossings and stops at the word edge",()=>{
 const layout=buildCrosswordLayout(OFFLINE_CROSSWORDS[1].entries,9);
 assert.equal(chooseCrosswordEntry(layout,"3:2",1),1);
 assert.equal(nextCrosswordCell(layout,"3:2",1,1),"4:2");
 assert.equal(nextCrosswordCell(layout,"3:2",0,1),"3:3");
 assert.equal(nextCrosswordCell(layout,"3:2",0,-1),null);
 assert.equal(nextCrosswordCell(layout,"5:2",1,1),null);
 assert.deepEqual(arrowCrosswordCell(layout,"3:2","ArrowDown"),{key:"4:2",entry:1});
 assert.equal(arrowCrosswordCell(layout,"3:2","ArrowLeft"),null);
});

test("hints fill blanks then wrong letters once per clue, with bounded score deductions",()=>{
 const layout=buildCrosswordLayout(OFFLINE_CROSSWORDS[1].entries,9);
 assert.deepEqual(crosswordHint(layout,0,{},new Set()),{key:"3:2",letter:"R"});
 assert.equal(crosswordHint(layout,0,{},new Set([0])),null);
 const wrong={"3:2":"X","3:3":"U","3:4":"G","3:5":"B","3:6":"Y"};
 assert.deepEqual(crosswordHint(layout,0,wrong,new Set()),{key:"3:2",letter:"R"});
 const exact={...wrong,"3:2":"R"};
 assert.equal(crosswordHint(layout,0,exact,new Set()),null);
 assert.equal(crosswordScore(layout,{"3:2":"R"},1).score,0);
 assert.equal(crosswordScore(layout,exact,1).score,350);
});

const visit=(remaining)=>({remaining,visitStart:remaining,visitQuestion:0,visitScore:0});
test("Sports 501 preserves three-dart visit arithmetic and bust restoration",()=>{
 const first=resolveDartVisit(visit(501),{kind:"score",value:60},true);
 assert.deepEqual(first.state,{remaining:441,visitStart:501,visitQuestion:1,visitScore:60});
 const second=resolveDartVisit(first.state,{kind:"score",value:25},false);
 assert.equal(second.kind,"miss");assert.equal(second.state.visitQuestion,2);
 const third=resolveDartVisit(second.state,{kind:"score",value:40},true);
 assert.deepEqual(third.state,visit(401));assert.equal(third.visitEnded,true);
 const partial=resolveDartVisit(visit(65),{kind:"score",value:25},true);
 assert.deepEqual(resolveDartVisit(partial.state,{kind:"score",value:40},true).state,visit(65));
 assert.equal(resolveDartVisit(visit(26),{kind:"score",value:25},true).kind,"bust");
 assert.equal(resolveDartVisit(visit(50),{kind:"score",value:50},true).kind,"bust");
});

test("every legal Sports 501 remaining total has a path to exact double-out",()=>{
 for(let remaining=2;remaining<=501;remaining++){
  let state=visit(remaining),steps=0;
  while(!legalDoubleCheckout(state.remaining)){
   const value=[60,50,40,25].find(v=>state.remaining-v>=2);
   const choice=value?{kind:"score",value}:{kind:"setup"};
   const next=resolveDartVisit(state,choice,true);
   assert.ok(next,"remaining "+state.remaining);
   assert.ok(next.state.remaining<state.remaining);
   state=next.state;assert.ok(++steps<501);
  }
  const end=resolveDartVisit(state,{kind:"checkout"},true);
  assert.equal(end.kind,"checkout");assert.equal(end.state.remaining,0);
 }
 for(const n of [0,1,3,25,41,49,51,501,2.5])assert.equal(legalDoubleCheckout(n),false);
 for(const n of [2,4,20,40,50])assert.equal(legalDoubleCheckout(n),true);
 assert.equal(canSetupDart(2),false);assert.equal(canSetupDart(25),true);
 assert.equal(resolveDartVisit(visit(41),{kind:"checkout"},true),null);
 assert.equal(resolveDartVisit(visit(2),{kind:"setup"},true),null);
 assert.equal(resolveDartVisit({remaining:20,visitStart:30,visitQuestion:1,visitScore:0},{kind:"checkout"},true),null);
});

test("board selections reject duplicate resolution and cancelled stale answers",()=>{
 const gate=createBoardActionGate();
 assert.equal(gate.select("0:0",2),true);assert.equal(gate.select("0:0",3),false);
 assert.equal(gate.resolve("0:0",3),false);assert.equal(gate.resolve("0:0",2),true);
 assert.equal(gate.resolve("0:0",2),false);assert.equal(gate.select("0:0",3),false);
 assert.equal(gate.select("0:1",3),true);assert.equal(gate.cancel("0:1"),true);
 assert.equal(gate.resolve("0:1",3),false);assert.equal(gate.select("0:1",3),false);
 assert.equal(gate.select("1:1",4),true);gate.reset();assert.equal(gate.resolve("1:1",4),false);
});

test("Connections resolves only four distinct unsolved tiles and reports one-away accurately",()=>{
 const groups=[{label:"A",items:["a","b","c","d"]},{label:"B",items:["e","f","g","h"]}];
 assert.deepEqual(resolveConnection(groups,["d","c","b","a"],[]),{kind:"correct",label:"A"});
 assert.deepEqual(resolveConnection(groups,["a","b","c","e"],[]),{kind:"one-away"});
 assert.deepEqual(resolveConnection(groups,["a","b","e","f"],[]),{kind:"wrong"});
 for(const selection of [["a","a","b","c"],["a","b","c","x"],["a"],["a","b","c","d"]]){
  assert.equal(resolveConnection(groups,selection,["A"]),null);
 }
});
