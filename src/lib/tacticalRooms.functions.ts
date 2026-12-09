import {createServerFn} from "@tanstack/react-start";
import {requireSupabaseAuth} from "@/integrations/supabase/auth-middleware";
import {tacticalActionSchema,tacticalResponseSchema,tacticalRoomsEnabled,type TacticalResponse} from "@/lib/tacticalRooms";
export const privateTacticalAvailability=createServerFn({method:"GET"}).handler(()=>({enabled:tacticalRoomsEnabled(process.env["FANZENO_PRIVATE_TACTICAL_ROOMS"])}));
export const privateTacticalAction=createServerFn({method:"POST"})
 .middleware([requireSupabaseAuth])
 .inputValidator((raw:unknown)=>tacticalActionSchema.parse(raw))
 .handler(async({data,context}):Promise<TacticalResponse>=>{
  if(!tacticalRoomsEnabled(process.env["FANZENO_PRIVATE_TACTICAL_ROOMS"]))return {error:"Private tactical rooms are not enabled yet."};
  const {supabaseAdmin}=await import("@/integrations/supabase/client.server");
  const rpc=supabaseAdmin.rpc.bind(supabaseAdmin) as unknown as (name:string,args:Record<string,unknown>)=>Promise<{data:unknown,error:{message:string}|null}>;
  const {action,...args}=data;
  // Actor and correctness never originate in client input. Do not log invites,
  // answer keys or JWTs. No fallback to a client-owned board.
  const result=await rpc("fz_private_tactical_action",{p_actor:context.userId,p_action:action,p_args:args});
  if(result.error)return {error:"Secure room could not be confirmed. Refresh your rooms before retrying."};
  const parsed=tacticalResponseSchema.safeParse(result.data);
  return parsed.success?parsed.data:{error:"Secure room response unavailable. Refresh before retrying."};
 });
