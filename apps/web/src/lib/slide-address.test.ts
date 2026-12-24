import { describe, expect, it } from "vitest"
import {
  deckAddressOf,
  keepSizesAddress,
  replaceDeckAddress,
  sizesAddressOf,
  sizesAddressRead,
  slideAddressOf,
  slideAddressRead,
} from "./slide-address"

describe("the slide in the editor address", () => {
  it("reads the slide id from node-id", () => {
    expect(slideAddressRead("?node-id=a:3")).toBe("a:3")
    expect(slideAddressRead("?a=1&node-id=a:3")).toBe("a:3")
  })

  it("reads nothing when node-id is missing or empty", () => {
    expect(slideAddressRead("")).toBeNull()
    expect(slideAddressRead("?node-id=")).toBeNull()
    expect(slideAddressRead("?other=s3")).toBeNull()
  })

  it("keeps node-id and the hash when the deck id arrives", () => {
    expect(deckAddressOf({ search: "?node-id=a%3A3&x=1", hash: "#s" }, "deck")).toBe("/s/deck?node-id=a%3A3&x=1#s")
    expect(deckAddressOf({ search: "", hash: "" }, "deck")).toBe("/s/deck")
  })

  it("drops the product and size a new page was asked for", () => {
    expect(deckAddressOf({ search: "?product=page&format=portrait", hash: "" }, "page")).toBe("/s/page")
    expect(deckAddressOf({ search: "?product=page&node-id=a%3A3", hash: "" }, "page")).toBe("/s/page?node-id=a%3A3")
  })

  it("replaces the address without dropping history state", () => {
    const history = {
      state: { step: 1 },
      url: "",
      replaceState(state: unknown, _title: string, url: string) {
        this.state = state as { step: number }
        this.url = url
      },
    }
    replaceDeckAddress(history, { search: "?node-id=a%3A3", hash: "" }, "deck")
    expect(history.state).toEqual({ step: 1 })
    expect(history.url).toBe("/s/deck?node-id=a%3A3")
  })

  it("writes node-id and keeps the path, the other parameters and the hash", () => {
    expect(slideAddressOf({ pathname: "/s/abc", search: "", hash: "" }, "a:3")).toBe("/s/abc?node-id=a%3A3")
    expect(slideAddressOf({ pathname: "/s/abc", search: "?a=1&node-id=a:1", hash: "#x" }, "a:3")).toBe(
      "/s/abc?a=1&node-id=a%3A3#x",
    )
  })

  it("opens a page on its sizes, and keeps the rest of the address when they open and close", () => {
    const address = sizesAddressOf("ad")
    expect(sizesAddressRead(new URL(address, "http://localhost").search)).toBe(true)
    expect(sizesAddressRead("?sizes=")).toBe(false)
    const written: string[] = []
    const history = { state: 1, replaceState: (_: unknown, _title: string, url: string) => void written.push(url) }
    keepSizesAddress(history, { pathname: "/s/ad", search: "?node-id=a%3A3", hash: "#x" }, true)
    keepSizesAddress(history, { pathname: "/s/ad", search: "?node-id=a%3A3&sizes=on", hash: "" }, false)
    keepSizesAddress(history, { pathname: "/s/ad", search: "", hash: "" }, false)
    expect(written).toEqual(["/s/ad?node-id=a%3A3&sizes=on#x", "/s/ad?node-id=a%3A3"])
  })
})
