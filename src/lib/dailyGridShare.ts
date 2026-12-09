/** Spoiler-free Daily 9 sharing. Never include player names, guesses, account IDs or answer keys. */
export function dailyGridResultText(input:{sport:string;gridId:string;status:readonly string[];score:number;completed:boolean}):string|null{
 if(!input.completed||!["football","cricket","nba"].includes(input.sport)||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(input.gridId)||input.status.length!==9||
    input.status.some(x=>x!=="correct"&&x!=="wrong"&&x!=="empty")||!Number.isInteger(input.score)||input.score!==input.status.filter(x=>x==="correct").length)return null;
 const name=input.sport==="nba"?"NBA":input.sport[0]!.toUpperCase()+input.sport.slice(1);
 const symbols=input.status.map(x=>x==="correct"?"🟩":x==="wrong"?"🟥":"⬜");
 return ["FANZENO Daily 9 · "+name+" · "+input.score+"/9",...Array.from({length:3},(_,i)=>symbols.slice(i*3,i*3+3).join(""))].join("\n");
}
