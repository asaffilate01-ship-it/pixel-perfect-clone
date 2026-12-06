-- Seats are issued by the existing create/join/matchmaking functions.
drop policy if exists "join arcade room" on public.arcade_room_players;
revoke insert on public.arcade_room_players from public, anon, authenticated;

-- Preset messages from seated players in a lobby or active game.
create table public.arcade_room_messages (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null,
  user_id uuid not null,
  phrase text not null check (phrase in ('Hello!', 'Good luck!', 'One moment', 'Nice play!', 'Good game!')),
  created_at timestamptz not null default clock_timestamp(),
  foreign key (room_id, user_id) references public.arcade_room_players (room_id, user_id) on delete cascade
);
create index arcade_chat_by_room on public.arcade_room_messages(room_id, created_at desc);
alter table public.arcade_room_messages enable row level security;
revoke all on public.arcade_room_messages from public, anon, authenticated;
grant select on public.arcade_room_messages to authenticated;
create policy "seated players read room messages" on public.arcade_room_messages
for select to authenticated using (exists (
  select 1 from public.arcade_room_players seat
  where seat.room_id = arcade_room_messages.room_id and seat.user_id = (select auth.uid())
    and seat.status <> 'disconnected'
));

create function public.send_arcade_quick_chat(p_room_id uuid, p_phrase text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  sender uuid := auth.uid();
begin
  -- Concurrent sends from the same seat share the cooldown.
  perform 1 from public.arcade_room_players p join public.arcade_rooms r on r.id = p.room_id
    where p.room_id = p_room_id and p.user_id = sender and p.status <> 'disconnected'
      and r.status in ('lobby', 'active') for share of r for update of p;
  if not found then raise exception 'Chat is available to seated players during a game.'; end if;
  if exists (select 1 from public.arcade_room_messages where room_id = p_room_id and user_id = sender
      and created_at > clock_timestamp() - interval '3 seconds') then
    raise exception 'Please wait a moment before sending another message.';
  end if;
  insert into public.arcade_room_messages(room_id, user_id, phrase) values (p_room_id, sender, p_phrase);
end;
$$;
revoke all on function public.send_arcade_quick_chat(uuid,text) from public, anon;
grant execute on function public.send_arcade_quick_chat(uuid,text) to authenticated;
alter publication supabase_realtime add table public.arcade_room_messages;
