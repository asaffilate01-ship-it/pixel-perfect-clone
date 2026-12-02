alter table public.answer_reports add column decision_note text
  check (decision_note is null or (status in ('accepted', 'rejected') and char_length(decision_note) between 1 and 600));

alter policy "reports create" on public.answer_reports to authenticated
  with check (reporter_id = auth.uid() and status = 'open' and decision_note is null);
