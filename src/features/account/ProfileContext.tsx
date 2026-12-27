import { createContext, type ReactNode, useContext } from "react";
import type { Profile } from "./model";

type TrainingSettings = Pick<Profile, "time_zone" | "pool_length_m">;

const ProfileContext = createContext<TrainingSettings | null>(null);

export function useProfileTrainingSettings() {
  return useContext(ProfileContext);
}

export function ProfileProvider({
  settings,
  children,
}: {
  settings: TrainingSettings;
  children: ReactNode;
}) {
  return (
    <ProfileContext.Provider value={settings}>
      {children}
    </ProfileContext.Provider>
  );
}
