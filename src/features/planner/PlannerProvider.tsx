import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { Goal, SessionRow } from "./schema";
import { Activity, loadActivities } from "./activities";
import { loadPlanner } from "./repository";
type Data = {
  sessions: SessionRow[];
  goal: Goal | null;
  activities: Activity[];
};
type Planner = Data & {
  loading: boolean;
  error: string;
  reload: () => Promise<void>;
  setSession: (session: SessionRow) => void;
  setGoal: (goal: Goal) => void;
  setActivity: (activity: Activity) => void;
  removeActivity: (id: string) => void;
};
const Context = createContext<Planner | null>(null);
export function usePlanner() {
  const value = useContext(Context);
  if (!value) throw new Error("Planner provider missing");
  return value;
}
export function useOptionalPlanner() {
  return useContext(Context);
}
export function PlannerProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<Data>({
    sessions: [],
    goal: null,
    activities: [],
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const alive = useRef(false);
  const generation = useRef(0);
  const fetchData = useCallback(() => {
    const request = ++generation.current;
    return Promise.all([loadPlanner(), loadActivities()])
      .then(([planner, activities]) => {
        const next = { ...planner, activities };
        if (alive.current && request === generation.current) setData(next);
      })
      .catch(() => {
        if (alive.current && request === generation.current)
          setError(
            "Could not load your training. Check your connection and retry. Existing data has not been replaced.",
          );
      })
      .finally(() => {
        if (alive.current && request === generation.current) setLoading(false);
      });
  }, []);
  useEffect(() => {
    alive.current = true;
    void fetchData();
    return () => {
      alive.current = false;
    };
  }, [fetchData]);
  function mutate(update: (old: Data) => Data) {
    generation.current++;
    setLoading(false);
    setError("");
    setData(update);
  }
  return (
    <Context.Provider
      value={{
        ...data,
        loading,
        error,
        reload: () => {
          setLoading(true);
          setError("");
          return fetchData();
        },
        setSession: (session) => {
          mutate((old) => ({
            ...old,
            sessions: [
              ...old.sessions.filter((s) => s.id !== session.id),
              session,
            ],
          }));
        },
        removeActivity: (id) =>
          mutate((old) => ({
            ...old,
            activities: old.activities.filter((a) => a.id !== id),
          })),
        setActivity: (activity) =>
          mutate((old) => ({
            ...old,
            activities: [
              ...old.activities.filter((a) => a.id !== activity.id),
              activity,
            ],
          })),
        setGoal: (goal) => mutate((old) => ({ ...old, goal })),
      }}
    >
      {children}
    </Context.Provider>
  );
}
