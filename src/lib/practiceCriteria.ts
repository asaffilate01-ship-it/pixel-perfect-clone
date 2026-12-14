export type PracticeBank=Record<string,string[]>;
export function sportCriteria(bank:PracticeBank|undefined,sport:unknown):string[]{
 if(!bank||typeof sport!=="string"||!sport||!Object.hasOwn(bank,sport))return [];
 const rows=bank[sport];
 if(!Array.isArray(rows))return [];
 return [...new Set(rows.filter(v=>typeof v==="string"&&v.trim().length>0&&v.length<=300).map(v=>v.trim()))];
}
export function hasPracticeCriteria(bank:PracticeBank|undefined,sport:unknown):boolean{return sportCriteria(bank,sport).length>0;}
export function availablePracticeSports<T extends {id:string;enabled:boolean}>(sports:readonly T[]|undefined,bank:PracticeBank|undefined):T[]{
 return (sports??[]).filter(s=>s.enabled&&hasPracticeCriteria(bank,s.id));
}
export function practiceRosterReady(players:readonly {sportId:string|null}[],count:number,sports:readonly {id:string;enabled:boolean}[]|undefined,bank:PracticeBank|undefined):boolean{
 if(!Number.isInteger(count)||count<2||count>4||players.length<count)return false;
 const ids=new Set(availablePracticeSports(sports,bank).map(s=>s.id));
 return players.slice(0,count).every(p=>p.sportId!==null&&ids.has(p.sportId));
}
/** Local practice never invents a generic fact or substitutes another sport.
 * Keep a bounded recent window, including the one-item-pool case. */
export function createPracticePromptPicker(random:()=>number=Math.random){
 const recent=new Map<string,string[]>();
 return (bank:PracticeBank|undefined,sport:string|null):string=>{
  const pool=sportCriteria(bank,sport);
  if(!sport||!pool.length)return "";
  const previous=recent.get(sport)??[];
  const fresh=pool.filter(v=>!previous.includes(v)),choices=fresh.length?fresh:pool;
  const roll=random();
  const index=Number.isFinite(roll)?Math.max(0,Math.min(choices.length-1,Math.floor(roll*choices.length))):0;
  const selected=choices[index]!;
  const limit=Math.min(8,pool.length-1);
  if(recent.size>=128&&!recent.has(sport))recent.clear();
  recent.set(sport,limit===0?[]:[...previous,selected].slice(-limit));
  return "Name an athlete: "+selected;
 };
}
export function createPracticeResolutionGate(){
 let resolved:string|null=null;
 return (key:string,ready:boolean):boolean=>{
  if(!ready||resolved===key)return false;
  resolved=key;return true;
 };
}
