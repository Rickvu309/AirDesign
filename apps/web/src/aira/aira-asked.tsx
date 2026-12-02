import { Message, MessageContent } from "@/components/ai-elements/message"
import type { AttachmentDetails } from "@/aira/aira-attachments"
import { AiraFileChips } from "@/aira/aira-file-chips"

export function Asked({ text, files = [] }: { text: string; files?: readonly AttachmentDetails[] | undefined }) {
  return (
    <Message from="user">
      <AiraFileChips files={files} className="justify-end" />
      {text === "" ? null : (
        <MessageContent className="rounded-[var(--shape-dialog)] bg-line px-3.5 py-2.5 leading-[1.5] break-words whitespace-pre-wrap">
          {text}
        </MessageContent>
      )}
    </Message>
  )
}
