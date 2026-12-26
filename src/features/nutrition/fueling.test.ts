import {
  calculateFuelingEstimate,
  fuelingRehearsalExample,
  FuelingItem,
} from "./fueling";

it("adds verified label quantities and separates planned from consumed", () => {
  expect(calculateFuelingEstimate(fuelingRehearsalExample)).toEqual({
    plannedKnownGrams: 65,
    consumedKnownGrams: 20,
    plannedUnknownItems: 0,
    consumedUnknownItems: 0,
  });
});

it("preserves known subtotals when a product label is unknown", () => {
  const items: FuelingItem[] = [
    ...fuelingRehearsalExample,
    {
      id: "unknown-gel",
      product: "Unlabeled gel",
      segment: "run",
      plannedTimeMinutes: 40,
      plannedServings: 1,
      labelGramsPerServing: null,
      labelSource: null,
      actualTimeMinutes: 40,
      consumedServings: 1,
    },
  ];
  expect(calculateFuelingEstimate(items)).toEqual({
    plannedKnownGrams: 65,
    consumedKnownGrams: 20,
    plannedUnknownItems: 1,
    consumedUnknownItems: 1,
  });
});

it("uses the entered consumed quantity after shortening or switching a product", () => {
  const switched: FuelingItem[] = [
    {
      ...fuelingRehearsalExample[0],
      product: "Replacement drink",
      plannedServings: 1,
      consumedServings: 0.5,
      labelGramsPerServing: 30,
      labelSource: "Fictional replacement package: 30 g per serving",
      actualTimeMinutes: 20,
    },
  ];
  expect(calculateFuelingEstimate(switched)).toEqual({
    plannedKnownGrams: 30,
    consumedKnownGrams: 15,
    plannedUnknownItems: 0,
    consumedUnknownItems: 0,
  });
});

it("keeps blank consumption unknown and a skipped unlabeled item at zero", () => {
  const items: FuelingItem[] = [
    {
      ...fuelingRehearsalExample[0],
      consumedServings: null,
    },
    {
      ...fuelingRehearsalExample[1],
      labelGramsPerServing: null,
      labelSource: null,
      consumedServings: 0,
    },
  ];
  expect(calculateFuelingEstimate(items)).toEqual({
    plannedKnownGrams: 40,
    consumedKnownGrams: 0,
    plannedUnknownItems: 1,
    consumedUnknownItems: 1,
  });
});

it("keeps known amounts while counting consumed unlabeled product as unknown", () => {
  const items: FuelingItem[] = [
    {
      ...fuelingRehearsalExample[0],
      consumedServings: 0.5,
    },
    {
      ...fuelingRehearsalExample[1],
      labelGramsPerServing: null,
      labelSource: null,
      consumedServings: 0.5,
    },
  ];
  expect(calculateFuelingEstimate(items)).toEqual({
    plannedKnownGrams: 40,
    consumedKnownGrams: 10,
    plannedUnknownItems: 1,
    consumedUnknownItems: 1,
  });
});

it("counts a missing planned serving count as unknown despite a verified label", () => {
  const items: FuelingItem[] = [
    {
      ...fuelingRehearsalExample[0],
      plannedServings: null,
      consumedServings: 0,
    },
  ];
  expect(calculateFuelingEstimate(items)).toEqual({
    plannedKnownGrams: 0,
    consumedKnownGrams: 0,
    plannedUnknownItems: 1,
    consumedUnknownItems: 0,
  });
});
