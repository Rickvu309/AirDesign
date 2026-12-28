const alike = 0.02

type Size = { readonly width: number; readonly height: number }

export const isAlike = (was: Size, now: Size) =>
  Math.abs((now.width * was.height) / (now.height * was.width) - 1) <= alike

export function keptIn(was: Size, now: Size): readonly [number, number, number, number] {
  if (isAlike(was, now)) return [0, 0, now.width, now.height]
  const [across, down] = [now.width / was.width, now.height / was.height]
  const scale = Math.min(across, down)
  const [width, height] = [Math.round(was.width * scale), Math.round(was.height * scale)]
  return [Math.round((now.width - width) / 2), Math.round((now.height - height) / 2), width, height]
}
