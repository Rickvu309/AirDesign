import { placeBlock } from "../block-placed.mjs"
import { editor } from "../editor-screen.mjs"

async function drive(kit) {
  await placeBlock(kit, { format: "wide", block: "now-next-later", box: { x: 120, y: 280 } })
}

export default { name: "now-next-later-own-box-wide", design: editor, drive }
