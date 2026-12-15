/** Friendly Sports 501: every answer resolves exactly one dart in a three-dart visit. */
export type DartVisit={remaining:number;visitStart:number;visitQuestion:number;visitScore:number};
export type DartChoice={kind:"score";value:25|40|50|60}|{kind:"setup"}|{kind:"checkout"};
export function legalDoubleCheckout(remaining:number):boolean{return remaining===50||Number.isInteger(remaining)&&remaining>=2&&remaining<=40&&remaining%2===0;}
export function dartChoiceValue(state:DartVisit,choice:DartChoice):number|null{
 if(!Number.isInteger(state.remaining)||state.remaining<2||state.remaining>501)return null;
 if(choice.kind==="checkout")return legalDoubleCheckout(state.remaining)?state.remaining:null;
 if(choice.kind==="setup")return 1;
 return [25,40,50,60].includes(choice.value)?choice.value:null;
}
/** A single-point setup dart is legal whenever remaining > 2. This removes
 * dead ends such as odd scores 25–39, 41–49 and 51–63. A deliberate bust
 * still ends the visit, preserving classic double-out arithmetic. */
export function canSetupDart(remaining:number):boolean{return Number.isInteger(remaining)&&remaining>2&&remaining<=501;}
export function resolveDartVisit(state:DartVisit,choice:DartChoice,correct:boolean):{state:DartVisit;kind:"miss"|"score"|"bust"|"checkout";value:number;visitEnded:boolean}|null{
 const {remaining,visitStart,visitQuestion,visitScore}=state;
 if(![remaining,visitStart,visitQuestion,visitScore].every(Number.isInteger)||visitStart<remaining||visitStart>501||visitQuestion<0||visitQuestion>2||visitScore!==visitStart-remaining)return null;
 if(choice.kind==="setup"&&!canSetupDart(remaining))return null;
 const value=dartChoiceValue(state,choice);
 if(value===null)return null;
 const points=correct?value:0,projected=remaining-points;
 if(correct&&choice.kind==="checkout")return {state:{...state,remaining:0,visitScore:visitScore+points},kind:"checkout",value:points,visitEnded:true};
 if(correct&&(projected<2))return {state:{remaining:visitStart,visitStart,visitQuestion:0,visitScore:0},kind:"bust",value:0,visitEnded:true};
 const end=visitQuestion===2,nextScore=visitScore+points;
 return {state:{remaining:projected,visitStart:end?projected:visitStart,visitQuestion:end?0:visitQuestion+1,visitScore:end?0:nextScore},kind:correct?"score":"miss",value:points,visitEnded:end};
}
/** Local only, one resolution per selection. Every reset invalidates old results. */
export function createBoardActionGate(){
 let selection:{key:string;target:number}|null=null;let resolution:string|null=null;
 return {select(key:string,target:number){if(selection||resolution===key)return false;selection={key,target};return true;},
 resolve(key:string,target:number){if(selection?.key!==key||selection.target!==target||resolution===key)return false;resolution=key;selection=null;return true;},
 cancel(key:string){if(selection?.key!==key)return false;resolution=key;selection=null;return true;},
 reset(){selection=null;resolution=null;}};
}
export type ConnectionGroup={label:string;items:readonly string[]};
export function resolveConnection(groups:readonly ConnectionGroup[],selected:readonly string[],solved:readonly string[]):{kind:"correct";label:string}|{kind:"one-away"|"wrong"}|null{
 if(selected.length!==4||new Set(selected).size!==4)return null;
 const unsolved=groups.filter(g=>!solved.includes(g.label));
 const allowed=new Set(unsolved.flatMap(g=>[...g.items]));
 if(selected.some(item=>!allowed.has(item)))return null;
 const match=unsolved.find(g=>g.items.length===4&&g.items.every(item=>selected.includes(item)));
 if(match)return {kind:"correct",label:match.label};
 return {kind:unsolved.some(g=>g.items.filter(i=>selected.includes(i)).length===3)?"one-away":"wrong"};
}

/** Shortest remaining legal path when every future answer is correct.
 * A normal scoring dart cannot finish: only checkout may reach zero.
 * This is guidance only, never scoring or automatic play. */
export function recommendDart(remaining:number):DartChoice|null{
 if(!Number.isInteger(remaining)||remaining<2||remaining>501)return null;
 const paths=new Map<number,{steps:number;choice:DartChoice}>();
 for(let n=2;n<=remaining;n++){
  if(legalDoubleCheckout(n)){paths.set(n,{steps:1,choice:{kind:"checkout"}});continue;}
  let best:{steps:number;choice:DartChoice}|undefined;
  for(const value of [60,50,40,25,1] as const){
   const route=paths.get(n-value);
   if(!route)continue;
   const candidate={steps:route.steps+1,choice:value===1?{kind:"setup"} as const:{kind:"score",value} as const};
   if(!best||candidate.steps<best.steps)best=candidate;
  }
  if(best)paths.set(n,best);
 }
 return paths.get(remaining)?.choice??null;
}
