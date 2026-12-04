import { expect } from "@playwright/test"
import { landNodes, node, openDoomDeck, spot, words } from "../doom-deck.mjs"
import { connected } from "../doom-canvas.mjs"
import { editor } from "../editor-screen.mjs"

const card = (id, name, x, y, icon, spec) => [
  {
    id,
    type: "frame",
    props: {
      name,
      box: spot(x, y, 240, 120),
      fills: [{ kind: "solid", color: { var: "background2" } }],
      strokes: [{ kind: "solid", color: { var: "text2" } }],
      stroke: { weight: 1, align: "inside", dash: "solid" },
      radius: 8,
    },
  },
  { id: `${id}1`, parent: id, props: { box: spot(16, 16, 48, 48), geometry: { kind: "icon", name: icon } } },
  { id: `${id}2`, parent: id, props: { box: spot(76, 16, 148, 40), text: words(name, { resize: "fixed" }) } },
  ...(spec === undefined
    ? []
    : [
        {
          id: `${id}3`,
          parent: id,
          props: { box: spot(76, 64, 148, 40), text: words(spec, { resize: "fixed", style: "caption" }) },
        },
      ]),
]

const link = (id, from, to, says, sites = ["r", "l"]) => ({
  id,
  props: {
    box: spot(0, 0, 1, 1),
    strokes: [{ kind: "solid", color: { var: "text" } }],
    stroke: { weight: 2, align: "center", dash: "solid" },
    geometry: {
      kind: "line",
      start: { node: from, site: sites[0] },
      end: { node: to, site: sites[1] },
      route: "straight",
      arrows: connected()[2].props.geometry.arrows,
    },
    text: words(says, { resize: "widthAndHeight", style: "caption" }),
  },
})

const nodes = [
  ...card("c:1", "Mobile", 80, 480, "tech/typescript"),
  ...card("c:2", "Auth", 840, 470, "aws/cognito", "Tokens"),
  ...card("c:3", "Billing", 1600, 480, "aws/lambda", "Invoices"),
  ...card("c:4", "Audit", 840, 760, "aws/cloudtrail"),
  link("l:1", "c:1", "c:3", "TLS 1.3"),
  link("l:2", "c:2", "c:4", "SQS async", ["b", "t"]),
]

async function drive(kit) {
  const { page } = kit
  const opened = await openDoomDeck(kit, [])
  await kit.post(
    kit.doomRoutes.edit,
    {
      deck: opened.deck,
      edit: {
        once: "connector-label-cards-placeholders",
        author: { kind: "person", id: "other-tab" },
        writes: ["s:4", "s:5"].map((id) => ({ node: id, prop: "parent", value: null })),
      },
    },
    opened.cookie,
  )
  await landNodes(kit, opened, nodes)
  await expect(node(page, "l:1").getByText("TLS 1.3")).toBeVisible()
  await page.mouse.move(4, 4)
}

export default { name: "connector-label-cards", design: editor, drive }
