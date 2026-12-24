import { ArrowUpRight } from "lucide-react"
import { useState, type ReactNode } from "react"
import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import { adminCopy, adminHidden, adminMorePeople, adminOpenIn } from "@/copy/admin-copy"
import { cn } from "@/lib/class-names"
import { adminText, displayName, followLink, personPath, type AdminNavigate } from "./admin-nav"

export function AdminTag({ children }: { children: ReactNode }) {
  return (
    <span className="rounded-[var(--shape-segment)] bg-muted px-1.5 py-0.5 text-[length:var(--type-caption)] leading-4 whitespace-nowrap text-quiet">
      {children}
    </span>
  )
}

export function AdminCopy({ text, label, disabled = false }: { text: string; label: string; disabled?: boolean }) {
  const [tried, setTried] = useState<{ readonly text: string; readonly done: boolean } | null>(null)
  const forget = () => setTried(null)
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      className="h-8 max-md:h-11"
      disabled={disabled}
      onClick={() =>
        void navigator.clipboard.writeText(text).then(
          () => setTried({ text, done: true }),
          () => setTried({ text, done: false }),
        )
      }
      onBlur={forget}
      onMouseLeave={forget}
    >
      <span aria-live="polite">
        {tried?.text !== text ? label : tried.done ? adminCopy.copied : adminCopy.copyFailed}
      </span>
    </Button>
  )
}

export function AdminLink({
  href,
  label,
  children,
}: {
  href: string | undefined
  label?: string
  children: ReactNode
}) {
  return (
    <a
      href={href}
      aria-label={label}
      target="_blank"
      rel="noreferrer"
      className="relative inline-flex shrink-0 items-center gap-0.5 max-md:after:absolute max-md:after:-inset-x-2 max-md:after:-inset-y-3.5 whitespace-nowrap text-[length:var(--type-dense)] leading-ui-tight text-tint-text hover:underline"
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
  steady = false,
  className,
  children,
}: {
  title: string
  count?: string | undefined
  tag?: string
  link?: string | undefined
  action?: ReactNode
  steady?: boolean
  className?: string
  children: ReactNode
}) {
  return (
    <section className={cn("min-w-0 rounded-[var(--shape-card)] border border-line bg-background p-5", className)}>
      <header className="mb-3 flex items-center gap-2">
        <h2
          className={cn(
            "min-w-0 text-[length:var(--type-section)] leading-5 font-semibold text-foreground",
            steady && "truncate",
          )}
        >
          {title}
        </h2>
        {count === undefined ? null : <AdminTag>{count}</AdminTag>}
        <div className="ms-auto flex items-center gap-2">
          {tag === undefined ? null : link === undefined ? (
            <AdminTag>{tag}</AdminTag>
          ) : (
            <AdminLink href={link} label={adminOpenIn(tag)}>
              {tag}
            </AdminLink>
          )}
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

export function AdminTile({
  label,
  value,
  note,
  wholeNote = false,
}: {
  label: ReactNode
  value: ReactNode
  note?: ReactNode
  wholeNote?: boolean
}) {
  return (
    <div className="min-w-0 rounded-[var(--shape-card)] border border-line bg-background px-5 py-4">
      <div className={adminText.dense}>{label}</div>
      <div className={cn(adminText.figure, "mt-1")}>{value}</div>
      {note === undefined ? null : (
        <div className={cn(adminText.dense, "mt-1", !wholeNote && "line-clamp-2")}>{note}</div>
      )}
    </div>
  )
}

export function AdminChoice({
  look = "panel-tab",
  pressed,
  count,
  onPress,
  children,
}: {
  look?: "panel-tab" | "chip"
  pressed: boolean
  count: number
  onPress: () => void
  children: ReactNode
}) {
  return (
    <Button
      type="button"
      variant={look}
      size={look === "chip" ? "chip" : "sm"}
      className={cn("shrink-0 gap-1.5 max-md:h-10", look === "chip" && "h-8")}
      aria-pressed={pressed}
      onClick={onPress}
    >
      {children}
      <span className="font-normal tabular-nums opacity-70">{count}</span>
    </Button>
  )
}

export function AdminChoices({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div
      role="group"
      aria-label={label}
      className="flex flex-wrap items-center gap-0.5 rounded-lg bg-line/60 p-0.5 max-md:shrink-0 max-md:flex-nowrap"
    >
      {children}
    </div>
  )
}

export function AdminFilterRow({ children }: { children: ReactNode }) {
  return (
    <div className="contents max-md:-mx-4 max-md:flex max-md:w-screen max-md:items-center max-md:gap-2 max-md:overflow-x-auto max-md:overscroll-x-contain max-md:px-4 max-md:[scrollbar-width:none]">
      {children}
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
    <label className="flex h-9 max-md:-my-2 max-md:h-11 shrink-0 cursor-pointer items-center gap-2 text-[length:var(--type-dense)] leading-ui-tight text-quiet">
      <Switch checked={hideTeam} onCheckedChange={(next) => onHideTeam(next)} />
      {adminHidden(hidden)}
    </label>
  )
}

export function AdminHeader({ title, note, children }: { title: string; note?: string; children?: ReactNode }) {
  return (
    <header className="mb-5 flex items-end justify-between gap-4 max-lg:flex-col max-lg:items-start">
      <div className="min-w-0">
        <h1 className="text-[length:var(--type-title)] leading-8 font-medium tracking-page-title text-foreground">
          {title}
        </h1>
        {note === undefined ? null : <p className={cn(adminText.dense, "mt-1")}>{note}</p>}
      </div>
      {children === undefined ? null : (
        <div className="flex items-center gap-x-4 gap-y-2 max-md:w-full max-lg:flex-wrap lg:shrink-0">{children}</div>
      )}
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

export function PeopleNamed({
  who,
  more,
  navigate,
}: {
  who: readonly { readonly email: string; readonly name: string }[]
  more: number
  navigate: AdminNavigate
}) {
  const follow = followLink(navigate)
  return (
    <>
      <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-2 max-md:gap-y-0">
        {who.map((person) => (
          <li key={person.email} className="min-w-0">
            <a
              href={personPath(person.email)}
              title={person.email}
              onClick={follow}
              className={cn(adminText.body, "flex min-w-0 items-center gap-2 hover:underline max-md:min-h-11")}
            >
              <AdminAvatar name={displayName(person)} />
              <span className="truncate">{displayName(person)}</span>
            </a>
          </li>
        ))}
      </ul>
      {more > 0 ? <p className={cn(adminText.dense, "mt-2")}>{adminMorePeople(more)}</p> : null}
    </>
  )
}
