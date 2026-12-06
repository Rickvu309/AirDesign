import { memo, useId, useMemo, type HTMLAttributes } from "react"
import Markdown, { type Components } from "react-markdown"
import remarkBreaks from "remark-breaks"
import remarkGfm from "remark-gfm"
import { visit } from "unist-util-visit"
import { cn } from "@/lib/class-names"
import "./aira-motion.css"
import "./message.css"

export function Message({
  from,
  className,
  ...props
}: HTMLAttributes<HTMLDivElement> & { from: "user" | "assistant" }) {
  return (
    <div
      data-role={from}
      className={cn(
        "flex w-full flex-col gap-1.5",
        from === "user" ? "max-w-70 items-end self-end" : "gap-3.5",
        className,
      )}
      {...props}
    />
  )
}

export function MessageContent({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "text-[length:var(--type-dense)] leading-[1.5] text-foreground",
        "group-data-[role=user]:rounded-[var(--shape-dialog)] in-data-[role=user]:rounded-[var(--shape-dialog)]",
        className,
      )}
      {...props}
    />
  )
}

type MarkdownTree = Parameters<ReturnType<typeof remarkBreaks>>[0]

function numberFootnoteIds() {
  return (tree: MarkdownTree) => {
    const numbers = new Map<string, string>()
    visit(tree, ["footnoteReference", "footnoteDefinition"] as const, (note) => {
      const key = note.identifier.toUpperCase()
      const number = numbers.get(key) ?? String(numbers.size + 1)
      numbers.set(key, number)
      note.identifier = number
    })
  }
}

const responseFormats = [remarkGfm, remarkBreaks, numberFootnoteIds]

type InkNode = {
  type: string
  value?: string
  tagName?: string
  properties?: Record<string, unknown>
  children?: InkNode[]
}

const nibSpan: InkNode = { type: "element", tagName: "span", properties: { className: ["ink-nib"] }, children: [] }

function inkWords({ nib }: { readonly nib: boolean }) {
  return (tree: InkNode) => {
    const words = new WeakSet<InkNode>()
    const word = (value: string): InkNode => {
      const span = {
        type: "element",
        tagName: "span",
        properties: { className: ["ink-word"] },
        children: [{ type: "text", value }],
      }
      words.add(span)
      return span
    }
    let last: { readonly parent: InkNode; readonly at: number } | undefined
    const ink = (parent: InkNode) => {
      if (parent.tagName === "pre" || parent.children === undefined) return
      parent.children = parent.children.flatMap((child) => {
        if (child.type !== "text" || child.value === undefined || child.value.trim() === "") return [child]
        return child.value
          .split(/(\s+)/u)
          .filter((part) => part !== "")
          .map((part) => (part.trim() === "" ? { type: "text", value: part } : word(part)))
      })
      parent.children.forEach((child, at) => {
        if (words.has(child)) last = { parent, at }
        else ink(child)
      })
    }
    ink(tree)
    if (nib && last !== undefined) last.parent.children?.splice(last.at + 1, 0, nibSpan)
  }
}

const opensAway = { target: "_blank", rel: "noopener noreferrer" }
const footnoteLabel = "footnote-label"

export const MessageResponse = memo(function MessageResponse({
  children,
  inking = false,
  nib = false,
}: {
  readonly children: string
  readonly inking?: boolean
  readonly nib?: boolean
}) {
  const footnotePrefix = `aira-${useId()}-`
  const components = useMemo<Components>(() => {
    const labelId = `${footnotePrefix}${footnoteLabel}`
    return {
      a: ({ node, href = "", "aria-describedby": description, ...link }) => {
        if (href === "") return link.children
        return (
          <a
            {...link}
            href={href}
            onClick={(event) => {
              if (!href.startsWith(`#${footnotePrefix}`)) return
              event.preventDefault()
              const target = event.currentTarget.ownerDocument.getElementById(href.slice(1))
              if (target === null) return
              if (target.tabIndex < 0) target.tabIndex = -1
              target.focus({ preventScroll: true })
              target.scrollIntoView({ block: "nearest" })
            }}
            aria-describedby={node?.properties.dataFootnoteRef === true ? labelId : description}
            {...(href.startsWith("#") ? {} : opensAway)}
          />
        )
      },
      h2: ({ node, id, ...heading }) => <h2 {...heading} id={node?.properties.id === footnoteLabel ? labelId : id} />,
      img: ({ alt }) => alt,
      table: ({ children }) => (
        <div className="message-table">
          <table>{children}</table>
        </div>
      ),
    }
  }, [footnotePrefix])
  return (
    <div className="message-response text-[length:var(--type-dense)] leading-[1.6] break-words text-foreground">
      <Markdown
        remarkPlugins={responseFormats}
        rehypePlugins={inking ? [[inkWords, { nib }]] : []}
        remarkRehypeOptions={{ clobberPrefix: footnotePrefix }}
        components={components}
      >
        {children}
      </Markdown>
    </div>
  )
})
