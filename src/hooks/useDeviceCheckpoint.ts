import {useEffect,useRef,useState} from "react";
import {updateLocalSave} from "@/lib/localTacticalSeries";
export type DeviceCheckpointCodec<S,T>={encode:(snapshot:S,now:number)=>string;decode:(raw:string|null,now:number)=>{session:T;savedAt:number}|null};
/** Reusable opt-in, local practice checkpoint. Consumer must be keyed by
 * account/game scope and keep its codec identity stable. No network writes. */
export function useDeviceCheckpoint<S,T>(key:string,snapshot:S|null,codec:DeviceCheckpointCodec<S,T>,enabled=true){
 const [ready,setReady]=useState(false),[available,setAvailable]=useState(true),[save,setSave]=useState(false);
 const [offer,setOffer]=useState<{session:T;savedAt:number}|null>(null),[notice,setNotice]=useState("");
 const [savedAt,setSavedAt]=useState<number|null>(null),[hasPrevious,setHasPrevious]=useState(false);
 const expected=useRef<string|null>(null);
 useEffect(()=>{
  if(!enabled){setReady(false);setSave(false);setOffer(null);return;}
  setReady(false);setAvailable(true);setNotice("");setSave(false);
  // Do not retain a stale offer or timestamp if a re-enabled scope cannot be read.
  expected.current=null;setOffer(null);setSavedAt(null);setHasPrevious(false);
  try{
   const raw=window.localStorage.getItem(key);expected.current=raw;setHasPrevious(raw!==null);
   const item=codec.decode(raw,Date.now());setOffer(item);setSavedAt(item?.savedAt??null);
   if(raw&&!item)setNotice("The previous device checkpoint is invalid or expired. Clear or replace it.");
  }catch{setAvailable(false);setNotice("Device storage unavailable. You can still play without saving; existing checkpoints could not be checked.");}
  setReady(true);
  const onStorage=(event:StorageEvent)=>{
   if((event.key===key||event.key===null)&&event.newValue!==expected.current){
    setAvailable(false);setSave(false);setOffer(null);setNotice("Another tab changed the checkpoint. Saving is paused. Reopen this game to review the latest save.");
   }
  };
  window.addEventListener("storage",onStorage);
  return()=>window.removeEventListener("storage",onStorage);
 },[key,codec,enabled]);
 useEffect(()=>{
  if(!enabled||!snapshot||!ready||!available||!save)return;
  const now=Date.now();let status:ReturnType<typeof updateLocalSave>="unavailable",raw:string|null=null;
  try{raw=codec.encode(snapshot,now);status=updateLocalSave(window.localStorage,key,expected.current,raw);}catch{/* preserve game */}
  if(status==="saved"){expected.current=raw;setHasPrevious(true);setSavedAt(now);setNotice("");}
  else{setAvailable(false);setSave(false);setNotice(status==="conflict"?"A different tab changed the save; it was not overwritten.":"Could not save the checkpoint. Your current puzzle is preserved here.");}
 },[snapshot,ready,available,save,key,codec,enabled]);
 const resume=():T|null=>{
  if(!enabled||!ready||!available||!offer)return null;
  try{
   const raw=window.localStorage.getItem(key);
   if(raw!==expected.current){setOffer(null);setAvailable(false);setNotice("The saved puzzle changed. Reopen this game to review it.");return null;}
   const item=codec.decode(raw,Date.now());
   if(!item){setOffer(null);setNotice("This checkpoint is expired or invalid.");return null;}
   setOffer(null);setSave(true);return item.session;
  }catch{setAvailable(false);setNotice("The saved puzzle could not be read.");return null;}
 };
 const discard=()=>{
  if(!enabled||!available)return false;
  let status:ReturnType<typeof updateLocalSave>="unavailable";
  try{status=updateLocalSave(window.localStorage,key,expected.current,null);}catch{/* preserve game */}
  if(status==="saved"){expected.current=null;setHasPrevious(false);setOffer(null);setSavedAt(null);setNotice("Device checkpoint removed.");return true;}
  setAvailable(false);setSave(false);setNotice(status==="conflict"?"The saved puzzle changed in another tab. It was not deleted.":"Could not remove the save. Clear browser storage to remove it.");return false;
 };
 return {ready,available,save,setSave,offer,notice,savedAt,hasPrevious,resume,discard};
}
