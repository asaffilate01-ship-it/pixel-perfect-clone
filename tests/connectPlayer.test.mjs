import {test} from "node:test";
import assert from "node:assert/strict";
import {connectPlayerActionSchema,connectPlayerResponseSchema,connectSharingEnabled,connectEventLabels} from "../src/lib/connectPlayer.ts";
const id=n=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0");
test("only explicit enablement activates player sharing",()=>{
 for(const flag of [undefined,"true","Enabled","disabled",""])assert.equal(connectSharingEnabled(flag),false);
 assert.equal(connectSharingEnabled("enabled"),true);
});
test("player request cannot select tenant, actor, score, outcome, endpoint or credential",()=>{
 const input={action:"share",sessionId:id(1),fixtureId:id(2)};
 assert.equal(connectPlayerActionSchema.safeParse(input).success,true);
 for(const extra of [{actor:id(3)},{tenantId:id(4)},{integrationId:id(5)},{roomId:id(6)},{outcome:"win"},{score:100},{url:"https://example.com"},{secret:"fake"}])assert.equal(connectPlayerActionSchema.safeParse({...input,...extra}).success,false);
 assert.equal(connectPlayerActionSchema.safeParse({action:"revoke",sessionId:id(1)}).success,true);
 assert.equal(connectPlayerActionSchema.safeParse({action:"list"}).success,true);
 assert.equal(connectPlayerActionSchema.safeParse({action:"claim",sessionId:id(1)}).success,false);
});
test("projection denies private IDs, extra fields, contradictory revoked state and excess rows",()=>{
 const c={id:id(1),label:"Test partner",available:true,revoked:false,eventState:"queued"};
 assert.equal(connectPlayerResponseSchema.safeParse({connections:[c]}).success,true);
 for(const x of [{...c,actor:id(2)},{...c,playerRef:id(3)},{...c,tenantId:id(4)},{...c,revoked:true},{...c,eventState:"sent"},{...c,label:"x".repeat(65)}])assert.equal(connectPlayerResponseSchema.safeParse({connections:[x]}).success,false);
 assert.equal(connectPlayerResponseSchema.safeParse({connections:Array(21).fill(c)}).success,false);
 assert.equal(connectEventLabels.queued.includes("queued"),true);
});
