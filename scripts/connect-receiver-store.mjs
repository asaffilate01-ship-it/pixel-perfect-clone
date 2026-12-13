// Reference host adapter. Supply an already connected, appropriately scoped
// postgres tagged-template client in the receiving partner environment.
// Called ONLY after the receiveConnectResult signature check.
export function createPostgresReceivingStore(db){
 return {async accept(event,keyId){
  const [row]=await db`select fanzeno_receiver_private.accept(${event.tenantId}::uuid,${event.integrationId}::uuid,${keyId}::text,${event.id.slice(37)}::uuid,${event.data.playerRef}::uuid,${event.data.matchRef}::uuid,${event.data.game}::text,${event.data.outcome}::text,${event.occurredAt}::timestamptz) as value`;
  if(!["accepted","duplicate","conflict","denied"].includes(row?.value))throw Error("Receipt unavailable");
  return row.value;
 }};
}
