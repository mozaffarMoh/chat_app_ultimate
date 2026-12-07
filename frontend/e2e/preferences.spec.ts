import { expect, test } from "@playwright/test";
import { messages, newUserPage, sendText } from "./helpers";

const SHOTS = process.env.E2E_SCREENSHOTS; // optional directory for visual review

test("language, theme and 12-hour time preferences", async ({ browser }) => {
  const { page } = await newUserPage(browser, "Lina");

  await page.getByText("Saved messages").click();
  await sendText(page, "Hello — مرحبا");
  // 12-hour clock, e.g. "3:05 PM"
  await expect(messages(page).last()).toContainText(/\b\d{1,2}:\d{2} (AM|PM)\b/);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/en-dark.png` });

  await page.getByRole("button", { name: "Account menu" }).click();
  await page.getByRole("menuitem", { name: "Settings" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Light" }).click();
  await dialog.getByRole("radio", { name: "Teal" }).click();
  await dialog.getByRole("button", { name: "العربية" }).click();

  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.locator("html")).toHaveAttribute("data-color-scheme", "light");
  await expect(dialog.getByRole("heading", { name: "الإعدادات" })).toBeVisible();
  if (SHOTS) await dialog.screenshot({ path: `${SHOTS}/settings-ar.png` });
  await dialog.getByRole("button", { name: "تم" }).click();

  await expect(page.getByTestId("chat-title")).toHaveText("الرسائل المحفوظة");
  await expect(messages(page).last()).toContainText(/\d{1,2}:\d{2} (ص|م)/);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/ar-light.png` });

  // Preferences survive a reload
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByRole("textbox", { name: "الرسالة" })).toBeVisible();

  // Guest screens have a quick switch too
  await page.context().clearCookies();
  await page.evaluate(() => localStorage.removeItem("chatapp.token"));
  await page.goto("welcome");
  await expect(page.getByRole("link", { name: "ابدأ الآن" })).toBeVisible();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/welcome-ar-light.png` });
  await page.getByRole("button", { name: "تغيير اللغة" }).click();
  await expect(page.getByRole("link", { name: "Get started" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/welcome-en-light.png` });
});
