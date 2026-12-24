export const templateRoutes = {
  communityExplore: "/screens/s53-01-templates-community-explore",
  communityShared: "/screens/s53-02-templates-community-shared",
  communityMine: "/screens/s53-03-templates-community-mine",
  templatePreview: "/screens/s54-01-templates-preview",
  communityMixed: "/screens/s53-04-templates-community-mixed",
  pagePreview: "/screens/s54-03-templates-page-preview",
  creatorProfile: "/screens/s54-02-templates-creator-profile",
} as const

export const templatePaths = {
  community: "/community",
  template: (id: string) => `/t/${id}`,
  creator: (handle: string) => `/u/${handle}`,
  deck: (id: string) => `/s/${id}`,
} as const

const templatePath = /^\/t\/([A-Za-z0-9_-]{1,64})$/
const creatorPath = /^\/u\/([a-z0-9]+(?:-[a-z0-9]+)*)$/

export function templateAt(path: string): string | undefined {
  return templatePath.exec(path)?.[1]
}

export function creatorAt(path: string): string | undefined {
  const handle = creatorPath.exec(path)?.[1]
  return handle !== undefined && handle.length <= 40 ? handle : undefined
}
