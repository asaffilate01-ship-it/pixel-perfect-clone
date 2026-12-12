import { test } from "node:test";
import assert from "node:assert/strict";
import { projectPartnerResult } from "../src/lib/partnerResultPolicy.ts";
const id = n => `00000000-0000-4000-8000-${n.toString(16).padStart(12,"0")}`;
const grant = { tenantId:id(1), integrationId:id(2), enabled:true, resultEvents:true, revokedAt:null };
const session = { tenantId:id(1), integrationId:id(2), sessionId:id(3), playerRef:id(4), consented:true, revokedAt:null };
const match = { tenantId:id(1), integrationId:id(2), sessionId:id(3), receiptId:id(5), matchRef:id(6), game:"daily9", outcome:"win", status:"final", finalizedAt:"2026-12-12T15:00:00.000Z" };
test("approved projection exposes only partner references and a stable receipt event ID", () => {
  const event = projectPartnerResult("enabled", {...grant,secret:"private"}, {...session,email:"private",userId:id(99)}, {...match,answers:["private"],internalRoom:id(98)});
  assert.deepEqual(event, {version:1,type:"game.result.finalized",id:`${id(2)}:${id(5)}`,tenantId:id(1),integrationId:id(2),occurredAt:match.finalizedAt,data:{playerRef:id(4),matchRef:id(6),game:"daily9",outcome:"win"}});
  assert.deepEqual(projectPartnerResult("enabled",grant,session,match),event);
  assert.notEqual(projectPartnerResult("enabled",grant,session,{...match,receiptId:id(7)}).id,event.id);
});
test("disabled, revoked, unconsented, nonfinal and cross-tenant or cross-integration events are denied", () => {
  for (const flag of [undefined,"true","disabled","Enabled"]) assert.equal(projectPartnerResult(flag,grant,session,match),null);
  for (const g of [null,{...grant,enabled:false},{...grant,resultEvents:false},{...grant,revokedAt:match.finalizedAt},{...grant,tenantId:id(8)},{...grant,integrationId:id(8)}]) assert.equal(projectPartnerResult("enabled",g,session,match),null);
  for (const s of [null,{...session,consented:false},{...session,revokedAt:match.finalizedAt},{...session,tenantId:id(8)},{...session,integrationId:id(8)},{...session,sessionId:id(8)},{...session,playerRef:"email@example.com"}]) assert.equal(projectPartnerResult("enabled",grant,s,match),null);
  for (const m of [null,{...match,status:"pending"},{...match,status:"disputed"},{...match,tenantId:id(8)},{...match,integrationId:id(8)},{...match,sessionId:id(8)},{...match,game:"unknown"},{...match,outcome:"forged"},{...match,receiptId:id(5)+"\n"},{...match,finalizedAt:"2026-02-30T15:00:00.000Z"}]) assert.equal(projectPartnerResult("enabled",grant,session,m),null);
});
