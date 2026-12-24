export function wordsOnPage() {
  const lines = []
  const spoken = ["aria-label", "title", "placeholder", "alt", "aria-description", "aria-valuetext"]
  const states = ["pressed", "expanded", "checked", "selected", "disabled", "current"].map((name) => `aria-${name}`)
  const silent = new Set(["SCRIPT", "STYLE", "TEMPLATE", "NOSCRIPT"])
  const tidy = (text) => text.replace(/\s+/g, " ").trim()
  let run = ""
  const flush = () => {
    const text = tidy(run)
    if (text !== "") lines.push(text)
    run = ""
  }
  const named = (element, attribute) =>
    (element.getAttribute(attribute) ?? "")
      .split(/\s+/)
      .map((id) => (id === "" ? null : document.getElementById(id)))
      .filter((each) => each !== null && !each.checkVisibility({ visibilityProperty: true }))
      .map((each) => tidy(each.textContent))
      .filter(Boolean)
  const say = (element) => {
    const said = [...spoken, ...states]
      .map((name) => [name, tidy(element.getAttribute(name) ?? "")])
      .concat(
        ["aria-labelledby", "aria-describedby"].flatMap((name) => named(element, name).map((text) => [name, text])),
      )
    if (element.matches("input:not([type=checkbox], [type=radio], [type=file], [type=password]), textarea, select"))
      said.push(["value", tidy(element.value)])
    if (element.matches("a[href]:not([href^='blob:'])")) said.push(["link", element.getAttribute("href")])
    if (element.matches(":disabled")) said.push(["disabled", "true"])
    if (element.matches("input:checked")) said.push(["checked", "true"])
    for (const [name, text] of said) {
      if (text === "") continue
      flush()
      lines.push(`${name}: ${text}`)
    }
  }
  const walk = (node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      run += node.data
      return
    }
    if (node.nodeType !== Node.ELEMENT_NODE || silent.has(node.tagName)) return
    if (getComputedStyle(node).display !== "contents" && !node.checkVisibility()) return
    const shown = getComputedStyle(node).visibility === "visible"
    const inline = getComputedStyle(node).display.startsWith("inline") && node.tagName !== "BUTTON"
    if (!inline) flush()
    if (shown) say(node)
    if (node.tagName !== "TEXTAREA" && node.tagName !== "SELECT")
      for (const child of node.childNodes) if (shown || child.nodeType === Node.ELEMENT_NODE) walk(child)
    if (!inline) flush()
  }
  if (document.title !== "") lines.push(`page title: ${tidy(document.title)}`)
  walk(document.body)
  flush()
  return lines
}
