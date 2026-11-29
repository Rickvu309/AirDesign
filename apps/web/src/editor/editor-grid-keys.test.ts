import { describe, expect, it } from "vitest"
import { gridCommand, gridGroupCommand } from "@/editor/editor-grid-keys"

const press = (key: string, keys: { altKey?: boolean; ctrlKey?: boolean; metaKey?: boolean; code?: string } = {}) => ({
  key,
  code: keys.code ?? key,
  altKey: keys.altKey ?? false,
  ctrlKey: keys.ctrlKey ?? false,
  metaKey: keys.metaKey ?? false,
  shiftKey: false,
})

describe("grid slide commands", () => {
  it("reads the slide list's keys and Alt with Left or Right as commands on the focused slides", () => {
    expect(gridCommand(press("Enter"))).toBe("open")
    expect(gridCommand(press("Delete"))).toBe("remove")
    expect(gridCommand(press("Backspace"))).toBe("remove")
    expect(gridCommand(press("d", { ctrlKey: true, code: "KeyD" }))).toBe("clone")
    expect(gridCommand(press("d", { metaKey: true, code: "KeyD" }))).toBe("clone")
    expect(gridCommand(press("[", { ctrlKey: true, code: "BracketLeft" }))).toBe("up")
    expect(gridCommand(press("]", { metaKey: true, code: "BracketRight" }))).toBe("down")
    expect(gridCommand(press("ArrowLeft", { altKey: true }))).toBe("up")
    expect(gridCommand(press("ArrowRight", { altKey: true }))).toBe("down")
    expect(gridCommand(press("ContextMenu"))).toBe("menu")
    expect(gridCommand(press("ArrowRight"))).toBeNull()
    expect(gridCommand(press("ArrowUp", { altKey: true }))).toBeNull()
  })

  it("reads Alt with Up or Down on a slide group's grip as a move of that slide group", () => {
    expect(gridGroupCommand(press("ArrowUp", { altKey: true }))).toBe("up")
    expect(gridGroupCommand(press("ArrowDown", { altKey: true }))).toBe("down")
    expect(gridGroupCommand(press("ArrowLeft", { altKey: true }))).toBeNull()
  })
})
