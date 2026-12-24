import type { ReactNode } from "react"
import type { Details, Family } from "@/daydream/families"
import type { Look } from "@/daydream/looks"

export type Room = { readonly x: number; readonly y: number; readonly width: number; readonly height: number }

type Lay = 0 | 1 | 2 | 3
export const everyLay = [0, 1, 2, 3] as const

export type FigureProps<Which extends Family> = {
  readonly room: Room
  readonly look: Look
  readonly detail: Details[Which]
  readonly random: () => number
}

export type FullProps<Which extends Family> = {
  readonly word: string
  readonly look: Look
  readonly detail: Details[Which]
  readonly turn: number
}

export type Figure<Which extends Family> =
  | {
      readonly kind: "beside"
      readonly lays: readonly Lay[]
      readonly draw: (props: FigureProps<Which>) => ReactNode
    }
  | { readonly kind: "full"; readonly draw: (props: FullProps<Which>) => ReactNode }
