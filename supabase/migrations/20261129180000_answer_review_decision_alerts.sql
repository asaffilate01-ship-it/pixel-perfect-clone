create or replace function public.notify_answer_review_decision()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.user_notifications(user_id,kind,title,body,route,delivery_status,payload)
  values (new.reporter_id,'system','Answer review complete',
    case new.status when 'accepted' then 'The editorial team accepted your grid report.'
      else 'The editorial team declined your grid report.' end,
    '/answer-reviews','in_app_only', jsonb_build_object('report_id',new.id,'status',new.status));
  return new;
end;
$$;
revoke all on function public.notify_answer_review_decision() from public, anon, authenticated;
drop trigger if exists answer_review_decision_alert on public.answer_reports;
create trigger answer_review_decision_alert after update of status on public.answer_reports
for each row when (old.status = 'open' and new.status in ('accepted','rejected') and new.reporter_id is not null)
execute function public.notify_answer_review_decision();
