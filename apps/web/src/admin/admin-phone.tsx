import { ChevronLeft, Ellipsis, type LucideIcon } from "lucide-react"
import { useEffect, useState, type MouseEvent, type ReactNode } from "react"
import { AirdesignMark } from "@/components/ui/airdesign-mark"
import { Button } from "@/components/ui/button"
import { Drawer, DrawerTitle } from "@/components/ui/drawer"
import { adminCopy } from "@/copy/admin-copy"
import { cn } from "@/lib/class-names"
import { usePageMark } from "@/lib/page-mark"
import { followLink, type AdminNavigate } from "./admin-nav"

export type AdminNavItem = {
  readonly id: string
  readonly href: string
  readonly label: string
  readonly icon: LucideIcon
  readonly count: number | undefined
}

const pastTitle = 40
const tabIds: readonly string[] = ["overview", "people", "feedback", "aira"]
const tab =
  "relative flex h-13 min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-none text-[length:var(--type-caption)] leading-none font-medium"

function useScrolledPast(top: number): boolean {
  const [past, setPast] = useState(() => window.scrollY > top)
  useEffect(() => {
    const read = () => setPast(window.scrollY > top)
    read()
    window.addEventListener("scroll", read, { passive: true })
    return () => window.removeEventListener("scroll", read)
  }, [top])
  return past
}

function useTyping(): boolean {
  const [typing, setTyping] = useState(false)
  useEffect(() => {
    const read = () => setTyping(document.activeElement?.matches("input:not([type=checkbox]), textarea") === true)
    const leave = () => setTyping(false)
    let height = window.innerHeight
    const resize = () => {
      if (window.innerHeight > height) leave()
      height = window.innerHeight
    }
    document.addEventListener("focusin", read)
    document.addEventListener("focusout", leave)
    window.addEventListener("resize", resize)
    return () => {
      document.removeEventListener("focusin", read)
      document.removeEventListener("focusout", leave)
      window.removeEventListener("resize", resize)
    }
  }, [])
  return typing
}

export function AdminPhoneBar({
  title,
  back,
  navigate,
  search,
}: {
  title: string
  back: { readonly href: string; readonly label: string } | undefined
  navigate: AdminNavigate
  search: ReactNode
}) {
  usePageMark("own-insets")
  usePageMark("phone-app")
  const past = useScrolledPast(pastTitle)
  const [paper] = useState(() => getComputedStyle(document.documentElement).getPropertyValue("--canvas").trim())
  return (
    <div
      className={cn(
        "sticky top-0 z-20 border-b bg-canvas ps-4 pe-1.5 pt-[env(safe-area-inset-top)] transition-colors duration-150",
        past ? "border-line" : "border-transparent",
      )}
    >
      <div className="grid h-12 grid-cols-[1fr_minmax(0,auto)_1fr] items-center gap-2">
        {back === undefined ? (
          <span className="flex items-center gap-2 whitespace-nowrap">
            <AirdesignMark size={20} />
            <span
              className={cn(
                "text-[length:var(--type-body)] font-semibold text-foreground transition-opacity duration-150",
                past && "opacity-0",
              )}
            >
              {adminCopy.brand}
            </span>
          </span>
        ) : (
          <a
            href={back.href}
            onClick={followLink(navigate)}
            className="-ms-2.5 flex h-11 items-center gap-0.5 justify-self-start pe-3 text-[length:var(--type-body)] whitespace-nowrap text-tint-text"
          >
            <ChevronLeft aria-hidden="true" className="size-5.5" />
            {back.label}
          </a>
        )}
        <span
          aria-hidden="true"
          className={cn(
            "truncate text-[length:var(--type-body)] font-semibold text-foreground transition-opacity duration-150",
            !past && "opacity-0",
          )}
        >
          {title}
        </span>
        <span className="justify-self-end">{search}</span>
      </div>
      <meta name="theme-color" content={paper} />
    </div>
  )
}

export function AdminTabs({
  nav,
  active,
  inside,
  navigate,
  children,
}: {
  nav: readonly AdminNavItem[]
  active: string
  inside: boolean
  navigate: AdminNavigate
  children: ReactNode
}) {
  const [more, setMore] = useState(false)
  const typing = useTyping()
  const follow = followLink(navigate)
  const tabs = nav.filter((item) => tabIds.includes(item.id))
  const rest = nav.filter((item) => !tabIds.includes(item.id))
  const inRest = rest.some((item) => item.id === active)
  const press = (event: MouseEvent<HTMLAnchorElement>, id: string) => {
    if (id !== active || inside) return follow(event)
    event.preventDefault()
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    window.scrollTo({ top: 0, behavior: still ? "auto" : "smooth" })
  }
  return (
    <>
      <nav
        aria-label={adminCopy.admin}
        className={cn(
          "fixed inset-x-0 bottom-0 z-20 flex border-t border-line bg-background pb-[env(safe-area-inset-bottom)]",
          typing && "hidden",
        )}
      >
        {tabs.map((item) => (
          <a
            key={item.id}
            href={item.href}
            onClick={(event) => press(event, item.id)}
            aria-current={active === item.id ? "page" : undefined}
            className={cn(tab, active === item.id ? "text-foreground" : "text-quiet")}
          >
            <span className="relative">
              <item.icon aria-hidden="true" className="size-5.5" />
              {item.id !== "feedback" || item.count === undefined ? null : (
                <span className="absolute -top-1 start-3.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary-strong px-1 text-[length:var(--type-caption)] leading-none text-primary-foreground tabular-nums ring-2 ring-background">
                  {item.count}
                </span>
              )}
            </span>
            {item.label}
          </a>
        ))}
        <Button
          type="button"
          variant="tab"
          size="bare"
          aria-haspopup="dialog"
          aria-expanded={more}
          aria-selected={undefined}
          onClick={() => setMore(true)}
          className="h-13 min-w-0 flex-1"
        >
          <span className={cn(tab, inRest ? "text-foreground" : "text-quiet")}>
            <Ellipsis aria-hidden="true" className="size-5.5" />
            {adminCopy.more}
          </span>
        </Button>
      </nav>
      <Drawer open={more} onOpenChange={setMore}>
        <DrawerTitle hidden>{adminCopy.more}</DrawerTitle>
        <ul>
          {rest.map((item) => (
            <li key={item.id}>
              <a
                href={item.href}
                onClick={(event) => {
                  setMore(false)
                  follow(event)
                }}
                aria-current={active === item.id ? "page" : undefined}
                className={cn(
                  "-mx-2 flex h-12 items-center gap-3 rounded-lg px-2 text-base text-foreground active:bg-muted",
                  active === item.id && "bg-muted font-medium",
                )}
              >
                <item.icon aria-hidden="true" className="size-5 text-quiet" />
                {item.label}
              </a>
            </li>
          ))}
        </ul>
        {children}
      </Drawer>
    </>
  )
}
