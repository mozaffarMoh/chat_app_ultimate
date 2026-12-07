import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AxiosError, AxiosHeaders } from "axios";
import { AuthProvider } from "../auth/AuthContext";
import { PreferencesProvider } from "../preferences/PreferencesContext";
import { authApi } from "../api/endpoints";
import LoginPage from "./LoginPage";

vi.mock("../components/GoogleSignIn", () => ({ GoogleSignIn: () => null }));

function renderPage() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <PreferencesProvider>
        <MemoryRouter>
          <AuthProvider>
            <LoginPage />
          </AuthProvider>
        </MemoryRouter>
      </PreferencesProvider>
    </QueryClientProvider>,
  );
}

describe("LoginPage", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it("validates fields before calling the API", async () => {
    const login = vi.spyOn(authApi, "login");
    renderPage();
    await userEvent.type(screen.getByLabelText(/email/i), "not-an-email");
    await userEvent.click(screen.getByRole("button", { name: /log in/i }));
    expect(await screen.findByText("Enter a valid email address")).toBeInTheDocument();
    expect(screen.getByText("Password is required")).toBeInTheDocument();
    expect(login).not.toHaveBeenCalled();
  });

  it("shows the server error message", async () => {
    const response = { status: 401, data: { message: "Invalid email or password" }, statusText: "", headers: {}, config: { headers: new AxiosHeaders() } };
    vi.spyOn(authApi, "login").mockRejectedValue(new AxiosError("401", "ERR", undefined, undefined, response));
    renderPage();
    await userEvent.type(screen.getByLabelText(/email/i), "a@b.io");
    await userEvent.type(screen.getByLabelText(/^password/i), "secret1");
    await userEvent.click(screen.getByRole("button", { name: /log in/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Invalid email or password");
  });

  it("stores the token on success", async () => {
    vi.spyOn(authApi, "login").mockResolvedValue({
      token: "jwt-123",
      user: { _id: "1", username: "Ann", email: "a@b.io", profilePhoto: "", isGoogle: false },
    });
    renderPage();
    await userEvent.type(screen.getByLabelText(/email/i), " a@b.io ");
    await userEvent.type(screen.getByLabelText(/^password/i), "secret1");
    await userEvent.click(screen.getByRole("button", { name: /log in/i }));
    await vi.waitFor(() => expect(localStorage.getItem("chatapp.token")).toBe("jwt-123"));
    expect(authApi.login).toHaveBeenCalledWith("a@b.io", "secret1");
  });
});
