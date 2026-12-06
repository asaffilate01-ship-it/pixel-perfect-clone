-- Reviewed career intersections for the two original football grids (1–2 September).
-- Evidence: https://www.premierleague.com/en/news/2581908
-- https://www.chelseafc.com/en/news/article/drogba-to-be-honoured-by-uefa
-- https://www.chelseafc.com/en/news/article/ashley-cole-reveals-the-key-element-behind-chelsea-s-recent-succ
-- https://www.chelseafc.com/en/news/article/last-game-against-bayern-munich--where-are-they-now-
-- https://www.premierleague.com/en/events/hall-of-fame/inductees
do $review$
declare
  football uuid := (select id from public.sports where slug='football');
  club_source uuid := 'bb8dfe68-3327-49d3-b948-bbf8635b2801';
  league_source uuid := 'bb8dfe68-3327-49d3-b948-bbf8635b2802';
begin
  insert into public.data_sources(id,name,base_url,source_type) values
    (club_source,'Chelsea FC player history','https://www.chelseafc.com','official_team'),
    (league_source,'Premier League player records','https://www.premierleague.com','official_league')
  on conflict (id) do nothing;

  -- Both legacy clue checking and the grid matcher consume these explicit aliases.
  update public.athletes a set aliases=array_append(coalesce(a.aliases,'{}'),v.alias)
    from (values ('Didier Drogba','Drogba'),('Frank Lampard','Lampard'),('John Terry','Terry')) v(name,alias)
    where a.sport_id=football and a.name=v.name and not(v.alias=any(coalesce(a.aliases,'{}')));
  insert into public.athlete_aliases(athlete_id,alias,normalized_alias,alias_type)
    select a.id,v.alias,public.fz_norm(v.alias),'spelling'
    from (values ('Didier Drogba','Drogba'),('Frank Lampard','Lampard'),('John Terry','Terry')) v(name,alias)
    join public.athletes a on a.sport_id=football and a.name=v.name
    on conflict do nothing;

  insert into public.athlete_criteria(athlete_id,criterion_id,source_id,evidence_url,verification_status,verified_at)
    select a.id,c.id,f.source_id,f.url,'verified',now()
    from public.athletes a cross join (values
      ('Played for Chelsea',club_source,'https://www.chelseafc.com/en/news/article/last-game-against-bayern-munich--where-are-they-now-'),
      ('Won the Champions League',club_source,'https://www.chelseafc.com/en/news/article/last-game-against-bayern-munich--where-are-they-now-'),
      ('Managed by Jose Mourinho',club_source,'https://www.chelseafc.com/en/news/article/ashley-cole-reveals-the-key-element-behind-chelsea-s-recent-succ'),
      ('100+ Premier League appearances',league_source,'https://www.premierleague.com/en/events/hall-of-fame/inductees')
    ) f(label,source_id,url)
    join public.criteria c on c.sport_id=football and c.label=f.label
    where a.sport_id=football and a.verification_status='verified'
      and a.name in ('Didier Drogba','Frank Lampard','John Terry','Petr Cech','Ashley Cole')
    on conflict do nothing;

  insert into public.grid_answers(grid_id,cell_index,athlete_id,verification_status,verified_at,evidence_count)
    select distinct g.id,((r.i-1)*3+k.i-1)::smallint,a.athlete_id,'verified',now(),2
    from public.grids g cross join lateral unnest(g.row_criteria) with ordinality r(id,i)
    cross join lateral unnest(g.column_criteria) with ordinality k(id,i)
    join public.athlete_criteria b on b.criterion_id=k.id
    join public.athlete_criteria a on a.athlete_id=b.athlete_id and a.criterion_id=r.id
    where g.sport_id=football and g.scheduled_for in (date '2026-09-01',date '2026-09-02')
      and a.source_id in (club_source,league_source) and b.source_id in (club_source,league_source)
      and a.verification_status='verified' and b.verification_status='verified'
    on conflict do nothing;

  -- Rondo played for the Lakers, but never for the Heat.
  -- https://www.nba.com/stats/player/200765/traditional
  update public.athlete_criteria ac set verification_status='rejected'
    from public.athletes a join public.sports s on s.id=a.sport_id
    join public.criteria c on c.sport_id=s.id
    where s.slug='nba' and a.name='Rajon Rondo' and c.label='Played for the Heat'
      and ac.athlete_id=a.id and ac.criterion_id=c.id and ac.verification_status='verified';
  update public.grid_answers ga set verification_status='rejected'
    from public.grids g join public.sports s on s.id=g.sport_id
    join public.athletes a on a.sport_id=s.id and a.name='Rajon Rondo'
    join public.criteria c on c.sport_id=s.id and c.label='Played for the Heat'
    where s.slug='nba' and ga.grid_id=g.id and ga.athlete_id=a.id and ga.verification_status='verified'
      and c.id in (g.row_criteria[ga.cell_index/3+1],g.column_criteria[ga.cell_index%3+1]);
  update public.grids g set answer_count=(select count(*) from public.grid_answers ga where ga.grid_id=g.id and ga.verification_status='verified')
    where g.sport_id=football and g.scheduled_for in (date '2026-09-01',date '2026-09-02')
      or exists (select 1 from public.grid_answers ga join public.athletes a on a.id=ga.athlete_id
        where ga.grid_id=g.id and a.name='Rajon Rondo' and ga.verification_status='rejected');
  -- Reviewed display answers previously absent from accepted aliases.
  update public.question_bank q set answer_rule=jsonb_set(q.answer_rule,'{accepted}',
    (q.answer_rule->'accepted') || jsonb_build_array(q.answer_display_i18n->>'en'))
    where q.question_type='typed_single' and jsonb_typeof(q.answer_rule->'accepted')='array'
      and q.answer_display_i18n->>'en' in ('Giuseppe “Nino” Farina','No one — there were no tries')
      and not ((q.answer_rule->'accepted') ? (q.answer_display_i18n->>'en'));
  update public.question_bank q set
    prompt_i18n=jsonb_set(q.prompt_i18n,'{en}',to_jsonb('Who, if anyone, scored a try in the 1995 men’s Rugby World Cup final?'::text)),
    clue_i18n=jsonb_set(q.clue_i18n,'{en}',to_jsonb('South Africa won 15–12 after extra time.'::text))
    where q.prompt_i18n->>'en'='Who scored the only try in the 1995 Rugby World Cup final?';
end $review$;
