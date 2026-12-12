import {useRef,useState} from "react";
import {useQuery,useQueryClient} from "@tanstack/react-query";
import {Button} from "@/components/ui/button";
import {connectPlayerAction,connectPlayerAvailability} from "@/lib/connectPlayer.functions";
import {connectEventLabels,type ConnectPlayerAction} from "@/lib/connectPlayer";
import {Link2,ShieldCheck,RefreshCw} from "lucide-react";

/** Only own pre-provisioned connections. No discovery of other tenants or accounts. */
export function ConnectResultPanel({userId,fixtureId}:{userId:string;fixtureId?:string}){
 const [open,setOpen]=useState(false);
 const availability=useQuery({queryKey:["connect-result-availability"],queryFn:()=>connectPlayerAvailability(),staleTime:60000});
 if(availability.isPending)return null;
 if(availability.isError)return <div className="text-xs text-muted-foreground" role="status">Partner sharing availability could not be confirmed. <button type="button" className="min-h-11 text-primary underline" onClick={()=>void availability.refetch()}>Retry</button></div>;
 if(!availability.data?.enabled)return fixtureId?null:<p className="mt-5 text-sm text-muted-foreground">Partner result sharing is not activated.</p>;
 return <section className="rounded-xl border border-border p-3 sm:p-4 space-y-3" aria-label={fixtureId?"Share your own confirmed result":"Partner connections"}>
  <div className="flex flex-wrap items-center justify-between gap-2"><h4 className="flex gap-2 items-center font-semibold"><Link2 className="size-4 text-primary" aria-hidden/>{fixtureId?"Share your result":"Partner connections"}</h4><Button variant="outline" aria-expanded={open} onClick={()=>setOpen(v=>!v)}>{open?"Close":fixtureId?"Review sharing":"Manage connections"}</Button></div>
  {open&&<ConnectionSession key={userId+":"+(fixtureId??"account")} userId={userId} {...(fixtureId?{fixtureId}:{})}/>}
 </section>;
}
function ConnectionSession({userId,fixtureId}:{userId:string;fixtureId?:string}){
 const client=useQueryClient(),gate=useRef(false);
 const [busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const [confirm,setConfirm]=useState<{action:ConnectPlayerAction;label:string}|null>(null);
 const key=["connect-player",userId,fixtureId??"account"];
 const q=useQuery({queryKey:key,gcTime:0,staleTime:0,retry:1,queryFn:async()=>{
  const r=await connectPlayerAction({data:{action:"list",...(fixtureId?{fixtureId}:{})}});
  if(r.error||!r.connections)throw Error("Connections unavailable");return r.connections;
 }});
 const run=async(action:ConnectPlayerAction)=>{
  if(gate.current)return;
  gate.current=true;setBusy(true);setError("");setNotice("");
  try{
   await client.cancelQueries({queryKey:["connect-player",userId]});
   const r=await connectPlayerAction({data:action});
   if(r.error){setError(r.error);return;}
   if(action.action==="share"&&r.eventState)setNotice(r.duplicate?"Existing approval recovered: "+connectEventLabels[r.eventState]: "Result approved and queued. Delivery has not been confirmed.");
   else if(action.action==="revoke"&&r.revoked)setNotice("Connection revoked. Pending deliveries have been cancelled.");
   else{setError("No confirmed change. Refresh before retrying.");return;}
   setConfirm(null);
   await client.invalidateQueries({queryKey:["connect-player",userId]});
  }catch{setError("Connection interrupted. Refresh before retrying.");}
  finally{gate.current=false;setBusy(false);}
 };
 return <div className="space-y-3">
  <p className="flex gap-2 text-xs text-muted-foreground"><ShieldCheck className="size-4 shrink-0 text-primary" aria-hidden/>{fixtureId?"Only your own win/loss, partner-specific references and result time are shared. No opponent details, email, club roster, answer history or payment information. Each result needs your approval.":"Manage previously provisioned partner connections. Revocation stops future queue processing but cannot recall information already transmitted."}</p>
  <Button variant="outline" disabled={busy||q.isFetching} onClick={()=>{setConfirm(null);void q.refetch();}}><RefreshCw className="size-4" aria-hidden/>Refresh</Button>
  {error&&<p role="alert" className="rounded-lg border border-destructive/40 p-2 text-sm">{error}</p>}
  {notice&&<p role="status" className="text-sm">{notice}</p>}
  {q.isPending?<p role="status" className="text-sm">Checking connections…</p>:q.isError?<p role="alert" className="text-sm">Connections unavailable. Refresh to retry.</p>:q.data.length===0?<p className="text-sm text-muted-foreground">No partner connections provisioned for this account.</p>:q.data.map(c=><article key={c.id} className="rounded-lg border border-border p-3 space-y-2">
   <div className="flex flex-wrap items-center justify-between gap-2"><strong className="break-words text-sm">{c.label}</strong><span className="text-xs text-muted-foreground">{c.revoked?"Revoked":c.available?"Available":"Unavailable"}</span></div>
   {c.eventState&&<p className="text-xs text-muted-foreground">{connectEventLabels[c.eventState]}</p>}
   <div className="flex flex-wrap gap-2">
    {fixtureId&&c.available&&!c.eventState&&<Button disabled={busy||q.isFetching} onClick={()=>setConfirm({action:{action:"share",sessionId:c.id,fixtureId},label:c.label})}>Review approval</Button>}
    {!c.revoked&&<Button variant="outline" disabled={busy||q.isFetching} onClick={()=>setConfirm({action:{action:"revoke",sessionId:c.id},label:c.label})}>Revoke connection</Button>}
   </div>
  </article>)}
  {confirm&&<div className="rounded-lg border border-primary/40 p-3 space-y-2"><p className="text-sm break-words">{confirm.action.action==="share"?"Approve queuing this one result for "+confirm.label+"? No delivery is guaranteed.":"Revoke "+confirm.label+" and cancel queued deliveries? Already transmitted information cannot be recalled."}</p><div className="flex flex-wrap gap-2"><Button disabled={busy||q.isFetching||q.isError} onClick={()=>void run(confirm.action)}>{confirm.action.action==="share"?"Approve and queue":"Confirm revocation"}</Button><Button variant="outline" disabled={busy} onClick={()=>setConfirm(null)}>Cancel</Button></div></div>}
 </div>;
}
