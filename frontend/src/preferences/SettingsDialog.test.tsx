import { describe, expect, it, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useTheme } from "@mui/material";
import { LANGUAGE_STORAGE_KEY } from "../i18n";
import { PREFERENCES_STORAGE_KEY, PreferencesProvider } from "./PreferencesContext";
import { SettingsDialog } from "./SettingsDialog";

function ThemeProbe() {
  const theme = useTheme();
  return <output data-testid="probe">{`${theme.palette.mode}|${theme.direction}|${theme.palette.primary.main}`}</output>;
}

function renderDialog() {
  return render(
    <PreferencesProvider>
      <SettingsDialog open onClose={() => undefined} />
      <ThemeProbe />
    </PreferencesProvider>,
  );
}

describe("SettingsDialog", () => {
  beforeEach(() => localStorage.clear());

  it("switches the UI to Arabic with a right-to-left layout and remembers it", async () => {
    renderDialog();
    await userEvent.click(screen.getByRole("button", { name: "العربية" }));

    expect(await screen.findByRole("heading", { name: "الإعدادات" })).toBeInTheDocument();
    expect(document.documentElement).toHaveAttribute("dir", "rtl");
    expect(document.documentElement).toHaveAttribute("lang", "ar");
    expect(screen.getByTestId("probe")).toHaveTextContent("|rtl|");
    expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe("ar");

    await userEvent.click(screen.getByRole("button", { name: "English" }));
    expect(document.documentElement).toHaveAttribute("dir", "ltr");
  });

  it("changes theme mode and accent color and persists them", async () => {
    renderDialog();
    await userEvent.click(screen.getByRole("button", { name: /light/i }));
    expect(screen.getByTestId("probe")).toHaveTextContent(/^light\|ltr\|/);

    await userEvent.click(screen.getByRole("radio", { name: "Rose" }));
    expect(screen.getByRole("radio", { name: "Rose" })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByTestId("probe")).toHaveTextContent("light|ltr|#e11d48");

    await userEvent.click(screen.getByRole("button", { name: /dark/i }));
    expect(screen.getByTestId("probe")).toHaveTextContent("dark|ltr|#fb7185");
    expect(JSON.parse(localStorage.getItem(PREFERENCES_STORAGE_KEY)!)).toEqual({ themeMode: "dark", accent: "rose" });
  });
});
