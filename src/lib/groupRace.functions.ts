import {createServerFn} from "@tanstack/react-start";
import {requireSupabaseAuth} from "@/integrations/supabase/auth-middleware";
import {groupActionSchema,groupResponseSchema,groupEnabled,type GroupResponse} from "@/lib/groupRace";
export const privateGroupAvailability=createServerFn({method:"GET"}).handler(()=>({enabled:groupEnabled(process.env["FANZENO_PRIVATE_GROUP_RACES"])}));
export const privateGroupAction=createServerFn({method:"POST"})
 .middleware([requireSupabaseAuth])
 .inputValidator((raw:unknown)=>groupActionSchema.parse(raw))
 .handler(async({data,context}):Promise<GroupResponse>=>{
  if(!groupEnabled(process.env["FANZENO_PRIVATE_GROUP_RACES"]))return {error:"Private group races are not enabled yet."};
  const {supabaseAdmin}=await import("@/integrations/supabase/client.server");
  const rpc=supabaseAdmin.rpc.bind(supabaseAdmin) as unknown as (name:string,args:Record<string,unknown>)=>Promise<{data:unknown,error:{message:string}|null}>;
  const {action,...args}=data;
  // The authenticated actor comes from the server; never accept client-owned boards or scores.
  const result=await rpc("fz_private_group_action",{p_actor:context.userId,p_action:action,p_args:args});
  if(result.error)return {error:"Group room could not be confirmed. Refresh before retrying."};
  const parsed=groupResponseSchema.safeParse(result.data);
  return parsed.success?parsed.data:{error:"Group response unavailable. Refresh before retrying."};
 });
