/** Fixed QR Model 2, version 6-L, byte mode, mask 0. 134-byte maximum.
 * Entirely local; no network, dependency, persistence or logging. */
export const INVITE_QR_SIZE = 41;
const DATA_WORDS = 136;
const BLOCK_WORDS = 68;
const ECC_WORDS = 18;
function mul(a:number,b:number):number {
 let result=0;
 for(let i=0;i<8;i++){if(b&1)result^=a;b>>>=1;a<<=1;if(a&256)a^=0x11d;}
 return result;
}
function parity(data:number[]):number[]{
 let poly=[1], root=1;
 for(let i=0;i<ECC_WORDS;i++){
  const next=Array(poly.length+1).fill(0) as number[];
  for(let j=0;j<poly.length;j++){next[j]=next[j]!^poly[j]!;next[j+1]=next[j+1]!^mul(poly[j]!,root);}
  poly=next;root=mul(root,2);
 }
 const work=[...data,...Array(ECC_WORDS).fill(0)] as number[];
 for(let i=0;i<data.length;i++){const factor=work[i]!;for(let j=0;j<poly.length;j++)work[i+j]=work[i+j]!^mul(poly[j]!,factor);}
 return work.slice(data.length);
}
export function inviteQrMatrix(text:string):boolean[][]|null {
 if(typeof text!=="string"||!text.length||!(/^[\x20-\x7e]+$/).test(text)||text.length>134)return null;
 const bits:number[]=[];
 const add=(n:number,len:number)=>{for(let i=len-1;i>=0;i--)bits.push((n>>>i)&1);};
 add(4,4);add(text.length,8);for(const char of text)add(char.charCodeAt(0),8);
 add(0,Math.min(4,DATA_WORDS*8-bits.length));while(bits.length%8)bits.push(0);
 const data:number[]=[];for(let i=0;i<bits.length;i+=8)data.push(bits.slice(i,i+8).reduce((n,b)=>(n<<1)|b,0));
 for(let i=0;data.length<DATA_WORDS;i++)data.push(i%2===0?0xec:0x11);
 const blocks=[data.slice(0,BLOCK_WORDS),data.slice(BLOCK_WORDS)],ecc=blocks.map(parity),words:number[]=[];
 for(let i=0;i<BLOCK_WORDS;i++)for(const block of blocks)words.push(block[i]!);
 for(let i=0;i<ECC_WORDS;i++)for(const block of ecc)words.push(block[i]!);
 const size=INVITE_QR_SIZE,matrix=Array.from({length:size},()=>Array<boolean>(size).fill(false)),reserved=Array.from({length:size},()=>Array<boolean>(size).fill(false));
 const put=(x:number,y:number,dark:boolean)=>{if(x>=0&&y>=0&&x<size&&y<size){matrix[y]![x]=dark;reserved[y]![x]=true;}};
 for(let i=0;i<size;i++){put(i,6,i%2===0);put(6,i,i%2===0);}
 for(const [cx,cy] of [[3,3],[size-4,3],[3,size-4]] as const){for(let dy=-4;dy<=4;dy++)for(let dx=-4;dx<=4;dx++){const d=Math.max(Math.abs(dx),Math.abs(dy));put(cx+dx,cy+dy,d!==2&&d!==4);}}
 for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++)put(34+dx,34+dy,Math.max(Math.abs(dx),Math.abs(dy))!==1);
 // BCH format bits for error correction L and mask 0, XORed with format mask.
 const format=0x77c4, bit=(i:number)=>((format>>>i)&1)!==0;
 for(let i=0;i<=5;i++)put(8,i,bit(i));put(8,7,bit(6));put(8,8,bit(7));put(7,8,bit(8));
 for(let i=9;i<15;i++)put(14-i,8,bit(i));for(let i=0;i<8;i++)put(size-1-i,8,bit(i));
 for(let i=8;i<15;i++)put(8,size-15+i,bit(i));put(8,size-8,true);
 let cursor=0;
 for(let right=size-1;right>=1;right-=2){if(right===6)right=5;const up=((right+1)&2)===0;
  for(let v=0;v<size;v++){const y=up?size-1-v:v;for(let j=0;j<2;j++){const x=right-j;if(reserved[y]![x])continue;
   const b=cursor<words.length*8?((words[cursor>>>3]!>>>(7-(cursor&7)))&1)!==0:false;cursor++;matrix[y]![x]=b!==((x+y)%2===0);
  }}
 }
 return cursor===words.length*8+7?matrix:null;
}
