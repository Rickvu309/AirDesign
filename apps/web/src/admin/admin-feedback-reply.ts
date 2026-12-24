import { adminFeedbackCopy, adminQuoteIntro } from "@/copy/admin-feedback-copy"

const mostEncoded = 1_800

function quoted(words: string): string {
  return words
    .split(/\r\n|[\r\n]/)
    .map((line) => `> ${line}`)
    .join("\r\n")
}

export function replyLink({ email, at, words }: { email: string; at: string; words: string }): string {
  const to = email.split("@").map(encodeURIComponent).join("@")
  const start = `mailto:${to}?subject=${encodeURIComponent(adminFeedbackCopy.subject)}&body=${encodeURIComponent(`\r\n\r\n${adminQuoteIntro(at)}\r\n`)}`
  const whole = encodeURIComponent(quoted(words))
  if (start.length + whole.length <= mostEncoded) return start + whole
  const letters = Array.from(words)
  let [fits, over] = [0, letters.length]
  while (over - fits > 1) {
    const middle = Math.floor((fits + over) / 2)
    const length = encodeURIComponent(quoted(`${letters.slice(0, middle).join("")}…`)).length
    if (start.length + length <= mostEncoded) fits = middle
    else over = middle
  }
  return start + encodeURIComponent(quoted(`${letters.slice(0, fits).join("").trimEnd()}…`))
}
