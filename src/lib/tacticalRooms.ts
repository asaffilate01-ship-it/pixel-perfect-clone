import {z} from "zod";
const uuid=z.string().uuid();
export const tacticalMode=z.enum(["connect-four","tic-tac-toe"]);
const roomKey={roomId:uuid};
const turnKey={...roomKey,revision:z.number().int().nonnegative()};
export const tacticalActionSchema=z.discriminatedUnion("action",[
 z.object({action:z.literal("list")}).strict(),
 z.object({action:z.literal("history")}).strict(),
 z.object({action:z.literal("create"),mode:tacticalMode,sportId:uuid,difficulty:z.number().int().min(1).max(4),requestId:uuid}).strict(),
 z.object({action:z.literal("join"),invite:z.string().trim().toLowerCase().regex(/^[a-f0-9]{32}$/)}).strict(),
 z.object({action:z.literal("read"),...roomKey}).strict(),
 z.object({action:z.literal("rotate"),...roomKey}).strict(),
 z.object({action:z.literal("leave"),...roomKey}).strict(),
 z.object({action:z.literal("approve"),...turnKey}).strict(),
 z.object({action:z.literal("decline"),...turnKey}).strict(),
 z.object({action:z.literal("withdraw"),...turnKey}).strict(),
 z.object({action:z.literal("rematch"),...turnKey,ready:z.boolean()}).strict(),
 z.object({action:z.literal("reserve"),...turnKey,target:z.number().int().min(0).max(8)}).strict(),
 z.object({action:z.literal("answer"),...turnKey,reservation:uuid,choice:z.string().min(1).max(90)}).strict(),
 z.object({action:z.literal("pass"),...turnKey}).strict()
]);
export type TacticalAction=z.infer<typeof tacticalActionSchema>;
export const tacticalRoomSchema=z.object({
 id:uuid,mode:tacticalMode,sportId:uuid,difficulty:z.number().int().min(1).max(4),status:z.enum(["lobby","active","finished"]),
 board:z.array(z.union([z.literal(0),z.literal(1),z.literal(2)])).max(42),
 seat:z.union([z.literal(1),z.literal(2)]),hasGuest:z.boolean(),activeSeat:z.union([z.literal(1),z.literal(2)]),
 revision:z.number().int().nonnegative(),turn:z.number().int().positive(),deadline:z.string().datetime({offset:true}).nullable(),
 winner:z.union([z.literal(0),z.literal(1),z.literal(2)]).nullable(),reason:z.enum(["line","board_full","timeout","turn_limit","resigned","cancelled"]).nullable(),
 approvalCode:z.string().regex(/^[A-F0-9]{6}$/).nullable(),rematchId:uuid.nullable(),rematchRequested:z.boolean(),opponentRematchRequested:z.boolean(),
 serverNow:z.string().datetime({offset:true}),expiresAt:z.string().datetime({offset:true}),question:z.object({reservation:uuid,prompt:z.string().min(12).max(500),choices:z.array(z.string().min(1).max(90)).min(2).max(6),target:z.number().int().min(1).max(42)}).nullable().optional()
}).superRefine((room,ctx)=>{
 if((room.status==="lobby"&&(room.hasGuest!==!!room.approvalCode))||(room.status!=="lobby"&&room.approvalCode!==null)||
    (room.rematchId!==null&&(room.status!=="finished"||!room.hasGuest||!room.rematchRequested||!room.opponentRematchRequested))||room.board.length!==(room.mode==="connect-four"?42:9)||room.status==="active"&&(!room.hasGuest||!room.deadline)||room.question&&
   (room.status!=="active"||room.seat!==room.activeSeat||room.question.target>room.board.length||room.board[room.question.target-1]!==0))
  ctx.addIssue({code:z.ZodIssueCode.custom,message:"Invalid room state"});
});
export type TacticalRoom=z.infer<typeof tacticalRoomSchema>;
export const tacticalHistorySchema=z.object({
 id:uuid,mode:tacticalMode,sportId:uuid,difficulty:z.number().int().min(1).max(4),
 finishedAt:z.string().datetime({offset:true}),reason:z.enum(["line","board_full","timeout","turn_limit","resigned"]),
 turns:z.number().int().min(0).max(120),outcome:z.enum(["win","loss","draw"])
});
export type TacticalHistoryEntry=z.infer<typeof tacticalHistorySchema>;
export function tacticalHistorySummary(entries:readonly TacticalHistoryEntry[]){
 return {wins:entries.filter(e=>e.outcome==="win").length,losses:entries.filter(e=>e.outcome==="loss").length,draws:entries.filter(e=>e.outcome==="draw").length};
}
export const tacticalResponseSchema=z.object({history:z.array(tacticalHistorySchema).max(50).optional(),room:tacticalRoomSchema.optional(),rooms:z.array(tacticalRoomSchema).max(10).optional(),
 invite:z.string().regex(/^[a-f0-9]{32}$/).optional(),correct:z.boolean().optional(),duplicate:z.boolean().optional(),left:z.boolean().optional(),error:z.string().max(200).optional()});
export type TacticalResponse=z.infer<typeof tacticalResponseSchema>;
export function tacticalRoomsEnabled(flag:string|undefined){return flag==="enabled";}
export function legalTacticalTarget(room:TacticalRoom,target:number){
 if(!Number.isInteger(target)||target<0||room.status!=="active"||room.seat!==room.activeSeat||room.question)return false;
 return room.mode==="connect-four"?target<7&&room.board[target]===0:target<9&&room.board[target]===0;
}

/** Private invitation stays in a URL fragment, never a query string or auth redirect. */
export function tacticalInviteFromHash(hash:string):string|null {
 const match=/^#fz-invite=([a-f0-9]{32})$/i.exec(hash);
 return match?.[1]?.toLowerCase()??null;
}
export function tacticalInviteLink(origin:string,token:string):string|null {
 if(!/^[a-f0-9]{32}$/i.test(token))return null;
 try{const url=new URL("/compete",origin);if(url.protocol!=="https:"&&url.hostname!=="localhost")return null;url.hash="fz-invite="+token.toLowerCase();return url.href;}catch{return null;}
}
export function parseTacticalInvite(input:string,origin:string):string|null {
 const clean=input.trim();
 if(/^[a-f0-9]{32}$/i.test(clean))return clean.toLowerCase();
 try{const url=new URL(clean);if(url.origin!==origin||url.pathname!=="/compete"||url.search||url.username||url.password)return null;return tacticalInviteFromHash(url.hash);}catch{return null;}
}
export function tacticalSecondsLeft(deadline:string|null,serverOffset:number,clientNow:number):number {
 if(!deadline||!Number.isFinite(serverOffset)||!Number.isFinite(clientNow))return 0;
 const value=Date.parse(deadline);
 return Number.isFinite(value)?Math.max(0,Math.min(60,Math.ceil((value-clientNow-serverOffset)/1000))):0;
}
export function tacticalCanRematch(room:TacticalRoom):boolean {
 return room.status==="finished"&&room.hasGuest&&room.reason!==null&&room.reason!=="cancelled";
}
