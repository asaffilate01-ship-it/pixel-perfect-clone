import {test} from "node:test";
import assert from "node:assert/strict";
import {OFFLINE_PRACTICE,practiceMatches,accessDecision,secondaryArcadeLaunch,savedCatalogueCount} from "../src/lib/arcadeEntryOptions.ts";
test("offline practice can be found and saved without relying on catalogue records",()=>{
 assert.deepEqual(practiceMatches("offline","",[]).map(g=>g.slug),["final-call","rare-honour","oche-rush","podium-picks","kit-pairs","score-school"]);
 assert.equal(practiceMatches("new","podium",[])[0].href,"/practice/podium.html");
 assert.equal(practiceMatches("saved","rugby",["podium-picks"]).length,1);
 assert.deepEqual(practiceMatches("saved","",["score-school"]).map(g=>g.slug),["score-school"]);
 assert.deepEqual(practiceMatches("local","",[]).map(g=>g.slug),["final-call","rare-honour","oche-rush","kit-pairs"]);
 assert.equal(practiceMatches("saved","maths",["kit-pairs"]).length,0);
 assert.equal(practiceMatches("live","",[]).length,0);
 assert.equal(savedCatalogueCount([{slug:"connect-four"},{slug:"connect-four"},{slug:"not-a-game"}],["kit-pairs","connect-four","not-a-game"],"football"),2);
});
test("secondary launch options use only implemented modes, not arbitrary DB slugs",()=>{
 assert.deepEqual(secondaryArcadeLaunch("tic-tac-toe"),{kind:"same-device",game:"tic-tac-toe",label:"Play on one device"});
 assert.equal(secondaryArcadeLaunch("quiz-ludo").mode,"quiz-ludo");
 assert.equal(secondaryArcadeLaunch("sports-mastermind").mode,"sports-mastermind");
 for(const slug of ["constructor","../admin","bingo",null])assert.equal(secondaryArcadeLaunch(slug),undefined);
});
test("membership checking or failure cannot imply free access or redirect to purchase",()=>{
 assert.equal(accessDecision("free",true,false,true,true),"play");
 assert.equal(accessDecision("pro",true,false,true,false),"checking");
 assert.equal(accessDecision("pro",true,true,false,true),"retry");
 assert.equal(accessDecision("pro",true,false,false,false),"membership");
 assert.equal(accessDecision("pro",true,true,false,false),"play");
 for(const tier of ["unknown",null,"",{}])assert.equal(accessDecision(tier,true,true,false,false),"unavailable");
 assert.equal(accessDecision("free",false,true,false,false),"unavailable");
});
