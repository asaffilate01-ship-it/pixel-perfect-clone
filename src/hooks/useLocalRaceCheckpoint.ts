import {useEffect,useRef,useState} from "react";
import {localRaceSaveKey,decodeRaceSave,encodeRaceSave,type LocalRaceMode,type LocalRaceState} from "@/lib/localRaceSession";
import {updateLocalSave,LOCAL_SAVE_TTL_MS} from "@/lib/localTacticalSeries";

type Offer=NonNullable<ReturnType<typeof decodeRaceSave>>;
/** Opt-in, device-only local race checkpoints. The parent route is keyed by
 * mode, room and account; online rooms never read or write this store. */
export function useLocalRaceCheckpoint(enabled:boolean,accountId:string|undefined,mode:LocalRaceMode,session:LocalRaceState|null){
 const key=localRaceSaveKey(accountId,mode);
 const [ready,setReady]=useState(false),[available,setAvailable]=useState(true),[save,setSave]=useState(false);
 const [offer,setOffer]=useState<Offer|null>(null),[savedAt,setSavedAt]=useState<number|null>(null),[notice,setNotice]=useState("");
 const expected=useRef<string|null>(null),[hasPrevious,setHasPrevious]=useState(false);
 useEffect(()=>{
  if(!enabled){setReady(false);setSave(false);setOffer(null);setHasPrevious(false);return;}
  setAvailable(true);setNotice("");setReady(false);setSave(false);
  try{
   const raw=window.localStorage.getItem(key);expected.current=raw;setHasPrevious(raw!==null);
   const parsed=decodeRaceSave(raw,mode,Date.now());
   setOffer(parsed);setSavedAt(parsed?.savedAt??null);
   if(raw&&!parsed)setNotice("A previous checkpoint has expired or is invalid. You can clear or replace it.");
  }catch{setAvailable(false);setOffer(null);setNotice("Device storage unavailable. You can still play without saving.");}
  setReady(true);
  const changed=(e:StorageEvent)=>{
   if((e.key===key||e.key===null)&&e.newValue!==expected.current){
    setSave(false);setAvailable(false);setOffer(null);setNotice("Another tab changed the checkpoint. Saving is paused; reopen this game to review the latest save.");
   }
  };
  window.addEventListener("storage",changed);
  return()=>window.removeEventListener("storage",changed);
 },[enabled,key,mode]);
 const snapshot=session?.snapshot;
 useEffect(()=>{
  if(!enabled||!ready||!available||!save||!session)return;
  const now=Date.now(),raw=encodeRaceSave(session,now);
  let status:ReturnType<typeof updateLocalSave>;
  try{status=updateLocalSave(window.localStorage,key,expected.current,raw);}catch{status="unavailable";}
  if(status==="saved"){expected.current=raw;setHasPrevious(true);setSavedAt(now);setNotice("");}
  else{setSave(false);setAvailable(false);setNotice(status==="conflict"?"The checkpoint changed in another tab; it was not overwritten.":"Could not save. Your current board is preserved here.");}
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[snapshot,enabled,ready,available,save,key]);
 const resume=():LocalRaceState|null=>{
  if(!enabled||!ready||!available||!offer)return null;
  try{
   if(window.localStorage.getItem(key)!==expected.current){setAvailable(false);setOffer(null);setNotice("The saved match changed. Reopen this game.");return null;}
  }catch{setAvailable(false);setNotice("The checkpoint could not be read.");return null;}
  if(Date.now()-offer.savedAt>=LOCAL_SAVE_TTL_MS){setOffer(null);setNotice("The saved match expired.");return null;}
  const result=offer.session;setOffer(null);setSave(true);return result;
 };
 const discard=()=>{
  if(!enabled||!available)return false;
  let status:ReturnType<typeof updateLocalSave>;
  try{status=updateLocalSave(window.localStorage,key,expected.current,null);}catch{status="unavailable";}
  if(status==="saved"){expected.current=null;setHasPrevious(false);setSavedAt(null);setOffer(null);setNotice("Device checkpoint removed.");return true;}
  setAvailable(false);setNotice(status==="conflict"?"Another tab changed the save. It has not been deleted.":"Could not remove the checkpoint. Clear browser storage to remove it.");return false;
 };
 return {ready,available,save,setSave,offer,hasPrevious,savedAt,notice,resume,discard};
}
