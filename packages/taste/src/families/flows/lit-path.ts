type Pair = { readonly from: string; readonly to: string }

export function resolvedPath(path: readonly string[], links: readonly Pair[]): readonly string[] {
  const pairs = links.map(({ from, to }) => ({ from: from.trim(), to: to.trim() }))
  const ends = new Set(pairs.flatMap(({ from, to }) => [from, to]))
  const names = path.map((name) => name.trim())
  const joins = (from: string | undefined, to: string | undefined) =>
    from === undefined || to === undefined || pairs.some((pair) => pair.from === from && pair.to === to)
  return names.map((name, at) => {
    if (ends.has(name)) return name
    const [before, after] = [names[at - 1], names[at + 1]]
    const known = (other: string | undefined) => (other === undefined || ends.has(other) ? other : undefined)
    if (known(before) === undefined && known(after) === undefined) return name
    const fits = [...ends].filter(
      (end) => !names.includes(end) && joins(known(before), end) && joins(end, known(after)),
    )
    if (fits.length === 1) return fits[0]!
    const shared = fits.map((end) => wordsOf(end).filter((word) => wordsOf(name).includes(word)).length)
    const most = Math.max(0, ...shared)
    return most > 0 && shared.filter((count) => count === most).length === 1 ? fits[shared.indexOf(most)]! : name
  })
}

const wordsOf = (name: string) =>
  name
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)

export function onPath(path: readonly string[]): (pair: Pair) => boolean {
  const steps = new Set(path.slice(1).map((to, at) => `${path[at]!}\u0000${to}`))
  return ({ from, to }) => steps.has(`${from.trim()}\u0000${to.trim()}`)
}
