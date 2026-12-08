const gap = String.raw`[\s-]+`
const phrase = `(?:not${gap}for${gap}merge|do${gap}not${gap}merge|don['’]t${gap}merge|not${gap}to${gap}be${gap}merged)`
const notForMerge = new RegExp(String.raw`(?:^|[.!?:;,–—-]\s+)[\s*_>#[(]*${phrase}\b`, "im")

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
