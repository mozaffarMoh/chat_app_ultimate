import { expect, test } from "@playwright/test";
import { makeFriends, messages, newUserPage, openChat, sendText } from "./helpers";

test("real-time messaging between two users with unread counts and read receipts", async ({ browser }) => {
  const alice = await newUserPage(browser, "Alice");
  const bob = await newUserPage(browser, "Bob");
  await makeFriends(alice, bob);

  // Alice sees Bob online and opens the chat
  await alice.page.reload();
  await openChat(alice.page, bob.user.username);
  await expect(alice.page.getByText("online", { exact: true })).toBeVisible();

  await sendText(alice.page, "Hi Bob! 👋");
  await expect(messages(alice.page).last()).toContainText("Hi Bob! 👋");
  await expect(messages(alice.page).last().getByLabel("Sent")).toBeVisible();

  // Bob gets an unread badge without refreshing
  const bobsAliceRow = bob.page.getByTestId("conversation-item").filter({ hasText: alice.user.username });
  await expect(bobsAliceRow.getByTestId("unread-badge")).toHaveText("1");

  await openChat(bob.page, alice.user.username);
  await expect(messages(bob.page).last()).toContainText("Hi Bob! 👋");
  await expect(bobsAliceRow.getByTestId("unread-badge")).toBeHidden();

  // Alice sees the read receipt live
  await expect(messages(alice.page).last().getByLabel("Read")).toBeVisible();

  // Bob replies (multi-line with Shift+Enter); Alice receives it live
  const box = bob.page.getByRole("textbox", { name: "Message" });
  await box.fill("Line one");
  await box.press("Shift+Enter");
  await box.pressSequentially("Line two");
  await box.press("Enter");
  await expect(messages(alice.page).last()).toContainText("Line one\nLine two");

  // Third user (also Alice's friend) must not receive their messages
  const carol = await newUserPage(browser, "Carol");
  await makeFriends(alice, carol);
  await openChat(carol.page, alice.user.username);
  await expect(carol.page.getByText("No messages yet")).toBeVisible();

  await Promise.all([alice.context.close(), bob.context.close(), carol.context.close()]);
});

test("editing and deleting a message syncs to the other user", async ({ browser }) => {
  const alice = await newUserPage(browser, "Eve");
  const bob = await newUserPage(browser, "Frank");
  await makeFriends(alice, bob);
  await alice.page.reload();
  await openChat(alice.page, bob.user.username);
  await bob.page.reload();
  await openChat(bob.page, alice.user.username);

  await sendText(alice.page, "typo mesage");
  await expect(messages(bob.page).last()).toContainText("typo mesage");

  // Edit
  await messages(alice.page).last().getByRole("button", { name: "Message options" }).click();
  await alice.page.getByRole("menuitem", { name: "Edit" }).click();
  await expect(alice.page.getByText("Editing message")).toBeVisible();
  await alice.page.getByRole("textbox", { name: "Message" }).fill("fixed message");
  await alice.page.keyboard.press("Enter");
  await expect(messages(bob.page).last()).toContainText("fixed message");
  await expect(messages(bob.page).last()).toContainText("edited");

  // Bob can only reply to / react to Alice's message, not edit or delete it
  await messages(bob.page).last().getByRole("button", { name: "Message options" }).click();
  await expect(bob.page.getByRole("menuitem", { name: "Reply" })).toBeVisible();
  await expect(bob.page.getByRole("menuitem", { name: "Edit" })).toHaveCount(0);
  await expect(bob.page.getByRole("menuitem", { name: "Delete" })).toHaveCount(0);
  await bob.page.keyboard.press("Escape");

  // Delete
  await messages(alice.page).last().getByRole("button", { name: "Message options" }).click();
  await alice.page.getByRole("menuitem", { name: "Delete" }).click();
  await alice.page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
  await expect(messages(bob.page)).toHaveCount(0);
  await expect(messages(alice.page)).toHaveCount(0);

  await Promise.all([alice.context.close(), bob.context.close()]);
});

test("voice message is recorded, sent and playable on the other side", async ({ browser }) => {
  const alice = await newUserPage(browser, "Vic");
  const bob = await newUserPage(browser, "Wes");
  await makeFriends(alice, bob);
  await alice.page.reload();
  await openChat(alice.page, bob.user.username);

  await alice.page.getByRole("button", { name: "Record voice message" }).click();
  await expect(alice.page.getByTestId("recording-time")).toContainText("00:01", { timeout: 5000 });
  await alice.page.waitForTimeout(800);
  await alice.page.getByRole("button", { name: "Send voice message" }).click();

  await openChat(bob.page, alice.user.username);
  const voice = messages(bob.page).last();
  await expect(voice.getByRole("button", { name: "Play voice message" })).toBeVisible();
  await expect(voice).toContainText(/00:0[12]/);
  const src = await voice.locator("audio").getAttribute("src");
  expect(src).toMatch(/^data:audio\/(webm|mp4|ogg)/);

  await Promise.all([alice.context.close(), bob.context.close()]);
});

test("saved messages, search and loading older messages", async ({ browser }) => {
  const alice = await newUserPage(browser, "Sam");
  const bob = await newUserPage(browser, "Tia");
  await makeFriends(alice, bob);

  // Notes to self
  await alice.page.getByText("Saved messages").click();
  await expect(alice.page.getByTestId("chat-title")).toHaveText("Saved messages");
  await expect(alice.page.getByRole("button", { name: "Voice call" })).toHaveCount(0);
  await sendText(alice.page, "remember the milk");
  await expect(messages(alice.page)).toHaveCount(1);

  // Search (special regex characters must not break it)
  await alice.page.getByLabel("Search friends").fill("Tia");
  await expect(alice.page.getByTestId("conversation-item").filter({ hasText: bob.user.username })).toBeVisible();
  await alice.page.getByLabel("Search friends").fill("T.*(");
  await expect(alice.page.getByText(/No friends found/)).toBeVisible();
  await alice.page.getByLabel("Clear search").click();

  // Pagination: 35 messages -> first page of 30, then load earlier
  await openChat(alice.page, bob.user.username);
  const token = await alice.page.evaluate(() => localStorage.getItem("chatapp.token"));
  const bobId = alice.page.url().split("/chat/")[1];
  for (let i = 1; i <= 35; i++) {
    const res = await alice.page.request.post(`${process.env.E2E_API_URL}/conversations/${bobId}/messages`, {
      headers: { Authorization: `Bearer ${token}` },
      data: { text: `bulk ${i}` },
    });
    expect(res.ok()).toBeTruthy();
  }
  await bob.page.reload();
  await openChat(bob.page, alice.user.username);
  await expect(messages(bob.page)).toHaveCount(30);
  await expect(messages(bob.page).last()).toContainText("bulk 35");
  await bob.page.getByRole("button", { name: "Load earlier messages" }).click();
  await expect(messages(bob.page)).toHaveCount(35);
  await expect(messages(bob.page).first()).toContainText("bulk 1");
  await expect(bob.page.getByRole("button", { name: "Load earlier messages" })).toHaveCount(0);

  await Promise.all([alice.context.close(), bob.context.close()]);
});
