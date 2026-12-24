import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { airaChatsKeptOf, airaFileCopy, airaHistoryNameOf } from "@/copy/aira-copy"
import { deckTime } from "@/copy/deck-time-copy"
import { EditorIcon } from "@/components/ui/editor-icons"
import { chatsKept, type SavedChat } from "@/aira/aira-history"
import { AgentRunsGroup, type ShownRuns } from "@/aira/agent-runs-group"
import { useOpenProduct } from "@/lib/open-product"

const noteClass = "px-1.5 py-1 text-[length:var(--type-caption)] leading-[var(--leading-dense)] text-muted-foreground"

export function AiraHistoryMenu({
  title,
  asked,
  chats,
  openId,
  now,
  disabled,
  onPick,
  runs,
}: {
  title: string
  asked: string | undefined
  chats: readonly SavedChat[]
  openId: string
  now: number
  disabled: boolean
  onPick: (id: string) => void
  runs?: ShownRuns
}) {
  const product = useOpenProduct()
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        type="button"
        aria-label={asked === undefined ? title : airaHistoryNameOf(title)}
        {...(asked === undefined ? {} : { title: asked })}
        data-aira-history
        className="flex h-6 max-w-full min-w-0 items-center gap-1.5 rounded-[var(--shape-control)] pr-1.5 pl-1 text-xs text-faint outline-hidden hover:bg-line data-popup-open:bg-line"
      >
        <EditorIcon name="history" size={13} />
        <span className="min-w-0 truncate text-quiet">{title}</span>
        <EditorIcon name="chev" size={11} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-72" data-aira-chats>
        <DropdownMenuGroup>
          <DropdownMenuLabel className="text-[length:var(--type-caption)] text-muted-foreground">
            {airaFileCopy[product].chatsTitle}
          </DropdownMenuLabel>
          {chats.length === 0 ? (
            <p className={noteClass}>{airaFileCopy[product].chatsEmpty}</p>
          ) : (
            <DropdownMenuRadioGroup value={openId} onValueChange={(id: string) => onPick(id)}>
              {chats.map((chat) => (
                <DropdownMenuRadioItem key={chat.id} value={chat.id} disabled={disabled} title={chat.title}>
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate text-xs text-foreground">{chat.title}</span>
                    <span className="text-[length:var(--type-caption)] text-muted-foreground">
                      {deckTime(new Date(chat.updated).toISOString(), now).row}
                    </span>
                  </span>
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          )}
        </DropdownMenuGroup>
        {runs === undefined ? null : <AgentRunsGroup {...runs} now={now} />}
        <DropdownMenuSeparator />
        <p className={noteClass}>{airaChatsKeptOf(chatsKept)}</p>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
