import * as doom from "@airdesign/doom"
import { useEffect, useId, useRef, useState } from "react"
import { signOut } from "@/account/sign-out"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { GlobeIcon, LinkIcon, LockIcon } from "@/components/ui/line-icons"
import { Skeleton } from "@/components/ui/skeleton"
import { type GeneralAccess, templateCopy, templateFileCopy } from "@/copy/template-copy"
import { DecksShell } from "@/decks/decks-shell"
import { ProductFilter } from "@/decks/product-filter"
import { ProductMark } from "@/decks/product-mark"
import { useShellAccount, type ShellAccount } from "@/decks/shell-account"
import { cn } from "@/lib/class-names"
import { useScreenLayout } from "@/lib/screen-layout"
import {
  authorName,
  avatarTone,
  categoriesIn,
  initialOf,
  templateMarker,
  templatesMatching,
  type CommunityTab,
  type ListedTemplate,
} from "@/templates/listed-template"
import {
  loadedPool,
  morePool,
  poolKey,
  productShown,
  productsOfTab,
  productsToFilter,
  type CommunityPools,
  type PoolKey,
  type TemplatePage,
} from "@/templates/template-pages"
import { listTemplates, usePaintStart } from "@/templates/template-request"
import { templatePaths } from "@/templates/template-routes"
import { TemplateSlideFrame } from "@/templates/template-slide-frame"

function AccessBadge({ access }: { readonly access: GeneralAccess }) {
  const Icon = access === "community" ? GlobeIcon : access === "everyone" ? LinkIcon : LockIcon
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
      <Icon className="size-3" />
      {templateCopy.accessLabels[access]}
    </span>
  )
}

export function TemplateCard({
  template,
  tab,
  mark,
}: {
  readonly template: ListedTemplate
  readonly tab: CommunityTab
  readonly mark?: doom.Product | undefined
}) {
  const marked = useId()
  const preview = template.preview
  const person = authorName(template.author)
  return (
    <article
      data-template-card={template.id}
      className="group relative flex flex-col rounded-2xl border border-transparent bg-canvas p-1.5 transition-[background-color,box-shadow] duration-150 ease-out hover:bg-white hover:shadow-[0_0_0_1px_var(--black-8),0_4px_12px_-2px_var(--black-6),0_1px_2px_0_var(--black-4)]"
    >
      <a
        href={template.href}
        aria-label={template.name}
        aria-describedby={mark && marked}
        className="absolute inset-0 rounded-2xl"
      />
      <div className="px-2.5 pt-2 pb-2.5">
        <div className="flex items-center gap-1.5">
          {mark && <ProductMark id={marked} product={mark} />}
          <h2 className="h-5 min-w-0 truncate text-[length:var(--type-dense)] leading-5 font-medium text-foreground">
            {template.name}
          </h2>
        </div>
        {tab === "mine" ? (
          <div className="mt-1 flex items-center justify-between gap-2 text-[length:var(--type-caption)] leading-4.5 text-muted-foreground">
            <AccessBadge access={template.access} />
            <span className="shrink-0 tabular-nums">
              {templateFileCopy[template.product].unitsCount(template.slideCount)}
            </span>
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
                : templateFileCopy[template.product].unitsCount(template.slideCount)}
            </span>
          </div>
        )}
      </div>
      <div className="pointer-events-none flex h-37.5 items-center justify-center overflow-hidden rounded-[var(--shape-card)] bg-line/75 px-4 py-3 max-md:h-auto transition-colors duration-150 ease-out group-hover:bg-canvas">
        {preview === undefined ? null : (
          <TemplateSlideFrame
            view={preview.doom}
            slide={preview.slide}
            assetUrl={preview.assetUrl}
            className="w-[min(100%,calc(var(--spacing)*33.5*var(--page-ratio)))] max-md:w-[min(100%,calc(75%*var(--page-ratio)))]"
          />
        )}
      </div>
    </article>
  )
}

export const templateGrid = "grid grid-cols-4 gap-4 max-xl:grid-cols-3 max-md:grid-cols-1"

function TemplateGridSkeleton({ className }: { readonly className?: string }) {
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

export function CommunityView({
  tab,
  product,
  onTab,
  onProduct,
  pools,
  tabHref,
  shell,
  onRetry,
  onMore,
  growing = [],
}: {
  readonly tab: CommunityTab
  readonly product?: doom.Product | undefined
  readonly onTab: (tab: CommunityTab) => void
  readonly onProduct: (product: doom.Product | undefined) => void
  readonly pools: CommunityPools
  readonly tabHref: (tab: CommunityTab) => string
  readonly shell?: { readonly account: ShellAccount; readonly onNavigate: (path: string) => void }
  readonly onRetry?: () => void
  readonly onMore?: () => void
  readonly growing?: readonly PoolKey[]
}) {
  const [category, setCategory] = useState<string>(templateCopy.allCategories)
  const [query, setQuery] = useState("")

  const mobile = useScreenLayout() === "aira"
  const choices = productsToFilter(pools, tab)
  const chosen = productShown(pools, tab, product)
  const mark = templateMarker(productsOfTab(pools, tab))
  const key = poolKey(tab, chosen)
  const pool = pools[key]
  const held = loadedPool(pools, key)
  const templates = held?.templates ?? []
  const loadingMore = growing.includes(key)
  const categories = categoriesIn((held ?? loadedPool(pools, tab))?.templates ?? [], category)
  const visible = templatesMatching(templates, category, query)
  const filtered = query.trim() !== "" || category !== templateCopy.allCategories || chosen !== undefined

  const tabItems: readonly {
    readonly id: CommunityTab
    readonly label: string
    readonly href: string
    readonly count?: string | undefined
  }[] = [
    { id: "explore", label: templateCopy.explore, href: tabHref("explore") },
    {
      id: "shared",
      label: templateCopy.sharedWithYou,
      href: tabHref("shared"),
      count: countOf(loadedPool(pools, "shared")),
    },
    { id: "mine", label: templateCopy.yourTemplates, href: tabHref("mine"), count: countOf(loadedPool(pools, "mine")) },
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
            <div className="flex items-center gap-4 max-lg:gap-3">
              <h1 className="h-8 text-[length:var(--type-title)] leading-8 font-medium tracking-page-title text-foreground">
                {templateCopy.community}
              </h1>
              {choices.length > 1 ? (
                <ProductFilter products={choices} chosen={chosen} mobile={mobile} onChoose={onProduct} />
              ) : null}
            </div>
          </header>

          <div className="mt-5 flex items-end justify-between gap-4 border-b border-line">
            <nav
              aria-label={templateCopy.community}
              className="flex h-[var(--space-32)] min-w-0 items-start gap-7 overflow-x-auto overscroll-x-contain [scrollbar-width:none] max-md:gap-5"
            >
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
                      onTab(item.id)
                      setCategory(templateCopy.allCategories)
                    }}
                    className={cn(
                      "relative flex h-full shrink-0 items-start gap-1.5 whitespace-nowrap text-[length:var(--type-body)] leading-[1.43] transition-colors duration-150 ease-out",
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

          {pool === undefined ? (
            <TemplateGridSkeleton className="mt-6 pb-10" />
          ) : pool === "failed" ? (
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
                        onProduct(undefined)
                      }}
                    >
                      {templateCopy.clearFilters}
                    </Button>
                  ) : undefined
                }
              />
            </div>
          ) : (
            <div className="mt-6 pb-10">
              <div className={templateGrid}>
                {visible.map((template) => (
                  <TemplateCard key={template.id} template={template} tab={tab} mark={mark(template.product)} />
                ))}
              </div>
              {pool.next !== undefined && onMore !== undefined ? (
                <div className="mt-6 flex justify-center">
                  <Button
                    variant="outline-field"
                    size="sm"
                    disabled={loadingMore}
                    aria-busy={loadingMore}
                    onClick={onMore}
                  >
                    {loadingMore ? templateCopy.loadingMore : templateCopy.loadMore}
                  </Button>
                </div>
              ) : null}
            </div>
          )}
        </div>
      </DecksShell>
    </div>
  )
}

function countOf(page: TemplatePage | undefined): string | undefined {
  if (page === undefined) return undefined
  return page.next === undefined ? String(page.templates.length) : `${String(page.templates.length)}+`
}

const communityTabs: readonly CommunityTab[] = ["explore", "shared", "mine"]

type CommunityAddress = { readonly tab: CommunityTab; readonly product: doom.Product | undefined }

function communityAt(search: string): CommunityAddress {
  const params = new URLSearchParams(search)
  return {
    tab: communityTabs.find((tab) => tab === params.get("tab")) ?? "explore",
    product: doom.products.find((product) => product === params.get("product")),
  }
}

function communityPath({ tab, product }: CommunityAddress): string {
  const params = new URLSearchParams()
  if (tab !== "explore") params.set("tab", tab)
  if (product !== undefined) params.set("product", product)
  const text = params.toString()
  return text === "" ? templatePaths.community : `${templatePaths.community}?${text}`
}

export function CommunityPage({ navigate }: { readonly navigate: (path: string) => void }) {
  const account = useShellAccount()
  const [address, setAddress] = useState(() => communityAt(window.location.search))
  const [pools, setPools] = useState<CommunityPools>({})
  const [growing, setGrowing] = useState<readonly PoolKey[]>([])
  const asked = useRef(new Set<PoolKey>())
  const { tab } = address
  const product = productShown(pools, tab, address.product)
  const held = loadedPool(pools, poolKey(tab, product))

  const load = (tab: CommunityTab, product?: doom.Product) => {
    const key = poolKey(tab, product)
    if (asked.current.has(key)) return
    asked.current.add(key)
    setPools((was) => ({ ...was, [key]: undefined }))
    void listTemplates(tab, product).then((page) => {
      const failed = page === undefined || page === "restart"
      if (failed) asked.current.delete(key)
      setPools((was) => ({ ...was, [key]: failed ? "failed" : page }))
    })
  }
  useEffect(() => {
    for (const each of communityTabs) load(each)
  }, [])
  useEffect(() => {
    if (product !== undefined) load(tab, product)
  }, [tab, product])
  usePaintStart(held?.templates ?? noTemplates)

  const go = (next: CommunityAddress) => {
    setAddress(next)
    window.history.replaceState(window.history.state, "", communityPath(next))
  }
  const more = () => {
    if (held?.next === undefined) return
    const key = poolKey(tab, product)
    setGrowing((was) => [...was, key])
    void morePool(held, (after) => listTemplates(tab, product, after)).then((grown) => {
      setGrowing((was) => was.filter((each) => each !== key))
      if (grown !== undefined) setPools((was) => ({ ...was, [key]: grown }))
    })
  }
  return (
    <CommunityView
      tab={tab}
      product={address.product}
      onTab={(next) => go({ ...address, tab: next })}
      onProduct={(next) => go({ ...address, product: next })}
      tabHref={(next) => communityPath({ ...address, tab: next })}
      pools={pools}
      shell={{ account, onNavigate: navigate }}
      onRetry={() => {
        for (const each of communityTabs) if (pools[each] === "failed") load(each)
        if (product !== undefined) load(tab, product)
      }}
      growing={growing}
      onMore={more}
    />
  )
}

const noTemplates: readonly ListedTemplate[] = []
