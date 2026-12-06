\set ON_ERROR_STOP on
begin;
create role authenticated;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$select '00000000-0000-4000-8000-000000000001'::uuid$$;
create table answer_reports(id serial primary key, reporter_id uuid default auth.uid(), status text not null default 'open');
alter table answer_reports enable row level security;
create policy "reports create" on answer_reports for insert to authenticated with check (reporter_id=auth.uid());
grant usage on schema auth to authenticated;
grant insert on answer_reports to authenticated;
grant usage on sequence answer_reports_id_seq to authenticated;
\ir ../../supabase/migrations/20261202233000_grid_review_explanations.sql
set local role authenticated;
insert into answer_reports default values;
do $$
begin
  begin
    insert into answer_reports(status,decision_note) values ('accepted','Already approved');
    raise exception 'Player inserted a decision';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
update answer_reports set status='accepted',decision_note='Both criteria match.' where status='open';
do $$
begin
  assert (select count(*)=1 from answer_reports where decision_note='Both criteria match.');
  begin
    update answer_reports set decision_note=repeat('x',601);
    raise exception 'Oversize note saved';
  exception when check_violation then null; end;
end $$;
rollback;
