import { expect, test, type Page } from "@playwright/test";
import { makeFriends, newUserPage, openChat } from "./helpers";

const status = (page: Page) => page.getByTestId("call-status");

/** True once the remote media element is actually receiving data. */
const remoteMediaFlowing = (page: Page) =>
  page.evaluate(() => {
    const els = [...document.querySelectorAll<HTMLMediaElement>('[aria-label="Call"] video, [aria-label="Call"] audio')];
    return els.some((el) => el.srcObject && !(el as HTMLVideoElement).muted && el.readyState >= 2);
  });

/** Records every stream handed out by getUserMedia so we can check they get stopped. */
const trackMediaStreams = () => {
  const streams: MediaStream[] = [];
  (window as unknown as { __streams: MediaStream[] }).__streams = streams;
  const original = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
  navigator.mediaDevices.getUserMedia = async (constraints) => {
    const stream = await original(constraints);
    streams.push(stream);
    return stream;
  };
};

const liveTrackCount = (page: Page) =>
  page.evaluate(() =>
    (window as unknown as { __streams: MediaStream[] }).__streams.flatMap((s) => s.getTracks()).filter((t) => t.readyState === "live").length,
  );

test("video call: ring, accept, media flows both ways, hang up", async ({ browser }) => {
  const alice = await newUserPage(browser, "Cal");
  const bob = await newUserPage(browser, "Dee");
  await makeFriends(alice, bob);
  await alice.context.addInitScript(trackMediaStreams);
  await bob.context.addInitScript(trackMediaStreams);
  await bob.page.reload();
  await alice.page.reload();
  await openChat(alice.page, bob.user.username);

  await alice.page.getByRole("button", { name: "Video call" }).click();
  await expect(status(alice.page)).toHaveText("Calling…");
  await expect(status(bob.page)).toHaveText("Incoming video call");
  await expect(bob.page.getByRole("dialog", { name: "Call" })).toContainText(alice.user.username);

  await bob.page.getByRole("button", { name: "Accept call" }).click();
  await expect(status(alice.page)).toHaveText(/^\d{2}:\d{2}$/);
  await expect(status(bob.page)).toHaveText(/^\d{2}:\d{2}$/);
  await expect.poll(() => remoteMediaFlowing(alice.page), { timeout: 15_000 }).toBe(true);
  await expect.poll(() => remoteMediaFlowing(bob.page), { timeout: 15_000 }).toBe(true);
  expect(await liveTrackCount(alice.page)).toBe(2); // camera + mic in use during the call

  await alice.page.getByRole("button", { name: "Mute" }).click();
  await expect(alice.page.getByRole("button", { name: "Unmute" })).toBeVisible();

  await bob.page.getByRole("button", { name: "Hang up" }).click();
  await expect(alice.page.getByRole("dialog", { name: "Call" })).toBeHidden();
  await expect(bob.page.getByRole("dialog", { name: "Call" })).toBeHidden();

  // Camera/mic are released on both sides after the call
  await expect.poll(() => liveTrackCount(alice.page)).toBe(0);
  await expect.poll(() => liveTrackCount(bob.page)).toBe(0);

  await Promise.all([alice.context.close(), bob.context.close()]);
});

test("declined voice call and calling an offline user", async ({ browser }) => {
  const alice = await newUserPage(browser, "Gus");
  const bob = await newUserPage(browser, "Hal");
  await makeFriends(alice, bob);
  await alice.page.reload();
  await openChat(alice.page, bob.user.username);

  await alice.page.getByRole("button", { name: "Voice call" }).click();
  await expect(status(bob.page)).toHaveText("Incoming voice call");
  await bob.page.getByRole("button", { name: "Decline call" }).click();
  await expect(alice.page.getByRole("dialog", { name: "Call" })).toBeHidden();
  await expect(alice.page.getByText(/is unavailable/)).toBeVisible();

  await bob.context.close();
  await expect(alice.page.getByText("online", { exact: true })).toBeHidden();
  await alice.page.getByRole("button", { name: "Voice call" }).click();
  await expect(alice.page.getByRole("dialog", { name: "Call" })).toBeHidden();

  await alice.context.close();
});
