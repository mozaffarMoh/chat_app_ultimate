import { expect, test } from "@playwright/test";
import { makeFriends, messages, newUserPage, openChat, sendText } from "./helpers";

const SHOTS = process.env.E2E_SCREENSHOTS;

test("react to messages with emoji; reactions sync live and toggle", async ({ browser }) => {
  const alice = await newUserPage(browser, "Rana");
  const bob = await newUserPage(browser, "Omar");
  await makeFriends(alice, bob);
  await alice.page.reload();
  await openChat(alice.page, bob.user.username);
  await bob.page.reload();
  await openChat(bob.page, alice.user.username);

  await sendText(alice.page, "We won the match!");
  const bobsCopy = messages(bob.page).last();
  await expect(bobsCopy).toContainText("We won the match!");

  // Bob reacts from the hover toolbar
  await bobsCopy.hover();
  await bobsCopy.getByRole("button", { name: "React", exact: true }).click();
  await bob.page.getByRole("button", { name: "React with ❤️" }).click();
  const alicesReactions = messages(alice.page).last().getByTestId("reactions");
  await expect(alicesReactions).toContainText("❤️");

  // Alice adds the same emoji from the menu -> count 2
  await messages(alice.page).last().getByRole("button", { name: "Message options" }).click();
  await alice.page.getByRole("menu").getByRole("button", { name: "React with ❤️" }).click();
  await expect(messages(bob.page).last().getByTestId("reactions")).toContainText("❤️2");
  if (SHOTS) await alice.page.screenshot({ path: `${SHOTS}/reactions.png` });

  // Bob switches to 😂 (replaces his heart)
  await bobsCopy.hover();
  await bobsCopy.getByRole("button", { name: "React", exact: true }).click();
  await bob.page.getByRole("button", { name: "React with 😂" }).click();
  await expect(alicesReactions).toContainText("❤️");
  await expect(alicesReactions).toContainText("😂");
  await expect(alicesReactions).not.toContainText("2");

  // Tapping my own chip removes my reaction
  await alicesReactions.getByRole("button", { name: /❤️/ }).click();
  await expect(messages(bob.page).last().getByTestId("reactions")).not.toContainText("❤️");

  // Reactions survive a reload
  await bob.page.reload();
  await expect(messages(bob.page).last().getByTestId("reactions")).toContainText("😂");
});

test("reply to a message, jump to the original, and quotes follow edits/deletes", async ({ browser }) => {
  const alice = await newUserPage(browser, "Hala");
  const bob = await newUserPage(browser, "Sami");
  await makeFriends(alice, bob);
  await alice.page.reload();
  await openChat(alice.page, bob.user.username);
  await bob.page.reload();
  await openChat(bob.page, alice.user.username);

  await sendText(alice.page, "Are you coming tonight?");
  await sendText(alice.page, "Dinner is at 8");
  await expect(messages(bob.page)).toHaveCount(2);

  // Bob replies to the first message
  const first = messages(bob.page).first();
  await first.hover();
  await first.getByRole("button", { name: "Reply", exact: true }).click();
  await expect(bob.page.getByTestId("reply-preview")).toContainText("Replying to " + alice.user.username);
  await expect(bob.page.getByTestId("reply-preview")).toContainText("Are you coming tonight?");
  if (SHOTS) await bob.page.screenshot({ path: `${SHOTS}/replying.png` });
  await sendText(bob.page, "Yes, see you there");
  await expect(bob.page.getByTestId("reply-preview")).toHaveCount(0);

  // Alice sees the reply with the quote, live
  const reply = messages(alice.page).last();
  await expect(reply).toContainText("Yes, see you there");
  await expect(reply.getByRole("button", { name: "Go to the original message" })).toContainText("You");
  await expect(reply.getByRole("button", { name: "Go to the original message" })).toContainText("Are you coming tonight?");
  if (SHOTS) await alice.page.screenshot({ path: `${SHOTS}/reply.png` });

  // Clicking the quote scrolls to the original
  await reply.getByRole("button", { name: "Go to the original message" }).click();
  await expect(messages(alice.page).first()).toBeInViewport();

  // Escape cancels a reply in progress
  const second = messages(bob.page).nth(1);
  await second.hover();
  await second.getByRole("button", { name: "Reply", exact: true }).click();
  await bob.page.getByRole("textbox", { name: "Message" }).press("Escape");
  await expect(bob.page.getByTestId("reply-preview")).toHaveCount(0);

  // Editing the original updates the quote for both
  await messages(alice.page).first().getByRole("button", { name: "Message options" }).click();
  await alice.page.getByRole("menuitem", { name: "Edit" }).click();
  await alice.page.getByRole("textbox", { name: "Message" }).fill("Are you coming tonight? 🙂");
  await alice.page.keyboard.press("Enter");
  await expect(messages(bob.page).last()).toContainText("Are you coming tonight? 🙂");

  // Deleting the original removes the quote but keeps the reply
  await messages(alice.page).first().getByRole("button", { name: "Message options" }).click();
  await alice.page.getByRole("menuitem", { name: "Delete" }).click();
  await alice.page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
  await expect(messages(bob.page)).toHaveCount(2);
  await expect(messages(bob.page).last()).toContainText("Yes, see you there");
  await expect(messages(bob.page).last().getByRole("button", { name: "Go to the original message" })).toHaveCount(0);
});
