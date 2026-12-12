import {createServerFn} from "@tanstack/react-start";
import {requireSupabaseAuth} from "@/integrations/supabase/auth-middleware";
import {friendChallengeActionSchema,friendChallengeResponseSchema,friendChallengesEnabled,type FriendChallengeResponse} from "@/lib/friendChallenges";
const enabled=()=>friendChallengesEnabled(process.env["FANZENO_PRIVATE_SOCIAL"],process.env["FANZENO_PRIVATE_GROUP_RACES"],process.env["FANZENO_PRIVATE_FRIEND_CHALLENGES"]);
export const privateFriendChallengeAvailability=createServerFn({method:"GET"}).handler(()=>({enabled:enabled()}));
export const privateFriendChallengeAction=createServerFn({method:"POST"})
 .middleware([requireSupabaseAuth])
 .inputValidator((raw:unknown)=>friendChallengeActionSchema.parse(raw))
 .handler(async({data,context}):Promise<FriendChallengeResponse>=>{
  if(!enabled())return {error:"Direct friend challenges are not enabled yet."};
  const {supabaseAdmin}=await import("@/integrations/supabase/client.server");
  const rpc=supabaseAdmin.rpc.bind(supabaseAdmin) as unknown as (name:string,args:Record<string,unknown>)=>Promise<{data:unknown,error:{message:string}|null}>;
  const {action,...args}=data;
  const result=await rpc("fz_private_challenge_action",{p_actor:context.userId,p_action:action,p_args:args});
  if(result.error)return {error:"Challenge could not be confirmed. Refresh before retrying."};
  const parsed=friendChallengeResponseSchema.safeParse(result.data);
  return parsed.success?parsed.data:{error:"Challenge response unavailable. Refresh before retrying."};
 });
