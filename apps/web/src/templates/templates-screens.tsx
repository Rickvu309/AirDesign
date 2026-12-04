import { CommunityView } from "@/templates/community-page"
import type { CommunityTab } from "@/templates/listed-template"
import { CreatorProfile } from "@/templates/creator-profile-page"
import {
  sampleCreator,
  samplePools,
  samplePreviewed,
  samplePreviews,
  samplePublished,
} from "@/templates/template-sample"
import { TemplatePreview } from "@/templates/template-preview-page"
import { templateRoutes } from "@/templates/template-routes"

const tabScreens = {
  explore: templateRoutes.communityExplore,
  shared: templateRoutes.communityShared,
  mine: templateRoutes.communityMine,
} as const

const tabHref = (tab: CommunityTab) => tabScreens[tab]

const sampleLink = "https://studio.airdesign.app/t/strategy-growth"

export const screens = {
  [templateRoutes.communityExplore]: () => (
    <CommunityView initialTab="explore" pools={samplePools} previews={samplePreviews} tabHref={tabHref} />
  ),
  [templateRoutes.communityShared]: () => (
    <CommunityView initialTab="shared" pools={samplePools} previews={samplePreviews} tabHref={tabHref} />
  ),
  [templateRoutes.communityMine]: () => (
    <CommunityView initialTab="mine" pools={samplePools} previews={samplePreviews} tabHref={tabHref} />
  ),
  [templateRoutes.templatePreview]: () => (
    <TemplatePreview
      template={samplePreviewed}
      backHref={templateRoutes.communityExplore}
      creatorHref={templateRoutes.creatorProfile}
      link={sampleLink}
      using={false}
      onUse={() => undefined}
    />
  ),
  [templateRoutes.creatorProfile]: () => (
    <CreatorProfile
      creator={sampleCreator}
      published={samplePublished}
      previews={samplePreviews}
      backHref={templateRoutes.communityExplore}
      link="https://studio.airdesign.app/u/linh"
    />
  ),
}
