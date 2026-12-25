import { describe, expect, it } from "vitest"

import { iconPictures } from "./icon.js"
import { type Asked, fakeNet } from "./testing/fake-net.js"
import { ask, photosOf } from "./testing/found.js"

describe("icon search answers one subject in styles a deck can keep to", () => {
  const iconNet = (icons: readonly string[], asked: Asked[] = []) =>
    fakeNet(({ searchParams }) => {
      const sets = searchParams.get("prefixes")!.split(",")
      const words = searchParams.get("query")!.split(" ")
      return {
        body: {
          icons: icons.filter(
            (icon) => sets.includes(icon.split(":")[0]!) && words.every((word) => icon.includes(word)),
          ),
        },
      }
    }, asked)

  it("icon shows one subject in each style, and many subjects in a named style", async () => {
    const net = iconNet([
      "withicons-clay:shield-x",
      "withicons-clay:shield",
      "withicons-glass:shield",
      "ph:shield",
      "ph:shield-fill",
      "withicons-clay:<b>",
    ])
    const names = async (style?: "clay") =>
      photosOf(await iconPictures(net)({ ...ask, query: "shield icon", style })).map(({ alt }) => alt)
    expect(await names()).toEqual(["shield, clay icon", "shield, glass icon", "shield, solid icon"])
    expect(await names("clay")).toEqual(["shield, clay icon", "shield x, clay icon"])
  })

  it("icon draws an idea as the thing that stands for it, and never matches half a word", async () => {
    const asked: Asked[] = []
    const net = iconNet(
      [
        "fluent-emoji-flat:face-with-steam",
        "fluent-emoji-flat:users",
        "withicons-clay:users",
        "ph:microsoft-teams-logo-fill",
        "ph:users-fill",
      ],
      asked,
    )
    const found = photosOf(await iconPictures(net)({ ...ask, query: "team" }))
    expect(found.map(({ alt }) => alt)).toEqual(["users, clay icon", "users, emoji icon", "users, solid icon"])
    expect(found[0]?.image).toBe("https://api.iconify.design/withicons-clay/users.svg?width=512&height=512")
    expect(asked.map(({ url }) => url.searchParams.get("query"))).toEqual(["team", "users"])
  })

  it("icon answers nothing for words that are not English, and shows one subject at a time", async () => {
    const asked: Asked[] = []
    const net = iconNet(["withicons-clay:letter-t", "withicons-clay:shield", "withicons-glass:data"], asked)
    expect(photosOf(await iconPictures(net)({ ...ask, query: "bảo mật" }))).toEqual([])
    expect(asked).toEqual([])
    const mixed = photosOf(await iconPictures(net)({ ...ask, query: "data security" }))
    expect(new Set(mixed.map(({ alt }) => alt.split(",")[0])).size).toBe(1)
  })
})
