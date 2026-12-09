import {useEffect,useRef,useState} from "react";
import {newTacticalPlacement,type TacticalToken} from "@/lib/tacticalBoard";

/** Per mounted board: opt-in and silent by default. No audio assets, telemetry or persistence. */
export function useTacticalFeedback(board:readonly TacticalToken[]){
 const [sound,setSound]=useState(false);
 const [haptics,setHaptics]=useState(false);
 const [supported,setSupported]=useState({sound:false,haptics:false});
 const [lastCell,setLastCell]=useState<number|null>(null);
 const [feedbackError,setFeedbackError]=useState("");
 const context=useRef<AudioContext|null>(null);
 const previous=useRef<readonly TacticalToken[]|null>(null);
 const soundEnabled=useRef(false);
 useEffect(()=>{
  setSupported({sound:typeof window.AudioContext==="function",haptics:typeof navigator.vibrate==="function"});
  return()=>{soundEnabled.current=false;const ctx=context.current;context.current=null;if(ctx)void ctx.close().catch(()=>{});};
 },[]);
 const toggleSound=async()=>{
  if(soundEnabled.current){soundEnabled.current=false;setSound(false);return;}
  try{
   if(typeof window.AudioContext!=="function")throw Error("unavailable");
   const ctx=context.current??new AudioContext();context.current=ctx;
   await ctx.resume();
   if(context.current!==ctx||ctx.state!=="running")return;
   soundEnabled.current=true;setSound(true);setFeedbackError("");
  }catch{soundEnabled.current=false;setSound(false);setFeedbackError("Audio is not available on this device.");}
 };
 useEffect(()=>{
  const before=previous.current;previous.current=[...board];
  if(!before)return;
  const cell=newTacticalPlacement(before,board);
  if(cell===null){if(before.length!==board.length||before.some((v,i)=>v!==board[i]))setLastCell(null);return;}
  setLastCell(cell);
  if(document.visibilityState!=="visible")return;
  const ctx=context.current;
  if(soundEnabled.current&&ctx?.state==="running"){
   try{const osc=ctx.createOscillator(),gain=ctx.createGain();const t=ctx.currentTime;
    osc.type="sine";osc.frequency.setValueAtTime(420,t);osc.frequency.exponentialRampToValueAtTime(260,t+0.10);
    gain.gain.setValueAtTime(0.0001,t);gain.gain.exponentialRampToValueAtTime(0.035,t+0.012);gain.gain.exponentialRampToValueAtTime(0.0001,t+0.12);
    osc.connect(gain);gain.connect(ctx.destination);osc.start(t);osc.stop(t+0.13);osc.onended=()=>{osc.disconnect();gain.disconnect();};
   }catch{/* Unsupported audio must never interrupt play. */}
  }
  if(haptics&&typeof navigator.vibrate==="function")try{navigator.vibrate(20);}catch{/* Optional device feature. */}
 },[board,haptics]);
 return {sound,haptics,supported,lastCell,feedbackError,toggleSound,toggleHaptics:()=>setHaptics(v=>!v)};
}
