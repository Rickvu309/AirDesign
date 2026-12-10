export const openIssuesPattern = /^gh api --paginate repos\/\S+\/issues\?state=open&/

export const isOpenIssuesRead = (args) => openIssuesPattern.test(`gh ${args.join(" ")}`)

export const openIssuesAnswer = (issues) =>
  issues
    .map((issue) => JSON.stringify({ author: "github-actions[bot]", association: "NONE", pull: false, ...issue }))
    .join("\n")
