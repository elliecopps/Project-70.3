import { useSyncExternalStore } from "react";
import { trainingStore } from "../features/training/model";
export function useTrainingSessions() {
  return useSyncExternalStore(
    trainingStore.subscribe,
    trainingStore.getSnapshot,
    trainingStore.getSnapshot,
  );
}
