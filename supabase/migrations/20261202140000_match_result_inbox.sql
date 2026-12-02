alter table public.notification_preferences
  add column match_results boolean not null default false;
alter table public.user_notifications drop constraint user_notifications_kind_check;
alter table public.user_notifications add constraint user_notifications_kind_check
  check (kind in ('turn','room','daily','streak','tournament','achievement','system','result'));

create unique index user_notifications_one_match_result
  on public.user_notifications(user_id, route) where kind = 'result';

create function public.notify_arcade_match_result()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.user_notifications(user_id, kind, title, body, route, delivery_status, payload)
    select p.user_id, 'result', 'Match complete', 'View final scores for room ' || new.code || '.',
      '/arcade/rooms/' || new.id, 'in_app_only', jsonb_build_object('room_id', new.id)
    from public.arcade_room_players p
    join public.notification_preferences prefs on prefs.user_id = p.user_id and prefs.match_results
    where p.room_id = new.id
    on conflict (user_id, route) where kind = 'result' do nothing;
  return new;
end;
$$;
revoke all on function public.notify_arcade_match_result() from public, anon, authenticated;
create trigger arcade_match_result_inbox after update of status on public.arcade_rooms
for each row when (old.status = 'active' and new.status in ('complete','finished'))
execute function public.notify_arcade_match_result();
