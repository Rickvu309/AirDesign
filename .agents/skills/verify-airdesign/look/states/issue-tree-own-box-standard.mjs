import { placeBlock } from "../block-placed.mjs"
import { editor } from "../editor-screen.mjs"

async function drive(kit) {
  await placeBlock(kit, { format: "standard", block: "issue-tree", box: { x: 96, y: 280 } })
}

export default { name: "issue-tree-own-box-standard", design: editor, drive }
