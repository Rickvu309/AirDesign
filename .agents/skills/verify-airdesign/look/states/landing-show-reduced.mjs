async function drive({ page, siteOrigin }) {
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.goto(`${siteOrigin}/`)
}

export default { name: "landing-show-reduced", design: null, drive }
