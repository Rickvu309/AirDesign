import { adminPaths, adminSources, type AdminPeople } from "@airdesign/catalog"
import { Activity, Bot, HardDrive, History, Hourglass, LayoutGrid, MessageSquare, Sparkles, Users } from "lucide-react"
import { useLayoutEffect, useRef, type ReactNode } from "react"
import { AirdesignMark } from "@/components/ui/airdesign-mark"
import { adminAiraCopy } from "@/copy/admin-aira-copy"
import { adminCopy } from "@/copy/admin-copy"
import { adminChangesCopy } from "@/copy/admin-changes-copy"
import { adminFeedbackCopy } from "@/copy/admin-feedback-copy"
import { adminHealthCopy } from "@/copy/admin-health-copy"
import { adminWaitlistCopy } from "@/copy/admin-waitlist-copy"
import { cn } from "@/lib/class-names"
import type { Database } from "./admin-health"
import { AdminJump } from "./admin-jump"
import { followLink, type AdminNavigate } from "./admin-nav"
import { AdminAvatar } from "./admin-parts"
import { sourceDot, sourceWords, type OverviewServices } from "./admin-services"

export function AdminFrame({
  people,
  database,
  services,
  viewer,
  active,
  openFeedback,
  navigate,
  findPeople,
  children,
}: {
  people: number | undefined
  database: Database["state"]
  services: OverviewServices
  viewer: string | null
  active: "overview" | "people" | "waitlist" | "agents" | "feedback" | "aira" | "health" | "storage" | "changes"
  openFeedback: number | undefined
  navigate: AdminNavigate
  findPeople: () => Promise<AdminPeople | undefined>
  children: ReactNode
}) {
  const follow = followLink(navigate)
  const main = useRef<HTMLElement>(null)
  const menu = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    const row = menu.current
    const here = row?.querySelector("[aria-current]")?.getBoundingClientRect()
    if (row === null || here === undefined) return
    const { left, width } = row.getBoundingClientRect()
    row.scrollLeft += here.left - left - (width - here.width) / 2
  }, [active])
  const sources = [
    { name: adminCopy.database, state: database, words: adminHealthCopy.states[database] },
    ...adminSources.map((name) => {
      const { source } = services[name]
      return { name: adminCopy.sourceNames[name], state: source.state, words: sourceWords(source) }
    }),
  ]
  const nav = [
    { id: "overview", href: adminPaths.overview, label: adminCopy.overview, icon: LayoutGrid, count: undefined },
    { id: "people", href: adminPaths.people, label: adminCopy.people, icon: Users, count: people },
    { id: "waitlist", href: adminPaths.waitlist, label: adminWaitlistCopy.title, icon: Hourglass, count: undefined },
    {
      id: "feedback",
      href: adminPaths.feedback,
      label: adminFeedbackCopy.title,
      icon: MessageSquare,
      count: openFeedback === 0 ? undefined : openFeedback,
    },
    { id: "aira", href: adminPaths.aira, label: adminAiraCopy.aira, icon: Sparkles, count: undefined },
    { id: "agents", href: adminPaths.agents, label: adminCopy.agents, icon: Bot, count: undefined },
    { id: "health", href: adminPaths.health, label: adminHealthCopy.health, icon: Activity, count: undefined },
    { id: "storage", href: adminPaths.storage, label: adminCopy.storage, icon: HardDrive, count: undefined },
    { id: "changes", href: adminPaths.changes, label: adminChangesCopy.title, icon: History, count: undefined },
  ] as const
  return (
    <div className="flex min-h-dvh bg-canvas max-md:flex-col">
      <aside className="sticky top-0 flex h-dvh w-[var(--decks-sidebar-width)] shrink-0 flex-col border-e border-line px-3 pt-4 pb-3 max-md:static max-md:h-auto max-md:w-full max-md:border-e-0 max-md:border-b">
        <div className="flex items-center gap-2 px-2">
          <AirdesignMark size={20} />
          <span className="text-[length:var(--type-body)] font-semibold text-foreground">{adminCopy.brand}</span>
          <span className={cn("text-[length:var(--type-dense)] text-muted-foreground")}>{adminCopy.admin}</span>
        </div>
        <AdminJump pages={nav} find={findPeople} navigate={navigate} landing={main} />
        <nav
          ref={menu}
          className="mt-3 flex flex-col gap-0.5 max-md:-mx-3 max-md:mt-2 max-md:-mb-1 max-md:flex-row max-md:overflow-x-auto max-md:px-3 max-md:py-1 max-md:[scrollbar-width:none]"
          aria-label={adminCopy.admin}
        >
          {nav.map((item) => (
            <a
              key={item.id}
              href={item.href}
              onClick={follow}
              aria-current={active === item.id ? "page" : undefined}
              className={cn(
                "flex h-7 shrink-0 items-center gap-2 rounded-md px-2 max-md:h-9 text-[length:var(--type-dense)] leading-[var(--leading-body)]",
                active === item.id ? "bg-line font-medium text-foreground" : "text-quiet hover:bg-black/4",
              )}
            >
              <item.icon aria-hidden="true" className="size-4" />
              <span className="flex-1">{item.label}</span>
              {item.count === undefined ? null : <span className="text-faint tabular-nums">{item.count}</span>}
            </a>
          ))}
        </nav>
        <h2 className="mt-6 px-2 max-md:hidden text-[length:var(--type-caption)] leading-[var(--leading-body)] font-medium text-muted-foreground">
          {adminCopy.sources}
        </h2>
        <ul className="mt-1 flex flex-col max-md:hidden">
          {sources.map((source) => (
            <li
              key={source.name}
              data-source-state={source.state}
              className="flex h-7 items-center gap-2 px-2 text-[length:var(--type-dense)] leading-ui-tight"
            >
              <span aria-hidden="true" className={cn("size-1.5 shrink-0 rounded-full", sourceDot[source.state])} />
              <span className={cn("flex-1", source.state === "live" ? "text-foreground" : "text-quiet")}>
                {source.name}
              </span>
              <span
                className={cn("text-[length:var(--type-caption)] text-faint", source.state === "live" && "sr-only")}
              >
                {source.words}
              </span>
            </li>
          ))}
        </ul>
        {viewer === null ? null : (
          <div className="mt-auto flex items-center gap-2 px-2 pt-4 max-md:hidden">
            <AdminAvatar name={viewer} />
            <span className="min-w-0 truncate text-[length:var(--type-dense)] text-foreground">{viewer}</span>
            <span className="text-[length:var(--type-dense)] text-muted-foreground">{adminCopy.admin}</span>
          </div>
        )}
      </aside>
      <main ref={main} tabIndex={-1} className="min-w-0 outline-none flex-1 px-10 py-8 max-md:px-4 max-md:py-5">
        <div className="mx-auto w-full max-w-300">{children}</div>
      </main>
    </div>
  )
}
