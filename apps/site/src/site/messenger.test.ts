import { expect, it, vi } from "vitest"
import { messengerShown, startSiteMessenger } from "./messenger"

it.each([
  ["/", true],
  ["/privacy/", true],
  ["/terms/", true],
  ["/sign-in/", false],
  ["/sign-in", false],
  ["/sign-in/check/", false],
  ["/sign-in/expired/", false],
])("shows the Messenger on %s: %s", (pathname, shown) => {
  expect(messengerShown(pathname)).toBe(shown)
})

it("boots the default launcher above the home page's 44px ticker strip, with the App ID, region and brand colour, and no person", async () => {
  const boot = vi.fn()
  await startSiteMessenger("n4l1ah7n", "primary-strong", async () => ({ default: boot }))
  expect(boot).toHaveBeenCalledExactlyOnceWith({
    app_id: "n4l1ah7n",
    region: "us",
    action_color: "primary-strong",
    background_color: "primary-strong",
    theme_mode: "light",
    vertical_padding: 64,
  })
})

it("finds the boot function however the bundler wraps the package", async () => {
  const boot = vi.fn()
  await startSiteMessenger("n4l1ah7n", "primary-strong", async () => ({ default: { default: boot } }))
  expect(boot).toHaveBeenCalledOnce()
})

it("stays quiet when the package does not load", async () => {
  await expect(
    startSiteMessenger("n4l1ah7n", "primary-strong", async () => Promise.reject(new TypeError("offline"))),
  ).resolves.toBeUndefined()
  await expect(startSiteMessenger("n4l1ah7n", "primary-strong", async () => ({}))).resolves.toBeUndefined()
})
