import { CommunitySample } from "@/templates/community-sample"
import { CreatorProfile } from "@/templates/creator-profile-page"
import {
  sampleCreator,
  sampleMixedPools,
  samplePagePreviewed,
  samplePools,
  samplePreviewed,
  samplePublished,
} from "@/templates/template-sample"
import { TemplatePreview } from "@/templates/template-preview-page"
import { templateRoutes } from "@/templates/template-routes"

const sampleLink = "https://studio.airdesign.app/t/strategy-growth"

export const screens = {
  [templateRoutes.communityExplore]: () => <CommunitySample start="explore" pools={samplePools} />,
  [templateRoutes.communityShared]: () => <CommunitySample start="shared" pools={samplePools} />,
  [templateRoutes.communityMine]: () => <CommunitySample start="mine" pools={samplePools} />,
  [templateRoutes.communityMixed]: () => <CommunitySample start="explore" pools={sampleMixedPools} />,
  [templateRoutes.pagePreview]: () => (
    <TemplatePreview
      template={samplePagePreviewed}
      backHref={templateRoutes.communityMixed}
      creatorHref={templateRoutes.creatorProfile}
      link="https://studio.airdesign.app/t/launch-poster"
      using={false}
      onUse={() => undefined}
    />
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

      backHref={templateRoutes.communityExplore}
      link="https://studio.airdesign.app/u/linh"
    />
  ),
}
