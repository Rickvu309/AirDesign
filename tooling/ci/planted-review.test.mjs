if (process.env.GITHUB_ACTIONS === "true") {
  console.error("FAIL planted tooling failure for the PR 3189 review")
  process.exit(1)
}
console.log("planted-review: green here")
