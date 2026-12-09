import {test} from "node:test";
import assert from "node:assert/strict";
import {arcadeAnswerCorrect as correct} from "../src/lib/answerMatching.ts";
const typed=(answer,accepted)=>correct(answer,"typed_single",{accepted});
test("choice distractors cannot become correct through fuzzy matching",()=>{
  const rule={accepted:["19999"],options:["19999","19998","19997"]};
  assert.equal(correct("19999","single_choice",rule),true);
  assert.equal(correct("19998","single_choice",rule),false);
  assert.equal(correct("19999 ","single_choice",rule),false);
  assert.equal(correct("Example United","single_choice",{accepted:["Example United"],options:["Example United","Example Unitted"]}),true);
  assert.equal(correct("Example Unitted","single_choice",{accepted:["Example United"],options:["Example United","Example Unitted"]}),false);
});
test("ambiguous or malformed choice keys fail closed",()=>{
  assert.equal(correct("True","single_choice",{accepted:["True","False"],options:["True","False"]}),false);
  assert.equal(correct("Mbappé","single_choice",{accepted:["Mbappe"],options:["Mbappé","Mbappe"]}),false);
  assert.equal(correct("True","single_choice",{accepted:["True"],options:["True"]}),false);
  assert.equal(correct("True","single_choice",{accepted:["True"],options:["True","False"]},true),false);
});
test("numeric answers distinguish close values, punctuation, signs and scores",()=>{
  for(const [input,answer] of [["12346","12345"],["1.5","15"],["-2","2"],["2-1","21"],["2025","2026"],["5 kg","5 lb"]])assert.equal(typed(input,[answer]),false);
  assert.equal(typed("1,000",["1000","1,000"]),true);
  assert.equal(typed("3–1",["3–1"]),true);
});
test("reviewed aliases, accents, whole-word order and small long-name typos remain supported",()=>{
  assert.equal(typed("Kylian Mbappe",["Kylian Mbappé"]),true);
  assert.equal(typed("Messi Lionel",["Lionel Messi"]),true);
  assert.equal(typed("Man Utd",["Manchester United","Man Utd"]),true);
  assert.equal(typed("Cristiano Ronalddo",["Cristiano Ronaldo"]),true);
  assert.equal(typed("Messi",["Messa"]),false);
  assert.equal(typed("Ronaldinho",["Ronaldo"]),false);
  assert.equal(typed("Ronaldo",["Cristiano Ronaldo"]),false);
  assert.equal(typed("Didier Drogba",["Didier Drogba"]),true);
  assert.equal(typed("李娜",["李娜"]),true);
});
test("invalid formats and empty keys are never accepted",()=>{
  assert.equal(typed("!",["!"]),false);
  assert.equal(typed("Messi",[null,7]),false);
  assert.equal(correct("Messi","unknown",{accepted:["Messi"]}),false);
});
