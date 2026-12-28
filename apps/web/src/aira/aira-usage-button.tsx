import type { ComponentProps } from "react"
import { UsagePop } from "@/aira/aira-reply"
import { usagePercent } from "@/aira/aira-usage"
import { UsageRing } from "@/aira/usage-ring"
import { Button } from "@/components/ui/button"
import { Popover, PopoverTrigger } from "@/components/ui/popover"
import { productCopy } from "@/copy/product-copy"

export function AiraUsageButton({
  usage,
  onOpen,
}: {
  readonly usage: ComponentProps<typeof UsagePop>["usage"] | null
  readonly onOpen: () => void
}) {
  if (usage === null || usage.allowed === null) return <span aria-hidden="true" className="size-6" />
  return (
    <Popover
      onOpenChange={(open) => {
        if (open) onOpen()
      }}
    >
      <PopoverTrigger
        render={
          <Button type="button" variant="usage" size="icon" aria-label={productCopy.usageTitle} className="size-6" />
        }
      >
        <UsageRing fraction={usagePercent(usage) / 100} />
      </PopoverTrigger>
      <UsagePop usage={usage} />
    </Popover>
  )
}
