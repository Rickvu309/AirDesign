import { act, createElement } from "react"
import { afterAll, expect, it, vi } from "vitest"
import { openedAs } from "@/lib/testing/opened-as"

const picked = vi.hoisted(() => ({ current: null as ((file: File) => void) | null }))

vi.mock("../design-panel/picture-picker", () => ({
  pickPicture: (onPicture: (file: File) => void) => {
    picked.current = onPicture
  },
}))

const module = "jsdom"
const { JSDOM } = await import(module)
const window: Window & typeof globalThis = new JSDOM("<!doctype html><html><body></body></html>", {
  pretendToBeVisual: true,
}).window
for (const [name, value] of Object.entries({
  window,
  document: window.document,
  HTMLElement: window.HTMLElement,
  HTMLInputElement: window.HTMLInputElement,
  Element: window.Element,
  Node: window.Node,
  MouseEvent: window.MouseEvent,
  MutationObserver: window.MutationObserver,
  requestAnimationFrame: window.requestAnimationFrame.bind(window),
  cancelAnimationFrame: window.cancelAnimationFrame.bind(window),
  getComputedStyle: window.getComputedStyle.bind(window),
  IS_REACT_ACT_ENVIRONMENT: true,
}))
  vi.stubGlobal(name, value)
const { createRoot } = await import("react-dom/client")
const { ActionsPanel, idleRun } = await import("./actions-popover")
const { EditorToolbar } = await import("./editor-toolbar")
const { editorCopy } = await import("@/copy/editor-copy")

afterAll(() => {
  vi.unstubAllGlobals()
  window.close()
})

async function openPanel(product: "deck" | "page" = "deck") {
  const host = window.document.createElement("div")
  window.document.body.append(host)
  const root = createRoot(host)
  const run = { ...idleRun, icon: vi.fn(), picture: vi.fn(), exportAs: vi.fn() }
  const finish = vi.fn()
  await act(async () =>
    root.render(openedAs(product, createElement(ActionsPanel, { run, finish, onFeedback: vi.fn() }))),
  )
  await act(async () => {
    await import("@airdesign/catalog/icon-search")
  })
  const input = host.querySelector("input")
  if (input === null) throw new Error("search")
  const type = (text: string) =>
    act(async () => {
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")?.set
      setter?.call(input, text)
      input.dispatchEvent(new window.Event("input", { bubbles: true }))
    })
  const press = (key: string, init: KeyboardEventInit = {}) =>
    act(async () => {
      input.dispatchEvent(new window.KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...init }))
    })
  const highlighted = () => {
    const named = input.getAttribute("aria-activedescendant")
    return named === null ? null : window.document.getElementById(named)
  }
  const option = (name: string) => {
    const found = [...host.querySelectorAll<HTMLElement>("[role='option']")].find(
      (each) => each.getAttribute("aria-label") === name || each.textContent === name,
    )
    if (found === undefined) throw new Error(name)
    return found
  }
  const hover = (target: HTMLElement) =>
    act(async () => {
      target.dispatchEvent(new window.MouseEvent("mousemove", { bubbles: true }))
    })
  const click = (target: HTMLElement) =>
    act(async () => {
      target.dispatchEvent(new window.MouseEvent("click", { bubbles: true }))
    })
  const showAllIcons = () => {
    const button = [...host.querySelectorAll("button")].find((each) => each.textContent === editorCopy.allIcons)
    if (button === undefined) throw new Error("all icons")
    return click(button)
  }
  const pack = (name: string) => {
    const tabs = host.querySelector(`[role='group'][aria-label='${editorCopy.iconPacks}']`)
    const button = [...(tabs?.querySelectorAll("button") ?? [])].find((each) => each.textContent === name)
    if (button === undefined) throw new Error(name)
    return button
  }
  const icons = () =>
    [...host.querySelectorAll("[data-actions-group='icons'] [role='option']")].map((each) =>
      each.getAttribute("data-icon"),
    )
  return { host, root, run, finish, type, press, input, highlighted, option, hover, click, showAllIcons, pack, icons }
}

it("runs the top match when Enter is pressed in the search", async () => {
  const panel = await openPanel()
  try {
    await panel.type("rocket")
    await panel.press("Enter")
    expect(panel.run.icon).toHaveBeenCalledWith("rocket")
    expect(panel.finish).toHaveBeenCalledTimes(1)
  } finally {
    await act(async () => panel.root.unmount())
  }
})

it("moves the highlight through the results with the arrow keys and runs the highlighted one", async () => {
  const panel = await openPanel()
  try {
    await panel.press("ArrowDown")
    await panel.press("ArrowDown")
    await panel.press("Enter")
    expect(panel.run.exportAs).toHaveBeenCalledWith("pdf")
  } finally {
    await act(async () => panel.root.unmount())
  }
})

it("keeps the highlight on the first result instead of wrapping", async () => {
  const panel = await openPanel()
  try {
    await panel.type("rocket")
    await panel.press("ArrowUp")
    await panel.press("Enter")
    expect(panel.run.icon).toHaveBeenCalledWith("rocket")
  } finally {
    await act(async () => panel.root.unmount())
  }
})

it("does nothing on Enter before anything is typed or picked", async () => {
  const panel = await openPanel()
  try {
    await panel.press("Enter")
    expect(panel.finish).not.toHaveBeenCalled()
  } finally {
    await act(async () => panel.root.unmount())
  }
})

it("finds the Deck row by its group title", async () => {
  const panel = await openPanel()
  try {
    await panel.type("deck")
    await panel.press("Enter")
    expect(panel.run.exportAs).toHaveBeenCalledWith("pdf")
  } finally {
    await act(async () => panel.root.unmount())
  }
})

it("finds Export as PowerPoint by its name and opens the PowerPoint export", async () => {
  const panel = await openPanel()
  try {
    await panel.type("pptx")
    expect(panel.option(editorCopy.exportPowerPoint).textContent).toBe(editorCopy.exportPowerPoint)
    await panel.press("Enter")
    expect(panel.run.exportAs).toHaveBeenCalledWith("pptx")
  } finally {
    await act(async () => panel.root.unmount())
  }
})

it.each([
  ["deck", [editorCopy.exportPdf, editorCopy.exportPowerPoint]],
  ["page", [editorCopy.exportPdf]],
] as const)("lists the exports a %s has", async (product, labels) => {
  const panel = await openPanel(product)
  try {
    const exports = [...panel.host.querySelectorAll("[data-actions-group='deck'] [role='option']")]
    expect(exports.map((each) => each.textContent)).toEqual(labels)
    await panel.type("powerpoint")
    expect(panel.host.querySelectorAll("[data-actions-group='deck'] [role='option']")).toHaveLength(labels.length - 1)
  } finally {
    await act(async () => panel.root.unmount())
  }
})

it("omits the chart insertion group", async () => {
  const panel = await openPanel()
  try {
    expect(panel.host.querySelectorAll("[data-actions-group='charts'] [role='option']").length).toBe(0)
  } finally {
    await act(async () => panel.root.unmount())
  }
})

it.each([
  ["an IME composing in Chrome and Firefox", { isComposing: true }],
  ["an IME composing in Safari", { keyCode: 229 }],
])("leaves Enter to %s instead of running the highlighted action", async (_, init) => {
  const panel = await openPanel()
  try {
    await panel.type("rocket")
    await panel.press("Enter", init)
    expect(panel.finish).not.toHaveBeenCalled()
  } finally {
    await act(async () => panel.root.unmount())
  }
})

it("names the search a combobox whose active descendant is the selected option of its listbox", async () => {
  const panel = await openPanel()
  try {
    await panel.press("ArrowDown")
    await panel.press("ArrowDown")
    const listbox = window.document.getElementById(panel.input.getAttribute("aria-controls") ?? "")
    expect(panel.input.getAttribute("role")).toBe("combobox")
    expect(panel.input.getAttribute("aria-expanded")).toBe("true")
    expect(listbox?.getAttribute("role")).toBe("listbox")
    expect(panel.highlighted()?.getAttribute("role")).toBe("option")
    expect(panel.highlighted()?.textContent).toBe(editorCopy.exportPdf)
    expect(listbox?.querySelectorAll("[aria-selected='true']")).toHaveLength(1)
    expect(listbox?.querySelectorAll("button")).toHaveLength(0)
  } finally {
    await act(async () => panel.root.unmount())
  }
})

it("moves the one highlight to the row under the pointer", async () => {
  const panel = await openPanel()
  try {
    await panel.hover(panel.option(editorCopy.placeImage))
    expect(panel.highlighted()?.textContent).toBe(editorCopy.placeImage)
    expect(panel.host.querySelectorAll("[aria-selected='true']")).toHaveLength(1)
    await panel.press("ArrowDown")
    await panel.press("Enter")
    expect(panel.run.exportAs).toHaveBeenCalledWith("pdf")
  } finally {
    await act(async () => panel.root.unmount())
  }
})

it("offers Place image first and hands the chosen file to the picture insert", async () => {
  const panel = await openPanel()
  try {
    const groups = [...panel.host.querySelectorAll("[data-actions-group]")].map((each) =>
      each.getAttribute("data-actions-group"),
    )
    expect(groups[0]).toBe("image")
    expect(panel.option(editorCopy.placeImage).textContent).toBe(editorCopy.placeImage)
    await panel.type("picture")
    await panel.click(panel.option(editorCopy.placeImage))
    const file = new window.File(["png"], "picture.png", { type: "image/png" })
    picked.current?.(file)
    expect(panel.run.picture).toHaveBeenCalledWith(file)
    expect(panel.finish).toHaveBeenCalledTimes(1)
  } finally {
    await act(async () => panel.root.unmount())
  }
})

it("runs an option on click", async () => {
  const panel = await openPanel()
  try {
    await panel.click(panel.option(editorCopy.exportPdf))
    expect(panel.run.exportAs).toHaveBeenCalledWith("pdf")
  } finally {
    await act(async () => panel.root.unmount())
  }
})

it("walks the icon grid by row with Up and Down and within the row with Left and Right", async () => {
  const panel = await openPanel()
  try {
    await panel.showAllIcons()
    const icons = [...panel.host.querySelectorAll("[data-actions-group='icons'] [role='option']")].map((each) =>
      each.getAttribute("aria-label"),
    )
    await panel.press("ArrowDown")
    expect(panel.highlighted()?.getAttribute("aria-label")).toBe(icons[0])
    await panel.press("ArrowLeft")
    expect(panel.highlighted()?.getAttribute("aria-label")).toBe(icons[0])
    await panel.press("ArrowDown")
    expect(panel.highlighted()?.getAttribute("aria-label")).toBe(icons[8])
    await panel.press("ArrowRight")
    await panel.press("ArrowRight")
    await panel.press("ArrowLeft")
    expect(panel.highlighted()?.getAttribute("aria-label")).toBe(icons[9])
    await panel.press("ArrowUp")
    await panel.press("Enter")
    expect(panel.run.icon).toHaveBeenCalledWith(icons[1])
  } finally {
    await act(async () => panel.root.unmount())
  }
})

it("drops the highlight when All icons swaps the results, so Enter runs nothing the person did not pick", async () => {
  const panel = await openPanel()
  try {
    await panel.type("rocket")
    await panel.showAllIcons()
    expect(panel.highlighted()).toBeNull()
    await panel.press("Enter")
    expect(panel.run.icon).not.toHaveBeenCalled()
    expect(window.document.activeElement).toBe(panel.input)
  } finally {
    await act(async () => panel.root.unmount())
  }
})

it("says Nothing matches in a status region that stays mounted, so a screen reader hears it", async () => {
  const panel = await openPanel()
  try {
    const status = panel.host.querySelector("[role='status']")
    expect(status?.textContent).toBe("")
    await panel.type("zzzzzz")
    expect(panel.host.querySelector("[role='status']")).toBe(status)
    expect(status?.textContent).toBe(editorCopy.noActions)
    await panel.type("rocket")
    expect(status?.textContent).toBe("")
  } finally {
    await act(async () => panel.root.unmount())
  }
})

it("lays the icon grid out in the same number of columns the arrow keys step by", async () => {
  const panel = await openPanel()
  try {
    await panel.showAllIcons()
    const grid = panel.host.querySelector<HTMLElement>("[data-icon-grid]")
    const columns = Number(/repeat\((\d+)/.exec(grid?.style.gridTemplateColumns ?? "")?.[1])
    expect(grid?.className).not.toMatch(/grid-cols-/)
    const icons = [...panel.host.querySelectorAll("[data-actions-group='icons'] [role='option']")].map((each) =>
      each.getAttribute("aria-label"),
    )
    await panel.press("ArrowDown")
    await panel.press("ArrowDown")
    expect(panel.highlighted()?.getAttribute("aria-label")).toBe(icons[columns])
  } finally {
    await act(async () => panel.root.unmount())
  }
})

it("opens Send feedback from the editor's Actions panel", async () => {
  const host = window.document.createElement("div")
  window.document.body.append(host)
  const root = createRoot(host)
  const onActionsOpen = vi.fn()
  try {
    await act(async () =>
      root.render(
        openedAs(
          "deck",
          createElement(EditorToolbar, {
            deck: "deck-1",
            tool: "move",
            onTool: vi.fn(),
            actionsOpen: true,
            onActionsOpen,
            run: { ...idleRun, icon: vi.fn(), picture: vi.fn(), exportAs: vi.fn() },
            panel: "design",
            onPanel: vi.fn(),
          }),
        ),
      ),
    )
    const row = [...window.document.querySelectorAll<HTMLElement>("[role='option']")].find(
      (item) => item.textContent === "Send feedback",
    )
    expect(row).toBeDefined()
    await act(async () => row?.click())
    expect(onActionsOpen).toHaveBeenCalledWith(false)
    expect(window.document.querySelector("[role='dialog'] [data-slot='dialog-title']")?.textContent).toBe(
      "Send feedback",
    )
  } finally {
    await act(async () => root.unmount())
    host.remove()
  }
})

it("finds a cloud icon by the word an engineer types and places it under its full name", async () => {
  const panel = await openPanel()
  try {
    await panel.type("alb")
    expect(panel.icons().slice(0, 3)).toContain("aws/elb")
    await panel.click(panel.host.querySelector<HTMLElement>("[data-icon='aws/elb']")!)
    expect(panel.run.icon).toHaveBeenCalledWith("aws/elb")
  } finally {
    await act(async () => panel.root.unmount())
  }
})

it("keeps the icons to the pack whose tab is pressed, with or without words", async () => {
  const panel = await openPanel()
  try {
    const all = panel.pack(editorCopy.packTabs.all)
    expect(all.getAttribute("aria-pressed")).toBe("true")
    await panel.click(panel.pack(editorCopy.packTabs.aws))
    expect(panel.pack(editorCopy.packTabs.aws).getAttribute("aria-pressed")).toBe("true")
    expect(all.getAttribute("aria-pressed")).toBe("false")
    expect(panel.icons().length).toBeGreaterThan(8)
    expect(panel.icons().every((name) => name?.startsWith("aws/"))).toBe(true)
    expect([...panel.host.querySelectorAll("button")].some((each) => each.textContent === editorCopy.allIcons)).toBe(
      false,
    )
    await panel.type("queue")
    expect(panel.icons()[0]).toBe("aws/sqs")
    expect(panel.icons().every((name) => name?.startsWith("aws/"))).toBe(true)
    await panel.click(panel.pack(editorCopy.packTabs.lucide))
    await panel.type("rocket")
    await panel.press("Enter")
    expect(panel.run.icon).toHaveBeenCalledWith("rocket")
  } finally {
    await act(async () => panel.root.unmount())
  }
})

it("names every pack tab in one labelled group, outside the listbox the search controls", async () => {
  const panel = await openPanel()
  try {
    const tabs = panel.host.querySelector(`[role='group'][aria-label='${editorCopy.iconPacks}']`)
    expect([...(tabs?.querySelectorAll("button") ?? [])].map((each) => each.textContent)).toEqual(
      Object.values(editorCopy.packTabs),
    )
    expect(tabs?.closest("[role='listbox']")).toBeNull()
  } finally {
    await act(async () => panel.root.unmount())
  }
})

it("discovers and runs selected layer actions by typing group, front, lock, flip, or mask", async () => {
  const host = window.document.createElement("div")
  window.document.body.append(host)
  const root = createRoot(host)
  const runGroup = vi.fn()
  const runFront = vi.fn()
  const runLock = vi.fn()
  const runFlip = vi.fn()
  const runUnmask = vi.fn()
  const finish = vi.fn()
  const run = {
    ...idleRun,
    layers: () => [
      {
        key: "layer-group",
        label: editorCopy.groupLayers,
        shortcut: editorCopy.groupKey,
        words: "group combine",
        run: runGroup,
      },
      {
        key: "layer-front",
        label: editorCopy.bringToFront,
        shortcut: editorCopy.bringToFrontKey,
        words: "bring to front top arrange",
        run: runFront,
      },
      {
        key: "layer-lock",
        label: editorCopy.lockLayer,
        shortcut: editorCopy.lockKey,
        words: "lock freeze",
        run: runLock,
      },
      {
        key: "layer-flip-horizontal",
        label: editorCopy.flipHorizontal,
        shortcut: editorCopy.flipHorizontalKey,
        words: "flip horizontal mirror",
        run: runFlip,
      },
      { key: "layer-unmask", label: editorCopy.removeMask, words: "remove mask unmask", run: runUnmask },
    ],
  }
  try {
    await act(async () =>
      root.render(openedAs("deck", createElement(ActionsPanel, { run, finish, onFeedback: vi.fn() }))),
    )
    const input = host.querySelector("input")!
    const type = (text: string) =>
      act(async () => {
        const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")?.set
        setter?.call(input, text)
        input.dispatchEvent(new window.Event("input", { bubbles: true }))
      })
    const pressEnter = () =>
      act(async () => {
        input.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }))
      })

    await type("group")
    expect(host.querySelectorAll("[data-actions-group='layer'] [role='option']")).toHaveLength(1)
    await pressEnter()
    expect(runGroup).toHaveBeenCalledTimes(1)
    expect(finish).toHaveBeenCalledTimes(1)

    await type("front")
    await pressEnter()
    expect(runFront).toHaveBeenCalledTimes(1)

    await type("lock")
    await pressEnter()
    expect(runLock).toHaveBeenCalledTimes(1)

    await type("flip")
    await pressEnter()
    expect(runFlip).toHaveBeenCalledTimes(1)

    await type("mask")
    await pressEnter()
    expect(runUnmask).toHaveBeenCalledTimes(1)
  } finally {
    await act(async () => root.unmount())
    host.remove()
  }
})
