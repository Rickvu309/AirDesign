import {
  around,
  choice,
  fine,
  flag,
  heavy,
  lines,
  mid,
  oval,
  poly,
  prop,
  pts,
  range,
  rect,
  rounded,
  seed,
  spread,
  swell,
} from "./ink.js"

const busStop = prop(
  "Bus stop pole with round or square sign, timetable and base; grip at the pole",
  [100, 300],
  [50, 196],
  { plate: choice("round", "square"), timetable: flag(true), worn: flag() },
  (p, v) => {
    p.fill("Ground shadow", oval(54, 294, 40, 5), "tone")
    p.face(
      "Base",
      poly([
        ...around(50, 268, 24, 6, 180, 360, 12),
        [74, 290],
        ...around(50, 290, 24, 6, 0, 180, 12).slice(1),
        [26, 268],
      ]),
      "tone",
      heavy,
    )
    p.face("Base top", oval(50, 268, 24, 6), "paper", mid)
    p.fill("Base shade", poly(pts("60 272 74 268 74 290 60 294")), "shade")
    p.line(
      "Concrete pits",
      spread(6, (i) =>
        lines([
          [30 + i * 7, 278 + (i % 3) * 4],
          [31.4 + i * 7, 278.6 + (i % 3) * 4],
        ]),
      ),
      fine,
    )
    p.face("Pole", rect(46.6, 52, 6.8, 218), "paper", heavy)
    p.fill("Pole shade", rect(50.8, 53, 2.4, 216), "tone")
    p.line("Pole bands", lines(pts("46.6 240 53.4 240"), pts("46.6 246 53.4 246")), mid)
    if (v.timetable) {
      p.face("Timetable", rect(28, 108, 44, 66), "paper", heavy)
      p.fill("Header", rect(28, 108, 44, 10))
      p.line(
        "Rows",
        spread(9, (i) =>
          lines([
            [32, 124 + i * 5.6],
            [68, 124 + i * 5.6],
          ]),
        ),
        fine,
        "tone",
      )
      p.line("Columns", lines(pts("40 120 40 172"), pts("54 120 54 172")), fine)
      p.fill(
        "Times",
        spread(18, (i) => rect(43 + (i % 2) * 14 + ((i * 3) % 4), 122.6 + Math.floor(i / 2) * 5.6, 6 + (i % 3), 2)),
        "shade",
      )
      p.taper("Plastic glare", swell(pts("60 112 66 140 62 170"), 2), "paper")
    }
    p.face("Route plate", rect(36, 78, 28, 12), "ink", mid)
    p.line("Route mark", lines(pts("40 84 60 84")), mid, "paper")
    if (v.plate === "round") {
      p.face("Sign", oval(50, 40, 34), "paper", heavy)
      p.line("Sign ring", poly(around(50, 40, 28, 28, 0, 360, 32), false), heavy)
    } else {
      p.face("Sign", rounded(16, 6, 68, 66, 6), "paper", heavy)
      p.line("Sign ring", rect(22, 12, 56, 54), heavy)
    }
    p.face("Bus", rounded(32, 28, 36, 20, 4), "ink", fine)
    p.fill("Bus windows", rect(36, 31, 8, 7) + rect(46, 31, 8, 7) + rect(56, 31, 8, 7), "paper")
    p.fill("Bus wheels", oval(40, 49, 3.6) + oval(60, 49, 3.6))
    p.fill("Bus wheel hubs", oval(40, 49, 1.4) + oval(60, 49, 1.4), "paper")
    if (v.worn) {
      p.taper("Rust run", swell(pts("49 76 48.6 96 49.4 104"), 2), "shade")
      p.fill("Sticker scraps", poly(pts("47 200 53 198 53 208 48 206")) + poly(pts("47 216 52 214 51 220")), "tone")
      p.line("Scratches", lines(pts("22 28 30 22"), pts("66 56 72 50")), fine)
    }
  },
)

const vending = prop(
  "Drink vending machine, lit or dark, rows of drinks; grip at the outlet flap",
  [180, 302],
  [82, 262],
  { lit: flag(true), rows: range(2, 3, 4), worn: flag(), seed },
  (p, v) => {
    const lit = Boolean(v.lit)
    p.face("Top", poly(pts("6 14 22 6 174 6 158 14")), "tone", heavy)
    p.face("Side", poly(pts("158 14 174 6 174 290 158 298")), "shade", heavy)
    p.face("Cabinet", rect(6, 14, 152, 284), "paper", heavy)
    p.face("Window", rect(16, 24, 116, 152), lit ? "paper" : "tone", heavy)
    const rows = Math.round(Number(v.rows))
    const tall = 152 / rows
    for (let r = 0; r < rows; r++) {
      const y = 24 + r * tall
      for (let i = 0; i < 6; i++) {
        const x = 24 + i * 18.4
        const bottle = p.random() < 0.4
        const h = tall - 22
        if (bottle) {
          p.face(
            "Bottle",
            poly([
              [x - 3, y + 6],
              [x + 3, y + 6],
              [x + 3, y + 10],
              [x + 6.4, y + 16],
              [x + 6.4, y + 6 + h],
              [x - 6.4, y + 6 + h],
              [x - 6.4, y + 16],
              [x - 3, y + 10],
            ]),
            "paper",
            mid,
          )
          p.fill("Cap", rect(x - 3, y + 4, 6, 4))
        } else p.face("Can", rounded(x - 6.6, y + 10, 13.2, h - 4, 2), "paper", mid)
        const label = p.random()
        p.fill(
          "Label",
          rect(x - 6, y + 14 + h * 0.3, 12, h * 0.36),
          label < 0.33 ? "ink" : label < 0.66 ? "shade" : "tone",
        )
        p.line(
          "Shine",
          lines([
            [x - 3.6, y + 12],
            [x - 3.6, y + 2 + h],
          ]),
          fine,
          "paper",
        )
        p.face("Price", rect(x - 6, y + tall - 11, 12, 4), "ink", fine)
        p.face("Button", rounded(x - 4, y + tall - 6, 8, 4, 2), lit ? "paper" : "shade", fine)
      }
      p.line(
        "Shelf",
        lines([
          [16, y + tall - 12],
          [132, y + tall - 12],
        ]),
        mid,
      )
    }
    if (lit) p.taper("Window glare", swell(pts("28 30 74 120 100 170"), 6), "paper")
    p.face("Money panel", rect(136, 24, 16, 152), "tone", mid)
    p.face("Coin slot", rect(140, 40, 8, 14), "ink", fine)
    p.face("Note slot", rect(138, 64, 12, 4), "ink", fine)
    p.face("Display", rect(138, 78, 12, 10), lit ? "ink" : "shade", fine)
    p.line("Digits", lines(pts("140 83 142 83"), pts("144 81 144 85"), pts("146 83 148 83")), fine, "paper")
    p.face("Return lever", rounded(139, 96, 10, 18, 3), "shade", fine)
    p.face("Change cup", rect(138, 150, 12, 14), "ink", fine)
    p.face("Advert", rect(16, 184, 136, 52), "paper", mid)
    p.fill(
      "Advert stripes",
      spread(6, (i) =>
        poly([
          [16 + i * 24, 236],
          [30 + i * 24, 184],
          [40 + i * 24, 184],
          [26 + i * 24, 236],
        ]),
      ),
      "tone",
    )
    p.face("Advert disc", oval(84, 210, 18), "ink", mid)
    p.line("Advert ring", poly(around(84, 210, 13, 13, 0, 360, 20), false), fine, "paper")
    p.face("Outlet", rect(24, 246, 116, 32), "ink", heavy)
    p.face("Flap", poly(pts("28 250 136 250 134 266 30 266")), "shade", mid)
    p.line("Flap hinge", lines(pts("30 252 134 252")), fine, "paper")
    p.face("Kick plate", rect(6, 284, 152, 14), "shade", mid)
    if (v.worn) {
      p.face(
        "Stickers",
        poly(pts("110 196 126 192 128 204 112 208")) + poly(pts("20 280 34 278 34 288 22 290")),
        "paper",
        fine,
      )
      p.line("Scratches", lines(pts("24 214 44 204"), pts("120 226 138 218"), pts("10 120 12 160")), fine)
      p.fill(
        "Rust",
        spread(5, (i) => oval(16 + i * 30, 292, 4 + (i % 2) * 2, 2)),
        "ink",
      )
    }
  },
)

export const street = {
  "bus-stop-sign": busStop,
  "vending-machine": vending,
}
