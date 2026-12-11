import { describe, expect, it } from "vitest"
import { saveShown } from "./save-shown"

describe("what the editor shows for a deck's status", () => {
  it("shows no notice while edits are saved or saving", () => {
    expect(saveShown({ status: { kind: "saved" }, online: true })).toEqual({ notice: null, save: "saved" })
    expect(saveShown({ status: { kind: "saving" }, online: false })).toEqual({ notice: null, save: "saving" })
  })

  it("names offline and unreached in the save status alone, with no notice over the canvas", () => {
    expect(saveShown({ status: { kind: "offline" }, online: false })).toEqual({ notice: null, save: "offline" })
    expect(saveShown({ status: { kind: "offline" }, online: true })).toEqual({
      notice: null,
      save: "unreached",
    })
    expect(saveShown({ status: { kind: "failing" }, online: true })).toEqual({
      notice: null,
      save: "unreached",
    })
    expect(saveShown({ status: { kind: "blocked" }, online: true })).toEqual({
      notice: null,
      save: "unreached",
    })
  })

  it("says the deck is kept on the device while the browser is offline and nothing waits", () => {
    expect(saveShown({ status: { kind: "saved" }, online: false })).toEqual({ notice: null, save: "offline" })
  })

  it("says edits are at risk while the device cannot keep them", () => {
    expect(saveShown({ status: { kind: "storage-failed" }, online: true })).toEqual({
      notice: "storage-failed",
      save: "saving",
    })
  })

  it("says one edit, several edits or a too large edit was set aside", () => {
    const aside = (edits: number, tooLarge: boolean) =>
      saveShown({ status: { kind: "set-aside", edits, tooLarge }, online: true })
    expect(aside(1, false)).toEqual({ notice: "set-aside-one", save: "unsaved" })
    expect(aside(3, false)).toEqual({ notice: "set-aside", save: "unsaved" })
    expect(aside(2, true)).toEqual({ notice: "set-aside-too-large", save: "unsaved" })
  })

  it("says the account or the deck is full when the server refused an edit for room", () => {
    const full = (where: "account" | "deck") =>
      saveShown({ status: { kind: "set-aside", edits: 1, tooLarge: false, full: where }, online: true })
    expect(full("account")).toEqual({ notice: "account-full", save: "unsaved" })
    expect(full("deck")).toEqual({ notice: "deck-full", save: "unsaved" })
  })
})
