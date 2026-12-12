/** A draft round-robin schedule. It does not create rooms or settle results. */
export type LeagueMember={id:string;nickname:string};
export type LeagueFixture={home:string;away:string};
export type LeagueRound={round:number;fixtures:LeagueFixture[];bye:string|null};
export function clubEnabled(social:string|undefined,clubs:string|undefined):boolean{
 return social==="enabled"&&clubs==="enabled";
}
export function draftRoundRobin(memberIds:readonly string[]):LeagueRound[]{
 if(memberIds.length<2||memberIds.length>16||new Set(memberIds).size!==memberIds.length||memberIds.some(id=>!id.trim()))return [];
 const seats:(string|null)[]=[...memberIds];
 if(seats.length%2)seats.push(null);
 const rounds:LeagueRound[]=[];
 for(let round=0;round<seats.length-1;round++){
  const fixtures:LeagueFixture[]=[];
  let bye:string|null=null;
  for(let i=0;i<seats.length/2;i++){
   const a=seats[i]!,b=seats[seats.length-1-i]!;
   if(a===null||b===null){bye=a??b;continue;}
   const swap=(round+i)%2===1;
   fixtures.push({home:swap?b:a,away:swap?a:b});
  }
  rounds.push({round:round+1,fixtures,bye});
  const last=seats.pop()!;
  seats.splice(1,0,last);
 }
 return rounds;
}
