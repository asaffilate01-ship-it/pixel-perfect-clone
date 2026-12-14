/** One answer and one continuation per comparison. Ref-backed consumers can
 * claim synchronously before React renders the new button state. */
export function createComparisonGate(){
 let phase:"choose"|"next"="choose";
 return {choose(){if(phase!=="choose")return false;phase="next";return true;},
 next(){if(phase!=="next")return false;phase="choose";return true;},reset(){phase="choose";}};
}
export function readPracticeBest(raw:string|null):number{
 if(raw===null||!/^(0|[1-9][0-9]{0,5})$/.test(raw))return 0;
 const n=Number(raw);return Number.isSafeInteger(n)&&n>=0&&String(n)===raw?n:0;
}
/** Wall-clock local round, independent of render/updater invocation count. */
export function createLocalRoundClock(key:string,now:number,durationSeconds:number){
 const ends=now+durationSeconds*1000;let closed=false;
 return {key,remaining(at:number){return Math.max(0,Math.ceil((ends-at)/1000));},
 canAnswer(at:number){return !closed&&Number.isFinite(at)&&at<ends;},
 close(){if(closed)return false;closed=true;return true;}};
}
