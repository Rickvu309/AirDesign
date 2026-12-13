import * as doom from "@airdesign/doom"
import { expect, it, vi } from "vitest"

const said = vi.hoisted(() => [] as string[])

vi.mock("@/components/ui/toast", () => ({
  toast: { refusal: (text: string) => said.push(text) },
}))

it("tells the person why a group that would nest a layer past the limit does not land", async () => {
  const { intentWrites } = await import("./editor-intents")
  const { refusalCopy } = await import("@/copy/editor-copy")
  const { styles } = await import("@airdesign/taste")
  let inner: doom.TreeNode = {
    type: "shape",
    name: "nested",
    props: { box: { x: 10, y: 10, w: 400, h: 60, rotation: 0, flipH: false, flipV: false } },
  }
  for (let at = 1; at < doom.limits.depth; at += 1) inner = { type: "frame", props: {}, children: [inner] }
  const grown = doom.doomFromTree({ theme: styles[0]!.theme, slides: [{ children: [inner] }] })
  let made = 0
  const mint = () => doom.nodeId(`m:${String((made += 1))}`)
  const group = (target: doom.NodeId) => intentWrites(grown.doom, [{ op: "group", targets: [target] }], { mint })
  expect(group(grown.ids.nested!)).toBeNull()
  expect(said).toEqual([refusalCopy.nestedTooDeep(doom.limits.depth)])
}, 20_000)
