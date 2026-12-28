const titleLength = 120

const greeting =
  /^(?:hi|hello|hey|hiya|good (?:morning|afternoon|evening)|xin chào|chào|alo)(?: (?:there|aira|everyone|team|guys|bạn|em|anh|chị|mọi người))?[ \t]*(?:$|[.,!…~👋\n][.,!…~👋\s]*)/iu

export function pastGreeting(asked: string): string {
  return asked.trim().replace(greeting, "")
}

export function chatTitle(asked: string): string {
  const line = (pastGreeting(asked) || asked.trim()).split("\n")[0] ?? ""
  const end = /[.!?](?=\s|$)/u.exec(line)
  const sentence = (end === null ? line : line.slice(0, end.index + 1)).replace(/\s+/gu, " ").trim()
  const space = sentence.lastIndexOf(" ", titleLength)
  const cut =
    sentence.length <= titleLength
      ? sentence
      : space > 0
        ? sentence.slice(0, space)
        : [...sentence].slice(0, titleLength).join("")
  const title = cut.replace(/(?<![\s.,;:!?…\-\u2013\u2014])[\s.,;:!?…\-\u2013\u2014]+$/u, "")
  return title === "" ? [...line].slice(0, titleLength).join("") : title
}
