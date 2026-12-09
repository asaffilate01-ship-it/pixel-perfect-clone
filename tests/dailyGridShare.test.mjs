import {test} from "node:test";
import assert from "node:assert/strict";
import {dailyGridResultText} from "../src/lib/dailyGridShare.ts";
const fixture={sport:"football",gridId:"aabbccdd-1234-1234-1234-123456789abc",completed:true,score:3,status:["correct","wrong","empty","empty","correct","wrong","correct","wrong","wrong"]};
test("share text contains only sport, score and board symbols",()=>{
 const result=dailyGridResultText({...fixture,guesses:["secret"],userId:"private"});
 assert.equal(result,"FANZENO Daily 9 · Football · 3/9\n🟩🟥⬜\n⬜🟩🟥\n🟩🟥🟥");
});
test("unfinished, inconsistent or invalid results cannot be shared as completed",()=>{
 for(const invalid of [{completed:false},{score:4},{sport:"../admin"},{gridId:"invalid"},{status:["correct"]}])assert.equal(dailyGridResultText({...fixture,...invalid}),null);
});