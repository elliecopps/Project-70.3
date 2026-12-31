import { emptyAvailability } from "../availability/model";
import { shiftDate } from "../planner/schema";
import { placeInitialBlock } from "./initialBlockPlacement";

const weekStart = "2027-05-10";
const sports = ["run", "bike", "swim"] as const;
const durations = [20, 30, 40];

it("agrees with exhaustive enumeration across confirmed daily budgets and sport access", () => {
  const workouts = sports.map((sport, index) => ({
    id: sport,
    sport,
    totalMinutes: durations[index],
    priority: index,
    hard: false,
  }));

  for (const firstMinutes of [0, 40, 70]) {
    for (const secondMinutes of [0, 40, 70]) {
      for (let firstSports = 0; firstSports < 8; firstSports++) {
        for (let secondSports = 0; secondSports < 8; secondSports++) {
          const capacities = [firstMinutes, secondMinutes];
          const masks = [firstSports, secondSports];
          const days = Array.from({ length: 7 }, (_, index) => ({
            date: shiftDate(weekStart, index),
            minutes: capacities[index] ?? 0,
            sports: sports.filter(
              (_, sportIndex) =>
                ((masks[index] ?? 0) & (1 << sportIndex)) !== 0,
            ),
          }));

          // Three workouts and two possible dates yield exactly eight schedules.
          // Enumerate those schedules directly, independently of the search order.
          const canFit = Array.from({ length: 8 }, (_, mask) => mask).some(
            (assignment) => {
              const workedMinutes = [0, 0];
              for (let index = 0; index < workouts.length; index++) {
                const day = (assignment >> index) & 1;
                if ((masks[day] & (1 << index)) === 0) return false;
                workedMinutes[day] += durations[index];
              }
              return workedMinutes.every(
                (minutes, index) => minutes <= capacities[index],
              );
            },
          );

          const result = placeInitialBlock({
            weekStart,
            workouts,
            days,
            commitments: [],
            availability: {
              ...emptyAvailability,
              hard_workout_spacing_days: 0,
              pool_weekdays: [1, 2],
            },
            trips: [],
          });
          expect({
            capacities,
            masks,
            status: result.status,
          }).toEqual({
            capacities,
            masks,
            status: canFit ? "placed" : "impossible",
          });

          if (result.status === "placed") {
            expect(result.placements).toHaveLength(workouts.length);
            for (const day of days) {
              const placed = result.placements.filter(
                ({ date }) => date === day.date,
              );
              expect(
                placed.reduce((total, { workoutId }) => {
                  const workout = workouts.find(({ id }) => id === workoutId);
                  expect(workout).toBeDefined();
                  expect(day.sports).toContain(workout?.sport);
                  return total + (workout?.totalMinutes ?? 0);
                }, 0),
              ).toBeLessThanOrEqual(day.minutes);
            }
          }
        }
      }
    }
  }
});

it("reports an unresolved search without exposing partial placements when the budget runs out", () => {
  const result = placeInitialBlock({
    weekStart,
    workouts: ["first", "second"].map((id) => ({
      id,
      sport: "run",
      totalMinutes: 20,
      priority: 1,
      hard: false,
    })),
    days: [{ date: weekStart, minutes: 40, sports: ["run"] }],
    commitments: [],
    availability: emptyAvailability,
    trips: [],
    searchLimit: 1,
  });

  expect(result).toMatchObject({
    status: "unknown",
    reason: expect.stringMatching(/search reached its limit/i),
    explored: 1,
  });
  expect(result).not.toHaveProperty("placements");
});
