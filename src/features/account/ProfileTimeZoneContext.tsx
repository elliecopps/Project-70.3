import { createContext, ReactNode, useContext } from "react";

const Context = createContext<string | null>(null);
export const useProfileTimeZone = () => useContext(Context);
export function ProfileTimeZoneProvider({
  timeZone,
  children,
}: {
  timeZone: string;
  children: ReactNode;
}) {
  return <Context.Provider value={timeZone}>{children}</Context.Provider>;
}
