export type TacticalBoardMode="connect-four"|"tic-tac-toe";
export type TacticalToken=0|1|2;
export function tacticalLanding(board:readonly TacticalToken[],mode:TacticalBoardMode,target:number):number|null {
 if(!Number.isInteger(target)||target<0||board.length!==(mode==="connect-four"?42:9))return null;
 if(mode==="tic-tac-toe")return target<9&&board[target]===0?target:null;
 if(target>=7)return null;
 for(let row=5;row>=0;row--)if(board[row*7+target]===0)return row*7+target;
 return null;
}
export function tacticalWinningCells(board:readonly TacticalToken[],mode:TacticalBoardMode):number[]{
 const cols=mode==="connect-four"?7:3,rows=mode==="connect-four"?6:3,need=mode==="connect-four"?4:3;
 if(board.length!==cols*rows)return [];
 const wins=new Set<number>();
 for(let row=0;row<rows;row++)for(let col=0;col<cols;col++){
  const value=board[row*cols+col];if(value!==1&&value!==2)continue;
  for(const [dr,dc] of [[0,1],[1,0],[1,1],[1,-1]] as const){
   const line:number[]=[];
   for(let n=0;n<need;n++){
    const r=row+dr*n,c=col+dc*n;
    if(r<0||r>=rows||c<0||c>=cols||board[r*cols+c]!==value)break;
    line.push(r*cols+c);
   }
   if(line.length===need)line.forEach(i=>wins.add(i));
  }
 }
 return [...wins].sort((a,b)=>a-b);
}

/** A single confirmed token placement, not a reset, replay, capture or optimistic guess. */
export function newTacticalPlacement(before:readonly TacticalToken[],after:readonly TacticalToken[]):number|null {
 if(before.length!==after.length||![9,42].includes(after.length))return null;
 let found:number|null=null;
 for(let i=0;i<after.length;i++){
  if(before[i]===after[i])continue;
  if(found!==null||before[i]!==0||(after[i]!==1&&after[i]!==2))return null;
  found=i;
 }
 return found;
}
