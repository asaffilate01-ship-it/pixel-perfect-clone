import { useState } from "react";
import { Copy, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { dailyGridResultText } from "@/lib/dailyGridShare";
export function DailyGridShare({sport,gridId,status,score,saved}:{sport:string;gridId:string;status:string[];score:number;saved:boolean}){
  const result=dailyGridResultText({sport,gridId,status,score,completed:true});
  const [message,setMessage]=useState("");
  const [manual,setManual]=useState("");
  if(!result)return null;
  const payload=()=>result+"\n"+new URL("/play/"+sport+"?grid="+encodeURIComponent(gridId)+"&mode=daily",window.location.origin).href;
  const copy=async()=>{
    const value=payload();
    try{await navigator.clipboard.writeText(value);setMessage("Result copied.");setManual("");}
    catch{setManual(value);setMessage("Copy the result below to share it.");}
  };
  const share=async()=>{
    if(!navigator.share)return void copy();
    try{await navigator.share({text:payload()});setMessage("Share action completed.");}
    catch(error){if(error instanceof Error&&error.name==="AbortError")return;await copy();}
  };
  return <section className="panel mt-6 p-4 sm:p-6" aria-label="Share your Daily 9 result">
    <p className="eyebrow">Challenge a friend</p><h2 className="mt-1 text-2xl">Your Daily 9 result</h2>
    <p className="mt-2 text-sm text-muted-foreground">{saved?"Your saved game result.":"Guest result · not saved to your account."} Share the same puzzle without revealing answers or personal information. Friends solve independently; this is not a ranked live duel.</p>
    <pre className="mt-4 whitespace-pre-wrap rounded-xl border border-border bg-background/60 p-4 text-sm leading-relaxed">{result}</pre>
    <div className="mt-3 flex flex-wrap gap-2"><Button onClick={()=>void share()}><Share2 className="size-4" aria-hidden/>Share result</Button><Button variant="outline" onClick={()=>void copy()}><Copy className="size-4" aria-hidden/>Copy result</Button></div>
    {message&&<p className="mt-2 text-xs text-muted-foreground" role="status">{message}</p>}
    {manual&&<textarea aria-label="Result and puzzle link" className="mt-3 w-full rounded-xl border border-border bg-background p-3 text-sm" rows={6} value={manual} readOnly onFocus={e=>e.currentTarget.select()}/>}
  </section>;
}
