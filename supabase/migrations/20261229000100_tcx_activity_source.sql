-- Preserve historical/manual rows while allowing explicitly reviewed TCX summaries.
alter table public.completed_activities
  drop constraint completed_activities_source_check;
alter table public.completed_activities
  add constraint completed_activities_source_check
  check (source in ('manual', 'tcx'));

comment on column public.completed_activities.source is
  'Provenance of the athlete-reviewed activity summary. Raw uploaded files and GPS points are never stored.';
