-- Return operational details only. Joining and changing rooms still use the player APIs.
create or replace function public.staff_room_support(p_code text default null)
returns table (
  reference text, mode_slug text, room_status text, finding text,
  started_at timestamptz, deadline timestamptz, round_no integer,
  active_seat integer, seats integer, ready_seats integer
)
language plpgsql stable security definer set search_path = pg_catalog, public as $$
declare
  lookup text := nullif(upper(btrim(p_code)), '');
begin
  if auth.uid() is null or not coalesce(public.has_staff_role(), false) then
    raise exception 'Staff access required' using errcode = '42501';
  end if;
  return query
    with classified as (
      select r.*, case
        when r.status = 'active' and (r.active_seat is null or r.turn_started_at is null or
          r.turn_ends_at is null or r.turn_ends_at <= r.turn_started_at) then 'missing_turn'
        when r.status = 'active' and r.turn_ends_at <= now() - interval '2 minutes' then 'overdue'
        when r.status = 'lobby' and r.created_at <= now() - interval '15 minutes' then 'waiting'
        else 'normal' end as reason
      from public.arcade_rooms r
      where (lookup is null and r.status in ('active','lobby')) or r.code = lookup
    ), chosen as (
      select c.* from classified c where lookup is not null or c.reason <> 'normal'
      order by case c.reason when 'missing_turn' then 0 when 'overdue' then 1 else 2 end,
        coalesce(c.turn_ends_at, c.created_at) desc, c.id
      limit 50
    )
    select left(c.id::text, 8), c.mode_slug, c.status, c.reason, c.created_at,
      c.turn_ends_at, c.round_no::integer, c.active_seat::integer,
      (select count(*)::integer from public.arcade_room_players s where s.room_id = c.id),
      (select count(*)::integer from public.arcade_room_players s where s.room_id = c.id and s.status = 'ready')
    from chosen c
    order by case c.reason when 'missing_turn' then 0 when 'overdue' then 1 else 2 end,
      coalesce(c.turn_ends_at, c.created_at) desc, c.id;
end $$;
revoke all on function public.staff_room_support(text) from public, anon;
grant execute on function public.staff_room_support(text) to authenticated;
