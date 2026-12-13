import {test} from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {ARCADE_LAUNCHES,arcadeLaunch,arcadeGuide,guideLaunchHref,gameMatchesSearch} from "../src/lib/gameGuide.ts";
import {GAME_RULES} from "../src/lib/gameRules.ts";
import {sportCriteria,hasPracticeCriteria,availablePracticeSports,practiceRosterReady,createPracticePromptPicker,createPracticeResolutionGate} from "../src/lib/practiceCriteria.ts";
import {createComparisonGate,readPracticeBest,createLocalRoundClock} from "../src/lib/gameSessionSafety.ts";

test("every implemented arcade entry has an allowlisted route, rules and play styles",()=>{
 assert.equal(Object.keys(ARCADE_LAUNCHES).length,14);
 const routeTree=fs.readFileSync(new URL("../src/routeTree.gen.ts",import.meta.url),"utf8");
 for(const slug of Object.keys(ARCADE_LAUNCHES)){
  const launch=arcadeLaunch(slug,"cricket");
  assert.ok(launch,slug);assert.ok(arcadeGuide(slug)?.styles.length,slug);assert.ok(GAME_RULES[slug]?.steps.length,slug);
  assert.ok(routeTree.includes("path: '"+launch.to+"'"),slug);
  assert.ok(guideLaunchHref(slug,"cricket")?.startsWith("/"),slug);
 }
 for(const slug of Object.keys(GAME_RULES))assert.ok(guideLaunchHref(slug),slug);
 for(const slug of ["constructor","__proto__","toString","../admin","https://example.com",null,{}]){
  assert.equal(arcadeLaunch(slug,"football"),undefined);assert.equal(arcadeGuide(slug),undefined);
 }
 assert.equal(guideLaunchHref("daily-nine","../admin"),"/play/football");
 assert.equal(guideLaunchHref("local-tic-tac-toe"),"/arcade/connect-four?session=local&game=tic-tac-toe");
 assert.equal(guideLaunchHref("sports-501"),"/arcade/board?mode=501");
 assert.equal(guideLaunchHref("tic-tac-toe","nba"),"/modes/nba");
 assert.equal(guideLaunchHref("quiz-ludo"),"/arcade/quiz-race?game=ludo");
 for(const file of ["index.html","training.html"])assert.ok(fs.existsSync(new URL("../public/practice/"+file,import.meta.url)));
});
test("games are discoverable through supported play styles and punctuation-insensitive search",()=>{
 assert.ok(arcadeGuide("quiz-ludo").styles.includes("local"));
 assert.ok(arcadeGuide("quiz-ludo").styles.includes("live"));
 assert.ok(arcadeGuide("connect-four").styles.includes("solo"));
 assert.ok(!arcadeGuide("sports-mastermind").styles.includes("solo"));
 assert.equal(gameMatchesSearch("tic tac toe","Tic-Tac-Toe"),true);
 assert.equal(gameMatchesSearch("snakes ladders","Quiz Snakes & Ladders"),true);
 assert.equal(gameMatchesSearch("multiplayer ludo","Quiz Ludo",arcadeGuide("quiz-ludo").tags),true);
 assert.equal(gameMatchesSearch("cricket","Football"),false);
});
const bank={a:["Premier League winner"," ","Premier League winner","Played for Spain"],b:["World champion"],off:["Test captain"],empty:[""]};
const sports=[{id:"a",enabled:true},{id:"b",enabled:true},{id:"off",enabled:false},{id:"empty",enabled:true},{id:"missing",enabled:true}];
test("local setups require current enabled sport-specific criteria for every active seat",()=>{
 assert.deepEqual(sportCriteria(bank,"a"),["Premier League winner","Played for Spain"]);
 for(const id of [null,"missing","constructor","__proto__","empty"])assert.equal(hasPracticeCriteria(bank,id),false);
 assert.deepEqual(availablePracticeSports(sports,bank).map(s=>s.id),["a","b"]);
 assert.equal(practiceRosterReady([{sportId:"a"},{sportId:"b"},{sportId:null}],2,sports,bank),true);
 for(const id of ["off","missing","empty",null])assert.equal(practiceRosterReady([{sportId:"a"},{sportId:id}],2,sports,bank),false);
 assert.equal(practiceRosterReady([{sportId:"a"}],2,sports,bank),false);
 assert.equal(practiceRosterReady([{sportId:"a"},{sportId:"b"}],2,sports,undefined),false);
});
test("exact sport prompt picker avoids generic placeholders, unrelated sports and immediate repeats",()=>{
 const pick=createPracticePromptPicker(()=>0);
 assert.equal(pick(bank,"missing"),"");assert.equal(pick(bank,null),"");assert.equal(pick(undefined,"a"),"");
 assert.equal(pick(bank,"a"),"Name an athlete: Premier League winner");
 assert.equal(pick(bank,"a"),"Name an athlete: Played for Spain");
 assert.equal(pick(bank,"a"),"Name an athlete: Premier League winner");
 for(let i=0;i<20;i++)assert.equal(pick(bank,"b"),"Name an athlete: World champion");
});
test("rapid repeat input cannot claim a second practice answer or advance two comparison rounds",()=>{
 const claim=createPracticeResolutionGate();
 assert.equal(claim("turn-1",false),false);assert.equal(claim("turn-1",true),true);
 assert.equal(claim("turn-1",true),false);assert.equal(claim("turn-2",true),true);
 const gate=createComparisonGate();
 assert.equal(gate.next(),false);assert.equal(gate.choose(),true);assert.equal(gate.choose(),false);
 assert.equal(gate.next(),true);assert.equal(gate.next(),false);
 assert.equal(gate.choose(),true);gate.reset();assert.equal(gate.choose(),true);
 for(const raw of [null,"","Infinity","-3","3.5","NaN","0002","1e2","9999999","4\n"])assert.equal(readPracticeBest(raw),0);
 assert.equal(readPracticeBest("12"),12);
});
test("Mastermind clock uses elapsed wall time and closes exactly once",()=>{
 const clock=createLocalRoundClock("0:1",1000,180);
 assert.equal(clock.remaining(1000),180);assert.equal(clock.remaining(11501),170);
 assert.equal(clock.canAnswer(180999),true);assert.equal(clock.remaining(181000),0);
 assert.equal(clock.canAnswer(181000),false);assert.equal(clock.close(),true);assert.equal(clock.close(),false);
 assert.equal(clock.canAnswer(1000),false);
 const next=createLocalRoundClock("1:1",181000,180);
 assert.equal(next.remaining(181000),180);assert.equal(next.canAnswer(181000),true);
});
