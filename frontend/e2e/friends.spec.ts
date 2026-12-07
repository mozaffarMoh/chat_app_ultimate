import { expect, test } from "@playwright/test";
import { messages, newUserPage, openChat, sendText } from "./helpers";

const SHOTS = process.env.E2E_SCREENSHOTS;

test("people stay hidden until a friend request is accepted; unfriending hides them again", async ({ browser }) => {
  const ali = await newUserPage(browser, "Ali");
  const badr = await newUserPage(browser, "Badr");

  // A new account sees no one, only a way to find people
  await expect(ali.page.getByText("No friends yet")).toBeVisible();
  await expect(ali.page.getByTestId("conversation-item").filter({ hasText: badr.user.username })).toHaveCount(0);
  if (SHOTS) await ali.page.screenshot({ path: `${SHOTS}/no-friends.png` });

  // Ali finds Badr by name; the result shows no email
  await ali.page.getByRole("button", { name: "Find people" }).click();
  const dialog = ali.page.getByRole("dialog");
  await dialog.getByLabel("Find people by name or email").fill(badr.user.username);
  const row = dialog.getByTestId("person-row").filter({ hasText: badr.user.username });
  await expect(row).toBeVisible();
  await expect(row).not.toContainText("@");
  await row.getByRole("button", { name: "Add friend" }).click();
  await expect(row.getByRole("button", { name: "Cancel request" })).toBeVisible();
  if (SHOTS) await ali.page.screenshot({ path: `${SHOTS}/search.png` });

  // Exact email also finds him
  await dialog.getByLabel("Find people by name or email").fill(badr.user.email.toUpperCase());
  await expect(dialog.getByTestId("person-row").filter({ hasText: badr.user.username })).toBeVisible();
  await dialog.getByRole("button", { name: "Done" }).click();

  // Badr is told live, with a badge, and accepts from the Requests tab
  await expect(badr.page.getByText(`${ali.user.username} sent you a friend request.`)).toBeVisible();
  await expect(badr.page.getByTestId("requests-badge")).toContainText("1");
  await badr.page.getByRole("button", { name: "Friends and requests" }).click();
  const badrDialog = badr.page.getByRole("dialog");
  await expect(badrDialog.getByRole("tab", { name: /Requests/, selected: true })).toBeVisible();
  if (SHOTS) await badr.page.screenshot({ path: `${SHOTS}/requests.png` });
  await badrDialog.getByRole("button", { name: `Accept ${ali.user.username}` }).click();
  await expect(badrDialog.getByText("No pending requests.")).toBeVisible();
  await badrDialog.getByRole("button", { name: "Done" }).click();

  // Both now see each other, without reloading
  await expect(ali.page.getByText(`${badr.user.username} accepted your friend request.`)).toBeVisible();
  await openChat(ali.page, badr.user.username);
  await expect(ali.page.getByText("online", { exact: true })).toBeVisible();
  await openChat(badr.page, ali.user.username);
  await sendText(ali.page, "Marhaba!");
  await expect(messages(badr.page).last()).toContainText("Marhaba!");

  // Badr removes Ali; Ali's open chat closes off and the list drops Badr
  await badr.page.getByRole("button", { name: "Menu", exact: true }).click();
  await badr.page.getByRole("menuitem", { name: "Remove friend" }).click();
  await badr.page.getByRole("dialog").getByRole("button", { name: "Remove friend" }).click();
  await expect(badr.page.getByTestId("conversation-item").filter({ hasText: ali.user.username })).toHaveCount(0);
  await expect(ali.page.getByTestId("chat-unavailable")).toHaveText("You're not friends with this person yet.");
  await expect(ali.page.getByTestId("conversation-item").filter({ hasText: badr.user.username })).toHaveCount(0);

  await Promise.all([ali.context.close(), badr.context.close()]);
});
