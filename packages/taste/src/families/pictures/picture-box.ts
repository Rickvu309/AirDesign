export function pictureBox(aspect: number, limit: { readonly w: number; readonly h: number }) {
  const h = Math.min(limit.h, limit.w / aspect)
  return { x: 0, y: 0, w: h * aspect, h, rotation: 0, flipH: false, flipV: false }
}
