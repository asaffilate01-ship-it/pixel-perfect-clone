import {z} from "zod";
const uuid=z.string().uuid();
const name=z.string().trim().min(1).max(40).regex(/^[\p{L}\p{N} _-]+$/u).refine(v=>/[\p{L}\p{N}]/u.test(v));
const nickname=z.string().trim().min(1).max(24).regex(/^[\p{L}\p{N} _-]+$/u).refine(v=>/[\p{L}\p{N}]/u.test(v));
const revision={clubId:uuid,revision:z.number().int().nonnegative()};
export const clubActionSchema=z.discriminatedUnion("action",[
 z.object({action:z.literal("list")}).strict(),
 z.object({action:z.literal("read"),clubId:uuid}).strict(),
 z.object({action:z.literal("create"),name,nickname,requestId:uuid}).strict(),
 z.object({action:z.literal("invite"),...revision,connectionId:uuid,requestId:uuid}).strict(),
 z.object({action:z.literal("accept"),invitationId:uuid,nickname}).strict(),
 z.object({action:z.literal("decline"),invitationId:uuid}).strict(),
 z.object({action:z.literal("rename_self"),...revision,nickname}).strict(),
 z.object({action:z.literal("rename_club"),...revision,name}).strict(),
 z.object({action:z.literal("remove"),...revision,memberId:uuid}).strict(),
 z.object({action:z.literal("revoke"),...revision,invitationId:uuid}).strict(),
 z.object({action:z.literal("leave"),...revision}).strict(),
 z.object({action:z.literal("archive"),...revision}).strict()
]);
export type ClubAction=z.infer<typeof clubActionSchema>;
const member=z.object({id:uuid,nickname,role:z.enum(["owner","member"]),you:z.boolean()});
const pending=z.object({id:uuid,nickname,expiresAt:z.string().datetime({offset:true})});
export const clubSchema=z.object({id:uuid,name,revision:z.number().int().nonnegative(),role:z.enum(["owner","member"]),members:z.array(member).min(1).max(16),pending:z.array(pending).max(15)}).superRefine((c,ctx)=>{
 if(c.members.filter(m=>m.role==="owner").length!==1||c.members.filter(m=>m.you).length!==1||
 c.members.find(m=>m.you)?.role!==c.role||new Set(c.members.map(m=>m.id)).size!==c.members.length||
 (c.role!=="owner"&&c.pending.length!==0)||c.members.length+c.pending.length>16)
 ctx.addIssue({code:z.ZodIssueCode.custom,message:"Invalid private club projection"});
});
export const clubInvitationSchema=z.object({id:uuid,clubName:name,hostNickname:nickname,expiresAt:z.string().datetime({offset:true})});
export type PrivateClub=z.infer<typeof clubSchema>;
export type ClubInvitation=z.infer<typeof clubInvitationSchema>;
export const clubResponseSchema=z.object({clubs:z.array(clubSchema).max(20).optional(),invitations:z.array(clubInvitationSchema).max(50).optional(),club:clubSchema.optional(),duplicate:z.boolean().optional(),removed:z.boolean().optional(),error:z.string().max(200).optional()});
export type ClubResponse=z.infer<typeof clubResponseSchema>;
export function validClubName(value:string){return name.safeParse(value).success;}
export function validClubNickname(value:string){return nickname.safeParse(value).success;}
