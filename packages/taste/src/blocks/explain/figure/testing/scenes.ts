type Raw = Record<string, unknown>

const box = (name: string, at: readonly number[], size: readonly number[], tone = "structure"): Raw => ({
  name,
  group: "frame",
  kind: "box",
  tone,
  at,
  size,
})
const rod = (
  name: string,
  axis: string,
  at: readonly number[],
  length: number,
  radius: number,
  group = "frame",
): Raw => ({
  name,
  group,
  kind: "rod",
  tone: "structure",
  at,
  axis,
  length,
  radius,
})
const barrel = (name: string, at: readonly number[]): Raw => ({
  name,
  group: "floor",
  kind: "cylinder",
  tone: "subject",
  at,
  radius: 12,
  height: 30,
})

export const frameScene = {
  camera: { azimuth: 30, elevation: 30 },
  groups: [
    { name: "frame", apart: [0, 0, 60] },
    { name: "floor", apart: [0, 0, 0] },
  ],
  parts: [
    { ...box("Floor", [-120, -90, -4], [240, 180, 4], "base"), group: "floor" },
    ...[-96, 96].flatMap((x) =>
      [-60, 60].map((y) => box(`Post ${String(x)} ${String(y)}`, [x - 4, y - 4, 0], [8, 8, 60])),
    ),
    ...[-60, 60].map((y) => box(`Beam ${String(y)}`, [-100, y - 4, 60], [200, 8, 6])),
    ...[-40, 0, 40].map((x) => box(`Cross ${String(x)}`, [x - 3, -70, 66], [6, 140, 6])),
    box("Carriage", [-8, -10, 72], [16, 20, 10], "lit"),
    { ...box("Crate", [-30, -30, 0], [50, 40, 30], "subject"), group: "floor" },
    barrel("Barrel 1", [60, 20, 0]),
    barrel("Barrel 2", [60, -20, 0]),
    rod("Rail 1", "x", [-110, -40, 2], 220, 2, "floor"),
    rod("Rail 2", "x", [-110, 40, 2], 220, 2, "floor"),
    rod("Rung 1", "y", [-96, -56, 30], 112, 2),
    rod("Rung 2", "y", [96, -56, 30], 112, 2),
    rod("Brace 1", "x", [-92, -60, 20], 184, 2),
    rod("Brace 2", "x", [-92, 60, 20], 184, 2),
    {
      name: "Beam marks",
      kind: "ticks",
      on: "Cross 0",
      tone: "base",
      at: [-3, -66, 72],
      axis: "y",
      length: 50,
      every: 4,
      major: 4,
      mark: 2,
    },
    { name: "Barrel grip", kind: "knurl", on: "Barrel 1", tone: "base", count: 40 },
    { name: "Crate dots", kind: "dots", on: "Crate", tone: "base", at: [-24, -24, 30], columns: 5, rows: 4, gap: 8 },
    { name: "Barrel lid", kind: "ring", on: "Barrel 2", tone: "base", at: [60, -20, 30], radius: 9 },
    { name: "Carriage pointer", kind: "needle", on: "Carriage", tone: "lit", at: [0, 0, 82], length: 6, turn: 0.1 },
  ],
}

const cells = Array.from({ length: 36 }, (_, at) => {
  const [row, column] = [Math.floor(at / 6), at % 6]
  const [x, y] = [column * 40 - 100, row * 40 - 100]
  const height = 10 + ((row * 7 + column * 3) % 25)
  const lift = 6 + ((row + column) % 3) * 3
  const block = `Block ${String(row)}${String(column)}`
  const drum = `Drum ${String(row)}${String(column)}`
  return [
    {
      name: block,
      group: "cells",
      kind: "box",
      tone: "structure",
      at: [x - 12, y - 12, 0],
      size: [24, 24, height],
      round: 2,
    },
    {
      name: drum,
      group: "cells",
      kind: "cylinder",
      tone: at === 14 ? "lit" : "subject",
      at: [x, y, height],
      radius: 8,
      height: lift,
    },
    { name: `${drum} lid`, kind: "ring", on: drum, tone: "base", at: [x, y, height + lift], radius: 5 },
    { name: `${drum} grip`, kind: "knurl", on: drum, tone: "base", count: 24 },
  ]
}).flat()

export const trayScene = {
  camera: { azimuth: 50, elevation: 35 },
  groups: [{ name: "bars", apart: [0, 0, 40] }],
  parts: [
    { name: "Tray", group: "cells", kind: "box", tone: "base", at: [-130, -130, -6], size: [260, 260, 6], round: 8 },
    ...cells,
    ...[-80, -40, 0, 40, 80, 120].map((y, at) => rod(`Bar x ${String(at)}`, "x", [-125, y - 20, 50], 250, 2, "bars")),
    ...[-80, -40, 0, 40, 80, 120].map((x, at) => rod(`Bar y ${String(at)}`, "y", [x - 20, -125, 55], 250, 2, "bars")),
  ],
}
