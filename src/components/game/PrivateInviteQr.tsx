import {useState,useMemo} from "react";
import {QrCode,ShieldCheck} from "lucide-react";
import {Button} from "@/components/ui/button";
import {inviteQrMatrix,INVITE_QR_SIZE} from "@/lib/inviteQr";
import {tacticalInviteLink} from "@/lib/tacticalRooms";
import {groupInviteLink} from "@/lib/groupRace";

export function PrivateInviteQr({token,kind="tactical"}:{token:string;kind?:"tactical"|"group"}){
 const [visible,setVisible]=useState(false);
 const matrix=useMemo(()=>visible&&typeof window!=="undefined"?inviteQrMatrix((kind==="group"?groupInviteLink:tacticalInviteLink)(window.location.origin,token)??""):null,[visible,token,kind]);
 return <div className="rounded-xl border border-border bg-background/60 p-3">
  <Button type="button" variant="outline" aria-expanded={visible} onClick={()=>setVisible(v=>!v)}><QrCode className="size-4" aria-hidden/>{visible?"Hide private QR":"Show private QR"}</Button>
  {visible&&(matrix?<div className="mt-3 grid justify-items-center gap-3 rounded-xl border border-primary/30 p-3"><svg role="img" aria-label="Private invitation QR code. Scan using your opponent's camera." viewBox={`0 0 ${INVITE_QR_SIZE+8} ${INVITE_QR_SIZE+8}`} className="aspect-square w-full max-w-[245px] bg-white" shapeRendering="crispEdges"><rect width={INVITE_QR_SIZE+8} height={INVITE_QR_SIZE+8} fill="#fff"/><path fill="#000" d={matrix.flatMap((row,y)=>row.flatMap((dark,x)=>dark?[`M${x+4} ${y+4}h1v1h-1z`]:[])).join("")}/></svg><p className="flex max-w-sm items-start gap-2 text-xs text-muted-foreground"><ShieldCheck className="size-4 shrink-0 text-primary" aria-hidden/>Created on this device. Show only to your intended opponent. Sign in and request entry; the host still approves. If sign-in is required, reopen the original link or scan again.</p></div>:<p role="status" className="mt-2 text-sm text-muted-foreground">This invitation link is too long or unsupported for the local QR encoder. Use Share private link or Copy code instead.</p>)}
 </div>;
}
