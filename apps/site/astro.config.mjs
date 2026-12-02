import tailwindcss from "@tailwindcss/vite"
import { defineConfig } from "astro/config"

const siteFontDisplay = {
  postcssPlugin: "site-font-display",
  AtRule: {
    "font-face": (face) => {
      face.walkDecls("font-display", (display) => {
        display.value = "optional"
      })
    },
  },
}

export default defineConfig({
  site: "https://airdesign.app",
  vite: {
    plugins: [tailwindcss()],
    css: { postcss: { plugins: [siteFontDisplay] } },
  },
})
