import * as doom from "@airdesign/doom"
import { it } from "vitest"
import { block, formats, problemRules, styles } from "./index.js"

const estimate = doom.measureWith({})
const el = (name: string, layer: string, type = "Service", technology = "Go", does = "Does its one job") => ({
  name,
  layer,
  type,
  technology,
  does,
})
const ln = (from: string, to: string, says = "Sends requests", over = "HTTPS") => ({ from, to, says, over })
const systems: Record<string, object> = {
  sample: {},
  shop: {
    elements: [
      el("Admin console", "Clients"),
      el("Browser", "Clients"),
      el("Partner API", "Clients"),
      el("Checkout", "Services"),
      el("Catalog", "Services"),
      el("Search", "Services"),
      el("Products DB", "Data", "Database", "PostgreSQL"),
      el("Orders DB", "Data", "Database", "PostgreSQL"),
    ],
    links: [
      ln("Browser", "Search"),
      ln("Browser", "Catalog"),
      ln("Browser", "Checkout"),
      ln("Partner API", "Catalog"),
      ln("Admin console", "Catalog"),
      ln("Catalog", "Products DB", "Reads products", "SQL"),
      ln("Search", "Products DB", "Reads products", "SQL"),
      ln("Checkout", "Orders DB", "Writes orders", "SQL"),
      ln("Checkout", "Products DB", "Reads stock", "SQL"),
    ],
    path: ["Browser", "Checkout", "Orders DB"],
  },
  wide: {
    elements: [
      el("Web", "Clients"),
      el("iOS", "Clients"),
      el("Android", "Clients"),
      el("Orders", "Services"),
      el("Payments", "Services"),
      el("Accounts", "Services"),
      el("Orders DB", "Data"),
      el("Ledger", "Data"),
      el("Users DB", "Data"),
    ],
    links: [
      ln("Web", "Orders"),
      ln("iOS", "Payments"),
      ln("Android", "Accounts"),
      ln("Orders", "Orders DB"),
      ln("Payments", "Ledger"),
      ln("Accounts", "Users DB"),
    ],
    path: ["iOS", "Payments", "Ledger"],
  },
  reply: {
    elements: [
      el("Shop", "Clients"),
      el("Orders API", "Services"),
      el("Card provider", "Partners", "External system", "Stripe"),
    ],
    links: [
      ln("Shop", "Orders API", "Places orders"),
      ln("Orders API", "Card provider", "Charges cards"),
      ln("Card provider", "Orders API", "Confirms payments", "webhook"),
    ],
    path: [],
  },
  gateway: {
    elements: [
      el("Web", "Clients"),
      el("Mobile", "Clients"),
      el("Partners", "Clients"),
      el("Gateway", "Edge", "Gateway", "Envoy", "Checks every token"),
      el("Orders DB", "Data"),
      el("Ledger", "Data"),
      el("Search index", "Data"),
    ],
    links: [
      ln("Web", "Gateway"),
      ln("Mobile", "Gateway"),
      ln("Partners", "Gateway"),
      ln("Gateway", "Orders DB", "Writes orders", "SQL"),
      ln("Gateway", "Ledger", "Writes payments", "SQL"),
      ln("Gateway", "Search index", "Indexes products", "gRPC"),
    ],
    path: ["Mobile", "Gateway", "Ledger"],
  },
  upward: {
    elements: [
      el("Shop", "Clients"),
      el("Orders API", "Services"),
      el("Card provider", "Partners", "External system", "Stripe"),
    ],
    links: [
      ln("Shop", "Orders API", "Places orders"),
      ln("Card provider", "Orders API", "Confirms payments", "webhook"),
    ],
    path: [],
  },
  smallest: {
    elements: [el("App", "Clients"), el("Store", "Data")],
    links: [ln("App", "Store", "Saves notes", "SQL")],
    path: [],
  },
}
it("probe", () => {
  for (const [name, props] of Object.entries(systems))
    for (const { id, theme } of styles)
      for (const format of formats) {
        let tree
        try {
          tree = block("architecture", props, { theme, size: format.size })
        } catch (e) {
          console.log(name, id, format.name, "REFUSED", String(e))
          continue
        }
        const grown = doom.doomFromTree({
          theme,
          size: format.size,
          slides: [
            {
              children: [
                { ...tree, props: { ...(tree.props as object), box: { ...(tree.props as any).box, x: 0, y: 280 } } },
              ],
            },
          ],
        })
        const slide = grown.slides[0]!
        const boxes = doom.solveLayout(grown.doom, slide, estimate)
        const problems = doom.layoutProblems(grown.doom, [slide], estimate, problemRules)
        console.log(
          name,
          id,
          format.name,
          "h",
          Math.round(boxes.get(grown.ids.Architecture!)!.h),
          "problems",
          problems.length,
          JSON.stringify(
            problems
              .slice(0, 4)
              .map((p: any) => [
                p.code,
                doom.propOf(grown.doom.nodes.get(p.node), "name"),
                p.with && doom.propOf(grown.doom.nodes.get(p.with), "name"),
              ]),
          ),
        )
      }
})
