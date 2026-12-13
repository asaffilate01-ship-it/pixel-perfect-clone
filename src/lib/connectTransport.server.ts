import {request} from "node:https";
import {checkServerIdentity} from "node:tls";
import {isIP} from "node:net";
import {z} from "zod";
import type {DeliveryTransport} from "./connectDelivery.server.ts";

const ack=z.object({version:z.literal(1),eventId:z.string().length(73),status:z.enum(["accepted","duplicate"])}).strict();
export function isDeliveryAck(value:unknown,id:string):boolean{
 const a=ack.safeParse(value);return a.success&&a.data.eventId===id;
}
/** Conservative public IPv4-only policy: block private, loopback, CGNAT,
 * link-local, benchmark, documentation, reserved and multicast ranges. */
export function publicDeliveryIPv4(ip:string):boolean{
 if(isIP(ip)!==4)return false;
 const [a,b,c]=ip.split(".").map(Number);
 if(a===undefined||b===undefined||c===undefined)return false;
 return !(a===0||a===10||a===127||a>=224||a===169&&b===254||a===172&&b>=16&&b<=31||
 a===192&&(b===168||b===0||b===88&&c===99)||a===100&&b>=64&&b<=127||
 a===198&&(b===18||b===19||b===51&&c===100)||a===203&&b===0&&c===113);
}
export type ApprovedEndpoint={url:string;ipv4:string};
export function validateApprovedEndpoint(config:ApprovedEndpoint):URL|null{
 if(typeof config.url!=="string"||config.url.length>500||!publicDeliveryIPv4(config.ipv4)||/[\\s\\\\]/.test(config.url))return null;
 try{
  const u=new URL(config.url);
  if(u.protocol!=="https:"||u.username||u.password||u.port&&u.port!=="443"||u.search||u.hash||
   !/^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/.test(u.hostname)||!u.hostname.includes(".")||isIP(u.hostname)!==0||
   u.hostname.endsWith(".local")||u.hostname.endsWith(".internal")||u.hostname.endsWith(".localhost")||
   u.pathname==="/"||u.href!==config.url)return null;
  return u;
 }catch{return null;}
}
/** Endpoint + IP MUST be an independently approved operator configuration,
 * never derived from an event, player, tenant self-service URL, or redirect.
 * Pin IP, verify certificate against approved DNS hostname, no ambient proxy,
 * no redirects, strict response size and caller's absolute deadline. */
export function createPinnedDeliveryTransport(config:ApprovedEndpoint):DeliveryTransport{
 const u=validateApprovedEndpoint(config);
 if(!u)throw Error("Invalid approved partner endpoint");
 const ipv4=config.ipv4,hostname=u.hostname,path=u.pathname;
 return (signed,id,signal)=>new Promise<boolean>(resolve=>{
  let done=false;
  const finish=(ok:boolean)=>{if(!done){done=true;resolve(ok);}};
  if(signal.aborted){finish(false);return;}
  const req=request({hostname:ipv4,port:443,servername:hostname,checkServerIdentity:(_host,cert)=>checkServerIdentity(hostname,cert),
   rejectUnauthorized:true,agent:false,method:"POST",path,signal,
   headers:{Host:hostname,"Content-Type":"application/json","Content-Length":signed.body.byteLength,
    "X-Fanzeno-Timestamp":signed.timestamp,"X-Fanzeno-Key-Id":signed.keyId,"X-Fanzeno-Signature":signed.signature,"Idempotency-Key":id}},res=>{
   if(res.statusCode!==200||res.headers["content-type"]?.split(";")[0]?.trim().toLowerCase()!=="application/json"){res.destroy();finish(false);return;}
   const chunks:Buffer[]=[];let bytes=0;
   res.on("data",(chunk:Buffer)=>{bytes+=chunk.length;if(bytes>1024){res.destroy();req.destroy();finish(false);}else chunks.push(chunk);});
   res.on("aborted",()=>finish(false));res.on("error",()=>finish(false));
   res.on("end",()=>{try{finish(isDeliveryAck(JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(Buffer.concat(chunks))),id));}catch{finish(false);}});
  });
  req.on("error",()=>finish(false));req.end(signed.body);
 });
}
