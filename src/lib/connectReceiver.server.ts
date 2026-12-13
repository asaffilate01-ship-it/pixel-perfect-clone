import {verifyPartnerWebhook,type SignedPartnerWebhook,type SigningContext} from "./partnerWebhook.server.ts";
import type {PartnerResultEvent} from "./partnerResultPolicy.ts";
export type InboxResult="accepted"|"duplicate"|"conflict"|"denied";
export type ReceivingStore={accept(event:PartnerResultEvent,keyId:string):Promise<InboxResult>};
export type ReceiptResponse={status:200;body:{version:1;eventId:string;status:"accepted"|"duplicate"}}|{status:401|409|503;body:{error:string}};
/** Reference receiving handler. The host resolves the tenant/integration/key from
 * its own configuration, never from request-supplied identity. No effects/rewards.
 * Return success ONLY after durable acceptance. No raw event or key in errors. */
export async function receiveConnectResult(flag:string|undefined,input:SignedPartnerWebhook,c:SigningContext,store:ReceivingStore,now:number):Promise<ReceiptResponse>{
 if(flag!=="enabled")return {status:503,body:{error:"Receiving disabled"}};
 let event:PartnerResultEvent|null;
 try{event=verifyPartnerWebhook(input,c,now);}catch{event=null;}
 if(!event)return {status:401,body:{error:"Invalid signed event"}};
 try{
  const result=await store.accept(event,c.keyId);
  if(result==="accepted"||result==="duplicate")return {status:200,body:{version:1,eventId:event.id,status:result}};
  if(result==="conflict")return {status:409,body:{error:"Conflicting receipt"}};
  if(result==="denied")return {status:401,body:{error:"Connection unavailable"}};
  return {status:503,body:{error:"Receipt unavailable"}};
 }catch{return {status:503,body:{error:"Receipt unavailable"}};}
}
