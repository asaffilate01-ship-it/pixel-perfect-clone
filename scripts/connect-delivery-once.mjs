// One-shot operator command; Never activated by the application or CI; CI checks only the disabled path.
import {runConnectDeliveryOnce} from "../src/lib/connectDelivery.server.ts";
import {createPinnedDeliveryTransport,validateApprovedEndpoint} from "../src/lib/connectTransport.server.ts";
import postgres from "postgres";

const env=process.env;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
async function main(){
 if(env.FANZENO_CONNECT_DELIVERY!=="enabled"||env.FANZENO_CONNECT_WORKER_PROJECT!=="hcncbiufgcodempoapbf"){
  console.log("Connect delivery disabled");return;
 }
 const endpoint={url:env.FANZENO_CONNECT_ENDPOINT??"",ipv4:env.FANZENO_CONNECT_ENDPOINT_IPV4??""};
 const tenantId=env.FANZENO_CONNECT_TENANT??"",integrationId=env.FANZENO_CONNECT_INTEGRATION??"",keyId=env.FANZENO_CONNECT_KEY_ID??"",secretHex=env.FANZENO_CONNECT_SECRET_HEX??"";
 if(!validateApprovedEndpoint(endpoint)||tenantId.length!==36||integrationId.length!==36||!uuid.test(tenantId)||!uuid.test(integrationId)||
 !/^[A-Za-z0-9_-]{1,64}$/.test(keyId)||keyId.includes("\n")||secretHex.length!==64||!/^[0-9a-f]{64}$/.test(secretHex))throw Error("Invalid worker configuration");
 const url=new URL(env.FANZENO_CONNECT_DATABASE_URL??"");
 // Restrict to the recorded Fanzeno direct database; no other project or pooler fallback.
 if(!["postgres:","postgresql:"].includes(url.protocol)||url.hostname!=="db.hcncbiufgcodempoapbf.supabase.co"||
 (url.port&&url.port!=="5432")||url.pathname!=="/postgres"||url.search||url.hash||!url.username||!url.password)throw Error("Unapproved database target");
 const db=postgres(url.href,{max:1,connect_timeout:10,idle_timeout:5,ssl:{rejectUnauthorized:true},connection:{statement_timeout:10000}});
 try{
  const store={
   async claim(tenant,integration){const [row]=await db`select fanzeno_connect_private.claim(${tenant}::uuid,${integration}::uuid) as value`;return row?.value??null;},
   async authorize(tenant,integration,id,lease){const [row]=await db`select fanzeno_connect_private.authorize(${tenant}::uuid,${integration}::uuid,${id}::uuid,${lease}::uuid) as value`;return row?.value??null;},
   async finish(tenant,integration,id,lease,success){const [row]=await db`select fanzeno_connect_private.finish(${tenant}::uuid,${integration}::uuid,${id}::uuid,${lease}::uuid,${success}::boolean) as value`;return row?.value===true;}
  };
  const status=await runConnectDeliveryOnce("enabled",{tenantId,integrationId,keyId,secret:Buffer.from(secretHex,"hex")},store,createPinnedDeliveryTransport(endpoint));
  console.log("Connect delivery: "+status);
  if(status==="uncertain"||status==="invalid_lease")process.exitCode=1;
 }finally{await db.end({timeout:5});}
}
main().catch(()=>{console.error("Connect worker failed; check approved configuration and database access.");process.exitCode=1;});
