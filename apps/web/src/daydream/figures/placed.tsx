import type { SVGProps } from "react"

const inSlide = { transformBox: "view-box" } as const

export function Placed(props: SVGProps<SVGGElement> & { transform: string }) {
  return <g style={inSlide} {...props} />
}
