const mark = /^(?:\p{L}|\p{N}+|left|right|start|end)$/iu
const coded = /[\\#{}[\]]|\p{Ll}{2,}\/\p{Ll}{2,}|^\p{L}{1,2}\p{N}+$/u
const short = new Set(["bg", "btn", "clip", "cta", "div", "el", "img", "rect", "sub", "svg", "txt", "wrap", "wrapper"])
const inner = new Set([
  ...short,
  ...["box", "container", "frame", "group", "head", "layer", "mask", "node", "shape", "text"],
])
const parts = new Set([
  ...inner,
  ...["badge", "button", "card", "header", "hero", "icon", "image", "item", "label", "list", "row", "title"],
])

function wordsIn(token: string): readonly string[] {
  const found = token.match(/\p{Lu}?\p{Ll}+|\p{Lu}+(?!\p{Ll})|\p{N}+/gu) ?? []
  const isCode =
    token.includes("_") ||
    (found.length > 1 && found.some((word) => parts.has(word.toLowerCase()))) ||
    /^\p{Ll}{2,}\p{Lu}\p{Ll}/u.test(token)
  return isCode ? found : [token]
}

export function plainName(name: string | undefined): string | undefined {
  const own = (name ?? "").trim().split(/\s+/u)
  const words = own.flatMap(wordsIn)
  const drops = (word: string) => mark.test(word) || short.has(word.toLowerCase())
  while (words.length > 1 && drops(words.at(-1)!)) words.pop()
  while (words.length > 1 && short.has(words[0]!.toLowerCase())) words.shift()
  const plain = words.join(" ")
  const isInner = coded.test(plain) || mark.test(plain) || words.every((word) => inner.has(word.toLowerCase()))
  if (plain === "" || isInner) return undefined
  return plain === own.slice(0, words.length).join(" ")
    ? plain
    : `${plain.charAt(0).toUpperCase()}${plain.slice(1).toLowerCase()}`
}
