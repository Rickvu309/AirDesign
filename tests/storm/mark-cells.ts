import * as doom from "@airdesign/doom"

export function markedField(prop: string): string | undefined {
  const cell = doom.cellOf(prop)
  return cell?.kind === "mark" && cell.field !== doom.blockMark ? cell.field.split(".")[0] : undefined
}
