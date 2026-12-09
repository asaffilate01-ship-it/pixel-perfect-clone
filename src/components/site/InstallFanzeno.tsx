import {useEffect,useState} from "react";
import {Download,Smartphone} from "lucide-react";
import {Button} from "@/components/ui/button";
type InstallEvent=Event&{prompt:()=>Promise<void>;userChoice:Promise<{outcome:"accepted"|"dismissed"}>};
export function InstallFanzeno(){
  const [event,setEvent]=useState<InstallEvent|null>(null);
  const [standalone,setStandalone]=useState(false);
  const [ready,setReady]=useState(false);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  useEffect(()=>{
    const media=window.matchMedia("(display-mode: standalone)");
    const update=()=>setStandalone(media.matches||(navigator as Navigator&{standalone?:boolean}).standalone===true);
    const before=(e:Event)=>{const candidate=e as InstallEvent;if(typeof candidate.prompt!=="function")return;e.preventDefault();setEvent(candidate);};
    const installed=()=>{setStandalone(true);setEvent(null);setMessage("Installation reported by your browser.");};
    update();setReady(true);
    window.addEventListener("beforeinstallprompt",before);
    window.addEventListener("appinstalled",installed);
    media.addEventListener("change",update);
    return()=>{window.removeEventListener("beforeinstallprompt",before);window.removeEventListener("appinstalled",installed);media.removeEventListener("change",update);};
  },[]);
  if(!ready||standalone)return null;
  const requestInstall=async()=>{
    if(!event||busy)return;
    setBusy(true);
    try{await event.prompt();const choice=await event.userChoice;setMessage(choice.outcome==="accepted"?"Installation requested. Your browser will finish the setup.":"Installation cancelled.");}
    catch{setMessage("The install prompt is unavailable. Use your browser menu instead.");}
    finally{setEvent(null);setBusy(false);}
  };
  return <section className="panel mt-6 flex flex-wrap items-start gap-3 p-4 sm:p-5" aria-label="Install Fanzeno">
    <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary/10"><Smartphone className="size-5 text-primary" aria-hidden/></span>
    <div className="min-w-0 flex-1"><h2 className="text-xl">Take the arena with you</h2><p className="mt-1 text-xs text-muted-foreground">Install the web app on a supported device. Ranked play requires internet; downloaded practice remains separate.</p>
      {event?<Button className="mt-3" disabled={busy} onClick={()=>void requestInstall()}><Download aria-hidden className="size-4"/>{busy?"Opening install…":"Install Fanzeno"}</Button>:<details className="mt-2"><summary className="cursor-pointer py-2 text-sm font-semibold text-primary">Installation instructions</summary><p className="text-xs text-muted-foreground">On supported Android or desktop browsers, open the browser menu and look for Install app or Add to home screen. On iPhone/iPad, open the site in Safari, tap Share, then Add to Home Screen if offered. This is the web app, not an App Store or Google Play release.</p></details>}
      {message&&<p role="status" className="mt-2 text-xs text-muted-foreground">{message}</p>}
    </div>
  </section>;
}
