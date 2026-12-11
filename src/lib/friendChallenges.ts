import {z} from "zod";
const uuid=z.string().uuid();
export const friendChallengeMode=z.enum(["daily-grid","ludo-four","snakes-race"]);
export type FriendChallengeMode=z.infer<typeof friendChallengeMode>;
const change={challengeId:uuid,revision:z.number().int().nonnegative()};
export const friendChallengeActionSchema=z.discriminatedUnion("action",[
 z.object({action:z.literal("list"),page:z.number().int().min(0).max(1000)}).strict(),
 z.object({action:z.literal("send"),connectionId:uuid,requestId:uuid,mode:friendChallengeMode,sportId:uuid,difficulty:z.number().int().min(1).max(4)}).strict(),
 z.object({action:z.literal("accept"),...change}).strict(),
 z.object({action:z.literal("decline"),...change}).strict(),
 z.object({action:z.literal("withdraw"),...change}).strict()
]);
export type FriendChallengeAction=z.infer<typeof friendChallengeActionSchema>;
export const friendChallengeSchema=z.object({
 id:uuid,connectionId:uuid,direction:z.enum(["incoming","outgoing"]),status:z.enum(["pending","accepted"]),
 peerLabel:z.string().min(1).max(24).regex(/^[\p{L}\p{N} _-]+$/u),
 mode:friendChallengeMode,sportId:uuid,difficulty:z.number().int().min(1).max(4),
 expiresAt:z.string().datetime({offset:true}),revision:z.number().int().nonnegative(),roomId:uuid.nullable()
}).superRefine((c,ctx)=>{
 if((c.status==="accepted")!==(c.roomId!==null))ctx.addIssue({code:z.ZodIssueCode.custom,message:"Invalid invitation projection"});
});
export type FriendChallenge=z.infer<typeof friendChallengeSchema>;
export const friendChallengeResponseSchema=z.object({
 challenges:z.array(friendChallengeSchema).max(50).optional(),hasMore:z.boolean().optional(),
 challenge:friendChallengeSchema.optional(),duplicate:z.boolean().optional(),removed:z.boolean().optional(),error:z.string().max(200).optional()
});
export type FriendChallengeResponse=z.infer<typeof friendChallengeResponseSchema>;
export function friendChallengesEnabled(social:string|undefined,group:string|undefined,challenge:string|undefined){
 return social==="enabled"&&group==="enabled"&&challenge==="enabled";
}
export function availableChallengeActions(c:FriendChallenge,now:number):("accept"|"decline"|"withdraw"|"open")[]{
 const expiry=Date.parse(c.expiresAt);
 if(!Number.isFinite(now)||!Number.isFinite(expiry)||expiry<=now)return [];
 return c.status==="accepted"?["open"]:c.direction==="incoming"?["accept","decline"]:["withdraw"];
}
/** A room reference is not an invitation secret or authorization credential. */
export function groupRoomFromHash(hash:string):string|null{
 const match=/^#group-room=([0-9a-f-]{36})$/i.exec(hash);
 const id=uuid.safeParse(match?.[1]);
 return id.success?id.data.toLowerCase():null;
}
export function groupRoomHash(roomId:string):string|null{
 const id=uuid.safeParse(roomId);
 return id.success?"#group-room="+id.data.toLowerCase():null;
}
