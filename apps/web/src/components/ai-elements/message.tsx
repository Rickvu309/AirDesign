import { useId, useMemo, type HTMLAttributes } from "react"
import Markdown, { type Components } from "react-markdown"
import remarkBreaks from "remark-breaks"
import remarkGfm from "remark-gfm"
import { visit } from "unist-util-visit"
import { cn } from "@/lib/class-names"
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

const opensAway = { target: "_blank", rel: "noopener noreferrer" }
const footnoteLabel = "footnote-label"

export function MessageResponse({ children }: { children: string }) {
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
        remarkRehypeOptions={{ clobberPrefix: footnotePrefix }}
        components={components}
      >
        {children}
      </Markdown>
    </div>
  )
}
