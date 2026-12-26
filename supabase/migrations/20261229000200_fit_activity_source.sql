alter table public.completed_activities
  drop constraint completed_activities_source_check;
alter table public.completed_activities
  add constraint completed_activities_source_check
  check (source in ('manual', 'tcx', 'fit'));
