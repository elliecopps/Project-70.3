import { Modal } from "react-native";
import { useEffect, useState } from "react";
import { backend } from "../../lib/supabase";
import { Body, Card, JournalFrame, Screen } from "../../components/ui/Screen";
import { Action, Field, Notice } from "../../components/ui/Form";
import {
  credentialsSchema,
  friendlyError,
  Profile,
  profileSchema,
} from "./model";
import { useAccount } from "./AccountProvider";
import { TrainingDataExport } from "./TrainingDataExport";
import { ProfileProvider } from "./ProfileContext";

export function SignInScreen() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function signIn() {
    setBusy(true);
    setMessage("");
    try {
      const values = credentialsSchema
        .pick({ email: true })
        .parse({ email: email.trim() });
      if (!password) {
        setMessage("Enter your password.");
        return;
      }
      const { error } = await backend().auth.signInWithPassword({
        ...values,
        password,
      });
      if (error)
        setMessage(
          "Sign-in failed. Check your email and password, or ask the administrator for an invitation.",
        );
    } catch (error) {
      setMessage(friendlyError(error));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Screen
      title="Your training, together"
      demo={false}
      eyebrow="PRIVATE TRAINING JOURNAL"
    >
      <Card title="Sign in">
        <Body>
          Use your invited athlete account. Your plans and activity records are
          private to you.
        </Body>
        <Field
          label="Email"
          value={email}
          onChangeText={setEmail}
          keyboardType="email-address"
          autoComplete="email"
        />
        <Field
          label="Password"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoComplete="current-password"
        />
        <Action
          title={busy ? "Signing in…" : "Sign in"}
          onPress={() => void signIn()}
          disabled={busy}
        />
        <Notice>{message}</Notice>
        <Body>
          Need access or a password reset? Contact the project administrator.
          Public self-service registration comes later.
        </Body>
      </Card>
    </Screen>
  );
}
export function ProfileScreen({ children }: { children: React.ReactNode }) {
  const { session } = useAccount();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [editing, setEditing] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const userId = session?.user.id;
  useEffect(() => {
    if (!userId) return;
    let active = true;
    backend()
      .from("athlete_profiles")
      .select("*")
      .eq("user_id", userId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!active) return;
        if (error) {
          setError("Your profile could not be loaded. Retry when connected.");
          setLoaded(true);
          return;
        }
        const parsed = profileSchema.safeParse(data);
        if (data && !parsed.success)
          setError("Your profile needs repair. Contact the administrator.");
        else setProfile(parsed.success ? parsed.data : null);
        setLoaded(true);
      });
    return () => {
      active = false;
    };
  }, [userId, attempt]);
  if (!loaded)
    return (
      <Screen title="Loading your profile" demo={false}>
        <Body>Please wait…</Body>
      </Screen>
    );
  if (error)
    return (
      <Screen title="Profile unavailable" demo={false}>
        <Notice>{error}</Notice>
        <Action
          title="Retry"
          onPress={() => {
            setLoaded(false);
            setError("");
            setAttempt(attempt + 1);
          }}
        />
        <SignOut />
      </Screen>
    );
  if (!profile || editing)
    return (
      <ProfileForm
        initial={profile}
        onSaved={(value) => {
          setProfile(value);
          setEditing(false);
        }}
      />
    );
  return (
    <>
      <ProfileProvider
        settings={{
          time_zone: profile.time_zone,
          pool_length_m: profile.pool_length_m,
        }}
      >
        <JournalFrame
          account={{
            name: profile.display_name,
            open: () => setAccountOpen(true),
          }}
        >
          {children}
        </JournalFrame>
      </ProfileProvider>
      <Modal
        visible={accountOpen}
        onRequestClose={() => setAccountOpen(false)}
        animationType="slide"
      >
        <Screen title="Account settings" demo={false}>
          <Body>
            {profile.display_name} · {profile.time_zone}
          </Body>
          <Action
            title="Edit athlete profile"
            onPress={() => {
              setAccountOpen(false);
              setEditing(true);
            }}
          />
          <TrainingDataExport key={userId} expectedUserId={userId} />
          <SignOut />
          <Action
            title="Close account settings"
            onPress={() => setAccountOpen(false)}
            variant="quiet"
          />
        </Screen>
      </Modal>
    </>
  );
}
export function SignOut() {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function signOut() {
    setBusy(true);
    setError("");
    try {
      const { error } = await backend().auth.signOut();
      if (error) throw error;
    } catch {
      setError("Could not sign out. Check your connection and retry.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Action title="Sign out" onPress={() => void signOut()} disabled={busy} />
      <Notice>{error}</Notice>
    </>
  );
}
function ProfileForm({
  initial,
  onSaved,
}: {
  initial: Profile | null;
  onSaved: (value: Profile) => void;
}) {
  const { session } = useAccount();
  const [name, setName] = useState(initial?.display_name ?? "");
  const [zone, setZone] = useState(
    initial?.time_zone ?? Intl.DateTimeFormat().resolvedOptions().timeZone,
  );
  const [unit, setUnit] = useState<string>(initial?.unit_system ?? "metric");
  const [pool, setPool] = useState(String(initial?.pool_length_m ?? 25));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function save() {
    if (!session) return;
    setBusy(true);
    setError("");
    try {
      const profile = profileSchema.parse({
        user_id: session.user.id,
        display_name: name,
        time_zone: zone,
        unit_system: unit,
        pool_length_m: Number(pool),
      });
      const result = initial
        ? await backend()
            .from("athlete_profiles")
            .update({
              display_name: profile.display_name,
              time_zone: profile.time_zone,
              unit_system: profile.unit_system,
              pool_length_m: profile.pool_length_m,
            })
            .eq("user_id", session.user.id)
            .select()
            .single()
        : await backend()
            .from("athlete_profiles")
            .insert(profile)
            .select()
            .single();
      if (result.error) throw result.error;
      onSaved(profileSchema.parse(result.data));
    } catch (error) {
      setError(friendlyError(error));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Screen title={initial ? "Edit profile" : "Welcome, athlete"} demo={false}>
      <Body>
        Set your preferences. Each athlete starts with an empty personal
        training calendar.
      </Body>
      <Field
        label="Display name"
        value={name}
        onChangeText={setName}
        autoCapitalize="words"
      />
      <Field label="IANA timezone" value={zone} onChangeText={setZone} />
      <Field
        label="Units (metric or imperial)"
        value={unit}
        onChangeText={setUnit}
      />
      <Field
        label="Pool length in meters (25 or 50)"
        value={pool}
        onChangeText={setPool}
        keyboardType="number-pad"
      />
      <Action
        title={busy ? "Saving…" : "Save profile"}
        onPress={() => void save()}
        disabled={busy}
      />
      <Notice>{error}</Notice>
      <SignOut />
    </Screen>
  );
}
