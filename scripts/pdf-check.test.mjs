import { connectorLabelFaults, fontsOf, infoOf, inkReach, logoFaults, pdfFaults, tintFaults } from "./pdf-check.mjs"
import { tintColors } from "./pdf-tint-art.mjs"

const same = (name, actual, expected) => {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(`${name}\n${JSON.stringify(actual)}\n${JSON.stringify(expected)}`)
  }
}

const info = infoOf("Title:           Annual strategy review\nPages:           7\nPage size:       960 x 540 pts\n")
const fonts = fontsOf(
  [
    "name                                 type              encoding         emb sub uni object ID",
    "------------------------------------ ----------------- ---------------- --- --- --- ---------",
    "AAAAAA+Inter-Regular                 Type 3            Custom           yes yes yes     10  0",
    "BAAAAA+Inter-Bold                    CID TrueType      Identity-H       yes yes yes     11  0",
  ].join("\n"),
)
const lines = { pages: 7, lines: ["Annual strategy review 2026", "Revenue grew 12% while gross margin"] }
const text = "Annual strategy review 2026\n\nRevenue grew 12% while gross\nmargin held at 31%"

function picture(width, height, painted) {
  const head = Buffer.from(`P6\n${String(width)} ${String(height)}\n255\n`, "latin1")
  const body = Buffer.alloc(width * height * 3, 255)
  for (let y = 0; y < height; y += 1)
    for (let x = 0; x < painted; x += 1) body.fill(20, (y * width + x) * 3, (y * width + x) * 3 + 3)
  return Buffer.concat([head, body])
}

same("reads pdfinfo as poppler prints it", info, { pages: 7, width: 960, height: 540 })
same("reads pdffonts as poppler prints it", fonts, [
  { name: "AAAAAA+Inter-Regular", embedded: true, unicode: true },
  { name: "BAAAAA+Inter-Bold", embedded: true, unicode: true },
])

same(
  "passes a file with every page, a 16:9 page, embedded fonts, readable text and a full-width slide",
  pdfFaults({ info, fonts, text, lines, reach: inkReach(picture(320, 180, 320)) }),
  [],
)

same(
  "names each way the file can be wrong",
  pdfFaults({
    info: { pages: 6, width: 960, height: 720 },
    fonts: [{ name: "Inter", embedded: false, unicode: false }],
    text: "Annual strategy review 2026",
    lines,
    reach: inkReach(picture(320, 180, 245)),
  }),
  [
    "6 pages, expected 7",
    "page is 960 x 720 pt, not 16:9",
    "font Inter is not embedded",
    "font Inter has no Unicode map, so its text cannot be copied",
    'text "Revenue grew 12% while gross margin" cannot be read from the file',
    "slide 1 paints 77% of the page width",
  ],
)

same("names a file with no fonts", pdfFaults({ info, fonts: [], text, lines, reach: 1 }), [
  "no fonts in the file, so its text is not text",
])

function logos(width, height, marks) {
  const head = Buffer.from(`P6\n${String(width)} ${String(height)}\n255\n`, "latin1")
  const body = Buffer.alloc(width * height * 3, 255)
  for (const mark of marks)
    for (let y = mark.y; y < mark.y + mark.h; y += 1)
      for (let x = mark.x; x < mark.x + mark.w; x += 1) body.fill(30, (y * width + x) * 3, (y * width + x) * 3 + 3)
  return Buffer.concat([head, body])
}

const logoBoxes = [
  { x: 0, y: 0, w: 0.5, h: 0.5, ratio: 1 },
  { x: 0.5, y: 0.5, w: 0.5, h: 0.25, ratio: 2 },
]

same(
  "passes logos that print whole and as large as their boxes allow",
  logoFaults(
    logos(200, 200, [
      { x: 25, y: 0, w: 50, h: 100 },
      { x: 100, y: 100, w: 100, h: 50 },
    ]),
    [{ ...logoBoxes[0], w: 0.5, h: 0.5, ratio: 0.5 }, logoBoxes[1]],
  ),
  [],
)

same(
  "names a blank logo, a cut or stretched logo and a shrunk one",
  logoFaults(
    logos(200, 200, [
      { x: 0, y: 0, w: 100, h: 100 },
      { x: 130, y: 110, w: 40, h: 20 },
    ]),
    [{ ...logoBoxes[0], ratio: 3 }, logoBoxes[1], { x: 0, y: 0.6, w: 0.2, h: 0.2, ratio: 1 }],
  ),
  [
    "logo 1 prints 1.00:1, not its own 3:1, so it is cut or stretched",
    "logo 2 prints smaller than its box",
    "logo 3 prints blank",
  ],
)

function painted(width, height, background, marks) {
  const head = Buffer.from(`P6\n${String(width)} ${String(height)}\n255\n`, "latin1")
  const body = Buffer.alloc(width * height * 3)
  for (let at = 0; at < width * height; at += 1) body.set(background, at * 3)
  for (const mark of marks)
    for (let y = mark.y; y < mark.y + mark.h; y += 1)
      for (let x = mark.x; x < mark.x + mark.w; x += 1) body.set(mark.color, (y * width + x) * 3)
  return Buffer.concat([head, body])
}

const midnight = { background: tintColors.slide, boxes: [{ x: 0, y: 0, w: 0.5, h: 0.5, ink: tintColors.ink }] }

same(
  "passes a recolored logo that prints in its recolor on its slide",
  tintFaults(painted(100, 100, [14, 22, 38], [{ x: 10, y: 10, w: 20, h: 20, color: [244, 246, 250] }]), midnight),
  [],
)

same(
  "names a recolored logo that prints in its own colours or not at all",
  tintFaults(painted(100, 100, [14, 22, 38], [{ x: 10, y: 10, w: 20, h: 20, color: [11, 58, 111] }]), {
    ...midnight,
    boxes: [...midnight.boxes, { x: 0.5, y: 0.5, w: 0.5, h: 0.5, ink: tintColors.ink }],
  }),
  [`logo 1 prints ${tintColors.own}, not its recolor ${tintColors.ink}`, "logo 2 prints blank"],
)

const wall = {
  background: tintColors.slide,
  boxes: [{ x: 0.1, y: 0.1, w: 0.4, h: 0.2, ink: tintColors.ink, ratio: 2 }],
}

same(
  "passes a balanced logo whose ink fills its box in its own ratio, in its recolor",
  tintFaults(painted(100, 100, [14, 22, 38], [{ x: 10, y: 10, w: 40, h: 20, color: [244, 246, 250] }]), wall),
  [],
)

same(
  "names a balanced logo that prints cut or squashed",
  tintFaults(painted(100, 100, [14, 22, 38], [{ x: 10, y: 10, w: 20, h: 20, color: [244, 246, 250] }]), wall),
  ["logo 1 prints 1.00:1, not its own 2:1, so it is cut or stretched"],
)

function printedConnector({ knockout, card }) {
  const width = 200
  const height = 100
  const data = Buffer.alloc(width * height * 4, 255)
  const paint = (x, y, value) => {
    const at = (y * width + x) * 4
    data[at] = value
    data[at + 1] = value
    data[at + 2] = value
  }
  if (card !== undefined)
    for (let y = card.y; y < card.y + card.h; y += 1) for (let x = card.x; x < card.x + card.w; x += 1) paint(x, y, 238)
  for (let x = 10; x < 190; x += 1)
    if (x < knockout.x || x >= knockout.x + knockout.w) for (const y of [49, 50]) paint(x, y, 20)
  for (let x = knockout.x + 6; x < knockout.x + knockout.w - 6; x += 2) for (let y = 44; y < 56; y += 1) paint(x, y, 20)
  return { width, height, data }
}

const recorded = { x: 80, y: 38, w: 40, h: 24 }
const connectorPage = (cards) => ({
  name: "pair",
  cards,
  labels: [
    {
      name: "HTTPS",
      plate: recorded,
      route: [
        { x: 10, y: 50 },
        { x: 190, y: 50 },
      ],
    },
  ],
})
same(
  "a plate cut into its connector, clear of every card, passes",
  connectorLabelFaults(printedConnector({ knockout: recorded }), connectorPage([{ x: 150, y: 30, w: 40, h: 40 }])),
  [],
)
same(
  "a plate printed on a card is named",
  connectorLabelFaults(
    printedConnector({ knockout: recorded, card: { x: 70, y: 30, w: 40, h: 40 } }),
    connectorPage([{ x: 70, y: 30, w: 40, h: 40 }]),
  ),
  ["pair: HTTPS sits on a card", "pair: HTTPS prints its plate on something other than the slide"],
)
same(
  "a plate printed 4 px along its connector from where the editor placed it is named",
  connectorLabelFaults(printedConnector({ knockout: { ...recorded, x: 84 } }), connectorPage([])),
  ["pair: HTTPS: its connector runs into the plate"],
)
