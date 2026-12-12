import {createHmac,timingSafeEqual} from "node:crypto";
import {z} from "zod";
import type {PartnerResultEvent} from "./partnerResultPolicy.ts";

const uuid=z.string().length(36).regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
const keyId=z.string().min(1).max(64).regex(/^[A-Za-z0-9_-]+$/).refine(v=>!/[\r\n]/.test(v));
const iso=z.string().length(24).refine(v=>Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v);
const eventSchema=z.object({
 version:z.literal(1),type:z.literal("game.result.finalized"),id:z.string().length(73),
 tenantId:uuid,integrationId:uuid,occurredAt:iso,
 data:z.object({playerRef:uuid,matchRef:uuid,game:z.enum(["daily9","quiz-ludo","snakes","connect-four","tic-tac-toe"]),outcome:z.enum(["win","loss","draw"])}).strict(),
}).strict().superRefine((v,ctx)=>{
 if(v.id.slice(0,37)!==v.integrationId+":"||!uuid.safeParse(v.id.slice(37)).success)
  ctx.addIssue({code:z.ZodIssueCode.custom,message:"Invalid integration-bound event identifier"});
});
export type SigningContext={tenantId:string;integrationId:string;keyId:string;secret:Uint8Array};
export type SignedPartnerWebhook={body:Uint8Array;timestamp:string;keyId:string;signature:string};
export const PARTNER_WEBHOOK_MAX_BYTES=4096;
export const PARTNER_WEBHOOK_CLOCK_SECONDS=300;
const utf8=new TextEncoder();
const seconds=(now:number)=>Number.isSafeInteger(now)&&now>=0?Math.floor(now/1000):null;
const validContext=(c:SigningContext)=>uuid.safeParse(c.tenantId).success&&uuid.safeParse(c.integrationId).success&&keyId.safeParse(c.keyId).success&&c.secret instanceof Uint8Array&&c.secret.byteLength===32;
function mac(c:SigningContext,stamp:string,body:Uint8Array){
 // Domain and scope separation. Header metadata is authenticated with the exact raw body.
 return createHmac("sha256",c.secret).update("fanzeno.connect.result.v1\n"+c.tenantId+"\n"+c.integrationId+"\n"+c.keyId+"\n"+stamp+"\n","utf8").update(body).digest();
}
function parseEvent(raw:unknown,c:SigningContext,at:number):PartnerResultEvent|null{
 const parsed=eventSchema.safeParse(raw);
 if(!parsed.success||parsed.data.tenantId!==c.tenantId||parsed.data.integrationId!==c.integrationId||
 Date.parse(parsed.data.occurredAt)>(at+PARTNER_WEBHOOK_CLOCK_SECONDS)*1000)return null;
 return parsed.data;
}
/** Call only after a trusted adapter has rechecked consent, revocation and the final receipt.
 * This signs bytes; it does not fetch credentials, make HTTP requests, publish or award anything. */
export function signPartnerWebhook(event:unknown,c:SigningContext,now:number):SignedPartnerWebhook|null{
 const at=seconds(now);
 if(at===null||!validContext(c))return null;
 const parsed=parseEvent(event,c,at);
 if(!parsed)return null;
 const body=utf8.encode(JSON.stringify(parsed));
 if(body.byteLength>PARTNER_WEBHOOK_MAX_BYTES)return null;
 const timestamp=String(at);
 return {body,timestamp,keyId:c.keyId,signature:"v1="+mac(c,timestamp,body).toString("hex")};
}
/** Trusted context is resolved by the receiver from its configured integration and key ID.
 * A valid signature is NOT proof of fresh delivery: before applying any effect the receiver
 * must atomically record event.id in a durable, tenant/integration-scoped unique inbox.
 * Never log secret, body, or raw signature. Return no partial event on failure. */
export function verifyPartnerWebhook(input:SignedPartnerWebhook,c:SigningContext,now:number):PartnerResultEvent|null{
 const at=seconds(now);
 if(at===null||!validContext(c)||!input||!(input.body instanceof Uint8Array)||
 input.body.byteLength===0||input.body.byteLength>PARTNER_WEBHOOK_MAX_BYTES||input.keyId!==c.keyId||
 typeof input.timestamp!=="string"||!/^(0|[1-9][0-9]{0,12})$/.test(input.timestamp)||
 typeof input.signature!=="string"||input.signature.length!==67||!/^v1=[a-f0-9]{64}$/.test(input.signature))return null;
 const sent=Number(input.timestamp);
 if(!Number.isSafeInteger(sent)||String(sent)!==input.timestamp||Math.abs(at-sent)>PARTNER_WEBHOOK_CLOCK_SECONDS)return null;
 const expected=mac(c,input.timestamp,input.body);
 const supplied=Buffer.from(input.signature.slice(3),"hex");
 if(supplied.length!==expected.length||!timingSafeEqual(expected,supplied))return null;
 try{
  const raw:unknown=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(input.body));
  return parseEvent(raw,c,sent);
 }catch{return null;}
}
