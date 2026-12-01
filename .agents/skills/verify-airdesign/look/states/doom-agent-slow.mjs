import { waitForAira } from "./doom-agent-waiting.mjs"

async function drive(kit) {
  await kit.page.clock.install()
  await waitForAira(kit)
  await kit.page.clock.fastForward(10_000)
}

export default { name: "doom-agent-slow", design: null, drive }
