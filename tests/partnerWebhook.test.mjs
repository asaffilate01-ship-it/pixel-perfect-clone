import {test} from "node:test";
import assert from "node:assert/strict";
import {createHmac} from "node:crypto";
import {signPartnerWebhook,verifyPartnerWebhook,PARTNER_WEBHOOK_MAX_BYTES} from "../src/lib/partnerWebhook.server.ts";
const id=n=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0");
const ctx={tenantId:id(1),integrationId:id(2),keyId:"test-key-1",secret:Uint8Array.from({length:32},(_,i)=>i+1)};
const now=Date.parse("2026-12-12T17:00:00.000Z");
const event={version:1,type:"game.result.finalized",id:id(2)+":"+id(3),tenantId:id(1),integrationId:id(2),occurredAt:new Date(now-1000).toISOString(),data:{playerRef:id(4),matchRef:id(5),game:"snakes",outcome:"win"}};
test("HMAC independently matches domain-separated exact bytes and returns only approved fields",()=>{
 const signed=signPartnerWebhook(event,ctx,now);assert.ok(signed);
 const prefix=["fanzeno.connect.result.v1",ctx.tenantId,ctx.integrationId,ctx.keyId,signed.timestamp,""].join("\n");
 const expected="v1="+createHmac("sha256",ctx.secret).update(prefix).update(signed.body).digest("hex");
 assert.equal(signed.signature,expected);
 assert.deepEqual(verifyPartnerWebhook(signed,ctx,now),event);
 assert.equal(signPartnerWebhook({...event,data:{...event.data,email:"private"}},ctx,now),null);
});
test("tampered bytes, stale timestamps, altered scope and key rotation mismatch fail closed",()=>{
 const signed=signPartnerWebhook(event,ctx,now);
 for(const bad of [{...signed,body:new TextEncoder().encode(JSON.stringify({...event,data:{...event.data,outcome:"loss"}}))},{...signed,signature:"v1="+"f".repeat(64)},{...signed,signature:signed.signature+"\n"},{...signed,timestamp:"0"+signed.timestamp},{...signed,timestamp:signed.timestamp+"\n"},{...signed,keyId:"test-key-2"},{...signed,body:new Uint8Array(PARTNER_WEBHOOK_MAX_BYTES+1)}])
 assert.equal(verifyPartnerWebhook(bad,ctx,now),null);
 assert.equal(signPartnerWebhook(event,{...ctx,keyId:"test-key\n"},now),null);
 for(const c of [{...ctx,tenantId:id(8)},{...ctx,integrationId:id(8)},{...ctx,keyId:"test-key-2"},{...ctx,secret:new Uint8Array(32).fill(9)},{...ctx,secret:new Uint8Array(31)}])assert.equal(verifyPartnerWebhook(signed,c,now),null);
 for(const at of [now-301000,now+301000,NaN])assert.equal(verifyPartnerWebhook(signed,ctx,at),null);
 assert.deepEqual(verifyPartnerWebhook(signed,ctx,now+300000),event);
});
test("strict event scope, stable ID, timestamp, and known game/outcome are mandatory",()=>{
 for(const e of [{...event,tenantId:id(9)},{...event,integrationId:id(9)},{...event,id:id(9)+":"+id(3)},{...event,id:id(2)+":bad"},{...event,occurredAt:"2026-02-30T17:00:00.000Z"},{...event,occurredAt:new Date(now+301000).toISOString()},{...event,data:{...event.data,game:"unknown"}},{...event,data:{...event.data,outcome:"forged"}},null])
 assert.equal(signPartnerWebhook(e,ctx,now),null);
});
test("re-signed retry preserves event identity for a transactional inbox; crypto does not deduplicate",()=>{
 const first=signPartnerWebhook(event,ctx,now),retry=signPartnerWebhook(event,ctx,now+600000);
 assert.notEqual(first.signature,retry.signature);
 assert.equal(verifyPartnerWebhook(first,ctx,now).id,verifyPartnerWebhook(retry,ctx,now+600000).id);
});
