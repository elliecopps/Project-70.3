import {
  createContext,
  ReactNode,
  useContext,
  useEffect,
  useState,
} from "react";
import { AppState } from "react-native";
import { Session } from "@supabase/supabase-js";
import { supabase } from "../../lib/supabase";

type Account = {
  session: Session | null;
  loading: boolean;
  error: boolean;
  retry: () => void;
};
const Context = createContext<Account>({
  session: null,
  loading: false,
  error: false,
  retry: () => {},
});
export const useAccount = () => useContext(Context);
export function AccountProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(Boolean(supabase));
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const client = supabase;
    if (!client) return;
    let active = true;
    let changed = false;
    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((_event, next) => {
      changed = true;
      if (active) {
        setSession(next);
        setLoading(false);
      }
    });
    client.auth
      .getSession()
      .then(({ data, error }) => {
        if (!active || changed) return;
        setSession(data.session);
        setError(Boolean(error));
        setLoading(false);
      })
      .catch(() => {
        if (active) {
          setError(true);
          setLoading(false);
        }
      });
    const appState = AppState.addEventListener("change", (state) => {
      if (state === "active") client.auth.startAutoRefresh();
      else client.auth.stopAutoRefresh();
    });
    return () => {
      active = false;
      subscription.unsubscribe();
      appState.remove();
      client.auth.stopAutoRefresh();
    };
  }, [attempt]);
  return (
    <Context.Provider
      value={{
        session,
        loading,
        error,
        retry: () => {
          setLoading(true);
          setError(false);
          setAttempt((value) => value + 1);
        },
      }}
    >
      {children}
    </Context.Provider>
  );
}
