import { PopoverContent } from "@/components/ui/popover"
import type { WeekUsage } from "@/aira/aira-wire"
import { resetsWhen, usagePercent } from "@/aira/aira-usage"
import { settingsPaths } from "@/account/settings-paths"
import { productCopy, usageResetsOn } from "@/copy/product-copy"
import { usageCopy } from "@/copy/usage-copy"
import { cn } from "@/lib/class-names"
import { EditorIcon } from "@/components/ui/editor-icons"

export function UsagePop({ usage }: { usage: WeekUsage }) {
  const percent = usagePercent(usage)
  return (
    <PopoverContent
      align="end"
      sideOffset={8}
      aria-label={productCopy.usageTitle}
      className="w-72 gap-2 rounded-[var(--shape-card)] bg-white p-3 text-foreground shadow-[0px_0px_0px_1px_var(--black-8),0px_8px_24px_var(--black-10)] ring-0"
    >
      <span className="flex items-center justify-between text-xs font-medium text-foreground">
        {productCopy.usageTitle}
        <span>{`${String(percent)}%`}</span>
      </span>
      <span className="flex h-1 rounded-full bg-line">
        <span
          data-usage-fill
          className={cn("block h-1 rounded-full", percent >= 100 ? "bg-destructive" : "bg-primary")}
          style={{ width: `${String(percent)}%` }}
        />
      </span>
      <span className="flex items-center justify-between gap-2">
        <span className="text-[length:var(--type-caption)] text-muted-foreground">
          {usageResetsOn(resetsWhen(usage.resets))}
        </span>
        <a
          href={settingsPaths.usage}
          aria-label={usageCopy.seeAllName}
          className="-mr-1 flex shrink-0 items-center gap-0.5 rounded-[var(--shape-control)] px-1 text-[length:var(--type-caption)] font-medium text-foreground outline-hidden"
        >
          {usageCopy.seeAll}
          <EditorIcon name="arrowr" size={11} />
        </a>
      </span>
    </PopoverContent>
  )
}
