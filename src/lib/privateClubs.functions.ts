import {createServerFn} from "@tanstack/react-start";
import {requireSupabaseAuth} from "@/integrations/supabase/auth-middleware";
import {clubActionSchema,clubResponseSchema,type ClubResponse} from "@/lib/privateClubs";
import {clubEnabled} from "@/lib/clubPolicy";
const enabled=()=>clubEnabled(process.env["FANZENO_PRIVATE_SOCIAL"],process.env["FANZENO_PRIVATE_CLUBS"]);
export const privateClubAvailability=createServerFn({method:"GET"}).handler(()=>({enabled:enabled()}));
export const privateClubAction=createServerFn({method:"POST"})
 .middleware([requireSupabaseAuth])
 .inputValidator((raw:unknown)=>clubActionSchema.parse(raw))
 .handler(async({data,context}):Promise<ClubResponse>=>{
  if(!enabled())return {error:"Private clubs are not enabled yet."};
  const {supabaseAdmin}=await import("@/integrations/supabase/client.server");
  const rpc=supabaseAdmin.rpc.bind(supabaseAdmin) as unknown as (name:string,args:Record<string,unknown>)=>Promise<{data:unknown,error:{message:string}|null}>;
  const {action,...args}=data;
  const result=await rpc("fz_private_club_action",{p_actor:context.userId,p_action:action,p_args:args});
  if(result.error)return {error:"Club action could not be confirmed. Refresh before retrying."};
  const parsed=clubResponseSchema.safeParse(result.data);
  return parsed.success?parsed.data:{error:"Club response unavailable. Refresh before retrying."};
 });
