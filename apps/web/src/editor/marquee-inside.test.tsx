import { describe, expect, it } from "vitest"
import type { Selection } from "./deck-session/index"
import { grow, paint, spot } from "./testing/doom-fixtures"
import { inJsdom, mounted, pointed } from "./testing/pointer-harness"

inJsdom()

describe("marquee selection while stepped inside a group", () => {
  const built = grow([
    { type: "shape", name: "outside", props: { box: spot(40, 40, 100, 100), fills: paint } },
    {
      type: "frame",
      name: "group",
      props: { box: spot(400, 200, 500, 300) },
      children: [
        { type: "shape", name: "left", props: { box: spot(0, 0, 150, 200), fills: paint } },
        { type: "shape", name: "right", props: { box: spot(300, 0, 150, 200), fills: paint } },
      ],
    },
  ])
  const { layer } = built

  it("selects children of the group and preserves inside", async () => {
    let latest: Selection = { ids: [layer("left")], inside: layer("group") }
    const { pointer, stage, flush, unmount } = await mounted({
      built,
      selection: latest,
      onSelection: (next) => {
        latest = next
      },
    })
    try {
      pointer.down(pointed(600, 250, stage, 1))
      pointer.move(pointed(880, 420, stage, 1))
      flush()
      pointer.up(pointed(880, 420, stage, 0))
      expect(latest).toEqual({ ids: [layer("right")], inside: layer("group") })
    } finally {
      await unmount()
    }
  })

  it("exits the group cleanly when an empty marquee hits nothing", async () => {
    let latest: Selection = { ids: [layer("left")], inside: layer("group") }
    const { pointer, stage, flush, unmount } = await mounted({
      built,
      selection: latest,
      onSelection: (next) => {
        latest = next
      },
    })
    try {
      pointer.down(pointed(1200, 700, stage, 1))
      pointer.move(pointed(1350, 820, stage, 1))
      flush()
      pointer.up(pointed(1350, 820, stage, 0))
      expect(latest).toEqual({ ids: [], inside: null })
    } finally {
      await unmount()
    }
  })

  it("adds siblings with Shift+marquee while preserving inside", async () => {
    let latest: Selection = { ids: [layer("left")], inside: layer("group") }
    const { pointer, stage, flush, unmount } = await mounted({
      built,
      selection: latest,
      onSelection: (next) => {
        latest = next
      },
    })
    try {
      const start = Object.assign(pointed(600, 250, stage, 1), { shiftKey: true })
      const move = Object.assign(pointed(880, 420, stage, 1), { shiftKey: true })
      const end = Object.assign(pointed(880, 420, stage, 0), { shiftKey: true })
      pointer.down(start)
      pointer.move(move)
      flush()
      pointer.up(end)
      expect(latest).toEqual({ ids: [layer("left"), layer("right")], inside: layer("group") })
    } finally {
      await unmount()
    }
  })
})
