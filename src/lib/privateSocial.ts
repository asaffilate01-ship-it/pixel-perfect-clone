import {z} from "zod";
const uuid=z.string().uuid();
const label=z.string().trim().min(1).max(24).regex(/^[\p{L}\p{N} _-]+$/u).refine(s=>/[\p{L}\p{N}]/u.test(s),"Choose a nickname");
const revision={connectionId:uuid,revision:z.number().int().nonnegative()};
export const socialActionSchema=z.discriminatedUnion("action",[
 z.object({action:z.literal("list"),page:z.number().int().min(0).max(1000)}).strict(),
 z.object({action:z.literal("request"),kind:z.enum(["group","tactical"]),roomId:uuid,peerSeat:z.number().int().min(1).max(4),label}).strict(),
 z.object({action:z.literal("accept"),...revision,label}).strict(),
 z.object({action:z.literal("rename"),...revision,label}).strict(),
 z.object({action:z.literal("decline"),...revision}).strict(),
 z.object({action:z.literal("withdraw"),...revision}).strict(),
 z.object({action:z.literal("remove"),...revision}).strict(),
 z.object({action:z.literal("block"),...revision}).strict(),
 z.object({action:z.literal("unblock"),...revision}).strict()
]);
export type SocialAction=z.infer<typeof socialActionSchema>;
export const socialConnectionSchema=z.object({
 id:uuid,status:z.enum(["incoming","outgoing","connected","blocked"]),
 peerSeat:z.number().int().min(1).max(4),
 game:z.enum(["daily-grid","ludo-four","snakes-race","connect-four","tic-tac-toe"]),
 playedAt:z.string().datetime({offset:true}),updatedAt:z.string().datetime({offset:true}),revision:z.number().int().nonnegative(),
 myLabel:label.nullable(),peerLabel:label.nullable()
}).superRefine((c,ctx)=>{
 const valid=c.status==="connected"?!!c.myLabel&&!!c.peerLabel:c.status==="incoming"?c.myLabel===null&&!!c.peerLabel:
  c.status==="outgoing"?!!c.myLabel&&c.peerLabel===null:c.myLabel===null&&c.peerLabel===null;
 if(!valid)ctx.addIssue({code:z.ZodIssueCode.custom,message:"Invalid connection privacy projection"});
});
export type SocialConnection=z.infer<typeof socialConnectionSchema>;
export const socialResponseSchema=z.object({connections:z.array(socialConnectionSchema).max(50).optional(),hasMore:z.boolean().optional(),connection:socialConnectionSchema.optional(),removed:z.boolean().optional(),error:z.string().max(200).optional()});
export type SocialResponse=z.infer<typeof socialResponseSchema>;
export function socialEnabled(flag:string|undefined){return flag==="enabled";}
export function validSocialNickname(input:string){return label.safeParse(input).success;}
export function availableConnectionActions(connection:SocialConnection):("accept"|"decline"|"withdraw"|"remove"|"block"|"unblock"|"rename")[]{
 switch(connection.status){
  case "incoming":return ["accept","decline","block"];
  case "outgoing":return ["withdraw","block"];
  case "connected":return ["rename","remove","block"];
  case "blocked":return ["unblock"];
 }
}
export const SOCIAL_GAME_NAMES:Record<SocialConnection["game"],string>={"daily-grid":"Daily 9","ludo-four":"Quiz Ludo","snakes-race":"Snakes & Ladders","connect-four":"Connect Four","tic-tac-toe":"Tic-Tac-Toe"};
