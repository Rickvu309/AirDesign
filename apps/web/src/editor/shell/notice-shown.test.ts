import { describe, expect, it } from "vitest"
import { noticeShown } from "./notice-shown"

describe("which notice the editor shows when an export fails too", () => {
  it("shows the export failure over an ordinary save notice", () => {
    expect(noticeShown("set-aside", "paint")).toBe("export-failed")
    expect(noticeShown(null, "fonts")).toBe("export-fonts")
    expect(noticeShown(null, "capacity")).toBe("export-capacity")
    expect(noticeShown(null, "drawings")).toBe("export-drawings")
  })

  it("keeps the warning that edits are at risk in view when an export fails", () => {
    expect(noticeShown("storage-failed", "paint")).toBe("storage-failed")
  })

  it("shows the save notice when no export failed", () => {
    expect(noticeShown("set-aside", false)).toBe("set-aside")
    expect(noticeShown(null, false)).toBeNull()
  })
})
