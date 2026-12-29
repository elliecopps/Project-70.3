import { useState } from "react";
import { Action, Field } from "../../components/ui/Form";
import { Body, Card } from "../../components/ui/Screen";
import { sportNames } from "./labels";
import { Baseline, sports } from "./model";

type Sport = (typeof sports)[number];
type RecentTraining = Baseline["recentTraining"];
type Training = RecentTraining[Sport];

export function RecentTrainingFields({
  training,
  onChange,
}: {
  training: RecentTraining;
  onChange: (
    sport: Sport,
    field: keyof NonNullable<Training>,
    value: string,
  ) => void;
}) {
  const [expandedSport, setExpandedSport] = useState<Sport | null>(null);
  return (
    <Card title="Recent typical training">
      <Body>
        These are your reported recent completed-work totals, not the workouts
        prescribed in a plan. Blank fields remain unknown. Distances are meters.
      </Body>
      {sports.map((sport) => (
        <Card
          key={sport}
          title={`${sportNames[sport]} · recent completed work`}
        >
          <Body>{formatTraining(training[sport])}</Body>
          <Action
            title={
              expandedSport === sport
                ? `Hide ${sportNames[sport]} training`
                : `Edit ${sportNames[sport]} training`
            }
            variant="secondary"
            onPress={() =>
              setExpandedSport(expandedSport === sport ? null : sport)
            }
          />
          {expandedSport === sport && (
            <>
              <Field
                label={`${sportNames[sport]} sessions per week`}
                value={display(training[sport]?.sessions)}
                onChangeText={(value) => onChange(sport, "sessions", value)}
                keyboardType="decimal-pad"
              />
              <Field
                label={`${sportNames[sport]} minutes per week`}
                value={display(training[sport]?.minutes)}
                onChangeText={(value) => onChange(sport, "minutes", value)}
                keyboardType="decimal-pad"
              />
              <Field
                label={`${sportNames[sport]} distance per week · meters`}
                value={display(training[sport]?.distanceMeters)}
                onChangeText={(value) =>
                  onChange(sport, "distanceMeters", value)
                }
                keyboardType="decimal-pad"
              />
              <Field
                label={`${sportNames[sport]} longest recent session · minutes`}
                value={display(training[sport]?.longestMinutes)}
                onChangeText={(value) =>
                  onChange(sport, "longestMinutes", value)
                }
                keyboardType="decimal-pad"
              />
            </>
          )}
        </Card>
      ))}
    </Card>
  );
}

function display(value: number | undefined) {
  return value === undefined ? "" : String(value);
}

export function formatTraining(value: Training) {
  if (!value || !Object.keys(value).length) return "Unknown";
  return [
    value.sessions !== undefined && `${value.sessions} sessions/week`,
    value.minutes !== undefined && `${value.minutes} min/week`,
    value.distanceMeters !== undefined && `${value.distanceMeters} m/week`,
    value.longestMinutes !== undefined && `${value.longestMinutes} min longest`,
  ]
    .filter(Boolean)
    .join(" · ");
}
