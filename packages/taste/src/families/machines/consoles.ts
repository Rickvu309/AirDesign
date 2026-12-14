import {
  around,
  bend,
  choice,
  fine,
  flag,
  heavy,
  hatch,
  lines,
  machine,
  mid,
  oval,
  poly,
  rect,
  rounded,
  seed,
  segs,
  shape,
  shine,
  spread,
  tube,
  type Pen,
  type Point,
} from "./ink.js"

function screen(p: Pen, x: number, y: number, w: number, h: number, show: string, random: () => number) {
  p.face("Screen", rounded(x, y, w, h, 2), "ink", mid)
  if (show === "wave")
    p.line(
      "Waveform",
      poly(
        Array.from({ length: 24 }, (_, i): Point => [
          x + 3 + ((w - 6) * i) / 23,
          y + h / 2 + Math.sin(i * 0.9) * h * 0.28 * (0.5 + random() * 0.5),
        ]),
        false,
      ),
      fine,
      "paper",
    )
  else if (show === "radar") {
    const cx = x + w / 2,
      cy = y + h / 2,
      r = Math.min(w, h) * 0.42
    p.line(
      "Radar rings",
      oval(cx, cy, r) + oval(cx, cy, r * 0.5) + segs(`${cx - r} ${cy} ${cx + r} ${cy} ${cx} ${cy - r} ${cx} ${cy + r}`),
      fine,
      "paper",
    )
    p.fill("Sweep", poly([[cx, cy], ...around(cx, cy, r, r, -60, -20, 5)]), "tone")
    p.fill("Blips", oval(cx + r * 0.3, cy - r * 0.4, 1.4) + oval(cx - r * 0.5, cy + r * 0.2, 1.4), "paper")
  } else if (show === "bars")
    p.fill(
      "Bars",
      spread(6, (i) => {
        const bh = (h - 6) * (0.3 + random() * 0.65)
        return rect(x + 3 + i * ((w - 6) / 6), y + h - 3 - bh, (w - 6) / 6 - 2, bh)
      }),
      "tone",
    )
  else if (show === "alarm") {
    p.fill("Alarm field", rect(x + 2, y + 2, w - 4, h - 4), "shade")
    p.face(
      "Alarm sign",
      shape(`${x + w / 2} ${y + 4} ${x + w / 2 + h * 0.4} ${y + h - 4} ${x + w / 2 - h * 0.4} ${y + h - 4}`),
      "paper",
      fine,
    )
    p.fill("Alarm mark", rect(x + w / 2 - 1, y + h * 0.35, 2, h * 0.3) + rect(x + w / 2 - 1, y + h * 0.72, 2, 2))
  } else
    p.line(
      "Text rows",
      spread(Math.max(2, Math.floor(h / 6)), (i) =>
        segs(`${x + 4} ${y + 5 + i * 6} ${x + 4 + (w - 8) * (0.4 + random() * 0.6)} ${y + 5 + i * 6}`),
      ),
      fine,
      "paper",
    )
}

function buttons(
  p: Pen,
  x: number,
  y: number,
  cols: number,
  rows: number,
  gap: number,
  lit: boolean,
  random: () => number,
) {
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const on = lit && random() > 0.55
      p.face("Button", rounded(x + c * gap, y + r * gap, gap * 0.7, gap * 0.6, 1.2), on ? "paper" : "shade", fine)
    }
}

const cockpit = machine(
  "Mech or jet cockpit from the pilot's seat: canopy, HUD, screens, joysticks",
  [320, 220],
  { hud: choice("target", "map", "off"), alert: flag(), outside: choice("sky", "night"), seed },
  (p, v) => {
    const night = v.outside === "night"
    p.fill("Outside", shape("0 0 320 0 320 140 0 140"), night ? "shade" : "paper")
    if (!night) {
      p.line("Horizon", segs("0 104 320 96"), mid)
      p.fill("Ground", shape("0 104 320 96 320 140 0 140"), "tone")
      p.line(
        "Clouds",
        poly(around(60, 50, 30, 8, 180, 360, 8), false) + poly(around(250, 36, 40, 9, 180, 360, 8), false),
        fine,
      )
    } else
      p.fill(
        "Stars",
        spread(14, (i) => oval(10 + ((i * 97) % 300), 8 + ((i * 41) % 80), 1)),
        "paper",
      )
    p.face("Canopy frame", shape("0 0 320 0 320 18 280 26 230 10 160 6 90 10 40 26 0 18"), "ink", heavy)
    p.face("Canopy bows", shape("0 18 40 26 60 140 0 140") + shape("320 18 280 26 260 140 320 140"), "ink", heavy)
    p.line("Glass glare", segs("70 30 110 90 230 24 250 60"), fine, "paper")
    if (v.hud !== "off") {
      p.line("HUD glass", shape("120 40 200 40 206 110 114 110"), fine, night ? "paper" : "ink")
      const paint = night ? "paper" : "ink"
      if (v.hud === "target") {
        p.line(
          "Reticle",
          oval(160, 74, 18) + segs("160 46 160 62 160 86 160 102 132 74 148 74 172 74 188 74"),
          mid,
          paint,
        )
        p.line("Lock box", shape("176 50 196 50 196 66 176 66"), mid, paint)
        p.line(
          "Pitch ladder",
          spread(4, (i) => segs(`${124} ${50 + i * 16} ${136} ${50 + i * 16}`)),
          fine,
          paint,
        )
      } else
        p.line(
          "Map grid",
          spread(5, (i) => segs(`${124 + i * 18} 44 ${120 + i * 18} 106`)) +
            spread(4, (i) => segs(`122 ${50 + i * 16} 200 ${50 + i * 16}`)) +
            poly(
              [
                [130, 100],
                [150, 80],
                [170, 86],
                [190, 56],
              ],
              false,
            ),
          fine,
          paint,
        )
    }
    p.face("Dashboard", shape("0 120 60 112 120 108 200 108 260 112 320 120 320 220 0 220"), "ink", heavy)
    p.line("Dash edge", segs("2 124 60 116 120 112 200 112 260 116 318 124"), fine, "paper")
    const show = v.alert ? "alarm" : "wave"
    screen(p, 24, 132, 70, 46, show, p.random)
    screen(p, 124, 126, 72, 52, v.hud === "map" ? "radar" : "bars", p.random)
    screen(p, 226, 132, 70, 46, v.alert ? "alarm" : "text", p.random)
    buttons(p, 28, 184, 8, 2, 8, true, p.random)
    buttons(p, 230, 184, 8, 2, 8, true, p.random)
    p.face("Gauge", oval(160, 196, 12), "paper", mid)
    p.line("Gauge needle", segs("160 196 166 188"), mid)
    for (const x of [92, 228]) {
      tube(p, "Joystick shaft", [x, 220], [x, 190], 8, "shade", mid)
      p.face("Joystick grip", rounded(x - 9, 168, 18, 26, 7), "shade", heavy)
      p.fill("Trigger", rect(x - 3, 172, 6, 6), "paper")
      p.line("Grip ridges", segs(`${x - 6} 184 ${x + 6} 184 ${x - 6} 188 ${x + 6} 188`), fine, "paper")
    }
    if (v.alert) p.line("Alarm hatch", hatch(0, 0, 320, 18, 8, 0.8), fine, "paper")
  },
)

const panel = machine(
  "Control console seen from the operator: screens, dials, switches, a red button",
  [260, 190],
  { screen: choice("wave", "text", "alarm"), lit: flag(true), cover: flag(true), seed },
  (p, v) => {
    p.face("Console body", shape("6 60 254 60 258 186 2 186"), "shade", heavy)
    p.line(
      "Kick panel",
      segs("8 160 252 160") + spread(10, (i) => segs(`${30 + i * 22} 166 ${30 + i * 22} 182`)),
      fine,
      "paper",
    )
    p.face("Top panel", shape("20 70 240 70 254 150 6 150"), "paper", heavy)
    p.fill("Top shade", shape("6 140 254 140 254 150 6 150"), "tone")
    p.face("Screen bank", shape("30 4 230 4 236 62 24 62"), "ink", heavy)
    screen(p, 38, 10, 84, 46, String(v.screen), p.random)
    screen(p, 132, 10, 90, 46, v.screen === "alarm" ? "alarm" : "radar", p.random)
    buttons(p, 28, 78, 10, 2, 9, v.lit === true, p.random)
    for (let i = 0; i < 3; i++) {
      const x = 140 + i * 26
      p.face("Dial", oval(x, 88, 10), "paper", mid)
      p.line(
        "Dial ticks",
        spread(6, (k) =>
          lines(
            around(x, 88, 7.4, 7.4, 140 + k * 52, 140 + k * 52, 1).concat(
              around(x, 88, 9.4, 9.4, 140 + k * 52, 140 + k * 52, 1),
            ),
          ),
        ),
        fine,
      )
      const a = (200 + p.random() * 140) * (Math.PI / 180)
      p.line(
        "Dial needle",
        lines([
          [x, 88],
          [x + Math.cos(a) * 7, 88 + Math.sin(a) * 7],
        ]),
        mid,
      )
    }
    for (let i = 0; i < 6; i++) {
      const x = 26 + i * 14
      p.face("Slider slot", rect(x, 104, 4, 32), "ink", fine)
      p.face("Slider knob", rect(x - 3, 104 + p.random() * 26, 10, 6), "paper", fine)
    }
    for (let i = 0; i < 5; i++) {
      const x = 122 + i * 14
      p.face("Toggle base", oval(x, 128, 4), "shade", fine)
      tube(p, "Toggle", [x, 128], [x + (i % 2 ? 4 : -4), 116], 2.4, "paper", fine)
    }
    p.face("Red button", oval(220, 120, 14, 10), "ink", heavy)
    p.fill("Button shine", oval(215, 116, 4, 2.4), "paper")
    if (v.cover) {
      p.face("Safety cover", shape("204 106 236 106 240 132 200 132"), "tone", mid)
      p.line("Cover stripes", hatch(202, 108, 36, 22, 7, 0.7), fine)
    }
    shine(
      p,
      [
        [24, 74],
        [130, 72],
        [234, 74],
      ],
      2.2,
    )
  },
)

const rack = machine(
  "Server rack front: stacked servers, blinking lights, patch cables",
  [130, 270],
  { door: choice("open", "mesh"), cables: flag(true), units: choice("full", "half"), seed },
  (p, v) => {
    p.face("Cabinet", rect(4, 4, 122, 262), "ink", heavy)
    p.fill("Feet", rect(10, 262, 12, 6) + rect(108, 262, 12, 6))
    p.face("Rails", rect(12, 12, 6, 246) + rect(112, 12, 6, 246), "shade", fine)
    p.line(
      "Rail holes",
      spread(30, (i) => segs(`15 ${16 + i * 8} 15 ${18 + i * 8} 115 ${16 + i * 8} 115 ${18 + i * 8}`)),
      fine,
      "paper",
    )
    const count = v.units === "half" ? 6 : 11
    for (let i = 0; i < count; i++) {
      const y = 16 + i * 22
      if (i === 2) {
        p.face("Patch panel", rect(18, y, 94, 14), "shade", fine)
        p.fill(
          "Ports",
          spread(12, (k) => rect(22 + k * 7.4, y + 4, 5, 5)),
          "ink",
        )
        continue
      }
      p.face("Server", rect(18, y, 94, 18), "paper", mid)
      p.fill("Server shade", rect(18, y + 14, 94, 4), "tone")
      p.line(
        "Drive bays",
        spread(6, (k) => segs(`${24 + k * 10} ${y + 3} ${24 + k * 10} ${y + 13}`)),
        fine,
      )
      p.line(
        "Vent",
        spread(5, (k) => segs(`${84 + k * 4} ${y + 4} ${84 + k * 4} ${y + 12}`)),
        fine,
      )
      p.fill(
        "Lights",
        spread(3, (k) => oval(78 - k * 6, y + 8, 1.4)),
        p.random() > 0.4 ? "ink" : "tone",
      )
      p.fill("Lit", oval(26, y + 8, 1.6), "ink")
    }
    if (count < 11) {
      p.fill("Empty bay", rect(18, 16 + count * 22, 94, 242 - count * 22), "shade")
      p.line(
        "Blank plates",
        spread(4, (k) => segs(`18 ${150 + k * 26} 112 ${150 + k * 26}`)),
        fine,
        "paper",
      )
    }
    if (v.cables) {
      p.line(
        "Patch cables",
        spread(6, (k) => poly(bend([24 + k * 7.4, 66], [40 + k * 10, 82 + k * 3], [52 + k * 9.6, 66], 8), false)),
        mid,
        "ink",
      )
      p.line("Cable ties", segs("4 120 12 120 4 160 12 160 4 200 12 200"), mid)
    }
    if (v.door === "mesh") {
      p.face("Door", rect(4, 4, 122, 262), "tone", heavy)
      p.line("Mesh", hatch(8, 8, 114, 254, 6, 0.6) + hatch(8, 8, 114, 254, 6, -0.6), fine, "ink")
      p.face("Handle", rounded(112, 110, 8, 40, 3), "ink", mid)
    }
    shine(
      p,
      [
        [8, 20],
        [7, 130],
        [8, 250],
      ],
      2,
    )
  },
)

export const consoles = { cockpit, "control-panel": panel, "server-rack": rack }
