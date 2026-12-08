const notForMerge = /\b(?:not for merge|do not merge|don't merge|not to be merged)\b/i

export const heldPull = (pull) => {
  if (pull === undefined || pull.state !== "OPEN") return undefined
  if (pull.isDraft === true)
    return `pull request ${String(pull.number)} is a draft, so it does not land. When it should merge: gh pr ready ${String(pull.number)}`
  if (notForMerge.test(`${pull.title ?? ""}\n${pull.body ?? ""}`))
    return `pull request ${String(pull.number)} says it is not for merge, so it does not land. It waits for its owner`
  return undefined
}

export const unlessHeld = (next, held) => {
  if (held === undefined || !next.includes("pnpm land")) return next
  const before = next
    .slice(0, next.indexOf("pnpm land"))
    .replace(/(?:[\s,.:(]|&&|then)+$/, "")
    .trim()
  return before === "" ? held : `${before}. ${held[0].toUpperCase()}${held.slice(1)}`
}
