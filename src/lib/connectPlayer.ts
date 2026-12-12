import {z} from "zod";
const uuid=z.string().uuid();
const eventState=z.enum(["queued","leased","delivered","cancelled","dead"]);
export const connectPlayerActionSchema=z.discriminatedUnion("action",[
 z.object({action:z.literal("list"),fixtureId:uuid.optional()}).strict(),
 z.object({action:z.literal("share"),sessionId:uuid,fixtureId:uuid}).strict(),
 z.object({action:z.literal("revoke"),sessionId:uuid}).strict(),
]);
export type ConnectPlayerAction=z.infer<typeof connectPlayerActionSchema>;
const connection=z.object({id:uuid,label:z.string().min(1).max(64),available:z.boolean(),revoked:z.boolean(),eventState:eventState.nullable()}).strict()
 .refine(v=>!v.revoked||!v.available,{message:"Revoked connection cannot be available"});
export const connectPlayerResponseSchema=z.object({connections:z.array(connection).max(20).optional(),eventState:eventState.optional(),duplicate:z.boolean().optional(),revoked:z.literal(true).optional(),error:z.string().max(200).optional()}).strict();
export type ConnectPlayerResponse=z.infer<typeof connectPlayerResponseSchema>;
export function connectSharingEnabled(flag:string|undefined){return flag==="enabled";}
export const connectEventLabels:Record<z.infer<typeof eventState>,string>={queued:"Approved · queued",leased:"Delivery attempt in progress",delivered:"Delivery acknowledged",cancelled:"Cancelled",dead:"Delivery needs review"};
