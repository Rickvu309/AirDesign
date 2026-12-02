import { Button } from "@/components/ui/button"
import { EditorIcon } from "@/components/ui/editor-icons"
import { ConversationEmptyState } from "@/components/ai-elements/conversation"
import { airaCopy } from "@/copy/aira-copy"
import { productCopy } from "@/copy/product-copy"
import { AiraTile } from "@/components/ui/aira-tile"

export function AiraWelcome({
  notOffered = false,
  context = "empty",
  onStarter,
}: {
  notOffered?: boolean
  context?: keyof typeof airaCopy.starters
  onStarter: (text: string) => void
}) {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-3 pt-3 pb-4" data-aira-welcome>
      <ConversationEmptyState
        icon={<AiraTile large />}
        title={productCopy.agentName}
        description={notOffered ? `${airaCopy.notOffered} ${airaCopy.notOfferedBody}` : airaCopy.welcome}
      >
        {notOffered ? null : (
          <div className="mt-2 flex w-full max-w-62 flex-col gap-1.5">
            {airaCopy.starters[context].map((text) => (
              <Button
                key={text}
                type="button"
                variant="outline"
                size="wrap-dense"
                className="justify-between gap-2"
                onClick={() => onStarter(text)}
              >
                {text}
                <EditorIcon name="arrowr" size={13} tone="quiet" />
              </Button>
            ))}
          </div>
        )}
      </ConversationEmptyState>
    </div>
  )
}
