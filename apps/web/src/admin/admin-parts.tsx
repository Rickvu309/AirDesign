import type { AdminSource } from "@airdesign/catalog"
import { ArrowUpRight } from "lucide-react"
import type { ReactNode } from "react"
import { Switch } from "@/components/ui/switch"
import { adminCopy, adminHidden, adminOff, adminUnreachable } from "@/copy/admin-copy"
import { cn } from "@/lib/class-names"
import { adminText } from "./admin-nav"

export function AdminTag({ children }: { children: ReactNode }) {
  return (
    <span className="rounded-[var(--shape-segment)] bg-muted px-1.5 py-0.5 text-[length:var(--type-caption)] leading-4 text-quiet">
      {children}
    </span>
  )
}

export function AdminLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="inline-flex items-center gap-0.5 text-[length:var(--type-dense)] leading-ui-tight text-tint-text hover:underline"
    >
      {children}
      <ArrowUpRight aria-hidden="true" className="size-3.5" />
    </a>
  )
}

export function AdminPanel({
  title,
  count,
  tag,
  link,
  action,
  className,
  children,
}: {
  title: string
  count?: string | undefined
  tag: string
  link?: string | undefined
  action?: ReactNode
  className?: string
  children: ReactNode
}) {
  return (
    <section className={cn("min-w-0 rounded-[var(--shape-card)] border border-line bg-background p-5", className)}>
      <header className="mb-3 flex items-center gap-2">
        <h2 className="text-[length:var(--type-section)] leading-5 font-semibold text-foreground">{title}</h2>
        {count === undefined ? null : <AdminTag>{count}</AdminTag>}
        <div className="ms-auto flex items-center gap-2">
          <AdminTag>{tag}</AdminTag>
          {link === undefined ? null : <AdminLink href={link}>{adminCopy.open}</AdminLink>}
          {action}
        </div>
      </header>
      {children}
    </section>
  )
}

export function AdminQuiet({ children }: { children: ReactNode }) {
  return <p className={adminText.dense}>{children}</p>
}

export function AdminSourceBody<Data>({
  name,
  source,
  children,
}: {
  name: string
  source: AdminSource<Data>
  children: (data: Data) => ReactNode
}) {
  if (source.state === "live") return children(source.data)
  if (source.state === "unreachable")
    return (
      <p role="status" className={adminText.dense}>
        {adminUnreachable(name)}
      </p>
    )
  const words = adminOff(name)
  return (
    <p className={cn(adminText.dense, "rounded-lg border border-dashed border-line p-3 leading-5")}>
      {words.before}{" "}
      {source.settings.map((setting, index) => (
        <span key={setting}>
          {index > 0 ? " and " : null}
          <code className="rounded-[var(--shape-swatch)] bg-muted px-1 font-mono text-[length:var(--type-caption)] text-foreground">
            {setting}
          </code>
        </span>
      ))}{" "}
      {words.after}
    </p>
  )
}

export function AdminTile({ label, value, note }: { label: string; value: ReactNode; note?: ReactNode }) {
  return (
    <div className="min-w-0 rounded-[var(--shape-card)] border border-line bg-background px-5 py-4">
      <div className={adminText.dense}>{label}</div>
      <div className={cn(adminText.figure, "mt-1")}>{value}</div>
      {note === undefined ? null : <div className={cn(adminText.dense, "mt-1 line-clamp-2")}>{note}</div>}
    </div>
  )
}

export function AdminHideTeam({
  hideTeam,
  hidden,
  onHideTeam,
}: {
  hideTeam: boolean
  hidden: number
  onHideTeam: (next: boolean) => void
}) {
  return (
    <label className="flex h-9 shrink-0 cursor-pointer items-center gap-2 rounded-[var(--shape-card)] border border-line bg-background px-3 text-[length:var(--type-dense)] leading-ui-tight font-medium text-foreground">
      <Switch checked={hideTeam} onCheckedChange={(next) => onHideTeam(next)} />
      {adminHidden(hidden)}
    </label>
  )
}

export function AdminHeader({ title, note, children }: { title: string; note?: string; children?: ReactNode }) {
  return (
    <header className="mb-5 flex items-end justify-between gap-4 max-md:flex-col max-md:items-start">
      <div className="min-w-0">
        <h1 className="text-[length:var(--type-title)] leading-8 font-medium tracking-page-title text-foreground">
          {title}
        </h1>
        {note === undefined ? null : <p className={cn(adminText.dense, "mt-1")}>{note}</p>}
      </div>
      {children === undefined ? null : <div className="flex items-center gap-2 max-md:w-full">{children}</div>}
    </header>
  )
}

export function AdminAvatar({ name, size = "small" }: { name: string; size?: "small" | "large" }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex size-8 shrink-0 items-center justify-center rounded-full bg-blue-tint text-[length:var(--type-dense)] font-semibold text-tint-text",
        size === "large" && "size-11 text-[length:var(--type-section)]",
      )}
    >
      {name.charAt(0).toUpperCase()}
    </span>
  )
}
