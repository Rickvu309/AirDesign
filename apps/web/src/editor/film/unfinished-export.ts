import type { FilmShape } from "@airdesign/doom"
import { useEffect } from "react"
import { type VideoSize, videoSizes } from "./film-export"

const stored = "airdesign.video-being-made"
const kinds = ["wide", "tall", "square", "every"] as const satisfies readonly (FilmShape | "every")[]

export type Unfinished = { readonly size: VideoSize; readonly of: (typeof kinds)[number] }

function note(value: string | null): void {
  try {
    if (value === null) sessionStorage.removeItem(stored)
    else sessionStorage.setItem(stored, value)
  } catch {
    return
  }
}

export function unfinishedExport(deck: string): Unfinished | null {
  try {
    const [file, size, of] = (sessionStorage.getItem(stored) ?? "").split(" ")
    const [found, shape] = [videoSizes.find((each) => String(each) === size), kinds.find((each) => each === of)]
    return file !== deck || found === undefined || shape === undefined ? null : { size: found, of: shape }
  } catch {
    return null
  }
}

export function useExportMark(deck: string, making: Unfinished | null): void {
  const mark = making === null ? null : `${deck} ${String(making.size)} ${making.of}`
  useEffect(() => {
    const forget = () => note(null)
    note(mark)
    window.addEventListener("pagehide", forget)
    return () => {
      window.removeEventListener("pagehide", forget)
      forget()
    }
  }, [mark])
}
