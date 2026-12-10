import {z} from "zod";
const uuid=z.string().uuid();
export const groupMode=z.enum(["ludo-four","snakes-race"]);
export type GroupMode=z.infer<typeof groupMode>;
export const GROUP_NAMES:Record<GroupMode,string>={"ludo-four":"Four-token Quiz Ludo","snakes-race":"Quiz Snakes & Ladders"};
const roomKey={roomId:uuid,revision:z.number().int().nonnegative()};
const capacity=z.union([z.literal(2),z.literal(3),z.literal(4)]);
const seat=z.number().int().min(0).max(4);
export const groupActionSchema=z.discriminatedUnion("action",[
 z.object({action:z.literal("list")}).strict(),
 z.object({action:z.literal("create"),capacity,mode:groupMode,sportId:uuid,difficulty:z.number().int().min(1).max(4),requestId:uuid}).strict(),
 z.object({action:z.literal("join"),invite:z.string().trim().toLowerCase().regex(/^[a-f0-9]{32}$/)}).strict(),
 z.object({action:z.literal("read"),roomId:uuid}).strict(),
 z.object({action:z.literal("invite"),...roomKey}).strict(),
 z.object({action:z.literal("approve"),...roomKey}).strict(),
 z.object({action:z.literal("decline"),...roomKey}).strict(),
 z.object({action:z.literal("ready"),...roomKey,ready:z.boolean()}).strict(),
 z.object({action:z.literal("start"),...roomKey}).strict(),
 z.object({action:z.literal("leave"),...roomKey}).strict(),
 z.object({action:z.literal("reserve"),...roomKey,target:z.number().int().min(0).max(3),stride:z.union([z.literal(5),z.literal(6)])}).strict(),
 z.object({action:z.literal("answer"),...roomKey,reservation:uuid,choice:z.string().min(1).max(90)}).strict(),
 z.object({action:z.literal("pass"),...roomKey}).strict()
]);
export type GroupAction=z.infer<typeof groupActionSchema>;
const seatState=z.enum(["open","seated","ready","forfeited"]);
export const groupRoomSchema=z.object({
 id:uuid,mode:groupMode,sportId:uuid,difficulty:z.number().int().min(1).max(4),capacity,
 status:z.enum(["lobby","active","finished"]),board:z.array(z.number().int().min(0).max(100)).max(16),
 seat,activeSeat:seat,revision:z.number().int().nonnegative(),turn:z.number().int().min(1).max(401),
 deadline:z.string().datetime({offset:true}).nullable(),serverNow:z.string().datetime({offset:true}),expiresAt:z.string().datetime({offset:true}),
 winner:seat.nullable(),reason:z.enum(["race_finish","last_player","turn_limit","cancelled"]).nullable(),
 seats:z.array(seatState).min(2).max(4),hasPending:z.boolean(),hasInvite:z.boolean(),inviteExpires:z.string().datetime({offset:true}).nullable(),approvalCode:z.string().regex(/^[A-F0-9]{6}$/).nullable(),
 question:z.object({reservation:uuid,target:z.number().int().min(0).max(3),stride:z.union([z.literal(5),z.literal(6)]),prompt:z.string().min(12).max(500),choices:z.array(z.string().min(1).max(90)).min(2).max(6)}).nullable().optional()
}).superRefine((r,ctx)=>{
 const issue=()=>ctx.addIssue({code:z.ZodIssueCode.custom,message:"Invalid private group state"});
 if(r.seats.length!==r.capacity||r.seat>r.capacity||r.activeSeat<1||r.activeSeat>r.capacity||
   (r.winner!==null&&r.winner>r.capacity)||r.board.length!==(r.mode==="ludo-four"?r.capacity*4:r.capacity)||
   r.board.some(v=>v>(r.mode==="ludo-four"?57:100)))issue();
 if(r.hasInvite&&(r.seat!==1||r.status!=="lobby"||r.hasPending||!r.inviteExpires))issue();
 if(r.seat===0&&(r.status!=="lobby"||!r.hasPending||!r.approvalCode))issue();
 if(r.seat>0&&r.seats[r.seat-1]==="open")issue();
 if(r.approvalCode!==null&&(!r.hasPending||r.status!=="lobby"||r.seat>1))issue();
 if(r.status==="active"&&(!r.deadline||r.hasPending||r.seats.some(s=>s==="open"||s==="seated")||r.seats[r.activeSeat-1]!=="ready"||r.seats.filter(s=>s==="ready").length<2||r.winner!==null))issue();
 if(r.status==="finished"&&(r.winner===null||r.reason===null||r.hasPending))issue();
 if(r.status!=="finished"&&(r.winner!==null||r.reason!==null))issue();
 if(r.question&&(r.status!=="active"||r.seat!==r.activeSeat||!validGroupMove(r,r.question.target,r.question.stride)))issue();
});
export type GroupRoom=z.infer<typeof groupRoomSchema>;
export const groupResponseSchema=z.object({
 room:groupRoomSchema.optional(),rooms:z.array(groupRoomSchema).max(10).optional(),invite:z.string().regex(/^[a-f0-9]{32}$/).optional(),
 correct:z.boolean().optional(),duplicate:z.boolean().optional(),left:z.boolean().optional(),error:z.string().max(200).optional()
});
export type GroupResponse=z.infer<typeof groupResponseSchema>;
export function groupEnabled(flag:string|undefined){return flag==="enabled";}
function validGroupMove(r:{mode:GroupMode;board:number[];seat:number;seats:string[]},target:number,stride:5|6){
 if(!Number.isInteger(target)||target<0||r.seat<1||r.seats[r.seat-1]!=="ready")return false;
 if(r.mode==="snakes-race")return target===0&&(r.board[r.seat-1]??100)<100;
 if(target>3)return false;
 const pos=r.board[(r.seat-1)*4+target];
 return pos!==undefined&&pos<57&&(pos!==0||stride===6);
}
export function canGroupReserve(r:GroupRoom,target:number,stride:5|6){return r.status==="active"&&r.seat===r.activeSeat&&!r.question&&validGroupMove(r,target,stride);}
export function canGroupStart(r:GroupRoom){return r.status==="lobby"&&r.seat===1&&!r.hasPending&&r.seats.every(s=>s==="ready");}
export function groupInviteFromHash(hash:string){return /^#fz-group=([a-f0-9]{32})$/i.exec(hash)?.[1]?.toLowerCase()??null;}
export function groupInviteLink(origin:string,token:string):string|null{
 if(!/^[a-f0-9]{32}$/i.test(token))return null;
 try{const url=new URL("/compete",origin);if(url.protocol!=="https:"&&url.hostname!=="localhost")return null;url.hash="fz-group="+token.toLowerCase();return url.href;}catch{return null;}
}
export function parseGroupInvite(input:string,origin:string):string|null{
 const clean=input.trim();if(/^[a-f0-9]{32}$/i.test(clean))return clean.toLowerCase();
 try{const url=new URL(clean);if(url.origin!==origin||url.pathname!=="/compete"||url.search||url.username||url.password)return null;return groupInviteFromHash(url.hash);}catch{return null;}
}
