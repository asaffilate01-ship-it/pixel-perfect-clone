-- Disposable reference receiver only; no external partner DB or effects.
\set ON_ERROR_STOP on
begin;
create role anon;
create role authenticated;
create role service_role bypassrls;
\ir ../../docs/sql/connect-receiver-candidate.sql
do $$ begin
 assert not has_schema_privilege('authenticated','fanzeno_receiver_private','USAGE');
 assert not has_table_privilege('anon','fanzeno_receiver_private.inbox','SELECT');
 assert not has_table_privilege('authenticated','fanzeno_receiver_private.inbox','INSERT');
 assert not has_table_privilege('service_role','fanzeno_receiver_private.inbox','UPDATE');
 assert not has_function_privilege('authenticated','fanzeno_receiver_private.accept(uuid,uuid,text,uuid,uuid,uuid,text,text,timestamptz)','EXECUTE');
end $$;
set local role service_role;
do $inbox$
declare t uuid:=gen_random_uuid();t2 uuid:=gen_random_uuid();i uuid:=gen_random_uuid();i2 uuid:=gen_random_uuid();
 e uuid:=gen_random_uuid();p uuid:=gen_random_uuid();m uuid:=gen_random_uuid();when_at timestamptz:=date_trunc('milliseconds',clock_timestamp());
begin
 insert into fanzeno_receiver_private.grants(tenant_id,integration_id,key_id,enabled)
 values(t,i,'key-1',false),(t2,i2,'key-1',true);
 assert fanzeno_receiver_private.accept(t,i,'key-1',e,p,m,'snakes','win',when_at)='denied';
 assert not exists(select 1 from fanzeno_receiver_private.inbox);
 update fanzeno_receiver_private.grants set enabled=true where tenant_id=t and integration_id=i;
 assert fanzeno_receiver_private.accept(t2,i,'key-1',e,p,m,'snakes','win',when_at)='denied';
 assert fanzeno_receiver_private.accept(t,i,'unknown',e,p,m,'snakes','win',when_at)='denied';
 assert fanzeno_receiver_private.accept(t,i,'key-1',e,p,m,'bad','win',when_at)='denied';
 assert fanzeno_receiver_private.accept(t,i,'key-1',e,p,m,'snakes','win',when_at-interval '38 days')='denied';
 assert fanzeno_receiver_private.accept(t,i,'key-1',e,p,m,'snakes','win',when_at+interval '6 minutes')='denied';
 assert fanzeno_receiver_private.accept(t,i,'key-1',e,p,m,'snakes','win',when_at)='accepted';
 assert fanzeno_receiver_private.accept(t,i,'key-1',e,p,m,'snakes','win',when_at)='duplicate';
 assert fanzeno_receiver_private.accept(t,i,'key-1',e,p,m,'snakes','loss',when_at)='conflict';
 assert fanzeno_receiver_private.accept(t,i,'key-1',e,gen_random_uuid(),m,'snakes','win',when_at)='conflict';
 assert fanzeno_receiver_private.accept(t,i,'key-1',e,p,m,'snakes','win',when_at+interval '1 second')='conflict';
 assert (select count(*) from fanzeno_receiver_private.inbox)=1;
 insert into fanzeno_receiver_private.grants(tenant_id,integration_id,key_id,enabled) values(t,i,'key-2',true);
 update fanzeno_receiver_private.grants set revoked_at=clock_timestamp() where tenant_id=t and integration_id=i and key_id='key-1';
 assert fanzeno_receiver_private.accept(t,i,'key-1',e,p,m,'snakes','win',when_at)='denied';
 assert fanzeno_receiver_private.accept(t,i,'key-2',e,p,m,'snakes','win',when_at)='duplicate';
 assert fanzeno_receiver_private.accept(t2,i2,'key-1',e,p,m,'snakes','loss',when_at)='accepted';
 assert (select count(*) from fanzeno_receiver_private.inbox)=2;
 assert (select count(*) from fanzeno_receiver_private.inbox x where x.tenant_id=t and x.integration_id=i and x.event_id=e and x.outcome='win')=1;
end $inbox$;
rollback;
