import { Screen, Card, Body } from "../../src/components/ui/Screen";
import { demoSessions } from "../../src/features/calendar/sessions";
export default function Today() {
  return (
    <Screen title="A clear view of today">
      <Card title="Your training">
        <Body>
          Example week for exploring the app. No activity has been recorded.
        </Body>
      </Card>
      {demoSessions.map((session) => (
        <Card key={session.id} title={session.title}>
          <Body>
            {session.day} · {session.detail}
          </Body>
          <Body>Status: planned</Body>
        </Card>
      ))}
    </Screen>
  );
}
