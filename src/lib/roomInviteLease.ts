/** An in-memory invitation belongs to the exact server room/revision that issued it.
 * Never transfer it between rooms or retain it after a newer revision. This is a
 * conservative UI guard; only the server authorizes an actual join. */
export type RoomIdentity={id:string;revision:number};
export type RoomInviteLease={roomId:string;revision:number;token:string};
const tokenPattern=/^[a-f0-9]{32}$/;
export function issueRoomInvite(room:RoomIdentity,token:string):RoomInviteLease|null{
 if(!room.id||!Number.isSafeInteger(room.revision)||room.revision<0||token.length!==32||!tokenPattern.test(token))return null;
 return {roomId:room.id,revision:room.revision,token};
}
export function retainRoomInvite(lease:RoomInviteLease|null,room:RoomIdentity|null,allowed:boolean):RoomInviteLease|null{
 return lease&&room&&allowed&&lease.roomId===room.id&&lease.revision===room.revision?lease:null;
}
export function visibleRoomInvite(lease:RoomInviteLease|null,room:RoomIdentity|null,allowed:boolean,expiry:string|null,serverNow:number):string{
 const end=expiry===null?NaN:Date.parse(expiry);
 if(!Number.isFinite(end)||!Number.isFinite(serverNow)||end<=serverNow)return "";
 return retainRoomInvite(lease,room,allowed)?.token??"";
}
