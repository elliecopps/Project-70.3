import { useRouter } from "expo-router";
import { TrainingBenchmarksScreen } from "../src/features/benchmarks/TrainingBenchmarksScreen";

export default function TrainingBenchmarksRoute() {
  const router = useRouter();
  return (
    <TrainingBenchmarksScreen
      onBack={() => (router.canGoBack() ? router.back() : router.replace("/"))}
    />
  );
}
