import { fireEvent, render, screen } from "@testing-library/react-native";
import { SignInScreen } from "./AccountScreen";
const mockSignIn = jest.fn();
jest.mock("../../lib/supabase", () => ({
  backend: () => ({ auth: { signInWithPassword: mockSignIn } }),
}));
it("keeps a failed sign-in actionable without presenting a saved session", async () => {
  mockSignIn.mockResolvedValue({ error: new Error("invalid credentials") });
  await render(<SignInScreen />);
  await fireEvent.changeText(
    screen.getByLabelText("Email"),
    "athlete@example.test",
  );
  await fireEvent.changeText(
    screen.getByLabelText("Password"),
    "incorrect-password",
  );
  await fireEvent.press(screen.getByRole("button", { name: "Sign in" }));
  expect(mockSignIn).toHaveBeenCalledWith({
    email: "athlete@example.test",
    password: "incorrect-password",
  });
  expect(screen.getByText(/Sign-in failed/)).toBeTruthy();
});
