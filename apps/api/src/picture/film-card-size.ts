export const filmCardSide = 1_280

export function filmCardSize({ w, h }: { readonly w: number; readonly h: number }, side: number = filmCardSide) {
  const scale = side / Math.max(w, h)
  return { width: Math.max(1, Math.round(w * scale)), height: Math.max(1, Math.round(h * scale)) }
}
