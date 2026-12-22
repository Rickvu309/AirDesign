import { expect, it } from "vitest"

import { placed, rebuilt, textsOf, typedOver } from "./testing/hand-edits.js"

const count = <T>(length: number, of: (at: number) => T): readonly T[] => Array.from({ length }, (_, at) => of(at))
const named = (at: number) => `Item ${String.fromCharCode(65 + at)}`

const grown: readonly (readonly [string, number, (items: number) => object])[] = [
  ["cycle", 10, (items) => ({ hub: "Loop", steps: count(items, named) })],
  ["cycle", 12, (items) => ({ hub: "Loop", steps: count(items, named) })],
  ["framework", 9, (items) => ({ elements: count(items, (at) => ({ name: named(at), findings: "One point" })) })],
  ["hub-and-spoke", 8, (items) => ({ items: count(items, (at) => ({ name: named(at) })) })],
  ["concentric-circles", 4, (items) => ({ focus: "", rings: count(items, (at) => ({ name: named(at) })) })],
  [
    "layers",
    8,
    (items) => ({
      groups: [],
      bands: [
        { name: "Base", gives: "", parts: count(items, named).join("\n") },
        { name: "Top", gives: "", parts: "" },
      ],
    }),
  ],
  [
    "keyboard-shortcuts",
    16,
    (items) => ({
      shortcuts: count(items, (at) => ({
        group: `Group ${String(Math.floor(at / 8))}`,
        action: named(at),
        keys: "Ctrl+A",
      })),
    }),
  ],
  [
    "context-map",
    6,
    (items) => ({
      contexts: count(items, (at) => ({ name: named(at), does: "Holds rules" })),
      relationships: count(items - 1, (at) => ({
        upstream: named(at),
        downstream: named(at + 1),
        pattern: "customer-supplier",
      })),
    }),
  ],
  [
    "entity-relationship",
    6,
    (items) => ({
      path: [],
      entities: count(items, (at) => ({ name: named(at), fields: "id  PK" })),
      links: [
        {
          from: named(0),
          to: named(1),
          verb: "holds",
          fromCount: "1..1",
          toCount: "0..*",
          identity: "non-identifying",
        },
      ],
    }),
  ],
  [
    "causal-loop",
    10,
    (items) => ({
      loops: [{ name: "Spiral", path: count(items, named).join(" → ") }],
      links: count(items, (at) => ({ from: named(at), to: named((at + 1) % items), sign: "+" })),
    }),
  ],
  [
    "hpc-cluster",
    6,
    (items) => ({
      size: "poster",
      path: [],
      title: "",
      access: count(2, (at) => ({
        name: `Login ${String(at + 1)}`,
        type: at === 0 ? "Login" : "Scheduler",
        technology: "",
        does: "",
      })),
      storage: [{ name: "Scratch", type: "Storage", technology: "", does: "" }],
      fabric: "Fabric",
      partitions: count(items, (at) => ({ name: named(at), nodes: "4", technology: "", does: "" })),
    }),
  ],
  [
    "pipeline",
    6,
    (items) => ({ focus: "", stages: count(items, (at) => ({ name: named(at) })), split: [], from: "", to: "" }),
  ],
]

it.each(grown)("%s keeps a hand edit when it grows past %i items and shrinks back", (name, most, propsOf) => {
  for (const [from, to] of [
    [most, most + 1],
    [most + 1, most],
  ] as const)
    for (const shown of [named(0), named(most - 1)]) {
      const before = typedOver(placed(name, propsOf(from)), shown, "Typed by hand")
      expect(textsOf(rebuilt(before, propsOf(to))), `${String(from)} to ${String(to)}, ${shown}`).toContain(
        "Typed by hand",
      )
    }
})
