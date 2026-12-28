import { Message, MessageContent } from "@/components/ai-elements/message"
import type { AttachmentDetails } from "@/aira/aira-attachments"
import { AiraTargetChip } from "@/aira/aira-target-chip"
import type { AiraRequest } from "@/aira/aira-target"
import { airaCopy } from "@/copy/aira-copy"
import { AiraFileChips } from "@/aira/aira-file-chips"
import { useOpenProduct } from "@/lib/open-product"

export function Asked({
  text,
  files = [],
  target,
  pickedUp,
}: AiraRequest & { files?: readonly AttachmentDetails[] | undefined; pickedUp?: true | undefined }) {
  const together = useOpenProduct() === "motion"
  return (
    <Message from="user">
      <AiraFileChips files={files} together={together} className="justify-end" />
      {text === "" && target === undefined && pickedUp !== true ? null : (
        <MessageContent className="rounded-[var(--shape-dialog)] bg-line px-3.5 py-2.5 leading-[1.5] break-words whitespace-pre-wrap">
          {target === undefined && pickedUp !== true ? null : (
            <span className="mb-1.5 flex flex-wrap items-center gap-2">
              {target === undefined ? null : <AiraTargetChip target={target} />}
              {pickedUp === true ? <span className="text-xs font-medium text-quiet">{airaCopy.pickedUp}</span> : null}
            </span>
          )}
          {text}
        </MessageContent>
      )}
    </Message>
  )
}
