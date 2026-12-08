import { blockCopy } from "@/copy/editor-copy"

export function BlockMark({ name }: { readonly name: string }) {
  return (
    <span
      data-block-mark
      title={blockCopy.block(name)}
      aria-label={blockCopy.block(name)}
      className="flex max-w-[50%] min-w-0 shrink items-center gap-1 text-[length:var(--type-caption)] text-quiet"
    >
      <svg
        viewBox="0 0 24 24"
        aria-hidden="true"
        className="size-3 shrink-0"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinejoin="round"
      >
        <path d="M12 3.5 20.5 12 12 20.5 3.5 12z" />
      </svg>
      <span className="truncate">{name}</span>
    </span>
  )
}
