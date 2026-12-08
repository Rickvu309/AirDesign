export const joinLastWords = (paragraph: string) => {
  const at = paragraph.lastIndexOf(" ")
  return at > paragraph.indexOf(" ") ? `${paragraph.slice(0, at)}\u00a0${paragraph.slice(at + 1)}` : paragraph
}
