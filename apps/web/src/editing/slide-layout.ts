import { slideStarts } from "@airdesign/taste"

export type ListedStart = (typeof slideStarts)[number]
export type LayoutChoice = { readonly part: ListedStart; readonly name: string }
