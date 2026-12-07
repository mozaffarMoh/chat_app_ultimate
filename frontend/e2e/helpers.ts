import { expect, type Browser, type Page } from "@playwright/test";

let counter = 0;

export function uniqueUser(name: string) {
  counter += 1;
  const tag = `${Date.now().toString(36)}${counter}`;
  return { username: `${name} ${tag}`, email: `${name.toLowerCase()}.${tag}@example.com`, password: "secret123" };
}

export type TestUser = ReturnType<typeof uniqueUser>;

export async function register(page: Page, user: TestUser) {
  await page.goto("register");
  await page.getByLabel("Username").fill(user.username);
  await page.getByLabel("Email").fill(user.email);
  await page.getByLabel("Password", { exact: true }).fill(user.password);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByTestId("me-name")).toHaveText(user.username);
  await expect(page.getByText("Connected")).toBeVisible();
}

export async function login(page: Page, user: TestUser) {
  await page.goto("login");
  await page.getByLabel("Email").fill(user.email);
  await page.getByLabel("Password", { exact: true }).fill(user.password);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.getByTestId("me-name")).toHaveText(user.username);
}

/** A fresh browser context (separate localStorage = separate user). */
export async function newUserPage(browser: Browser, name: string) {
  const context = await browser.newContext();
  const page = await context.newPage();
  const user = uniqueUser(name);
  await register(page, user);
  return { page, user, context };
}

type Session = { page: Page };

async function apiAs(page: Page) {
  const token = await page.evaluate(() => localStorage.getItem("chatapp.token"));
  const headers = { Authorization: `Bearer ${token}` };
  const api = process.env.E2E_API_URL;
  const me = await (await page.request.get(`${api}/auth/me`, { headers })).json();
  return {
    id: me.user._id as string,
    post: (path: string, data: unknown) => page.request.post(`${api}${path}`, { headers, data }),
  };
}

/** Makes two signed-in users friends through the API (a requests, b's counter-request accepts). */
export async function makeFriends(a: Session, b: Session) {
  const [apiA, apiB] = await Promise.all([apiAs(a.page), apiAs(b.page)]);
  expect((await apiA.post("/friends/requests", { userId: apiB.id })).ok()).toBe(true);
  expect((await (await apiB.post("/friends/requests", { userId: apiA.id })).json()).status).toBe("accepted");
}

export async function openChat(page: Page, username: string) {
  await page.getByRole("list", { name: "Conversations" }).getByText(username, { exact: true }).click();
  await expect(page.getByTestId("chat-title")).toHaveText(username);
}

export async function sendText(page: Page, text: string) {
  await page.getByRole("textbox", { name: "Message" }).fill(text);
  await page.keyboard.press("Enter");
}

export const messages = (page: Page) => page.getByTestId("message");
