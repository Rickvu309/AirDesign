import type { Fixture } from "../../../../testing/fixture.js"

export const terminalOutput = {
  sample: {
    command: "df --output=source,pcent,target --exclude-type=FILESYSTEM_TYPE",
    placeholder: "FILESYSTEM_TYPE",
    placeholderMeaning: "the filesystem type to hide, such as squashfs",
  },
  parts: ["panel", "code-snippet", "code-mark"],
} satisfies Fixture
