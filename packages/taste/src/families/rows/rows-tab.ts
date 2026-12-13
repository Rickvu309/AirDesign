export function clearSlot(
  {
    count,
    outerWidth,
    busy,
    inset,
    pad,
    inner,
    column,
  }: { [key in "count" | "outerWidth" | "inset" | "pad" | "inner" | "column"]: number } & {
    readonly busy: readonly number[]
  },
  w: number,
) {
  return [
    0,
    ...Array.from({ length: count - 1 }, (_, at) =>
      Math.max(0, inset + pad + (at + 1) * inner + (at + 1 / 2) * column - w / 2),
    ),
    outerWidth - w,
  ].find((at) => at >= 0 && at + w <= outerWidth && busy.every((x) => at + w <= x || at >= x + inner))
}
