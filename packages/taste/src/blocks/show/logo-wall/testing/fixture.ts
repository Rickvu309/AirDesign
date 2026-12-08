import type { Fixture } from "../../../../testing/fixture.js"
import { samplePictures } from "../../../../testing/sample-pictures.js"

export const logoWall = {
  sample: {
    logos: [
      { company: "React", picture: samplePictures["logo-react.png"], ratio: "3.333" },
      { company: "Node.js", picture: samplePictures["logo-node-js.png"], ratio: "3.38" },
      { company: "Astro", picture: samplePictures["logo-astro.png"], ratio: "3.81" },
      { company: "Lucide", picture: samplePictures["logo-lucide.png"], ratio: "3.84" },
      { company: "TypeScript", picture: samplePictures["logo-typescript.png"], ratio: "1" },
      { company: "fast-check", picture: samplePictures["logo-fast-check.png"], ratio: "4.79" },
      { company: "pnpm", picture: samplePictures["logo-pnpm.png"], ratio: "1.397" },
      { company: "GitHub", picture: samplePictures["logo-github.png"], ratio: "4.364" },
      { company: "Vite", picture: samplePictures["logo-vite.png"], ratio: "5.783" },
      { company: "Vitest", picture: samplePictures["logo-vitest.png"], ratio: "8.136" },
      { company: "Fontsource", picture: samplePictures["logo-fontsource.png"], ratio: "5.275" },
      { company: "Terrazzo", picture: samplePictures["logo-terrazzo.png"], ratio: "5.217" },
      { company: "JSON Schema", picture: samplePictures["logo-json-schema.png"], ratio: "3.529" },
    ],
  },
  parts: ["logo"],
} satisfies Fixture
