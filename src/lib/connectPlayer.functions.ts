import {createServerFn} from "@tanstack/react-start";
import {requireSupabaseAuth} from "@/integrations/supabase/auth-middleware";
import {connectPlayerActionSchema,connectPlayerResponseSchema,connectSharingEnabled,type ConnectPlayerResponse} from "@/lib/connectPlayer";
const enabled=()=>connectSharingEnabled(process.env["FANZENO_CONNECT_RESULT_SHARING"]);
export const connectPlayerAvailability=createServerFn({method:"GET"}).handler(()=>({enabled:enabled()}));
export const connectPlayerAction=createServerFn({method:"POST"})
 .middleware([requireSupabaseAuth])
 .inputValidator((raw:unknown)=>connectPlayerActionSchema.parse(raw))
 .handler(async({data,context}):Promise<ConnectPlayerResponse>=>{
  if(!enabled())return {error:"Partner result sharing is not enabled."};
  const {supabaseAdmin}=await import("@/integrations/supabase/client.server");
  const rpc=supabaseAdmin.rpc.bind(supabaseAdmin) as unknown as (name:string,args:Record<string,unknown>)=>Promise<{data:unknown,error:{message:string}|null}>;
  const {action,...args}=data;
  const result=await rpc("fz_connect_player_action",{p_actor:context.userId,p_action:action,p_args:args});
  if(result.error)return {error:"Connection action could not be confirmed. Refresh before retrying."};
  const parsed=connectPlayerResponseSchema.safeParse(result.data);
  return parsed.success?parsed.data:{error:"Connection response unavailable. Refresh before retrying."};
 });
