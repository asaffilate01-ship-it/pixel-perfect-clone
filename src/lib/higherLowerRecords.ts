/** Validate wire records before a practice game sees them. Numeric strings
 * are accepted only when they contain a complete finite nonnegative number. */
import type {ComparisonCard} from "./higherLower.ts";
export type HigherLowerRecord=ComparisonCard&{id:string};
const bounded=(raw:unknown,max:number)=>typeof raw==="string"&&raw.trim().length>0&&raw.trim().length<=max?raw.trim():null;
export function parseHigherLowerRecords(raw:unknown):HigherLowerRecord[]{
 if(!Array.isArray(raw))return [];
 const records:HigherLowerRecord[]=[];
 const seen=new Set<string>();
 for(const item of raw.slice(0,40)){
  if(!item||typeof item!=="object"||Array.isArray(item))continue;
  const r=item as Record<string,unknown>;
  const id=bounded(r["id"],128),name=bounded(r["name"],120),display=bounded(r["display_value"],80),
   metric=bounded(r["metric_label"],120),sport=bounded(r["sport_label"],80);
  const v=r["value"];
  const value=typeof v==="number"?v:typeof v==="string"&&/^\d+(?:\.\d+)?$/.test(v.trim())?Number(v):NaN;
  if(!id||!name||!display||!metric||!sport||!Number.isFinite(value)||value<0||value>Number.MAX_SAFE_INTEGER||seen.has(id))continue;
  seen.add(id);records.push({id,name,display,value,metric,sport});
 }
 return records;
}
