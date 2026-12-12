import {createServerFn} from "@tanstack/react-start";
import {requireSupabaseAuth} from "@/integrations/supabase/auth-middleware";
import {socialActionSchema,socialResponseSchema,socialEnabled,type SocialResponse} from "@/lib/privateSocial";
export const privateSocialAvailability=createServerFn({method:"GET"}).handler(()=>({enabled:socialEnabled(process.env["FANZENO_PRIVATE_SOCIAL"])}));
export const privateSocialAction=createServerFn({method:"POST"})
 .middleware([requireSupabaseAuth])
 .inputValidator((raw:unknown)=>socialActionSchema.parse(raw))
 .handler(async({data,context}):Promise<SocialResponse>=>{
  if(!socialEnabled(process.env["FANZENO_PRIVATE_SOCIAL"]))return {error:"Private connections are not enabled yet."};
  const {supabaseAdmin}=await import("@/integrations/supabase/client.server");
  const rpc=supabaseAdmin.rpc.bind(supabaseAdmin) as unknown as (name:string,args:Record<string,unknown>)=>Promise<{data:unknown,error:{message:string}|null}>;
  const {action,...args}=data;
  const result=await rpc("fz_private_social_action",{p_actor:context.userId,p_action:action,p_args:args});
  if(result.error)return {error:"Connection could not be confirmed. Refresh before retrying."};
  const parsed=socialResponseSchema.safeParse(result.data);
  return parsed.success?parsed.data:{error:"Connection response unavailable. Refresh before retrying."};
 });
