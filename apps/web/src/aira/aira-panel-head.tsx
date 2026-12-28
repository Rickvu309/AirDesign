import type { ComponentProps } from "react"
import { AiraHistoryMenu } from "@/aira/aira-history-menu"
import { AiraUsageButton } from "@/aira/aira-usage-button"
import { Button } from "@/components/ui/button"
import { EditorIcon } from "@/components/ui/editor-icons"
import { airaCopy } from "@/copy/aira-copy"
import { cn } from "@/lib/class-names"

type Menu = ComponentProps<typeof AiraHistoryMenu>

export function AiraPanelHead({
  floating,
  busy,
  empty,
  usage,
  runs,
  onUsage,
  onNewChat,
  ...menu
}: Omit<Menu, "disabled" | "runs"> & {
  readonly floating: boolean
  readonly busy: boolean
  readonly empty: boolean
  readonly usage: ComponentProps<typeof AiraUsageButton>["usage"]
  readonly runs: Menu["runs"] | undefined
  readonly onUsage: () => void
  readonly onNewChat: () => void
}) {
  if (floating && menu.chats.length === 0) return null
  return (
    <div
      data-slot="conversation-head"
      className={cn(
        "flex h-11 shrink-0 items-center justify-between gap-2 pr-3 pl-3",
        floating && "absolute top-0 right-0 max-w-70",
      )}
    >
      <span className="flex min-w-0 flex-1">
        <AiraHistoryMenu {...menu} disabled={busy} {...(runs === undefined ? {} : { runs })} />
      </span>
      <span className="flex shrink-0 items-center gap-0.5">
        <AiraUsageButton usage={usage} onOpen={onUsage} />
        <Button
          type="button"
          variant="quiet"
          size="icon-sm"
          aria-label={airaCopy.newChat}
          disabled={empty || busy}
          onClick={onNewChat}
        >
          <EditorIcon name="pen" size={15} />
        </Button>
      </span>
    </div>
  )
}
