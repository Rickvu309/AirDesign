import type { AiraChat } from "@/aira/aira-loop"
import type { ReplyActivity } from "@/aira/aira-activity"
import type { QueuedRequest } from "@/aira/aira-queue"
import type { AiraTarget } from "@/aira/aira-target"
import type { UsageLoad } from "@/aira/usage-load"
import type { Attachment } from "@/aira/aira-attachments"

export type AiraStart = {
  readonly chat?: AiraChat
  readonly draft?: string
  readonly files?: readonly Attachment[]
  readonly request?: string
  readonly queued?: readonly QueuedRequest[]
  readonly target?: AiraTarget
  readonly usage?: () => Promise<UsageLoad>
  readonly requestNotification?: () => void
  readonly activity?: ReplyActivity
}
