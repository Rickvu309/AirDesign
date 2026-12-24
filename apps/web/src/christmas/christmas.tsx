import type { ReactNode } from "react"
import { Button } from "@/components/ui/button"
import { christmasCopy } from "@/copy/christmas-copy"
import { turnChristmas, useChristmas, type OpenSledge } from "./season"
import { Sledge, useSledgeRoom } from "./sledge"

const turnOff = () => turnChristmas("off")

export function ChristmasTurn({
  item,
}: {
  readonly item: (props: { readonly onClick: () => void; readonly children: string }) => ReactNode
}) {
  const { christmas } = useChristmas()
  if (christmas === "over") return null
  const on = christmas === "on"
  return item({
    onClick: () => turnChristmas(on ? "off" : "on"),
    children: on ? christmasCopy.turnOff : christmasCopy.turnOn,
  })
}

export function ChristmasSledge() {
  const { dressing } = useChristmas()
  return dressing === undefined ? null : <SledgeCorner open={dressing.openSledge} />
}

function SledgeCorner({ open }: { readonly open: OpenSledge }) {
  if (!useSledgeRoom()) return null
  return (
    <div data-christmas-sledge>
      <Sledge open={open} />
      <ChristmasOff />
    </div>
  )
}

export function ChristmasOff({ className }: { readonly className?: string }) {
  const { dressing } = useChristmas()
  if (dressing === undefined) return null
  return (
    <Button
      variant="ghost"
      size="icon-sm"
      data-christmas-off
      title={christmasCopy.turnOff}
      aria-label={christmasCopy.turnOff}
      className={className}
      onClick={turnOff}
    >
      <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" aria-hidden="true">
        <path
          d="M8 1.5v13M2.4 4.75l11.2 6.5M2.4 11.25l11.2-6.5M6.3 2.6 8 4.3l1.7-1.7M6.3 13.4 8 11.7l1.7 1.7"
          strokeWidth="1.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </Button>
  )
}
