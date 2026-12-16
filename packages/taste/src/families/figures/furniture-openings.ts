import design from "./furniture.json" with { type: "json" }
import { type Build, sides } from "./furniture-kit.js"
import { figureFacts } from "./facts.js"

export const opening: Build = ({ kind, width, depth, height, size, many, pick, box, disc }) => {
  const door = kind === "door",
    c = design.opening
  const w = door ? width() : size("width", design.sizes.window[0]!, c.minSpan, c.maxSpan)
  const h = door ? height() : size("height", design.sizes.window[2]!, c.minRise, c.maxRise)
  const d = depth(),
    span = w - 2 * c.frame
  for (const side of sides) box("frame", [(side * (w - c.frame)) / 2, 0, h / 2], [c.frame, d, h])
  box("frame", [0, 0, h - c.frame / 2], [span, d, c.frame])
  if (door) {
    const hand = pick("hinge", ["left", "right"]) === "left" ? 1 : -1,
      at = hand * (span / 2 - c.backset)
    const z = Math.min(c.lock, h / 2)
    box("", [0, 0, (h - c.frame) / 2], [span - 1, c.panel, h - c.frame])
    for (const side of sides) {
      disc("handles", [at, side * c.panel, z], c.sash, c.panel, 0, [figureFacts.quarterTurn, 0, 0])
      box("handles", [at - (hand * c.lever) / 2, side * (c.panel + 2), z], [c.lever, 2, c.grip], c.grip / 2)
      for (const edge of sides)
        box(
          "trim",
          [edge * (span / 2 - c.backset), (side * c.panel) / 2, (h - c.frame) / 2],
          [c.sash, 2, h - c.frame - 2 * c.backset],
        )
    }
  } else {
    const n = many("panes", c.panes, 1, c.most)
    box("frame", [0, 0, c.frame / 2], [span, d, c.frame])
    for (let i = 1; i < n; i++) box("", [span * (i / n - 1 / 2), 0, h / 2], [c.sash, d - 2, h - 2 * c.frame])
    box("glass", [0, 0, h / 2], [span, c.gauge, h - 2 * c.frame])
  }
}

export const stair: Build = ({ width, size, many, pick, yes, box }) => {
  const c = design.steps,
    w = width(),
    n = many("steps", c.risers, c.fewest, c.most)
  const h = size("height", n * c.rise, n * c.low, n * c.high)
  const d = size("tread", c.tread, c.shallow, c.deep),
    rise = h / n
  const turn = pick("turn", ["straight", "left", "right"]),
    bend = turn === "straight" ? n : Math.floor(n / 2)
  const sign = turn === "left" ? -1 : 1
  const run = bend * d + (bend === n ? 0 : w)
  const open = yes("open", false)
  for (let i = 0; i < n; i++) {
    const landing = i === bend,
      across = i > bend
    const x = across ? sign * (w / 2 + d * (i - bend - 1 / 2)) : 0
    const y = i >= bend ? (run - w) / 2 : d * (i + 1 / 2) - run / 2
    const a = across ? d : w,
      b = i >= bend ? w : d
    const level = (i + 1) * rise - c.nosing
    if (!open || landing) box("", [x, y, level / 2], [a, b, level])
    else {
      const low = Math.max(0, level - c.string)
      for (const side of sides) {
        const at: [number, number, number] = across
          ? [x, y + (side * (b - c.stringer)) / 2, (low + level) / 2]
          : [x + (side * (a - c.stringer)) / 2, y, (low + level) / 2]
        box("stringers", at, across ? [a, c.stringer, level - low] : [c.stringer, b, level - low])
      }
    }
    box("treads", [x, y, level + c.nosing / 2], [a - (across ? 1 : 0), b - (landing || across ? 0 : 1), c.nosing])
  }
}
