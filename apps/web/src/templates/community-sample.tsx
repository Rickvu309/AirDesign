import type { Product } from "@airdesign/doom"
import { useState } from "react"
import { CommunityView } from "@/templates/community-page"
import type { CommunityTab } from "@/templates/listed-template"
import type { CommunityPools } from "@/templates/template-pages"
import { templateRoutes } from "@/templates/template-routes"

const tabScreens = {
  explore: templateRoutes.communityExplore,
  shared: templateRoutes.communityShared,
  mine: templateRoutes.communityMine,
} as const

export function CommunitySample({ start, pools }: { readonly start: CommunityTab; readonly pools: CommunityPools }) {
  const [tab, setTab] = useState(start)
  const [product, setProduct] = useState<Product>()
  return (
    <CommunityView
      tab={tab}
      product={product}
      onTab={setTab}
      onProduct={setProduct}
      pools={pools}
      tabHref={(next) => tabScreens[next]}
    />
  )
}
