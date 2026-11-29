import { expect } from "@playwright/test"
import { connected } from "../doom-canvas.mjs"
import { node, openDesign, openDoomDeck, selectNode, words } from "../doom-deck.mjs"
import { editor } from "../editor-screen.mjs"

const [start, end, line] = connected()
const nodes = [
  start,
  end,
  {
    ...line,
    props: {
      ...line.props,
      text: words("Sends orders [HTTPS]", { style: "caption", resize: "widthAndHeight", paras: [{ align: "center" }] }),
    },
  },
]

async function drive(kit) {
  const { page } = kit
  await openDoomDeck(kit, nodes)
  await expect(node(page, "w:3")).toBeVisible()
  await selectNode(page, "w:3", { position: { x: 20, y: 1 } })
  await openDesign(page)
}

export default { name: "connector-label", design: editor, drive }
