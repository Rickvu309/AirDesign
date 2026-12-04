import { Globe, Link2, Lock } from "lucide-react"
import { useEffect, useState } from "react"
import { signOut } from "@/account/sign-out"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { templateCopy, type GeneralAccess } from "@/copy/template-copy"
import { DecksShell } from "@/decks/decks-shell"
import { useShellAccount, type ShellAccount } from "@/decks/shell-account"
import { cn } from "@/lib/class-names"
import {
  authorName,
  avatarTone,
  categoriesIn,
  initialOf,
  templatesMatching,
  type CommunityTab,
  type ListedTemplate,
  type SlidePreview,
} from "@/templates/listed-template"
import { listTemplates, useSlidePreviews } from "@/templates/template-request"
import { templatePaths } from "@/templates/template-routes"
import { TemplateSlideFrame } from "@/templates/template-slide-frame"

function AccessBadge({ access }: { readonly access: GeneralAccess }) {
  const Icon = access === "community" ? Globe : access === "everyone" ? Link2 : Lock
  return (
    <span
      data-access-badge={access}
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-full ps-1.5 pe-2 py-0.5 text-[length:var(--type-caption)] leading-4 font-medium",
        access === "community"
          ? "bg-blue-tint text-primary-strong"
          : access === "everyone"
            ? "bg-white text-foreground shadow-[0_0_0_1px_var(--black-7)]"
            : "bg-white text-quiet shadow-[0_0_0_1px_var(--black-7)]",
      )}
    >
      <Icon className="size-3" aria-hidden="true" />
      {templateCopy.accessLabels[access]}
    </span>
  )
}

export function TemplateCard({
  template,
  tab,
  preview,
}: {
  readonly template: ListedTemplate
  readonly tab: CommunityTab
  readonly preview: SlidePreview | undefined
}) {
  const person = authorName(template.author)
  return (
    <article
      data-template-card={template.id}
      className="group relative flex flex-col rounded-2xl border border-transparent bg-canvas p-1.5 transition-[background-color,box-shadow] duration-150 ease-out hover:bg-white hover:shadow-[0_0_0_1px_var(--black-8),0_4px_12px_-2px_var(--black-6),0_1px_2px_0_var(--black-4)]"
    >
      <a href={template.href} aria-label={template.name} className="absolute inset-0 rounded-2xl" />
      <div className="px-2.5 pt-2 pb-2.5">
        <h2 className="h-5 truncate text-[length:var(--type-dense)] leading-5 font-medium text-foreground">
          {template.name}
        </h2>
        {tab === "mine" ? (
          <div className="mt-1 flex items-center justify-between gap-2 text-[length:var(--type-caption)] leading-4.5 text-muted-foreground">
            <AccessBadge access={template.access} />
            <span className="shrink-0 tabular-nums">{templateCopy.slidesCount(template.slideCount)}</span>
          </div>
        ) : (
          <div className="mt-0.5 flex h-4.5 items-center justify-between gap-2 text-[length:var(--type-caption)] leading-4.5 text-muted-foreground">
            <span className="flex min-w-0 items-center gap-1.5 truncate">
              <span
                aria-hidden="true"
                className={cn(
                  "flex size-4 shrink-0 items-center justify-center rounded-full text-[length:var(--type-initial)] font-semibold text-white",
                  avatarTone(template.author.handle),
                )}
              >
                {initialOf(person)}
              </span>
              <span className="truncate">{tab === "shared" ? templateCopy.sharedBy(person) : person}</span>
            </span>
            <span className="shrink-0 tabular-nums">
              {tab === "explore"
                ? templateCopy.usesCount(template.uses)
                : templateCopy.slidesCount(template.slideCount)}
            </span>
          </div>
        )}
      </div>
      <div className="pointer-events-none flex h-37.5 items-center justify-center overflow-hidden rounded-[var(--shape-card)] bg-line/75 px-4 py-3 transition-colors duration-150 ease-out group-hover:bg-canvas">
        {preview === undefined ? null : <TemplateSlideFrame view={preview.doom} slide={preview.slide} />}
      </div>
    </article>
  )
}

export const templateGrid = "grid grid-cols-4 gap-4 max-xl:grid-cols-3 max-md:grid-cols-1"

export function TemplateGridSkeleton({ className }: { readonly className?: string }) {
  return (
    <div className={cn(templateGrid, className)} data-loading="true" aria-busy="true">
      {[0, 1, 2, 3].map((key) => (
        <article key={key} className="rounded-2xl bg-canvas p-1.5" aria-hidden="true">
          <div className="px-2.5 pt-2 pb-2.5">
            <div className="flex h-5 items-center">
              <Skeleton tone="line" className="h-4 w-3/5" />
            </div>
            <div className="mt-0.5 flex h-4.5 items-center">
              <Skeleton tone="line" className="h-3.5 w-2/5" />
            </div>
          </div>
          <div className="overflow-hidden rounded-[var(--shape-card)]">
            <Skeleton tone="line" className="h-37.5 w-full" />
          </div>
        </article>
      ))}
    </div>
  )
}

export type CommunityPools = Readonly<Record<CommunityTab, readonly ListedTemplate[]>>

export function CommunityView({
  initialTab = "explore",
  pools,
  previews,
  tabHref,
  onTab,
  shell,
  onRetry,
}: {
  readonly initialTab?: CommunityTab
  readonly pools: CommunityPools | "loading" | "failed"
  readonly previews: ReadonlyMap<string, SlidePreview>
  readonly tabHref: (tab: CommunityTab) => string
  readonly onTab?: (tab: CommunityTab) => void
  readonly shell?: { readonly account: ShellAccount; readonly onNavigate: (path: string) => void }
  readonly onRetry?: () => void
}) {
  const [tab, setTab] = useState<CommunityTab>(initialTab)
  const [category, setCategory] = useState<string>(templateCopy.allCategories)
  const [query, setQuery] = useState("")

  const loaded = typeof pools === "object" ? pools : undefined
  const pool = loaded?.[tab] ?? []
  const categories = categoriesIn(pool)
  const visible = templatesMatching(pool, category, query)
  const filtered = query.trim() !== "" || category !== templateCopy.allCategories

  const tabItems: readonly {
    readonly id: CommunityTab
    readonly label: string
    readonly href: string
    readonly count?: number
  }[] = [
    { id: "explore", label: templateCopy.explore, href: tabHref("explore") },
    { id: "shared", label: templateCopy.sharedWithYou, href: tabHref("shared"), count: loaded?.shared.length },
    { id: "mine", label: templateCopy.yourTemplates, href: tabHref("mine"), count: loaded?.mine.length },
  ]

  const shellProps =
    shell === undefined
      ? {}
      : {
          account: shell.account,
          starred: shell.account.starred,
          onSignOut: () => void signOut(),
          onNavigate: shell.onNavigate,
        }

  return (
    <div className="screen-frame reflow-frame">
      <DecksShell active="community" search={{ value: query, onChange: setQuery }} {...shellProps}>
        <div className="max-w-292">
          <header className="flex items-center justify-between gap-4">
            <h1 className="h-8 text-[length:var(--type-title)] leading-8 font-medium tracking-page-title text-foreground">
              {templateCopy.community}
            </h1>
          </header>

          <div className="mt-5 flex items-end justify-between gap-4 border-b border-line">
            <nav aria-label={templateCopy.community} className="flex h-[var(--space-32)] items-start gap-7">
              {tabItems.map((item) => {
                const active = item.id === tab
                return (
                  <a
                    key={item.id}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    data-community-tab={item.id}
                    onClick={(event) => {
                      event.preventDefault()
                      setTab(item.id)
                      onTab?.(item.id)
                      setCategory(templateCopy.allCategories)
                    }}
                    className={cn(
                      "relative flex h-full items-start gap-1.5 text-[length:var(--type-body)] leading-[1.43] transition-colors duration-150 ease-out",
                      active ? "font-medium text-foreground" : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    <span>{item.label}</span>
                    {item.count === undefined ? null : (
                      <span
                        className={cn(
                          "mt-0.5 rounded-full px-1.5 py-0 text-[length:var(--type-caption)] leading-4 tabular-nums",
                          active ? "bg-blue-tint text-primary-strong" : "bg-canvas text-muted-foreground",
                        )}
                      >
                        {item.count}
                      </span>
                    )}
                    {active ? <span className="absolute inset-x-0 bottom-0 h-0.5 bg-foreground" /> : null}
                  </a>
                )
              })}
            </nav>
          </div>

          {tab === "explore" && categories.length > 1 ? (
            <div className="mt-5 flex flex-wrap items-center gap-1.5" role="group" aria-label={templateCopy.categories}>
              {categories.map((item) => {
                const active = category === item
                return (
                  <Button
                    key={item}
                    type="button"
                    variant="chip"
                    size="chip"
                    aria-pressed={active}
                    onClick={() => setCategory(item)}
                  >
                    {item}
                  </Button>
                )
              })}
            </div>
          ) : null}

          {pools === "loading" ? (
            <TemplateGridSkeleton className="mt-6 pb-10" />
          ) : pools === "failed" ? (
            <div className="mt-8">
              <Card
                className="w-full"
                title={templateCopy.loadFailedTitle}
                description={templateCopy.loadFailedBody}
                actions={
                  onRetry === undefined ? undefined : (
                    <Button variant="outline-field" size="sm" onClick={onRetry}>
                      {templateCopy.retry}
                    </Button>
                  )
                }
              />
            </div>
          ) : visible.length === 0 ? (
            <div className="mt-8">
              <Card
                className="w-full"
                title={filtered ? templateCopy.noTemplatesTitle : templateCopy.emptyTabs[tab].title}
                description={filtered ? templateCopy.noTemplatesBody : templateCopy.emptyTabs[tab].body}
                actions={
                  filtered ? (
                    <Button
                      variant="outline-field"
                      size="sm"
                      onClick={() => {
                        setQuery("")
                        setCategory(templateCopy.allCategories)
                      }}
                    >
                      {templateCopy.clearFilters}
                    </Button>
                  ) : undefined
                }
              />
            </div>
          ) : (
            <div className={cn("mt-6 pb-10", templateGrid)}>
              {visible.map((template) => (
                <TemplateCard key={template.id} template={template} tab={tab} preview={previews.get(template.id)} />
              ))}
            </div>
          )}
        </div>
      </DecksShell>
    </div>
  )
}

const emptyPool: readonly ListedTemplate[] = []

async function loadPools(): Promise<CommunityPools | "failed"> {
  const [explore, shared, mine] = await Promise.all([
    listTemplates("explore"),
    listTemplates("shared"),
    listTemplates("mine"),
  ])
  if (explore === undefined || shared === undefined || mine === undefined) return "failed"
  return { explore, shared, mine }
}

const communityTabs: readonly CommunityTab[] = ["explore", "shared", "mine"]

export function communityTabAt(search: string): CommunityTab {
  const asked = new URLSearchParams(search).get("tab")
  return communityTabs.find((tab) => tab === asked) ?? "explore"
}

export function communityTabPath(tab: CommunityTab): string {
  return tab === "explore" ? templatePaths.community : `${templatePaths.community}?tab=${tab}`
}

export function CommunityPage({ navigate }: { readonly navigate: (path: string) => void }) {
  const account = useShellAccount()
  const [pools, setPools] = useState<CommunityPools | "loading" | "failed">("loading")
  const load = () => {
    void loadPools().then(setPools)
  }
  useEffect(load, [])
  const loaded = typeof pools === "object" ? pools : undefined
  const explore = useSlidePreviews(loaded?.explore ?? emptyPool)
  const shared = useSlidePreviews(loaded?.shared ?? emptyPool)
  const mine = useSlidePreviews(loaded?.mine ?? emptyPool)
  const previews = new Map([...explore, ...shared, ...mine])
  return (
    <CommunityView
      initialTab={communityTabAt(window.location.search)}
      tabHref={communityTabPath}
      onTab={(tab) => window.history.replaceState(window.history.state, "", communityTabPath(tab))}
      pools={pools}
      previews={previews}
      shell={{ account, onNavigate: navigate }}
      onRetry={() => {
        setPools("loading")
        load()
      }}
    />
  )
}
