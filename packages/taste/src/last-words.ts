export const joinLastWords = (paragraph: string) => {
  const at = paragraph.lastIndexOf(" ")
  return at > paragraph.indexOf(" ") ? `${paragraph.slice(0, at)}\u00a0${paragraph.slice(at + 1)}` : paragraph
}

export const joinTitleWords = (paragraph: string) =>
  joinLastWords(paragraph).replace(/\b(a|an|at|by|in|of|on|our|the|to|your) (?=[\p{L}\p{N}])/giu, "$1\u00a0")
