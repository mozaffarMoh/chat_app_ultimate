import { expect, test } from "@playwright/test";
import { login, register, uniqueUser } from "./helpers";

test("guest is sent to the welcome page and old URLs redirect", async ({ page }) => {
  await page.goto("");
  await expect(page).toHaveURL(/\/welcome$/);
  await expect(page.getByRole("link", { name: "Get started" })).toBeVisible();
  await page.goto("sign-up");
  await expect(page).toHaveURL(/\/register$/);
});

test("register, log out, log back in", async ({ page }) => {
  const user = uniqueUser("Ann");
  await register(page, user);

  await page.reload(); // session survives reload
  await expect(page.getByTestId("me-name")).toHaveText(user.username);

  await page.getByRole("button", { name: "Account menu" }).click();
  await page.getByRole("menuitem", { name: "Log out" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Log out" }).click();
  await expect(page).toHaveURL(/\/welcome$/);

  await page.goto("login");
  await page.getByLabel("Email").fill(user.email);
  await page.getByLabel("Password", { exact: true }).fill("wrong-password");
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.getByRole("alert")).toContainText(/invalid email or password/i);

  await login(page, user);
});

test("duplicate email is rejected with a clear message", async ({ page }) => {
  const user = uniqueUser("Dup");
  await register(page, user);
  await page.evaluate(() => localStorage.clear());
  await page.goto("register");
  await page.getByLabel("Username").fill("Someone else");
  await page.getByLabel("Email").fill(user.email);
  await page.getByLabel("Password", { exact: true }).fill("secret123");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("alert")).toContainText(/already/i);
});

test("update profile and delete account", async ({ page }) => {
  const user = uniqueUser("Pat");
  await register(page, user);

  await page.getByRole("button", { name: "Edit profile" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Username").fill("Pat Renamed");
  await dialog.getByLabel("Current password").fill(user.password);
  await dialog.getByLabel("New password").fill("newsecret456");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(page.getByTestId("me-name")).toHaveText("Pat Renamed");

  await page.getByRole("button", { name: "Account menu" }).click();
  await page.getByRole("menuitem", { name: "Log out" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Log out" }).click();
  await login(page, { ...user, username: "Pat Renamed", password: "newsecret456" });

  await page.getByRole("button", { name: "Account menu" }).click();
  await page.getByRole("menuitem", { name: "Delete account" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete account" }).click();
  await expect(page).toHaveURL(/\/welcome$/);

  await page.goto("login");
  await page.getByLabel("Email").fill(user.email);
  await page.getByLabel("Password", { exact: true }).fill("newsecret456");
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.getByRole("alert")).toBeVisible();
});
