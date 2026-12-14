/** Pure crossword layout and keyboard helpers. Local puzzle results only. */
export type CrosswordEntry={answer:string;clue:string;row:number;col:number;vertical?:boolean};
export type CrosswordLayout={size:number;entries:CrosswordEntry[];cells:Map<string,{letter:string;entries:number[]}>;clueNumbers:number[]};
export const crosswordCellKey=(row:number,col:number)=>row+":"+col;
export function crosswordEntryCells(entry:CrosswordEntry):string[]{
 return Array.from(entry.answer,(_,i)=>crosswordCellKey(entry.row+(entry.vertical?i:0),entry.col+(entry.vertical?0:i)));
}
/** Require a bounded, connected crossword with no contradictory crossings,
 * overlapping same-direction entries or unnumbered contiguous words. */
export function buildCrosswordLayout(raw:unknown,size:unknown):CrosswordLayout|null{
 if(typeof size!=="number"||!Number.isInteger(size)||size<7||size>15||!Array.isArray(raw)||raw.length<2||raw.length>60)return null;
 const entries:CrosswordEntry[]=[];
 const cells=new Map<string,{letter:string;entries:number[]}>();
 const actualRuns=new Set<string>();
 for(const value of raw){
  if(!value||typeof value!=="object"||Array.isArray(value))return null;
  const v=value as Record<string,unknown>;
  const answer=typeof v["answer"]==="string"?v["answer"].trim().toUpperCase():"";
  const clue=typeof v["clue"]==="string"?v["clue"].trim():"";
  const row=v["row"],col=v["col"],vertical=v["vertical"];
  if(answer.length<2||answer.length>size||!/^[A-Z]+$/.test(answer)||!clue||clue.length>300||
   typeof row!=="number"||typeof col!=="number"||!Number.isInteger(row)||!Number.isInteger(col)||row<0||col<0||
   (vertical!==undefined&&typeof vertical!=="boolean"))return null;
  if(row+(vertical?answer.length:1)>size||col+(vertical?1:answer.length)>size)return null;
  const entry:CrosswordEntry={answer,clue,row,col,vertical:vertical===true};
  const keys=crosswordEntryCells(entry),index=entries.length;
  const run=(entry.vertical?"d:":"a:")+keys.join(",");
  if(actualRuns.has(run))return null;
  actualRuns.add(run);
  for(const [offset,key] of keys.entries()){
   const letter=answer[offset]!,old=cells.get(key);
   if(old&&(old.letter!==letter||old.entries.some(i=>Boolean(entries[i]?.vertical)===Boolean(entry.vertical))))return null;
   cells.set(key,{letter,entries:[...(old?.entries??[]),index]});
  }
  entries.push(entry);
 }
 // Every multi-letter run must have its own explicit clue (no touching words).
 const observed=new Set<string>();
 for(const vertical of [false,true]){
  for(let row=0;row<size;row++)for(let col=0;col<size;col++){
   if(!cells.has(crosswordCellKey(row,col))||cells.has(crosswordCellKey(row-(vertical?1:0),col-(vertical?0:1))))continue;
   const keys:string[]=[];
   let r=row,c=col;
   while(cells.has(crosswordCellKey(r,c))){keys.push(crosswordCellKey(r,c));r+=vertical?1:0;c+=vertical?0:1;}
   if(keys.length>1)observed.add((vertical?"d:":"a:")+keys.join(","));
  }
 }
 if(observed.size!==actualRuns.size||[...observed].some(run=>!actualRuns.has(run)))return null;
 const visited=new Set<number>([0]);const queue=[0];
 for(let k=0;k<queue.length;k++){
  const entry=entries[queue[k]!];
  if(!entry)return null;
  for(const key of crosswordEntryCells(entry))for(const i of cells.get(key)?.entries??[]){
   if(!visited.has(i)){visited.add(i);queue.push(i);}
  }
 }
 if(visited.size!==entries.length)return null;
 const starts=[...new Set(entries.map(e=>crosswordCellKey(e.row,e.col)))].sort((a,b)=>{
  const [ar=0,ac=0]=a.split(":").map(Number),[br=0,bc=0]=b.split(":").map(Number);
  return ar-br||ac-bc;
 });
 const numbers=new Map(starts.map((key,i)=>[key,i+1]));
 return {size,entries,cells,clueNumbers:entries.map(e=>numbers.get(crosswordCellKey(e.row,e.col))??0)};
}
export function chooseCrosswordEntry(layout:CrosswordLayout,key:string,selected:number|null):number|null{
 const list=layout.cells.get(key)?.entries??[];
 return selected!==null&&list.includes(selected)?selected:list[0]??null;
}
export function nextCrosswordCell(layout:CrosswordLayout,key:string,entryIndex:number|null,offset:-1|1):string|null{
 const i=chooseCrosswordEntry(layout,key,entryIndex);
 const entry=i===null?undefined:layout.entries[i];
 if(!entry)return null;
 const keys=crosswordEntryCells(entry),pos=keys.indexOf(key);
 return pos<0?null:keys[pos+offset]??null;
}
export function arrowCrosswordCell(layout:CrosswordLayout,key:string,direction:"ArrowUp"|"ArrowDown"|"ArrowLeft"|"ArrowRight"):{key:string;entry:number|null}|null{
 const [row=0,col=0]=key.split(":").map(Number);
 const vertical=direction==="ArrowUp"||direction==="ArrowDown";
 const next=crosswordCellKey(row+(direction==="ArrowUp"?-1:direction==="ArrowDown"?1:0),col+(direction==="ArrowLeft"?-1:direction==="ArrowRight"?1:0));
 const cell=layout.cells.get(next);if(!cell)return null;
 return {key:next,entry:cell.entries.find(i=>Boolean(layout.entries[i]?.vertical)===vertical)??cell.entries[0]??null};
}
export function crosswordHint(layout:CrosswordLayout,index:number,letters:Readonly<Record<string,string>>,hinted:ReadonlySet<number>):{key:string;letter:string}|null{
 if(hinted.has(index))return null;
 const entry=layout.entries[index];if(!entry)return null;
 const keys=crosswordEntryCells(entry);
 // Prefer a blank; if a word is filled incorrectly, fix one wrong letter.
 const key=keys.find(k=>!letters[k])??keys.find(k=>letters[k]!==layout.cells.get(k)?.letter);
 const letter=key?layout.cells.get(key)?.letter:undefined;
 return key&&letter?{key,letter}:null;
}
export function crosswordScore(layout:CrosswordLayout,letters:Readonly<Record<string,string>>,hints:number){
 const correct=[...layout.cells].filter(([key,cell])=>letters[key]===cell.letter).length;
 const filled=[...layout.cells.keys()].filter(key=>Boolean(letters[key])).length;
 return {correct,filled,complete:correct===layout.cells.size,score:Math.max(0,correct*100-Math.max(0,hints)*150)};
}
