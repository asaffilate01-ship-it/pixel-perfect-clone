import {z} from "zod";
const uuid=z.string().uuid();
const format=z.enum(["single","double"]);
const revision={clubId:uuid,seasonId:uuid,revision:z.number().int().nonnegative()};
export const leagueActionSchema=z.discriminatedUnion("action",[
 z.object({action:z.literal("read"),clubId:uuid}).strict(),
 z.object({action:z.literal("create"),clubId:uuid,requestId:uuid,format,sportId:uuid,difficulty:z.number().int().min(1).max(4)}).strict(),
 z.object({action:z.literal("consent"),...revision,consented:z.boolean()}).strict(),
 z.object({action:z.literal("activate"),...revision}).strict(),
 z.object({action:z.literal("cancel"),...revision}).strict(),
 z.object({action:z.literal("withdraw"),...revision}).strict(),
 z.object({action:z.literal("launch"),...revision,fixtureId:uuid}).strict(),
 z.object({action:z.literal("settle"),...revision,fixtureId:uuid}).strict(),
 z.object({action:z.literal("retry_vote"),...revision,fixtureId:uuid,ready:z.boolean()}).strict(),
 z.object({action:z.literal("retry"),...revision,fixtureId:uuid}).strict(),
]);
export type LeagueAction=z.infer<typeof leagueActionSchema>;
const player=z.object({id:uuid,nickname:z.string().min(1).max(24),you:z.boolean(),consented:z.boolean()}).strict();
const fixture=z.object({id:uuid,round:z.number().int().min(1).max(30),home:uuid,away:uuid,linked:z.boolean(),roomId:uuid.nullable(),outcome:z.enum(["home","away"]).nullable(),attempt:z.number().int().min(0).max(3),roomState:z.enum(["unlinked","lobby","playing","result_ready","retryable","review","settled"]),retryVotes:z.tuple([z.boolean(),z.boolean()])}).strict();
export const leagueSeasonSchema=z.object({id:uuid,format,sportId:uuid,difficulty:z.number().int().min(1).max(4),
 state:z.enum(["draft","active","complete","cancelled"]),revision:z.number().int().nonnegative(),
 owner:z.boolean(),rosterCurrent:z.boolean(),players:z.array(player).min(2).max(16),fixtures:z.array(fixture).max(240)}).strict().superRefine((s,ctx)=>{
 const ids=new Set(s.players.map(p=>p.id)),you=s.players.find(p=>p.you)?.id;
 const pairs=new Set(s.fixtures.map(f=>f.home+":"+f.away));
 const expected=s.players.length*(s.players.length-1)/(s.format==="single"?2:1);
 const undirected=new Set(s.fixtures.map(f=>[f.home,f.away].sort().join(":")));
 const roomIds=s.fixtures.flatMap(f=>f.roomId?[f.roomId]:[]);
 if(ids.size!==s.players.length||s.players.filter(p=>p.you).length!==1||new Set(s.fixtures.map(f=>f.id)).size!==s.fixtures.length||
 pairs.size!==s.fixtures.length||new Set(roomIds).size!==roomIds.length||
 (s.format==="single"&&undirected.size!==s.fixtures.length)||
 (s.state==="draft"&&s.fixtures.length!==0)||
 ((s.state==="active"||s.state==="complete")&&(s.fixtures.length!==expected||s.players.some(p=>!p.consented)))||
 (s.state==="complete"&&s.fixtures.some(f=>!f.outcome))||
 s.fixtures.some(f=>f.home===f.away||!ids.has(f.home)||!ids.has(f.away)||(f.outcome!==null&&!f.linked)|| (f.linked!==(f.attempt>0))|| (f.linked===(f.roomState==="unlinked"))||
 (f.outcome!==null)!==(f.roomState==="settled")|| (f.retryVotes.some(Boolean)&&(f.roomState!=="retryable"||f.attempt>=3))||
 (f.roomId!==null&&(!f.linked||(you!==f.home&&you!==f.away)))))
 ctx.addIssue({code:z.ZodIssueCode.custom,message:"Invalid league projection"});
});
export type LeagueSeason=z.infer<typeof leagueSeasonSchema>;
export const leagueResponseSchema=z.object({season:leagueSeasonSchema.nullable().optional(),duplicate:z.boolean().optional(),error:z.string().max(200).optional()}).strict();
export type LeagueResponse=z.infer<typeof leagueResponseSchema>;
export function leagueEnabled(...flags:(string|undefined)[]){return flags.length===4&&flags.every(f=>f==="enabled");}
/** Friendly table only; scores originate exclusively from persisted final room receipts. */
export function leagueStandings(s:LeagueSeason){
 return s.players.map(p=>{
  const played=s.fixtures.filter(f=>f.outcome!==null&&(f.home===p.id||f.away===p.id));
  const wins=played.filter(f=>f.outcome==="home"?f.home===p.id:f.away===p.id).length;
  return {id:p.id,nickname:p.nickname,played:played.length,wins,losses:played.length-wins,points:wins*3};
 }).sort((a,b)=>b.points-a.points||b.wins-a.wins);
}

export function canReplaceFixture(s:LeagueSeason,f:LeagueSeason["fixtures"][number]):boolean{
 const me=s.players.find(p=>p.you)?.id;
 return s.state==="active"&&s.rosterCurrent&&(me===f.home||me===f.away)&&f.linked&&f.outcome===null&&f.roomState==="retryable"&&f.attempt<3;
}
export function canOpenReplacement(s:LeagueSeason,f:LeagueSeason["fixtures"][number]):boolean{
 return canReplaceFixture(s,f)&&s.players.find(p=>p.you)?.id===f.home&&f.retryVotes.every(Boolean);
}
