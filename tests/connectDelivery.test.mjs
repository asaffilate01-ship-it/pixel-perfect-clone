import {test} from "node:test";
import assert from "node:assert/strict";
import {runConnectDeliveryOnce} from "../src/lib/connectDelivery.server.ts";
import {publicDeliveryIPv4,validateApprovedEndpoint,isDeliveryAck} from "../src/lib/connectTransport.server.ts";
import {receiveConnectResult} from "../src/lib/connectReceiver.server.ts";
import {createPostgresReceivingStore} from "../scripts/connect-receiver-store.mjs";
import {signPartnerWebhook,verifyPartnerWebhook} from "../src/lib/partnerWebhook.server.ts";
const id=n=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0");
const ctx={tenantId:id(1),integrationId:id(2),keyId:"test-run",secret:new Uint8Array(32).fill(9)};
const time=Date.parse("2026-12-13T09:45:00.000Z");
const lease={id:id(3),leaseId:id(4),attempt:1,leaseUntil:new Date(time+60000).toISOString()};
const event={version:1,type:"game.result.finalized",id:id(2)+":"+id(3),tenantId:id(1),integrationId:id(2),occurredAt:new Date(time-1000).toISOString(),data:{playerRef:id(5),matchRef:id(6),game:"snakes",outcome:"win"}};
const mock=(overrides={})=>{
 const calls=[];
 const db={
  async claim(...a){calls.push(["claim",...a]);return lease;},
  async authorize(...a){calls.push(["authorize",...a]);return event;},
  async finish(...a){calls.push(["finish",...a]);return true;},
  ...overrides
 };
 const transport=async(signed,key,signal)=>{calls.push(["send",key]);assert.equal(signal.aborted,false);assert.deepEqual(verifyPartnerWebhook(signed,ctx,time),event);return true;};
 return {calls,db,transport};
};
const run=(m,flag="enabled",clock=()=>time,c=ctx)=>runConnectDeliveryOnce(flag,c,m.db,m.transport,clock);
test("disabled worker makes no database or transport calls",async()=>{
 for(const flag of ["disabled","Enabled","",undefined]){
  const m=mock();assert.equal(await runConnectDeliveryOnce(flag,ctx,m.db,m.transport,()=>time),"disabled");assert.deepEqual(m.calls,[]);
 }
 const m=mock();assert.equal(await run(m,"enabled",()=>time,{...ctx,keyId:"bad\n"}),"disabled");assert.deepEqual(m.calls,[]);
});
test("one lease, reauthorization, exact signature and successful acknowledgement",async()=>{
 const m=mock();assert.equal(await run(m),"acknowledged");
 assert.deepEqual(m.calls,[["claim",id(1),id(2)],["authorize",id(1),id(2),id(3),id(4)],["send",event.id],["finish",id(1),id(2),id(3),id(4),true]]);
});
test("idle, malformed lease, denied consent, wrong ID and expiry never send",async()=>{
 for(const [raw,status] of [[null,"idle"],[{...lease,attempt:6},"invalid_lease"],[{...lease,leaseUntil:"bad"},"invalid_lease"],[{...lease,leaseUntil:new Date(time+10000).toISOString()},"retry_recorded"]]){
  const m=mock({claim:async()=>raw});assert.equal(await run(m),status);assert.equal(m.calls.some(c=>c[0]==="send"),false);
 }
 for(const [raw,status] of [[null,"not_authorized"],[{...event,id:id(2)+":"+id(99)},"retry_recorded"],[{...event,tenantId:id(99)},"retry_recorded"]]){
  const m=mock({authorize:async()=>raw});assert.equal(await run(m),status);assert.equal(m.calls.some(c=>c[0]==="send"),false);
 }
 const m=mock();let i=0;assert.equal(await run(m,"enabled",()=>i++===0?time:time+50000),"retry_recorded");assert.equal(m.calls.some(c=>c[0]==="send"),false);
});
test("negative or ambiguous transport acknowledgements never mark delivered",async()=>{
 for(const transport of [async()=>false,async()=>{throw Error("synthetic timeout");}]){
  const m=mock();m.transport=transport;assert.equal(await run(m),"retry_recorded");assert.equal(m.calls.at(-1).at(-1),false);
 }
 const m=mock({finish:async()=>false});assert.equal(await run(m),"uncertain");
 const n=mock({authorize:async()=>{throw Error("synthetic database error");}});assert.equal(await run(n),"uncertain");assert.equal(n.calls.some(c=>c[0]==="send"),false);
});
test("transport accepts only a canonical approved HTTPS endpoint pinned to public IPv4",()=>{
 for(const ip of ["0.0.0.0","10.0.0.1","127.0.0.1","100.64.0.1","169.254.169.254","172.16.0.1","192.168.1.1","192.0.2.1","198.18.0.1","198.51.100.1","203.0.113.1","224.0.0.1","255.255.255.255","::1","::ffff:127.0.0.1","127.1"])assert.equal(publicDeliveryIPv4(ip),false,ip);
 const ipv4="8.8.8.8";assert.equal(publicDeliveryIPv4(ipv4),true);
 assert.ok(validateApprovedEndpoint({url:"https://partner.example.com/connect/results",ipv4}));
 for(const url of ["http://partner.example.com/connect/results","https://user@partner.example.com/connect/results","https://partner.example.com:8443/connect/results","https://partner.example.com/connect/results?a=1","https://partner.example.com/connect/results#x","https://127.0.0.1/result","https://partner.local/result","https://partner.example.com/","https://partner.example.com/../result","https://partner.example.com/result\n"]){
  assert.equal(validateApprovedEndpoint({url,ipv4}),null,url);
 }
 assert.equal(validateApprovedEndpoint({url:"https://partner.example.com/connect/results",ipv4:"127.0.0.1"}),null);
});
test("only exact durable receipt ACK is accepted",()=>{
 const ack={version:1,eventId:event.id,status:"accepted"};
 assert.equal(isDeliveryAck(ack,event.id),true);assert.equal(isDeliveryAck({...ack,status:"duplicate"},event.id),true);
 for(const x of [{...ack,eventId:id(2)+":"+id(99)},{...ack,status:"queued"},{...ack,extra:true},{...ack,version:2},null])assert.equal(isDeliveryAck(x,event.id),false);
});
test("receiver verifies raw signature before storage; only durable accepted/duplicate get HTTP 200",async()=>{
 const signed=signPartnerWebhook(event,ctx,time);assert.ok(signed);
 const calls=[];const store={accept:async(e,k)=>{calls.push([e,k]);return "accepted";}};
 assert.equal((await receiveConnectResult(undefined,signed,ctx,store,time)).status,503);
 assert.equal((await receiveConnectResult("enabled",{...signed,signature:"v1="+"0".repeat(64)},ctx,store,time)).status,401);
 assert.equal((await receiveConnectResult("enabled",signed,{...ctx,tenantId:id(99)},store,time)).status,401);
 assert.equal(calls.length,0);
 assert.deepEqual(await receiveConnectResult("enabled",signed,ctx,store,time),{status:200,body:{version:1,eventId:event.id,status:"accepted"}});
 assert.deepEqual(calls,[[event,ctx.keyId]]);
 for(const [result,status] of [["duplicate",200],["conflict",409],["denied",401],["unknown",503]])assert.equal((await receiveConnectResult("enabled",signed,ctx,{accept:async()=>result},time)).status,status);
 assert.equal((await receiveConnectResult("enabled",signed,ctx,{accept:async()=>{throw Error("not committed");}},time)).status,503);
});

test("reference receiver parameterizes the verified event and waits for durable acknowledgement",async()=>{
 const signed=signPartnerWebhook(event,ctx,time);
 const calls=[];
 const db=async(strings,...args)=>{calls.push({sql:strings.join("?"),args});return [{value:"accepted"}];};
 const store=createPostgresReceivingStore(db);
 const result=await receiveConnectResult("enabled",signed,ctx,store,time);
 assert.equal(result.status,200);
 assert.equal(calls.length,1);
 assert.match(calls[0].sql,/fanzeno_receiver_private\.accept/);
 assert.deepEqual(calls[0].args,[event.tenantId,event.integrationId,ctx.keyId,id(3),event.data.playerRef,event.data.matchRef,event.data.game,event.data.outcome,event.occurredAt]);
 assert.equal((await receiveConnectResult("enabled",signed,ctx,createPostgresReceivingStore(async()=>[]),time)).status,503);
});
