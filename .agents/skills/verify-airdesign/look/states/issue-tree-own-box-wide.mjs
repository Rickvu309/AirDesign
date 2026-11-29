import { placeBlock } from "../block-placed.mjs"
import { editor } from "../editor-screen.mjs"

async function drive(kit) {
  await placeBlock(kit, { format: "wide", block: "issue-tree", box: { x: 120, y: 280 } })
}

export default { name: "issue-tree-own-box-wide", design: editor, drive }
