import {test} from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {inviteQrMatrix} from "../src/lib/inviteQr.ts";
// Independent reference matrices generated with Python qrcode, fixed version 6-L,
// byte mode and mask 0. All invitations in fixtures are synthetic.
const cases=[
 ["https://amerfangame.lovable.app/compete#fz-invite="+"0123456789abcdef".repeat(2),"7e52c47f27ecf8adebe97976786afb21ff66640c50f986d7bd38faaab7ed7342"],
 ["https://fanzeno.example/compete#fz-invite="+"f".repeat(32),"7a9393bc854083fa1c6a256649db5225c1ade59a253c3b764752aecf53661e92"],
 ["A".repeat(134),"dba273d5c6d158633f3f76444fc1228f599314db8282db556fa45da26f5e2a9f"]
];
test("private QR matrices match independent reference vectors",()=>{
 for(const [value,digest] of cases){
  const matrix=inviteQrMatrix(value);
  assert.equal(matrix.length,41);assert.ok(matrix.every(row=>row.length===41));
  assert.equal(createHash("sha256").update(matrix.flat().map(Number).join("")).digest("hex"),digest);
 }
});
test("QR rejects oversized, non-ASCII or empty input rather than emitting a misleading code",()=>{
 for(const value of ["","A".repeat(135),"é","\n",null])assert.equal(inviteQrMatrix(value),null);
});
