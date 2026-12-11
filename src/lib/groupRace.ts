import {z} from "zod";
const uuid=z.string().uuid();
export const groupMode=z.enum(["ludo-four","snakes-race","daily-grid"]);
export type GroupMode=z.infer<typeof groupMode>;
export const GROUP_NAMES:Record<GroupMode,string>={"ludo-four":"Four-token Quiz Ludo","snakes-race":"Quiz Snakes & Ladders","daily-grid":"Daily 9 Battle"};
const roomKey={roomId:uuid,revision:z.number().int().nonnegative()};
const capacity=z.union([z.literal(2),z.literal(3),z.literal(4)]);
const seat=z.number().int().min(0).max(4);
export const groupActionSchema=z.discriminatedUnion("action",[
 z.object({action:z.literal("list")}).strict(),
 z.object({action:z.literal("history")}).strict(),
 z.object({action:z.literal("grid_answer"),roomId:uuid,cell:z.number().int().min(0).max(8),athleteId:uuid,requestId:uuid}).strict(),
 z.object({action:z.literal("create"),capacity,mode:groupMode,sportId:uuid,difficulty:z.number().int().min(1).max(4),requestId:uuid}).strict(),
 z.object({action:z.literal("join"),invite:z.string().trim().toLowerCase().regex(/^[a-f0-9]{32}$/)}).strict(),
 z.object({action:z.literal("read"),roomId:uuid}).strict(),
 z.object({action:z.literal("rivalry"),roomId:uuid}).strict(),
 z.object({action:z.literal("rematch_vote"),...roomKey,ready:z.boolean()}).strict(),
 z.object({action:z.literal("open_rematch"),...roomKey}).strict(),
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
const scoreSchema=z.object({correct:z.number().int().min(0).max(9),attempted:z.number().int().min(0).max(9)}).refine(s=>s.correct<=s.attempted,"Invalid grid score");
const gridSchema=z.object({id:uuid,date:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),rows:z.array(z.string().min(1).max(300)).length(3),cols:z.array(z.string().min(1).max(300)).length(3)});
const seatState=z.enum(["open","seated","ready","forfeited"]);
export const groupRoomSchema=z.object({
 id:uuid,mode:groupMode,sportId:uuid,difficulty:z.number().int().min(1).max(4),capacity,
 status:z.enum(["lobby","active","finished"]),board:z.array(z.number().int().min(0).max(100)).max(16),
 seat,activeSeat:seat,revision:z.number().int().nonnegative(),turn:z.number().int().min(1).max(401),
 deadline:z.string().datetime({offset:true}).nullable(),serverNow:z.string().datetime({offset:true}),expiresAt:z.string().datetime({offset:true}),
 startingSeat:z.number().int().min(1).max(4).optional(),lockedRoster:z.boolean().optional(),rematchId:uuid.nullable().optional(),rematchVotes:z.array(z.boolean()).min(2).max(4).optional(),
 winner:seat.nullable(),reason:z.enum(["race_finish","last_player","turn_limit","cancelled","grid_complete","grid_deadline"]).nullable(),
 grid:gridSchema.nullable().optional(),scores:z.array(scoreSchema).min(2).max(4).nullable().optional(),
 seats:z.array(seatState).min(2).max(4),hasPending:z.boolean(),hasInvite:z.boolean(),inviteExpires:z.string().datetime({offset:true}).nullable(),approvalCode:z.string().regex(/^[A-F0-9]{6}$/).nullable(),
 question:z.object({reservation:uuid,target:z.number().int().min(0).max(3),stride:z.union([z.literal(5),z.literal(6)]),prompt:z.string().min(12).max(500),choices:z.array(z.string().min(1).max(90)).min(2).max(6)}).nullable().optional()
}).superRefine((r,ctx)=>{
 const issue=()=>ctx.addIssue({code:z.ZodIssueCode.custom,message:"Invalid private group state"});
 if(r.seats.length!==r.capacity||r.seat>r.capacity||r.activeSeat<1||r.activeSeat>r.capacity||
   (r.winner!==null&&r.winner>r.capacity)||r.board.length!==(r.mode==="daily-grid"?9:r.mode==="ludo-four"?r.capacity*4:r.capacity)||
   r.board.some(v=>v>(r.mode==="daily-grid"?2:r.mode==="ludo-four"?57:100)))issue();
 if(r.startingSeat!==undefined&&r.startingSeat>r.capacity)issue();
 if(r.lockedRoster&&r.seats.includes("open"))issue();
 if(r.rematchVotes&&(r.rematchVotes.length!==r.capacity||(r.status!=="finished"||r.reason==="cancelled")&&r.rematchVotes.some(Boolean)))issue();
 if(r.rematchId&&(r.status!=="finished"||r.reason==="cancelled"||r.seat===0||!r.rematchVotes?.every(Boolean)))issue();
 if(r.hasInvite&&(r.seat!==1||r.status!=="lobby"||r.hasPending||!r.inviteExpires))issue();
 if(r.seat===0&&(r.status!=="lobby"||!r.hasPending||!r.approvalCode))issue();
 if(r.seat>0&&r.seats[r.seat-1]==="open")issue();
 if(r.approvalCode!==null&&(!r.hasPending||r.status!=="lobby"||r.seat>1))issue();
 if(r.status==="active"&&(!r.deadline||r.hasPending||r.seats.some(s=>s==="open"||s==="seated")||(r.mode!=="daily-grid"&&r.seats[r.activeSeat-1]!=="ready")||r.seats.filter(s=>s==="ready").length<2||r.winner!==null))issue();
 if(r.status==="finished"&&(r.winner===null||r.reason===null||r.hasPending))issue();
 if(r.status!=="finished"&&(r.winner!==null||r.reason!==null))issue();
 if(r.mode==="daily-grid"){
   if(!r.scores||r.scores.length!==r.capacity||r.question||(r.status==="active"&&!r.grid)||(r.status==="lobby"&&r.grid))issue();
   if(r.seat>0&&r.scores){const mine=r.scores[r.seat-1];if(!mine||mine.correct!==r.board.filter(v=>v===2).length||mine.attempted!==r.board.filter(v=>v!==0).length)issue();}
 }else if(r.grid||r.scores)issue();
 if(r.question&&(r.status!=="active"||r.seat!==r.activeSeat||!validGroupMove(r,r.question.target,r.question.stride)))issue();
});
export type GroupRoom=z.infer<typeof groupRoomSchema>;
export const groupHistorySchema=z.object({id:uuid,mode:groupMode,sportId:uuid,difficulty:z.number().int().min(1).max(4),capacity,
 finishedAt:z.string().datetime({offset:true}),reason:z.enum(["race_finish","last_player","turn_limit","grid_complete","grid_deadline"]),
 outcome:z.enum(["win","loss","draw"]),score:z.number().int().min(0).max(9).nullable()}).refine(r=>(r.mode==="daily-grid")===(r.score!==null),"Invalid history score");
export type GroupHistoryEntry=z.infer<typeof groupHistorySchema>;
export const groupRivalrySchema=z.object({
 matches:z.number().int().min(0).max(50),draws:z.number().int().min(0).max(50),
 seats:z.array(z.object({seat:z.number().int().min(1).max(4),wins:z.number().int().min(0).max(50),forfeits:z.number().int().min(0).max(50)})).min(2).max(4)
}).superRefine((r,ctx)=>{
 if(r.seats.some((s,i)=>s.seat!==i+1||s.wins+s.forfeits>r.matches)||r.draws+r.seats.reduce((sum,s)=>sum+s.wins,0)!==r.matches)
  ctx.addIssue({code:z.ZodIssueCode.custom,message:"Inconsistent group rivalry"});
});
export type GroupRivalry=z.infer<typeof groupRivalrySchema>;
export const groupResponseSchema=z.object({rivalry:groupRivalrySchema.optional(),history:z.array(groupHistorySchema).max(50).optional(),
 room:groupRoomSchema.optional(),rooms:z.array(groupRoomSchema).max(10).optional(),invite:z.string().regex(/^[a-f0-9]{32}$/).optional(),
 correct:z.boolean().optional(),duplicate:z.boolean().optional(),left:z.boolean().optional(),error:z.string().max(200).optional()
});
export type GroupResponse=z.infer<typeof groupResponseSchema>;
export function groupEnabled(flag:string|undefined){return flag==="enabled";}
function validGroupMove(r:{mode:GroupMode;board:number[];seat:number;seats:string[]},target:number,stride:5|6){
 if(r.mode==="daily-grid"||!Number.isInteger(target)||target<0||r.seat<1||r.seats[r.seat-1]!=="ready")return false;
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

/** Common clock; no client-owned timing or score is accepted by the server. */
export function groupSecondsLeft(deadline:string|null,offset:number,now:number,mode:GroupMode):number{
 if(!deadline||!Number.isFinite(offset)||!Number.isFinite(now))return 0;
 const end=Date.parse(deadline);
 return Number.isFinite(end)?Math.max(0,Math.min(mode==="daily-grid"?180:60,Math.ceil((end-now-offset)/1000))):0;
}
export function canSubmitGridCell(room:GroupRoom,cell:number):boolean{
 return room.mode==="daily-grid"&&room.status==="active"&&room.seat>0&&room.seats[room.seat-1]==="ready"&&!!room.grid&&Number.isInteger(cell)&&cell>=0&&cell<9&&room.board[cell]===0;
}
export function groupHistorySummary(entries:readonly GroupHistoryEntry[]){
 return {wins:entries.filter(e=>e.outcome==="win").length,losses:entries.filter(e=>e.outcome==="loss").length,draws:entries.filter(e=>e.outcome==="draw").length};
}

export function canGroupRematch(r:GroupRoom):boolean{
 return r.status==="finished"&&r.seat>0&&r.reason!==null&&r.reason!=="cancelled"&&!r.seats.includes("open")&&r.rematchVotes?.length===r.capacity;
}
export function canOpenGroupRematch(r:GroupRoom):boolean{
 return canGroupRematch(r)&&r.seat===1&&!r.rematchId&&r.rematchVotes?.every(Boolean)===true;
}
export function groupRematchCount(r:GroupRoom):number{
 return r.rematchVotes?.filter(Boolean).length??0;
}
