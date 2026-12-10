import tailwindcss from "@tailwindcss/vite"
import { defineConfig } from "astro/config"

export default defineConfig({
  site: "https://airdesign.app",
  markdown: { syntaxHighlight: false },
  vite: {
    plugins: [tailwindcss()],
  },
})
