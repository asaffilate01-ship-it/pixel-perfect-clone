\set ON_ERROR_STOP on
begin;
create role anon;
create role authenticated;
create table public.answer_reports(id uuid primary key default gen_random_uuid(), reporter_id uuid, status text default 'open');
create table public.user_notifications(user_id uuid,kind text,title text,body text,route text,delivery_status text,payload jsonb);
\ir ../../supabase/migrations/20261129180000_answer_review_decision_alerts.sql
do $$
declare
  player uuid := gen_random_uuid();
  accepted_id uuid;
  declined_id uuid;
begin
  insert into answer_reports(reporter_id) values (player) returning id into accepted_id;
  insert into answer_reports(reporter_id) values (player) returning id into declined_id;
  insert into answer_reports(reporter_id) values (null);
  assert not exists(select from user_notifications);
  update answer_reports set status='accepted' where id=accepted_id;
  update answer_reports set status='accepted' where id=accepted_id;
  update answer_reports set status='rejected' where status='open';
  assert (select count(*)=2 from user_notifications);
  assert (select count(*)=2 from user_notifications where user_id=player and route='/answer-reviews' and delivery_status='in_app_only');
  assert exists(select from user_notifications where payload->>'report_id'=accepted_id::text and payload->>'status'='accepted');
  assert exists(select from user_notifications where payload->>'report_id'=declined_id::text and payload->>'status'='rejected');
end $$;
rollback;
