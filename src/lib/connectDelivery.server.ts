import {z} from "zod";
import {signPartnerWebhook,type SigningContext,type SignedPartnerWebhook} from "./partnerWebhook.server.ts";

const uuid=z.string().length(36).regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
const leaseSchema=z.object({id:uuid,leaseId:uuid,attempt:z.number().int().min(1).max(5),leaseUntil:z.string().length(24).refine(v=>Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v)}).strict();
export type DeliveryLease=z.infer<typeof leaseSchema>;
export type DeliveryStore={
 claim(tenant:string,integration:string):Promise<unknown>;
 authorize(tenant:string,integration:string,id:string,lease:string):Promise<unknown>;
 finish(tenant:string,integration:string,id:string,lease:string,success:boolean):Promise<boolean>;
};
export type DeliveryTransport=(signed:SignedPartnerWebhook,eventId:string,signal:AbortSignal)=>Promise<boolean>;
export type DeliveryStatus="disabled"|"idle"|"invalid_lease"|"not_authorized"|"retry_recorded"|"acknowledged"|"uncertain";
const validContext=(c:SigningContext)=>uuid.safeParse(c.tenantId).success&&uuid.safeParse(c.integrationId).success&&typeof c.keyId==="string"&&/^[A-Za-z0-9_-]{1,64}$/.test(c.keyId)&&!/[\\r\\n]/.test(c.keyId)&&c.secret instanceof Uint8Array&&c.secret.byteLength===32;
export const DELIVERY_TIMEOUT_MS=10000;
export const DELIVERY_LEASE_MARGIN_MS=5000;

/** One attempt, not a scheduler. No payload or secret is logged. A missing/failed
 * acknowledgement must never be interpreted as delivery; retries retain the ID.
 * The real transport is bounded and pinned; a test can inject a synthetic transport. */
export async function runConnectDeliveryOnce(flag:string|undefined,c:SigningContext,db:DeliveryStore,transport:DeliveryTransport,now:()=>number=Date.now):Promise<DeliveryStatus>{
 if(flag!=="enabled"||!validContext(c))return "disabled";
 let raw:unknown;
 try{raw=await db.claim(c.tenantId,c.integrationId);}catch{return "uncertain";}
 if(raw===null)return "idle";
 const parsed=leaseSchema.safeParse(raw);
 if(!parsed.success)return "invalid_lease";
 const l=parsed.data;
 const finish=async(success:boolean):Promise<DeliveryStatus>=>{
  try{return await db.finish(c.tenantId,c.integrationId,l.id,l.leaseId,success)?success?"acknowledged":"retry_recorded":"uncertain";}catch{return "uncertain";}
 };
 const enoughTime=()=>{const t=now();return Number.isSafeInteger(t)&&Date.parse(l.leaseUntil)-t>DELIVERY_TIMEOUT_MS+DELIVERY_LEASE_MARGIN_MS;};
 if(!enoughTime())return finish(false);
 let event:unknown;
 try{event=await db.authorize(c.tenantId,c.integrationId,l.id,l.leaseId);}catch{return "uncertain";}
 if(event===null)return "not_authorized";
 const expectedId=c.integrationId+":"+l.id;
 if(!event||typeof event!=="object"||!("id" in event)||event.id!==expectedId||!enoughTime())return finish(false);
 const signed=signPartnerWebhook(event,c,now());
 if(!signed||!enoughTime())return finish(false);
 let success=false;
 // The real request enforces an absolute deadline and never follows redirects.
 const signal=AbortSignal.timeout(DELIVERY_TIMEOUT_MS);
 try{success=(await transport(signed,expectedId,signal))===true&&!signal.aborted;}catch{success=false;}
 return finish(success);
}
