alter table public.training_availability
  add column hard_workout_spacing_days smallint
    check (hard_workout_spacing_days between 0 and 6),
  add column protected_rest_weekdays smallint[]
    check (
      cardinality(protected_rest_weekdays) <= 7
      and array_position(protected_rest_weekdays, null) is null
      and protected_rest_weekdays <@ array[1, 2, 3, 4, 5, 6, 7]::smallint[]
    );

grant insert (user_id, pool_weekdays, work_trip_pool_access, work_trip_bike_access, share_with_coach, hard_workout_spacing_days, protected_rest_weekdays)
  on public.training_availability to authenticated;
grant update (user_id, pool_weekdays, work_trip_pool_access, work_trip_bike_access, share_with_coach, hard_workout_spacing_days, protected_rest_weekdays)
  on public.training_availability to authenticated;
