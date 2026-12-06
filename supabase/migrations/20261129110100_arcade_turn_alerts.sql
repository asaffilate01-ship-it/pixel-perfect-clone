-- Tell the next player when they can act, even if they haven't opened a question yet.
drop trigger if exists arcade_question_turn_alert on public.arcade_questions;

create function public.notify_arcade_seat_on_turn() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'active' and new.active_seat is not null and
      (old.status is distinct from new.status or old.active_seat is distinct from new.active_seat) then
    insert into public.user_notifications(user_id, kind, title, body, route, payload)
      select p.user_id, 'turn', 'Your turn', 'Your seat is up. Open the room to play.',
        '/arcade/rooms/' || new.id, jsonb_build_object('room_id', new.id, 'seat', new.active_seat)
      from public.arcade_room_players p
      left join public.notification_preferences prefs on prefs.user_id = p.user_id
      where p.room_id = new.id and p.seat = new.active_seat and coalesce(prefs.match_turns, true);
  end if;
  return new;
end;
$$;
revoke all on function public.notify_arcade_seat_on_turn() from public, anon, authenticated;
create trigger arcade_room_turn_alert after update of status, active_seat on public.arcade_rooms
for each row execute function public.notify_arcade_seat_on_turn();
