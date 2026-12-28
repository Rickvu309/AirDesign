import { gestures } from "@/lib/gestures"
import { describe, expect, it } from "vitest"

const sources: Readonly<Record<string, string>> = import.meta.glob(
  ["./**/*.{ts,tsx}", "!./**/*.test.{ts,tsx}", "!./copy/**", "!./lib/gestures.ts"],
  { query: "?raw", import: "default", eager: true },
)

const keyName =
  "Arrow(?:Up|Down|Left|Right)|Home|End|PageUp|PageDown|Enter|Escape|Tab|Backspace|Delete|Insert|ContextMenu|F\\d{1,2}|Meta|Control|Alt|Shift|Space|Key[A-Z]|Digit\\d|Bracket(?:Left|Right)|Slash|Backslash|Backquote"

const readings = [
  new RegExp(`"(${keyName})"`, "g"),
  new RegExp(`\\b(${keyName})\\s*:(?!:)`, "g"),
  /\.(?:key|code)(?:\.toLowerCase\(\)|\.toUpperCase\(\))?\s*[!=]==?\s*"(.)"/g,
]

function repoPath(path: string): string {
  return path.startsWith("../../../") ? path.slice("../../../".length) : `apps/web/src/${path.slice(2)}`
}

function keysIn(text: string): readonly string[] {
  const keys = readings.flatMap((reading) => [...text.matchAll(reading)].map((found) => found[1] ?? ""))
  return [...new Set(keys)].toSorted()
}

const keysRead: Readonly<Record<string, readonly string[]>> = Object.fromEntries(
  Object.entries(sources)
    .map(([path, text]) => [repoPath(path), keysIn(text)] as const)
    .filter(([, keys]) => keys.length > 0),
)

const arrows = ["ArrowDown", "ArrowLeft", "ArrowRight", "ArrowUp"]
const field = ["Enter", "Escape"]
const list = [...arrows, "End", "Home"]
const upDown = ["ArrowDown", "ArrowUp", "End", "Home"]

const controlKeys: Readonly<Record<string, readonly string[]>> = {
  "apps/web/src/admin/admin-aira-chart.tsx": ["ArrowLeft", "ArrowRight"],
  "apps/web/src/admin/admin-charts.tsx": ["ArrowLeft", "ArrowRight"],
  "apps/web/src/admin/admin-jump.tsx": ["ArrowDown", "ArrowUp", "Enter", "k"],
  "apps/web/src/admin/admin-returning.tsx": arrows,
  "apps/web/src/aira/aira-composer.tsx": ["Enter"],
  "apps/web/src/deck-view/agent-changes.tsx": [" ", "Enter"],
  "apps/web/src/deck-view/deck-stage.tsx": field,
  "apps/web/src/deck-view/deck-view.tsx": ["Escape"],
  "apps/web/src/deck-view/slide-notes.tsx": field,
  "apps/web/src/deck-view/view-slide.tsx": ["ArrowLeft", "ArrowRight", "End", "Home"],
  "apps/web/src/decks/describe-deck.tsx": ["Enter"],
  "apps/web/src/decks/decks-shell.tsx": ["Escape"],
  "apps/web/src/decks/mobile-home.tsx": ["Escape"],
  "apps/web/src/decks/product-filter.tsx": ["Escape"],
  "apps/web/src/design/color-picker.tsx": arrows,
  "apps/web/src/design/controls/alignment-grid.tsx": arrows,
  "apps/web/src/design/controls/link.tsx": field,
  "apps/web/src/design/controls/number.tsx": ["ArrowDown", "ArrowUp", ...field],
  "apps/web/src/design/custom-color.tsx": [...list, ...field],
  "apps/web/src/editing/grid-layout.ts": list,
  "apps/web/src/export/share-controls.tsx": field,
  "apps/web/src/editor/film-sound/sound-control.tsx": ["ArrowDown", "ArrowUp", "Escape"],
  "apps/web/src/editor/film-time/shorter.tsx": ["Tab"],
  "apps/web/src/editor/film-time/use-drag-value.ts": ["End", "Escape", "Home", "Meta"],
  "apps/web/src/editor/shell/actions-highlight.ts": arrows,
  "apps/web/src/editor/photo-edit/photo-parts.tsx": [" ", "Enter"],
  "apps/web/src/editor/photo-edit/photo-slider.tsx": list,
  "apps/web/src/editor/photo-edit/photo-surface.tsx": [" ", "Enter"],
  "apps/web/src/editor/film/use-film-keys.ts": ["Tab"],
  "apps/web/src/editor/photo-edit/photo-tools.tsx": [" ", "Enter", "Escape"],
  "apps/web/src/editor/shell/actions-popover.tsx": [...arrows, "Enter"],
  "apps/web/src/decks/files-wall/carry.ts": ["Escape"],
  "apps/web/src/decks/files-wall/files-wall.tsx": ["F2"],
  "apps/web/src/decks/files-wall/title-field.tsx": field,
  "apps/web/src/editor/deck-session/deck-title-edit.tsx": field,
  "apps/web/src/editor/design-panel/layer-name-edit.tsx": field,
  "apps/web/src/editor/grid/editor-key-ownership.ts": ["Escape"],
  "apps/web/src/editor/slide-list/new-slide-menu.tsx": [...upDown, ...field, "Tab"],
  "apps/web/src/editor/deck-session/notes-bar.tsx": upDown,
  "apps/web/src/editor/shell/present-menu.tsx": ["F5"],
  "apps/web/src/editor/viewer/shared-deck-page.tsx": [" ", "ArrowLeft", "ArrowRight", "Enter"],
  "apps/web/src/editor/shell/resizable-panel.tsx": ["ArrowLeft", "ArrowRight", "End", "Home"],
  "apps/web/src/design/shape-grid.tsx": list,
  "apps/web/src/film-watch/seek-line.tsx": ["End", "Home"],
  "apps/web/src/editor/slide-list/slide-sidebar.tsx": upDown,
  "apps/web/src/editor/slide-list/use-slide-list-drag.ts": ["Escape"],
  "apps/web/src/editor/shell/zoom-menu.tsx": ["ArrowDown", "ArrowUp", ...field, "Tab"],
  "apps/web/src/lib/quiet-focus.ts": ["Tab"],
  "apps/web/src/sizes/every-size-board.tsx": ["Escape"],
  "apps/web/src/showtime/topic-ask.tsx": ["Enter"],
  "apps/web/src/present/use-present.ts": [" ", "Enter", "Tab"],
}

describe("the gesture table holds every editor key", () => {
  it("finds a key read by name, by place on the keyboard, by a map or by its letter", () => {
    expect(keysIn('if (event.key === "Home") go()')).toEqual(["Home"])
    expect(keysIn('event.code !== "KeyQ" && event.code === "BracketLeft"')).toEqual(["BracketLeft", "KeyQ"])
    expect(keysIn("const keys = { PageDown: next, F2: rename }")).toEqual(["F2", "PageDown"])
    expect(keysIn('if (event.key.toLowerCase() === "q") quit()')).toEqual(["q"])
    expect(keysIn('const step = field.key === "bold" ? 1 : 0')).toEqual([])
  })

  it("reads every key outside a control through the gesture table", () => {
    const strays = Object.entries(keysRead).flatMap(([file, keys]) =>
      keys.filter((key) => !(controlKeys[file] ?? []).includes(key)).map((key) => `${file} reads "${key}"`),
    )
    expect(strays).toEqual([])
  })

  it("lists only keys a control still reads", () => {
    const stale = Object.entries(controlKeys).flatMap(([file, keys]) =>
      keys.filter((key) => !(keysRead[file] ?? []).includes(key)).map((key) => `${file} no longer reads "${key}"`),
    )
    expect(stale).toEqual([])
  })

  it("handles every row that has keys outside the table", () => {
    const handlers = Object.values(sources).join("\n")
    const unhandled = gestures
      .filter((row) => row.keys.length > 0)
      .map((row) => row.id)
      .filter((id) => !handlers.includes(`"${id}"`))
    expect(unhandled).toEqual([])
  })
})
