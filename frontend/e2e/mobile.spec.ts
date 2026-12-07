import { expect, test } from "@playwright/test";
import { makeFriends, newUserPage, openChat } from "./helpers";

test.use({ viewport: { width: 390, height: 844 } });

test("mobile layout shows list and chat one at a time", async ({ browser }) => {
  const bob = await newUserPage(browser, "Mo");
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  const { register, uniqueUser } = await import("./helpers");
  await register(page, uniqueUser("Mia"));
  await makeFriends({ page }, bob);

  await openChat(page, bob.user.username);
  await expect(page.getByRole("list", { name: "Conversations" })).toBeHidden();
  await page.getByRole("button", { name: "Back to conversations" }).click();
  await expect(page.getByRole("list", { name: "Conversations" })).toBeVisible();

  // Browser back button works too
  await openChat(page, bob.user.username);
  await page.goBack();
  await expect(page.getByRole("list", { name: "Conversations" })).toBeVisible();

  await Promise.all([ctx.close(), bob.context.close()]);
});
