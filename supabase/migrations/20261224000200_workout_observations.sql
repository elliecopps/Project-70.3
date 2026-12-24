alter table public.completed_activities
  add column reported_fatigue text
    check (reported_fatigue in ('usual', 'unusually_tired')),
  add column reported_pace_target text
    check (reported_pace_target in ('met', 'missed', 'no_target'));

comment on column public.completed_activities.reported_fatigue is
  'Optional athlete report. Null means the athlete did not report fatigue.';
comment on column public.completed_activities.reported_pace_target is
  'Optional athlete report about the workout pace target. Null means unreported.';
