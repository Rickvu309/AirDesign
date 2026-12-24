export type LayerBox = {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
  readonly turn: string
}

export function boxIn(node: HTMLElement, root: HTMLElement): LayerBox {
  let x = 0
  let y = 0
  let at: HTMLElement | null = node
  while (at !== null && at !== root) {
    x += at.offsetLeft
    y += at.offsetTop
    at = at.offsetParent instanceof HTMLElement ? at.offsetParent : null
  }
  return { x, y, width: node.offsetWidth, height: node.offsetHeight, turn: node.style.transform }
}
