import type { Product } from "@airdesign/doom"
import { useId, type ComponentProps, type ReactNode } from "react"
import { ProductMark } from "@/decks/product-mark"
import { cn } from "@/lib/class-names"

export function DeckInitial({ name }: { name: string }) {
  return (
    <span
      data-deck-initial
      aria-hidden="true"
      className="text-[length:var(--type-display)] leading-none font-medium text-muted-foreground select-none"
    >
      {Array.from(name.trim())[0]?.toUpperCase() ?? ""}
    </span>
  )
}

export function DeckCard({
  name,
  deck,
  mark,
  edited,
  preview,
  action,
  titleClassName,
  editedClassName,
  previewClassName,
  href,
  className,
}: {
  name: string
  deck?: string
  mark?: Product | undefined
  edited: string
  preview?: ReactNode
  action?: ReactNode
  titleClassName?: string | undefined
  editedClassName?: string
  previewClassName?: string | undefined
  href?: string | undefined
  className?: string | undefined
}) {
  const title = useId()
  const marked = useId()
  return (
    <article data-deck={deck} className={cn("relative rounded-[var(--shape-dialog)] bg-canvas p-1.5", className)}>
      {href ? (
        <a
          href={href}
          aria-labelledby={title}
          aria-describedby={mark && marked}
          className="absolute inset-0 rounded-[var(--shape-dialog)]"
        ></a>
      ) : null}
      <div className="flex items-start gap-2 px-2.5 pt-2 pb-2.5">
        <div className="min-w-0 flex-1">
          <h2
            id={title}
            className={cn(
              "h-5 truncate text-[length:var(--type-dense)] leading-5 font-medium text-foreground",
              titleClassName,
            )}
          >
            {name}
          </h2>
          <div className="flex items-center gap-1.5">
            {mark && <ProductMark id={marked} product={mark} />}
            <p
              className={cn(
                "h-4.5 min-w-0 truncate text-[length:var(--type-caption)] leading-4.5 text-muted-foreground",
                editedClassName,
              )}
            >
              {edited}
            </p>
          </div>
        </div>
        {action ? <div className="relative -mr-0.5 shrink-0 pt-1.5">{action}</div> : null}
      </div>
      <div className={cn("h-37.5 overflow-hidden rounded-[var(--shape-card)] bg-line", previewClassName)}>
        {preview ?? (
          <span className="flex size-full items-center justify-center">
            <DeckInitial name={name} />
          </span>
        )}
      </div>
    </article>
  )
}

export function DeckGrid({
  children,
  className,
  ...props
}: { children: ReactNode; className?: string | undefined } & ComponentProps<"div">) {
  return (
    <div className={cn("mt-8 grid max-w-292 grid-cols-4 gap-4 max-md:grid-cols-1", className)} {...props}>
      {children}
    </div>
  )
}
