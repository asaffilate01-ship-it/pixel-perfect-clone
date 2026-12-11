/** Pure policy helpers, independently testable without browser, network or database. */
export type ChallengePolicyState={
 direction:"incoming"|"outgoing";
 status:"pending"|"accepted";
 expiresAt:string;
};
export function friendChallengesEnabled(social:string|undefined,group:string|undefined,challenge:string|undefined){
 return social==="enabled"&&group==="enabled"&&challenge==="enabled";
}
export function availableChallengeActions(c:ChallengePolicyState,now:number):("accept"|"decline"|"withdraw"|"open")[]{
 const expiry=Date.parse(c.expiresAt);
 if(!Number.isFinite(now)||!Number.isFinite(expiry)||expiry<=now)return [];
 return c.status==="accepted"?["open"]:c.direction==="incoming"?["accept","decline"]:["withdraw"];
}
/** Group rooms are generated with random version-four UUIDs. Their IDs are
 * references, not bearer invitation secrets or authorization credentials. */
const roomPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export function groupRoomHash(roomId:string):string|null{
 return roomId.length===36&&roomPattern.test(roomId)?"#group-room="+roomId.toLowerCase():null;
}
export function groupRoomFromHash(hash:string):string|null{
 const prefix="#group-room=";
 if(!hash.startsWith(prefix))return null;
 const id=hash.slice(prefix.length);
 return groupRoomHash(id)!==null?id.toLowerCase():null;
}
