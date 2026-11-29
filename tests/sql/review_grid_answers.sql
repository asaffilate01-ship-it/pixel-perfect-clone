-- Disposable database only. Validate the correction with the deployed matcher definition.
\set ON_ERROR_STOP on
begin;
create schema extensions;
create extension pg_trgm with schema extensions;
create function fz_norm(text) returns text language sql immutable as $$select lower(regexp_replace($1,'[^a-zA-Z0-9]','','g'))$$;
create table sports(id uuid primary key default gen_random_uuid(),slug text);
create table athletes(id uuid primary key default gen_random_uuid(),sport_id uuid,name text,aliases text[],verification_status text default 'verified',normalized_name text generated always as (fz_norm(name)) stored);
create table athlete_aliases(athlete_id uuid,alias text,normalized_alias text,alias_type text,unique(athlete_id,normalized_alias));
create table criteria(id uuid primary key default gen_random_uuid(),sport_id uuid,label text);
create table grids(id uuid primary key default gen_random_uuid(),sport_id uuid,scheduled_for date,row_criteria uuid[],column_criteria uuid[],answer_count int);
create table grid_answers(grid_id uuid,cell_index smallint,athlete_id uuid,verification_status text,verified_at timestamptz,evidence_count int,unique(grid_id,cell_index,athlete_id));
create table data_sources(id uuid primary key,name text,base_url text,source_type text);
create table athlete_criteria(athlete_id uuid,criterion_id uuid,source_id uuid,evidence_url text,verification_status text,verified_at timestamptz,unique(athlete_id,criterion_id,source_id));
create table question_bank(question_type text,answer_rule jsonb,answer_display_i18n jsonb,prompt_i18n jsonb,clue_i18n jsonb);
insert into sports(slug) values ('football'),('nba');
insert into athletes(sport_id,name) select id,'Didier Drogba' from sports where slug='football';
insert into athletes(sport_id,name) select id,'Rajon Rondo' from sports where slug='nba';
insert into criteria(sport_id,label) select id,v from sports cross join unnest(array['Played for Chelsea','Won the Champions League','Represented France','100+ Premier League appearances']) v where slug='football';
insert into criteria(sport_id,label) select id,v from sports cross join unnest(array['Played for the Lakers','Played for the Heat']) v where slug='nba';
insert into grids(sport_id,scheduled_for,row_criteria,column_criteria)
select s.id,'2026-09-02',array[a.id],array[b.id,c.id,d.id] from sports s
join criteria a on a.sport_id=s.id and a.label='Played for Chelsea'
join criteria b on b.sport_id=s.id and b.label='Won the Champions League'
join criteria c on c.sport_id=s.id and c.label='100+ Premier League appearances'
join criteria d on d.sport_id=s.id and d.label='Represented France';
insert into grids(sport_id,row_criteria,column_criteria)
select s.id,array[a.id],array[b.id] from sports s join criteria a on a.sport_id=s.id and a.label='Played for the Lakers' join criteria b on b.sport_id=s.id and b.label='Played for the Heat';
insert into grid_answers select g.id,0,a.id,'verified',now(),1 from grids g join athletes a on a.sport_id=g.sport_id and a.name='Rajon Rondo';
insert into question_bank values ('typed_single','{"accepted":["Farina"]}','{"en":"Giuseppe “Nino” Farina"}','{}','{}');
\ir ../../supabase/migrations/20261129153000_review_grid_answers.sql
\ir ../../supabase/migrations/20261129153000_review_grid_answers.sql
\i /tmp/fanzeno-grid-matcher.sql
do $$ declare grid uuid := (select id from grids where scheduled_for is not null); begin
  assert (select accepted from fz_check_answer(grid,0::smallint,'Drogba'));
  assert (select accepted from fz_check_answer(grid,1::smallint,'Didier Drogba'));
  assert not (select accepted from fz_check_answer(grid,2::smallint,'Drogba'));
  assert (select count(*)=2 from grid_answers where grid_id=grid);
  assert (select verification_status='rejected' from grid_answers where grid_id<>grid);
  assert (select jsonb_array_length(answer_rule->'accepted')=2 from question_bank);
end $$;
rollback;
