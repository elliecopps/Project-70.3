import { PlannerProvider } from "../src/features/planner/PlannerProvider";
import { Stack } from "expo-router";
import {
  AccountProvider,
  useAccount,
} from "../src/features/account/AccountProvider";
import {
  ProfileScreen,
  SignInScreen,
} from "../src/features/account/AccountScreen";
import { supabase, backendConfig } from "../src/lib/supabase";
import { Screen, Body, JournalFrame } from "../src/components/ui/Screen";
import { Action } from "../src/components/ui/Form";
export default function RootLayout() {
  return (
    <AccountProvider>
      <Gate />
    </AccountProvider>
  );
}
function Gate() {
  const { session, loading, error, retry } = useAccount();
  if (backendConfig.mode === "invalid")
    return (
      <Screen title="Backend setup incomplete" demo={false}>
        <Body>
          Set both EXPO_PUBLIC_SUPABASE_URL and
          EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY using .env.example, then restart
          Expo. Use HTTPS for a hosted project.
        </Body>
      </Screen>
    );
  if (!supabase)
    return (
      <JournalFrame demo>
        <Stack screenOptions={{ headerShown: false }} />
      </JournalFrame>
    );
  if (loading)
    return (
      <Screen title="Opening your training" demo={false}>
        <Body>Restoring your account…</Body>
      </Screen>
    );
  if (error)
    return (
      <Screen title="Account unavailable" demo={false}>
        <Body>Could not restore your account.</Body>
        <Action title="Retry" onPress={retry} />
      </Screen>
    );
  if (!session) return <SignInScreen />;
  return (
    <ProfileScreen key={session.user.id}>
      <PlannerProvider>
        <Stack screenOptions={{ headerShown: false }} />
      </PlannerProvider>
    </ProfileScreen>
  );
}
