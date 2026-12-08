export type Area = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0)

function stripAreas(strip: readonly number[], width: number, y: number): readonly Area[] {
  const height = sum(strip) / width
  let x = 0
  return strip.map((value) => {
    const area = { x, y, w: value / height, h: height }
    x += area.w
    return area
  })
}

function meanElongation(strip: readonly number[], width: number): number {
  const areas = stripAreas(strip, width, 0)
  return sum(areas.map(({ w, h }) => Math.max(w / h, h / w))) / areas.length
}

export function orderedStrips(values: readonly number[], width: number, height: number): readonly Area[] {
  const scale = (width * height) / sum(values)
  const strips: number[][] = []
  let strip: number[] = []
  for (const value of values.map((each) => each * scale)) {
    if (strip.length === 0 || meanElongation([...strip, value], width) <= meanElongation(strip, width))
      strip.push(value)
    else {
      strips.push(strip)
      strip = [value]
    }
  }
  if (strip.length > 0) strips.push(strip)
  const last = strips.at(-1)!
  const before = strips.at(-2)
  if (
    before !== undefined &&
    meanElongation([...before, ...last], width) < (meanElongation(before, width) + meanElongation(last, width)) / 2
  )
    strips.splice(-2, 2, [...before, ...last])
  let y = 0
  return strips.flatMap((each) => {
    const areas = stripAreas(each, width, y)
    y += areas[0]!.h
    return areas
  })
}
