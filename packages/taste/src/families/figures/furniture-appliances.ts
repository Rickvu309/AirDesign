import design from "./furniture.json" with { type: "json" }
import { type Build, sides } from "./furniture-kit.js"
import { figureFacts } from "./facts.js"

const turn = [figureFacts.quarterTurn, 0, 0] as const
export const appliance: Build = ({ kind, width, depth, height, box, disc }) => {
  const c = design.appliance,
    w = width(),
    d = depth(),
    h = height(),
    front = -d / 2
  const fridge = kind === "fridge",
    washer = kind === "washer"
  box("", [0, c.front / 2, (h + c.trim) / 2], [w, d - c.front, h - c.trim], 2)
  box("base", [0, 0, c.trim / 2], [w - c.recess, d - c.recess, c.trim])
  if (fridge) {
    const z = h * c.divider
    box("doors", [0, front + c.front / 2, (c.trim + z) / 2], [w - 1, c.front, z - c.trim - 1], 1)
    box("handles", [0, front - 1, z - c.panel], [w * c.bar, c.trim, c.handle], 1)
    for (const side of sides) {
      box("doors", [side * w * c.quarter, front + c.front / 2, (h + z) / 2], [w / 2 - 1, c.front, h - z - 1], 1)
      box("handles", [side * c.grip, front - 1, h * c.split], [c.handle, c.trim, h * c.divider], 1)
    }
  } else {
    const z = h * c.controls
    box("", [0, front + c.front / 2, (z + h) / 2], [w, c.front, h - z])
    box("", [0, front + c.front / 2, (z + c.trim) / 2], [w, c.front, z - c.trim - c.reveal])
    for (const side of sides) disc("handles", [side * w * c.door, front - 1, (h + z) / 2], c.dial, c.trim, 0, turn)
    box("glass", [0, front, (h + z) / 2], [w * c.door, 1, c.grip])
    if (washer) {
      const r = Math.min(w * c.rim, (z - c.trim) / 2 - c.trim)
      disc("handles", [0, front, h * c.base], r, c.recess, r - c.grip, turn)
      disc("glass", [0, front - 1, h * c.base], r - c.grip, c.trim, 0, turn)
    } else {
      box("glass", [0, front, z / 2], [w - c.panel, 1, h * c.oven], c.reveal / 2)
      box("handles", [0, front - 2, z - c.trim], [w - c.recess, c.front, c.handle], 1)
    }
  }
}

export const bath: Build = ({ kind, width, depth, height, box, disc, tube, add }) => {
  const c = design.bath,
    w = width(),
    d = depth(),
    h = height(),
    a = w / 2,
    b = d / 2
  if (kind === "shower") {
    box("base", [0, 0, c.tray / 2], [w, d, c.tray], 1)
    disc("hardware", [0, 0, c.tray], c.drain, 1)
    for (const side of sides) {
      box("", [side * (a - 1), 0, h - c.rail / 2], [2, d, c.rail])
      box("glass", [side * (a - 1), 0, (h + c.tray) / 2], [c.trim, d, h - c.tray])
      for (const end of sides) box("", [side * (a - 1), end * (b - 1), h / 2], [2, 2, h])
      box("", [0, side * (b - 1), h - c.rail / 2], [w, 2, c.rail])
    }
    box("glass", [-w * c.quarter, 1 - b, (h + c.tray) / 2], [w / 2, c.trim, h - c.tray])
    box("hardware", [-c.rail, -b - 1, h / 2], [2, c.rail, c.tap])
    tube("hardware", c.pipe, [
      [0, b - c.post, c.tray],
      [0, b - c.post, h - c.post],
      [0, b - c.arm, h - c.post],
    ])
    disc("hardware", [0, b - c.arm, h - c.post], c.head, 2)
    box("hardware", [0, b - c.post, h / 2], [c.tap, c.tray, c.tray], 2)
  } else if (kind === "wc") {
    const z = Math.min(c.seat, h * c.pan),
      span = (d - c.cistern) / 2
    const y = -c.cistern / 2
    box("", [0, b - c.cistern / 2, h / 2], [w - 2, c.cistern, h], c.ring)
    disc("hardware", [0, b - c.cistern / 2, h], c.drain, 1)
    const sections = [
      [0, w * c.pedestal, span * c.cover],
      [z * c.rise, w * c.pedestal, span * c.cover],
      [z * c.cover, a, span],
      [z - c.lid, a, span],
    ]
    add("", { kind: "loft", sections }, [0, y, 0])
    add(
      "lid",
      {
        kind: "loft",
        sections: [
          [z - c.lid, a - 1, span - 1],
          [z - 1, a, span],
          [z, a - 1, span - 1],
        ],
      },
      [0, y, 0],
    )
  } else {
    const rim = h - c.neck
    box("base", [0, 0, rim / 2], [w - c.post, d - c.post, rim], 2)
    box("", [0, 0, rim], [w, d, c.rail], 1)
    const edge = b - c.post
    for (const sign of sides) {
      box("", [sign * (a - c.rail / 2), 0, (h + rim) / 2], [c.rail, d, c.neck], 1)
      box("", [0, sign * (edge + c.post / 2), (h + rim) / 2], [w - 2 * c.rail, c.post, c.neck], 1)
    }
    disc("hardware", [0, 0, rim + 2], c.drain, 1)
    tube("hardware", c.pipe, [
      [0, b - c.ring, h],
      [0, b - c.ring, h + c.tap],
      [0, 0, h + c.tap],
      [0, 0, h + c.spout],
    ])
  }
}
