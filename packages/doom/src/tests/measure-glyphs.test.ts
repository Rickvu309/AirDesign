import { expect, it } from "vitest"
import { measureWithLayout, textFromMarkdown, type MeasureLayout } from "../index.js"
import { lineBaseline } from "../layout/line-baseline.js"
import { testTheme } from "../testing/theme.js"

const geist = { ascent: 1.005, descent: 0.295 }
const narrow = { ascent: 1491 / 2048, descent: 431 / 2048 }
const arabic = { ascent: 1.374, descent: 0.738 }
const devanagari = { ascent: 0.896, descent: 0.408 }

it("puts the baseline where the editor's slide paint draws it, measured in Chromium", () => {
  const at = (size: number, metrics: typeof geist) => ({ ...metrics, size })
  const painted = [
    [[at(72, geist)], 79.2, 64],
    [[at(28, geist)], 37.8, 27],
    [[at(12, geist)], 14.4, 12],
    [[at(41, geist)], 61.5, 44],
    [[at(10, geist)], 10, 10],
    [[at(14, geist)], 15.4, 13],
    [[at(9, geist)], 13.5, 12],
    [[at(18, geist)], 24.3, 17],
    [[at(30, narrow)], 40.5, 27],
    [[at(13.5, narrow)], 18.225, 14],
    [[at(11, narrow)], 11, 11],
    [[at(20, arabic), at(20, geist)], 27, 20],
    [[at(12, arabic), at(12, geist)], 14.4, 12],
    [[at(24, devanagari), at(24, geist)], 32.4, 23],
    [[at(12, geist), at(24, geist)], 32.4, 23],
  ] as const
  for (const [boxes, height, baseline] of painted) expect(lineBaseline(boxes, height)).toBe(baseline)
})

const face = { family: "airdesign-face-geist", weight: 400, style: "normal", variations: "" } as const
const glyphs = (text: string) =>
  [...text].map((_, at) => ({ id: 10 + at, cluster: at, x: at * 10, advance: 10, dx: 0, dy: 0 }))

function measureWith(pending: boolean) {
  const layout: MeasureLayout = ({ text }) => ({
    direction: "ltr",
    ...(pending ? { pending: true as const } : {}),
    lines: [
      {
        start: 0,
        end: text.length,
        advance: text.length * 10,
        faces: [{ start: 0, end: text.length, face, metrics: geist }],
        glyphs: glyphs(text),
      },
    ],
  })
  return measureWithLayout(layout)
}

it("hands each run its own glyphs, counted from the run's first character, on one line origin", () => {
  const [line] = measureWith(false)(textFromMarkdown("ab**cd**", "body"), testTheme, null).lines
  expect(line?.runs.map((run) => [run.text, run.glyphs?.map(({ id, cluster, x }) => [id, cluster, x])])).toEqual([
    [
      "ab",
      [
        [10, 0, 0],
        [11, 1, 10],
      ],
    ],
    [
      "cd",
      [
        [12, 0, 20],
        [13, 1, 30],
      ],
    ],
  ])
  const size = testTheme.textStyles.body.size
  expect(line?.baseline).toBe(lineBaseline([{ ...geist, size }], line!.h))
})

it("leaves glyphs and the baseline out while a face is still loading", () => {
  const [line] = measureWith(true)(textFromMarkdown("ab", "body"), testTheme, null).lines
  expect(line?.runs.every((run) => run.glyphs === undefined)).toBe(true)
  expect(line?.baseline).toBeUndefined()
})
