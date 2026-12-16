import {createServerFn} from "@tanstack/react-start";
import {requireSupabaseAuth} from "@/integrations/supabase/auth-middleware";
import {leagueActionSchema,leagueResponseSchema,leagueEnabled,knockoutCreationEnabled,type LeagueResponse} from "@/lib/privateLeagues";
const enabled=()=>leagueEnabled(process.env["FANZENO_PRIVATE_SOCIAL"],process.env["FANZENO_PRIVATE_CLUBS"],process.env["FANZENO_PRIVATE_GROUP_RACES"],process.env["FANZENO_PRIVATE_LEAGUES"]);
const knockoutEnabled=()=>knockoutCreationEnabled(enabled(),process.env["FANZENO_PRIVATE_KNOCKOUTS"]);
export const privateLeagueAvailability=createServerFn({method:"GET"}).handler(()=>({enabled:enabled(),knockoutEnabled:knockoutEnabled()}));
export const privateLeagueAction=createServerFn({method:"POST"})
 .middleware([requireSupabaseAuth])
 .inputValidator((raw:unknown)=>leagueActionSchema.parse(raw))
 .handler(async({data,context}):Promise<LeagueResponse>=>{
  if(!enabled())return {error:"Friendly leagues await backend activation."};
  if(data.action==="create"&&data.format==="knockout"&&!knockoutEnabled())return {error:"Knockout creation awaits backend activation."};
  const {supabaseAdmin}=await import("@/integrations/supabase/client.server");
  const rpc=supabaseAdmin.rpc.bind(supabaseAdmin) as unknown as (name:string,args:Record<string,unknown>)=>Promise<{data:unknown,error:{message:string}|null}>;
  const {action,...args}=data;
  const result=await rpc("fz_private_league_action",{p_actor:context.userId,p_action:action,p_args:args});
  if(result.error)return {error:"League action could not be confirmed. Refresh before retrying."};
  const parsed=leagueResponseSchema.safeParse(result.data);
  return parsed.success?parsed.data:{error:"League response unavailable. Refresh before retrying."};
 });
