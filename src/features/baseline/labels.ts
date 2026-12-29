export const eventOptions = [
  ["run_5k", "5K"],
  ["run_10k", "10K"],
  ["run_half", "Half marathon"],
  ["run_marathon", "Marathon"],
  ["tri_sprint", "Sprint triathlon"],
  ["tri_olympic", "Olympic triathlon"],
  ["tri_70_3", "70.3 triathlon"],
] as const;

export const sportNames = {
  swim: "Swim",
  bike: "Bike",
  run: "Run",
  strength: "Strength",
} as const;
