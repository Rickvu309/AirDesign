import {
  advise,
  BlockPropertyError,
  choice,
  counts,
  filled,
  keysOf,
  list,
  picture,
  type Property,
  quote,
  text,
  type Values,
} from "../../../tree/index.js"
import { type Child, type LayoutFrame, columnFrame, gridFrame, originBox } from "../../../tree/index.js"
import { bytesOf, limits } from "@airdesign/doom"
import type { Kit } from "../../../parts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { gridOf, none, ruledHeading, ruledRows, shared, stacked, tableRow } from "../../../families/tables/index.js"

const listRules = counts({ mostListed: 10, roomy: 6, mostRooms: 8, mostItems: 64, centDigits: 2, cents: 100 })
const columnOrder = ["Item", "Size", "Finish", "Qty", "Each", "Cost"] as const
type Column = (typeof columnOrder)[number]
const roomName = "Room"
const totalName = "Total"
const subtotalName = "Subtotal"
const gutter = "{space.200}"
const band = "{space.150}"
const itemGap = "{space.100}"
const itemFields = ["room", "name", "picture", "size", "code", "quantity", "price"] as const

const advice =
  "Put each room or two on their own slide with rooms, and show the whole home on one slide with view rooms."

export type Item = {
  readonly room: string
  readonly name: string
  readonly picture?: string
  readonly size?: string
  readonly code?: string
  readonly quantity?: Amount
  readonly price?: Amount
}

type Amount = number | string | null

const words = text("")
const line = filled("Item")
const shot = picture()

const isAmount = (value: unknown) =>
  value === undefined || value === null || typeof value === "number" || words.accepts(value)

function isItem(value: unknown): value is Item {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false
  const item = value as Record<string, unknown>
  return (
    Object.keys(item).every((key) => (itemFields as readonly string[]).includes(key)) &&
    line.accepts(item.room) &&
    line.accepts(item.name) &&
    (item.picture === undefined || shot.accepts(item.picture)) &&
    (item.size === undefined || words.accepts(item.size)) &&
    (item.code === undefined || words.accepts(item.code)) &&
    isAmount(item.quantity) &&
    isAmount(item.price)
  )
}

const defaultItems: readonly Item[] = [
  { room: "Living room", name: "Linen sofa", size: "280 x 95 cm", code: "FB-01", quantity: 1, price: 62 },
  { room: "Living room", name: "Oak slat wall", size: "4.2 x 2.7 m", code: "WD-02", quantity: 1, price: 38 },
  { room: "Living room", name: "Wool rug", size: "320 x 220 cm", code: "TX-01", quantity: 1, price: 18 },
  { room: "Kitchen", name: "Oak cabinets", size: "3.6 m run", code: "WD-01", quantity: 1, price: 96 },
  { room: "Kitchen", name: "Oak stool", size: "45 cm seat", code: "WD-01", quantity: 3, price: 4 },
  { room: "Main bedroom", name: "Oak bed", size: "180 x 200 cm", code: "WD-01", quantity: 1, price: 34 },
]

const items: Property<readonly Item[]> = {
  type: `a list of 1 to ${String(listRules.mostItems)} products, each { room, name, picture?, size?, code?, quantity?, price? }: room and name in words; picture an https address or a picture's asset hash; size its dimensions in words; code the finish code from the finish board, such as WD-01; quantity a number, 1 when left out; price the price of one in the unit, a number, or null when it is not priced yet`,
  default: defaultItems,
  accepts: (value): value is readonly Item[] =>
    Array.isArray(value) &&
    value.length >= 1 &&
    value.length <= listRules.mostItems &&
    value.every(isItem) &&
    bytesOf(JSON.stringify(value)) <= limits.valueBytes,
  pictures: (value, field, swap) =>
    Array.isArray(value)
      ? value.map((item: unknown, at) =>
          typeof item === "object" && item !== null && !Array.isArray(item) && "picture" in item
            ? {
                ...item,
                picture: shot.pictures?.((item as Item).picture, `${field}.${String(at)}.picture`, swap),
              }
            : item,
        )
      : value,
}

const listProps = {
  unit: filled("Million VND", "the currency and scale every price is in, such as Million VND, VND or $ thousand"),
  items,
  view: choice(["products", "rooms"], "products"),
  rooms: list(filled("Living room"), [], listRules.mostItems),
}

type ListProps = Values<typeof listProps>

type Money = bigint
type Line = {
  readonly name: string
  readonly picture: string
  readonly size: string
  readonly code: string
  readonly quantity: number
  readonly price: Money | undefined
  readonly cost: Money | undefined
}
type Room = { readonly name: string; readonly lines: readonly Line[]; readonly cost: Money }

const hundred = BigInt(listRules.cents)

function decimalsOf(value: number): number {
  const [, fraction = ""] = String(value).split(".")
  return fraction.length
}

function amountOf(name: string, field: "quantity" | "price", value: unknown, unit: string): number | undefined {
  if (field === "price" && (value === undefined || value === null)) return undefined
  if (field === "quantity" && value === undefined) return 1
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || decimalsOf(value) > listRules.centDigits)
    throw new BlockPropertyError(
      "items",
      field === "price"
        ? `product-list: give the price of one ${quote(name)} as a number in ${unit} with at most two decimals, such as 62 or 4.5, or null when it is not priced yet, not ${JSON.stringify(value)}.`
        : `product-list: give the quantity of ${quote(name)} as a number with at most two decimals, such as 1, 3 or 12.5, not ${JSON.stringify(value)}.`,
    )
  return value
}

const cents = (value: number): Money => BigInt(Math.round(value * Number(hundred)))

function roundTo(value: Money, from: Money, to: Money): Money {
  const step = from / to
  return (value + step / 2n) / step
}

function moneyWords(value: Money, digits: number): string {
  const scale = 10n ** BigInt(digits)
  const whole = (value / scale).toLocaleString("en-US")
  if (digits === 0) return whole
  return `${whole}.${(value % scale).toString().padStart(digits, "0")}`
}

function roomsOf({ items: given, unit }: ListProps) {
  const prices = given.map(({ name, price }) => amountOf(name.trim(), "price", price, unit))
  const digits = Math.max(0, ...prices.map((price) => (price === undefined ? 0 : decimalsOf(price))))
  const shown = 10n ** BigInt(digits)
  const named = new Map<string, Line[]>()
  for (const [at, item] of given.entries()) {
    const name = item.name.trim()
    const quantity = amountOf(name, "quantity", item.quantity, unit)!
    const price = prices[at]
    const cost = price === undefined ? undefined : roundTo(cents(quantity) * cents(price), hundred * hundred, shown)
    const room = item.room.trim()
    const lines = named.get(room) ?? []
    named.set(room, lines)
    lines.push({
      name,
      picture: item.picture ?? "",
      size: (item.size ?? "").trim(),
      code: (item.code ?? "").trim(),
      quantity,
      price: price === undefined ? undefined : roundTo(cents(price), hundred, shown),
      cost,
    })
  }
  if (named.size > listRules.mostRooms)
    advise(
      "items",
      "block-count",
      `${String(named.size)} rooms are more than the ${String(listRules.mostRooms)} one budget reads well with. Join the smallest rooms into one, such as Hall and storage.`,
    )
  const rooms: readonly Room[] = [...named].map(([name, lines]) => ({
    name,
    lines,
    cost: lines.reduce((sum, { cost }) => sum + (cost ?? 0n), 0n),
  }))
  const unpriced = given.filter(({ price }) => price === undefined || price === null).length
  return { rooms, digits, unpriced }
}

function shownRooms(rooms: readonly Room[], asked: readonly string[], view: ListProps["view"]): readonly Room[] {
  if (asked.length === 0) return rooms
  if (view === "rooms")
    throw new BlockPropertyError(
      "rooms",
      "product-list: the rooms view always shows every room, so leave rooms empty, or use view products to list the products of some rooms.",
    )
  const names = rooms.map(({ name }) => name)
  const missing = asked.find((name) => !names.includes(name.trim()))
  if (missing !== undefined)
    throw new BlockPropertyError(
      "rooms",
      `product-list: no product is in the room ${quote(missing)}. Name rooms the items use: ${names.map(quote).join(", ")}.`,
    )
  return rooms.filter(({ name }) => asked.some((each) => each.trim() === name))
}

function noteOf(kit: Kit, lines: readonly string[]): readonly Child[] {
  if (lines.length === 0) return []
  return [
    columnFrame("Note", { sizing: { w: "fill", h: "hug" }, padding: { ...none, t: "{space.200}" } }, [
      kit.part("label", { name: "Words", text: lines.join(" "), size: "caption", emphasis: "muted" }),
    ]),
  ]
}

function unpricedWords(count: number): readonly string[] {
  if (count === 0) return []
  return [
    count === 1
      ? "1 product is not priced yet and is left out of the totals."
      : `${String(count)} products are not priced yet and are left out of the totals.`,
  ]
}

type Size = `{${string}}` | number

const blank = (name: string, w: Size, h: Size, place: object = {}): LayoutFrame => ({
  type: "frame",
  name,
  props: { box: originBox(w, h), sizing: { w: "fixed", h: "fixed" }, layout: stacked, ...place },
  children: [],
})

function productsFrame(props: ListProps, kit: Kit): readonly Child[] {
  const { rooms: all, digits, unpriced } = roomsOf(props)
  const rooms = shownRooms(all, props.rooms, props.view)
  const listed = rooms.reduce((sum, { lines }) => sum + lines.length, 0)
  if (listed > listRules.mostListed)
    advise(
      "items",
      "block-count",
      `${String(listed)} products are more than the ${String(listRules.mostListed)} one slide reads well with. ${advice}`,
    )
  const roomy = listed <= listRules.roomy
  const pictureW: Size = roomy ? "{sizing.productList.picture.large.w}" : "{sizing.productList.picture.small.w}"
  const pictureH: Size = roomy ? "{sizing.productList.picture.large.h}" : "{sizing.productList.picture.small.h}"
  const lines = rooms.flatMap((room) => room.lines)
  const kept = columnOrder.filter(
    (name) =>
      (name !== "Size" || lines.some(({ size }) => size !== "")) &&
      (name !== "Finish" || lines.some(({ code }) => code !== "")),
  )
  const restShares = (
    [
      "{layout.region.productList.item}",
      "{layout.region.productList.size}",
      "{layout.region.productList.code}",
      "{layout.region.productList.quantity}",
      "{layout.region.productList.each}",
      "{layout.region.productList.cost}",
    ] as const
  )
    .filter((_, at) => kept.includes(columnOrder[at]!))
    .map((name) => kit.number(name))
  const restFr = restShares.reduce((sum, each) => sum + each, 0)
  const roomFr = kit.number("{layout.region.productList.room}")
  const outer = gridOf(shared([roomFr, restFr]), gutter, (kind) => ({
    t: kind === "head" ? 0 : band,
    r: 0,
    b: band,
    l: 0,
  }))
  const pictured = rooms.some(({ lines }) => lines.some(({ picture: shown }) => shown !== ""))
  const first = pictured ? 1 : 0
  const columns = [...(pictured ? ["hug" as const] : []), ...shared(restShares)]
  const lineGrid = (name: string, children: readonly Child[], place: object = {}): LayoutFrame =>
    gridFrame(name, { sizing: { w: "fill", h: "hug" }, columns, rows: ["hug"], gap: gutter, ...place }, children)
  const at = (col: number) => ({ cell: { row: 0, col } })
  const hugged = { sizing: { w: "fill", h: "hug" } }
  const cell = (name: string, words: string, place: object, more: object = {}) =>
    kit.part("cell", { name, text: words, ...more }, place)
  const figure = (value: Money | undefined) => (value === undefined ? "" : moneyWords(value, digits))
  const pictureSpace = pictured ? [blank("Picture", pictureW, 0, at(0))] : []
  const column = (name: Column) => at(first + kept.indexOf(name))
  const shownCells = (cells: readonly (readonly [Column, Child])[]) =>
    cells.filter(([name]) => kept.includes(name)).map(([, each]) => each)
  const head = (name: Column, words: string, end = false) =>
    [name, cell(name, words, column(name), { role: "head", ...(end ? { align: "end" } : {}) })] as const
  const header = ruledHeading(
    kit,
    "Header",
    [
      columnFrame(roomName, { ...at(0), sizing: { w: "fill", h: "hug" } }, [
        cell(roomName, roomName, hugged, { role: "head" }),
      ]),
      lineGrid(
        "Columns",
        [
          ...pictureSpace,
          ...shownCells([
            head("Item", "Item"),
            head("Size", "Size"),
            head("Finish", "Finish"),
            head("Qty", "Qty", true),
            head("Each", "Each", true),
            head("Cost", props.unit.trim(), true),
          ]),
        ],
        at(1),
      ),
    ],
    outer("head"),
  )
  const roomKeys = keysOf(rooms.map(({ name }) => name))
  const groups = rooms.map((room, index): Child => {
    const lineKeys = keysOf(room.lines.map(({ name }) => name))
    const product = (each: Line, row: number): Child => {
      const key = lineKeys[row]!
      const end = { align: "end" }
      const place = blank(`Picture: ${key}`, pictureW, pictureH, at(0))
      const photo = !pictured
        ? []
        : each.picture === ""
          ? [place]
          : [
              {
                ...place,
                children: [
                  kit.part(
                    "picture-mask",
                    { name: `Picture: ${key} photo`, picture: each.picture },
                    { sizing: { w: "fill", h: "fill" } },
                  ),
                ],
              },
            ]
      const size = roomy ? {} : { role: "compact" }
      return lineGrid(`Line: ${key}`, [
        ...photo,
        ...shownCells([
          ["Item", cell("Item", each.name, column("Item"), size)],
          ["Size", cell("Size", each.size, column("Size"), size)],
          ["Finish", cell("Finish", each.code, column("Finish"), size)],
          ["Qty", cell("Qty", String(each.quantity), column("Qty"), { ...size, ...end })],
          ["Each", cell("Each", figure(each.price), column("Each"), { ...size, ...end })],
          ["Cost", cell("Cost", figure(each.cost), column("Cost"), { ...size, ...end })],
        ]),
      ])
    }
    return tableRow(
      kit,
      `${roomName}: ${roomKeys[index]!}`,
      [
        columnFrame(roomName, { ...at(0), sizing: { w: "fill", h: "hug" } }, [
          cell("Name", room.name, hugged, { weight: "bold" }),
          cell("Subtotal", `${subtotalName} ${moneyWords(room.cost, digits)}`, hugged, {
            role: "compact",
            emphasis: "muted",
          }),
        ]),
        columnFrame("Products", { ...at(1), sizing: { w: "fill", h: "hug" }, gap: itemGap }, room.lines.map(product)),
      ],
      outer("body"),
    )
  })
  const shown = rooms.reduce((sum, { cost }) => sum + cost, 0n)
  const whole = all.reduce((sum, { cost }) => sum + cost, 0n)
  const total = ruledHeading(
    kit,
    totalName,
    [
      columnFrame("Name", { ...at(0), sizing: { w: "fill", h: "hug" } }, [
        cell(totalName, totalName, hugged, { weight: "bold" }),
      ]),
      lineGrid(
        "Columns",
        [...pictureSpace, cell("Cost", moneyWords(shown, digits), column("Cost"), { weight: "bold", align: "end" })],
        at(1),
      ),
    ],
    outer("body"),
    "top",
  )
  const partial =
    rooms.length < all.length
      ? [
          `Showing ${String(rooms.length)} of ${String(all.length)} rooms. All rooms total ${moneyWords(whole, digits)}.`,
        ]
      : []
  return [
    header,
    ...groups,
    ...(rooms.length > 1 ? [total] : []),
    ...noteOf(kit, [...partial, ...unpricedWords(unpriced)]),
  ]
}

function roomsFrame(props: ListProps, kit: Kit): readonly Child[] {
  const { rooms, digits, unpriced } = roomsOf(props)
  shownRooms(rooms, props.rooms, props.view)
  const shares = (
    [
      "{layout.region.productList.budget.room}",
      "{layout.region.productList.budget.cost}",
      "{layout.region.productList.budget.covers}",
    ] as const
  ).map((name) => kit.number(name))
  const grid = gridOf(shared(shares), "{space.500}", (kind) => ({
    t: kind === "head" ? 0 : band,
    r: 0,
    b: band,
    l: 0,
  }))
  const covers = (room: Room) =>
    room.lines.map(({ name }, at) => (at === 0 ? name : name.charAt(0).toLowerCase() + name.slice(1))).join(", ")
  const cellsOf = (name: string, cost: Money, what: string, bold: boolean) => [
    kit.part("cell", { name: roomName, text: name, weight: "bold" }),
    kit.part("cell", { name: "Cost", text: moneyWords(cost, digits), align: "end", weight: bold ? "bold" : "regular" }),
    kit.part("cell", { name: "Covers", text: what }),
  ]
  const keys = keysOf(
    rooms.map(({ name }) => name),
    (at) => `Room ${String(at + 1)}`,
    ["Header", totalName],
  )
  return [
    ...ruledRows(kit, {
      header: [
        kit.part("cell", { name: roomName, text: roomName, role: "head" }),
        kit.part("cell", { name: "Cost", text: props.unit.trim(), role: "head", align: "end" }),
        kit.part("cell", { name: "Covers", text: "What it covers", role: "head" }),
      ],
      body: [
        ...rooms.map((room) => cellsOf(room.name, room.cost, covers(room), false)),
        cellsOf(
          totalName,
          rooms.reduce((sum, { cost }) => sum + cost, 0n),
          "",
          true,
        ),
      ],
      rowNames: [...keys.map((key) => `${roomName}: ${key}`), totalName],
      total: true,
      grid,
    }),
    ...noteOf(kit, unpricedWords(unpriced)),
  ]
}

export const productList = defineBlock({
  name: "product-list",
  evidence: ["Exact figures, budgets or capacity by period"],
  purpose: "List an interior's products by room with prices, room subtotals and one total.",
  guidance: `Give every product once in items, in the order the rooms should read: its room, its name, its picture, its size, the finish code from the finish board, its quantity and the price of one in the unit. Leave price null when it is not priced yet. The block multiplies each line and adds every room and the total, so the figures always add up. A slide reads best with ${String(listRules.mostListed)} products or fewer: for more, give the same items with rooms naming one or two rooms per slide. View rooms draws the budget by room from the same items, with what each room covers.`,
  layout: "grid",
  minimum: { w: "{sizing.productList.minimum.w}" },
  props: listProps,
  variants: [],
  build: (props, kit) => ({
    type: "frame",
    name: "Product list",
    props: {
      box: originBox("{layout.region.body.w}", 0),
      sizing: { w: "fixed", h: "hug" },
      layout: stacked,
    },
    children: props.view === "rooms" ? roomsFrame(props, kit) : productsFrame(props, kit),
  }),
  advice,
})
