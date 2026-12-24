const copied = [
  "fontFamily",
  "fontSize",
  "fontWeight",
  "letterSpacing",
  "lineHeight",
  "paddingTop",
  "paddingRight",
  "paddingBottom",
  "paddingLeft",
  "wordBreak",
] as const

export function caretOf(field: HTMLTextAreaElement): { readonly x: number; readonly y: number } {
  const style = getComputedStyle(field)
  const twin = document.createElement("div")
  for (const each of copied) twin.style[each] = style[each]
  twin.style.cssText += `;position:absolute;left:0;top:0;visibility:hidden;white-space:pre-wrap;overflow-wrap:break-word;width:${field.clientWidth}px`
  twin.textContent = field.value.slice(0, field.selectionEnd)
  const mark = document.createElement("span")
  mark.textContent = "\u200b"
  twin.append(mark)
  document.body.append(twin)
  const { left, top } = field.getBoundingClientRect()
  const caret = { x: left + mark.offsetLeft, y: top + mark.offsetTop - field.scrollTop }
  twin.remove()
  return caret
}
