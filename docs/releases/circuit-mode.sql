-- Fanzeno only. Hidden catalogue record for dedicated live routes.
insert into public.game_modes(slug,name,description,min_players,max_players,board_config,enabled,sort_order,access_tier,guest_join_allowed)
values ('match-circuit-v1','Match Circuit','Server-checked two-player circuit',2,2,'{"rounds":3,"version":1}'::jsonb,false,501,'free',false)
on conflict (slug) do nothing returning slug;
