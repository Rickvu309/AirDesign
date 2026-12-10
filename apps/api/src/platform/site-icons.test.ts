import { expect, it } from "vitest"

import { iconOrder, manifestIcons, pageIcons } from "./site-icons.js"

const base = new URL("https://brand.example.com/home")

it("reads icon links, touch icons and the manifest from a home page", () => {
  const found = pageIcons(
    `<link rel="icon" type="image/png" sizes="16x16 32x32" href="/f.png">
     <LINK REL='apple-touch-icon' HREF='https://cdn.example.com/t.png'>
     <link rel="icon" href="/mark.svg?v=2">
     <link rel="manifest" href="/site.webmanifest">
     <link rel="icon" href="javascript:alert(1)">
     <link rel="stylesheet" href="/s.css">`,
    base,
  )
  expect(found.manifest).toBe("https://brand.example.com/site.webmanifest")
  expect(found.icons).toEqual([
    { href: "https://brand.example.com/f.png", vector: false, touch: false, size: 32 },
    { href: "https://cdn.example.com/t.png", vector: false, touch: true, size: 180 },
    { href: "https://brand.example.com/mark.svg?v=2", vector: true, touch: false, size: 0 },
  ])
})

it("skips a link tag longer than a few kilobytes and reads the icons after it", () => {
  const found = pageIcons(
    `<link rel="icon" href="/big.png" title="${"x".repeat(5_000)}"><link rel="icon" href="/f.png">`,
    base,
  )
  expect(found.icons).toEqual([{ href: "https://brand.example.com/f.png", vector: false, touch: false, size: 0 }])
})

it("reads manifest icons and skips ones that are not https", () => {
  const icons = manifestIcons(
    JSON.stringify({ icons: [{ src: "/i512.png", sizes: "512x512" }, { src: "http://x.example/i.png" }, { src: 3 }] }),
    base,
  )
  expect(icons).toEqual([{ href: "https://brand.example.com/i512.png", vector: false, touch: false, size: 512 }])
  expect(manifestIcons("not json", base)).toEqual([])
})

it("tries vectors first, then the largest, and never a declared size under 64 px", () => {
  const ordered = iconOrder([
    { href: "https://a.example/16.png", vector: false, touch: false, size: 16 },
    { href: "https://a.example/192.png", vector: false, touch: false, size: 192 },
    { href: "https://a.example/180.png", vector: false, touch: true, size: 180 },
    { href: "https://a.example/m.svg", vector: true, touch: false, size: 0 },
    { href: "https://a.example/192.png", vector: false, touch: false, size: 192 },
  ])
  expect(ordered.map((icon) => icon.href)).toEqual([
    "https://a.example/m.svg",
    "https://a.example/192.png",
    "https://a.example/180.png",
  ])
})
