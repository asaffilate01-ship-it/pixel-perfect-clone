import {z} from "zod";
const uuid=z.string().uuid();
export const tacticalMode=z.enum(["connect-four","tic-tac-toe","ludo-four","snakes-race"]);
export type PrivateGameMode=z.infer<typeof tacticalMode>;
export const PRIVATE_GAME_NAMES:Record<PrivateGameMode,string>={"connect-four":"Connect Four","tic-tac-toe":"Tic-Tac-Toe","ludo-four":"Four-token Quiz Ludo","snakes-race":"Quiz Snakes & Ladders"};
export function isPrivateRace(mode:PrivateGameMode):boolean{return mode==="ludo-four"||mode==="snakes-race";}
function boardSize(mode:PrivateGameMode):number{return mode==="connect-four"?42:mode==="tic-tac-toe"?9:mode==="ludo-four"?8:2;}
function boardMax(mode:PrivateGameMode):number{return mode==="ludo-four"?57:mode==="snakes-race"?100:2;}
const roomKey={roomId:uuid};
const turnKey={...roomKey,revision:z.number().int().nonnegative()};
export const tacticalActionSchema=z.discriminatedUnion("action",[
 z.object({action:z.literal("list")}).strict(),
 z.object({action:z.literal("history")}).strict(),
 z.object({action:z.literal("create"),mode:tacticalMode,sportId:uuid,difficulty:z.number().int().min(1).max(4),requestId:uuid}).strict(),
 z.object({action:z.literal("join"),invite:z.string().trim().toLowerCase().regex(/^[a-f0-9]{32}$/)}).strict(),
 z.object({action:z.literal("read"),...roomKey}).strict(),
 z.object({action:z.literal("rivalry"),...roomKey}).strict(),
 z.object({action:z.literal("rotate"),...roomKey}).strict(),
 z.object({action:z.literal("leave"),...roomKey}).strict(),
 z.object({action:z.literal("approve"),...turnKey}).strict(),
 z.object({action:z.literal("decline"),...turnKey}).strict(),
 z.object({action:z.literal("withdraw"),...turnKey}).strict(),
 z.object({action:z.literal("rematch"),...turnKey,ready:z.boolean()}).strict(),
 z.object({action:z.literal("reserve"),...turnKey,target:z.number().int().min(0).max(8),stride:z.union([z.literal(5),z.literal(6)]).optional()}).strict(),
 z.object({action:z.literal("answer"),...turnKey,reservation:uuid,choice:z.string().min(1).max(90)}).strict(),
 z.object({action:z.literal("pass"),...turnKey}).strict()
]);
export type TacticalAction=z.infer<typeof tacticalActionSchema>;
export const tacticalRoomSchema=z.object({
 id:uuid,mode:tacticalMode,sportId:uuid,difficulty:z.number().int().min(1).max(4),status:z.enum(["lobby","active","finished"]),
 board:z.array(z.number().int().min(0).max(100)).max(42),
 seat:z.union([z.literal(1),z.literal(2)]),hasGuest:z.boolean(),activeSeat:z.union([z.literal(1),z.literal(2)]),
 revision:z.number().int().nonnegative(),turn:z.number().int().positive(),deadline:z.string().datetime({offset:true}).nullable(),
 winner:z.union([z.literal(0),z.literal(1),z.literal(2)]).nullable(),reason:z.enum(["line","board_full","race_finish","timeout","turn_limit","resigned","cancelled"]).nullable(),
 approvalCode:z.string().regex(/^[A-F0-9]{6}$/).nullable(),rematchId:uuid.nullable(),rematchRequested:z.boolean(),opponentRematchRequested:z.boolean(),
 serverNow:z.string().datetime({offset:true}),expiresAt:z.string().datetime({offset:true}),question:z.object({reservation:uuid,prompt:z.string().min(12).max(500),choices:z.array(z.string().min(1).max(90)).min(2).max(6),target:z.number().int().min(1).max(42),stride:z.union([z.literal(5),z.literal(6)]).nullable().optional()}).nullable().optional()
}).superRefine((room,ctx)=>{
 if((room.status==="lobby"&&(room.hasGuest!==!!room.approvalCode))||(room.status!=="lobby"&&room.approvalCode!==null)||
    (room.rematchId!==null&&(room.status!=="finished"||!room.hasGuest||!room.rematchRequested||!room.opponentRematchRequested))||room.board.length!==boardSize(room.mode)||room.board.some(v=>v>boardMax(room.mode))||room.status==="active"&&(!room.hasGuest||!room.deadline)||room.question&&
   (room.status!=="active"||room.seat!==room.activeSeat||room.question.target>room.board.length||!validReservedCell(room.mode,room.board,room.seat,room.question.target,room.question.stride??6)||(isPrivateRace(room.mode)?room.question.stride==null:room.question.stride!=null)))
  ctx.addIssue({code:z.ZodIssueCode.custom,message:"Invalid room state"});
});
export type TacticalRoom=z.infer<typeof tacticalRoomSchema>;
export const tacticalHistorySchema=z.object({
 id:uuid,mode:tacticalMode,sportId:uuid,difficulty:z.number().int().min(1).max(4),
 finishedAt:z.string().datetime({offset:true}),reason:z.enum(["line","board_full","race_finish","timeout","turn_limit","resigned"]),
 turns:z.number().int().min(0).max(120),outcome:z.enum(["win","loss","draw"])
});
export type TacticalHistoryEntry=z.infer<typeof tacticalHistorySchema>;
export function tacticalHistorySummary(entries:readonly TacticalHistoryEntry[]){
 return {wins:entries.filter(e=>e.outcome==="win").length,losses:entries.filter(e=>e.outcome==="loss").length,draws:entries.filter(e=>e.outcome==="draw").length};
}
export const rivalrySchema=z.object({
 matches:z.number().int().min(0).max(50),wins:z.number().int().min(0).max(50),
 losses:z.number().int().min(0).max(50),draws:z.number().int().min(0).max(50)
}).refine(s=>s.matches===s.wins+s.losses+s.draws,"Inconsistent rivalry totals");
export type RivalrySummary=z.infer<typeof rivalrySchema>;
export const tacticalResponseSchema=z.object({rivalry:rivalrySchema.optional(),history:z.array(tacticalHistorySchema).max(50).optional(),room:tacticalRoomSchema.optional(),rooms:z.array(tacticalRoomSchema).max(10).optional(),
 invite:z.string().regex(/^[a-f0-9]{32}$/).optional(),correct:z.boolean().optional(),duplicate:z.boolean().optional(),left:z.boolean().optional(),error:z.string().max(200).optional()});
export type TacticalResponse=z.infer<typeof tacticalResponseSchema>;
export function tacticalRoomsEnabled(flag:string|undefined){return flag==="enabled";}
function validReservedCell(mode:PrivateGameMode,board:readonly number[],seat:1|2,cell:number,stride:5|6=6):boolean{
 if(mode==="ludo-four")return cell>=(seat-1)*4+1&&cell<=seat*4&&board[cell-1]!==undefined&&board[cell-1]!<57&&(board[cell-1]!==0||stride===6);
 if(mode==="snakes-race")return cell===seat&&board[cell-1]!==undefined&&board[cell-1]!<100;
 return board[cell-1]===0;
}
export function legalTacticalTarget(room:TacticalRoom,target:number,stride:5|6=6){
 if(!Number.isInteger(target)||target<0||room.status!=="active"||room.seat!==room.activeSeat||room.question)return false;
 if(room.mode==="ludo-four")return target<4&&validReservedCell(room.mode,room.board,room.seat,(room.seat-1)*4+target+1,stride);
 if(room.mode==="snakes-race")return target===0&&validReservedCell(room.mode,room.board,room.seat,room.seat,stride);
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
