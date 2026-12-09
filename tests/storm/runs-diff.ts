import * as doom from "@airdesign/doom"

type Run = NonNullable<ReturnType<doom.Doom["runs"]["get"]>>

const fieldsOf = (run: Run | undefined): Record<string, unknown> =>
  run === undefined ? {} : { ...run, guarded: undefined }

export function runsDiff(server: doom.Doom, page: doom.Doom): string | undefined {
  for (const name of new Set([...server.runs.keys(), ...page.runs.keys()])) {
    const was = server.runs.get(name)
    const now = page.runs.get(name)
    if (was === undefined || now === undefined)
      return `runs.${name}: ${was === undefined ? "only on the page" : "only on the server"}`
    const missing = [...was.guarded].filter((id) => !now.guarded.has(id)).toSorted()
    const extra = [...now.guarded].filter((id) => !was.guarded.has(id)).toSorted()
    if (missing.length > 0 || extra.length > 0)
      return `runs.${name}.guarded: the page lacks [${missing.join(", ")}] and adds [${extra.join(", ")}]`
    const left = fieldsOf(was)
    const right = fieldsOf(now)
    for (const field of new Set([...Object.keys(left), ...Object.keys(right)]))
      if (JSON.stringify(left[field]) !== JSON.stringify(right[field]))
        return `runs.${name}.${field}: server ${JSON.stringify(left[field])}, page ${JSON.stringify(right[field])}`
  }
  return undefined
}
