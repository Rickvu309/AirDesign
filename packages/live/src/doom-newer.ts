import type { DoomRemote } from "./doom-remote.js"

export function watchNewer(wire: DoomRemote, heard: () => void): DoomRemote {
  const told = <Answer extends { readonly ok: boolean }>(answer: Answer): Answer => {
    if (!answer.ok && (answer as { readonly refusal?: string }).refusal === "newer") heard()
    return answer
  }
  const run = wire.run
  return {
    ...wire,
    open: async (body) => told(await wire.open(body)),
    edit: async (body) => told(await wire.edit(body)),
    since: async (body, signal) => told(await wire.since(body, signal)),
    ...(run === undefined ? {} : { run: async (body) => told(await run(body)) }),
  }
}
