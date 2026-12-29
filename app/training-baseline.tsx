import { useRouter } from "expo-router";
import { TrainingBaselineScreen } from "../src/features/baseline/TrainingBaselineScreen";
export default function TrainingBaselineRoute() {
  const router = useRouter();
  return (
    <TrainingBaselineScreen
      onBack={() => (router.canGoBack() ? router.back() : router.replace("/"))}
    />
  );
}
