import { adminPaths } from "@airdesign/catalog"
import { useLayoutEffect, useRef, useState } from "react"

type Place = { readonly top: number; readonly search: string }

const onPerson = (path: string) => path.startsWith(adminPaths.person)

export function useKeptPlace(path: string) {
  const places = useRef(new Map<string, Place>())
  const shown = useRef(path)
  const origin = useRef<string>(onPerson(path) ? adminPaths.people : path)
  const [back, setBack] = useState<string>(onPerson(path) ? adminPaths.people : path)
  if (!onPerson(path) && back !== path) setBack(path)
  useLayoutEffect(() => {
    const from = shown.current
    if (from === path) return
    shown.current = path
    const returning = onPerson(from) && path === origin.current
    if (!onPerson(path)) origin.current = path
    document.documentElement.scrollTop = returning ? (places.current.get(path)?.top ?? 0) : 0
  }, [path])
  return {
    back,
    leave: (next: string): string => {
      if (!onPerson(path)) {
        places.current.set(path, { top: window.scrollY, search: window.location.search })
        return next
      }
      return next === back ? next + (places.current.get(next)?.search ?? "") : next
    },
  }
}
