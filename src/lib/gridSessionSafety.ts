/** Shared local game session guards; never an authorization or scoring endpoint. */
export function gridIdOrUndefined(value:unknown):string|undefined{
 return typeof value==="string"&&value.length===36&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)?value.toLowerCase():undefined;
}
export function gridDifficulty(value:unknown):number|undefined{
 if(typeof value==="string"&&/^[1-4]$/.test(value)&&value.length===1)return Number(value);
 return typeof value==="number"&&Number.isInteger(value)&&value>=1&&value<=4?value:undefined;
}
export function validGridCriteria(rows:unknown,cols:unknown):boolean{
 return [rows,cols].every(axis=>Array.isArray(axis)&&axis.length===3&&axis.every(v=>typeof v==="string"&&v.trim().length>0&&v.length<=300&&v.trim()!=="—"));
}
export const BATTLE_STALEMATE_TURNS=12;
/** A claimed square resets the unclaimed-turn counter; a miss or pass does not. */
export function nextUnclaimedTurns(current:number,claimed:boolean):number{
 return claimed?0:Math.min(BATTLE_STALEMATE_TURNS,Math.max(0,Math.trunc(current))+1);
}
export function gameSessionKey(scope:{sport:string;mode:string;grid?:string|null;account?:string|null;competition?:string|null;difficulty?:number}):string{
 return JSON.stringify([scope.sport,scope.mode,scope.grid??null,scope.account??null,scope.competition??null,scope.difficulty??null]);
}
/** Each operation is single-flight. Invalidation retires every old token even
 * when an older network request eventually completes after reset/unmount. */
export function createGameOperationGate(){
 let active:object|null=null;
 return {
  begin(){if(active)return null;const token={};active=token;return token;},
  current(token:object){return active===token;},
  finish(token:object){if(active!==token)return false;active=null;return true;},
  invalidate(){active=null;},
  pending(){return active!==null;}
 };
}

/** Invalid room parameters must never quietly open local practice or reach a
 * realtime filter. UUIDs are identifiers, not invitation credentials. */
export function parseGameRoomSearch(raw:Record<string,unknown>):{room?:string;invalidRoom?:true}{
 if(raw["invalidRoom"]===true)return {invalidRoom:true};
 if(raw["room"]===undefined)return {};
 const room=gridIdOrUndefined(raw["room"]);
 return room?{room}:{invalidRoom:true};
}
