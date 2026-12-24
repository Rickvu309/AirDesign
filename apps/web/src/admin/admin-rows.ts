import { useLayoutEffect, useRef, useState, type RefObject } from "react"

export const rowHeight = 64
const step = 10

type Rows = { readonly from: number; readonly to: number }

function rowsInView(top: number, height: number, count: number): Rows {
  const from = Math.max(0, Math.floor(-top / rowHeight / step) - 1) * step
  const to = Math.min(count, (Math.ceil((height - top) / rowHeight / step) + 1) * step)
  return { from: Math.min(from, Math.max(0, to - step)), to }
}

export function useRowsInView(count: number): Rows & { readonly body: RefObject<HTMLTableSectionElement | null> } {
  const body = useRef<HTMLTableSectionElement>(null)
  const [rows, setRows] = useState<Rows>({ from: 0, to: Math.min(count, step * 3) })
  useLayoutEffect(() => {
    const read = () => {
      if (body.current === null) return
      const next = rowsInView(body.current.getBoundingClientRect().top, window.innerHeight, count)
      setRows((last) => (last.from === next.from && last.to === next.to ? last : next))
    }
    read()
    window.addEventListener("scroll", read, { passive: true })
    window.addEventListener("resize", read)
    return () => {
      window.removeEventListener("scroll", read)
      window.removeEventListener("resize", read)
    }
  }, [count])
  return { body, from: Math.min(rows.from, count), to: Math.min(rows.to, count) }
}
