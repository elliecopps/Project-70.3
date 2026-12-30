alter table public.training_availability
  add column weekly_training_minutes smallint[]
  check (
    weekly_training_minutes is null
    or (
      cardinality(weekly_training_minutes) = 7
      and array_ndims(weekly_training_minutes) = 1
      and array_lower(weekly_training_minutes, 1) = 1
      and array_upper(weekly_training_minutes, 1) = 7
      and (weekly_training_minutes[1] is null or weekly_training_minutes[1] between 0 and 1440)
      and (weekly_training_minutes[2] is null or weekly_training_minutes[2] between 0 and 1440)
      and (weekly_training_minutes[3] is null or weekly_training_minutes[3] between 0 and 1440)
      and (weekly_training_minutes[4] is null or weekly_training_minutes[4] between 0 and 1440)
      and (weekly_training_minutes[5] is null or weekly_training_minutes[5] between 0 and 1440)
      and (weekly_training_minutes[6] is null or weekly_training_minutes[6] between 0 and 1440)
      and (weekly_training_minutes[7] is null or weekly_training_minutes[7] between 0 and 1440)
    )
  );

grant insert (weekly_training_minutes)
  on public.training_availability to authenticated;
grant update (weekly_training_minutes)
  on public.training_availability to authenticated;
