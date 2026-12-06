const deckPath = /^\/s\/[A-Za-z0-9_-]{1,64}$/

function deckLink(event: MouseEvent, origin: string): HTMLAnchorElement | undefined {
  if (event.defaultPrevented || event.button !== 0) return undefined
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return undefined
  const link = event.target instanceof Element ? event.target.closest("a") : null
  if (link === null || link.target !== "" || link.hasAttribute("download")) return undefined
  return link.origin === origin && deckPath.test(link.pathname) && link.search === "" && link.hash === ""
    ? link
    : undefined
}

export function followDeckLinks(doc: Document, open: (path: string) => void): () => void {
  const follow = (event: MouseEvent) => {
    const link = deckLink(event, doc.location.origin)
    if (link === undefined) return
    event.preventDefault()
    open(link.pathname)
  }
  doc.addEventListener("click", follow)
  return () => doc.removeEventListener("click", follow)
}
