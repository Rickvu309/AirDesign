export const sampleHost = "images.verify.test"

export const samplePictures = {
  "rotterdam-ship-at-night.jpg": "8c70d2ffe20c8acb9f0b9ec5c89769e8b4218ad4daa7bf1958a753ca85d33abf",
  "hamburg-terminal-at-night.jpg": "60c3df6cab2a8821d3433c6e66945f3e8c207a373410a3ccba292826a4763119",
  "koper-container-ship.jpg": "320a548440c65ba05d229f4cfcf81e9a3c6ab0cbeba9365c620fd46bef003518",
  "ship-to-shore-crane.jpg": "70e86b98b4d4d349fe54d13279277ae8d5d9fdd866a4160bdb5571c27c2c4623",
  "straddle-carrier.jpg": "7da7d1396058eac27d7dcddb9b2bcd4a9226d954f929089c0f0f6db72af5a634",
  "reach-stacker.jpg": "7cd4bf196b207c00ab71d22f5861a658deba27c4466f6324f16480e101bcd93a",
  "yard-tractor.jpg": "c2f3695f7aa09d0cb7bbd1c91ef916857ac24008b9c6cd52fddd6c61b05911ba",
  "airdesign-agent-at-work.png": "fbb3f7dac98046b63836894c90ff223ec2945616ce01823f56e203e7851586cc",
  "artemis-ii-wiseman.jpg": "3b5601571237451d69e90283d8fe986629bc851a75dd7a6748426ee83f4d1321",
  "artemis-ii-glover.jpg": "8b273f9b3bbbea9b88316933a1db9a5f640522ca7bd8255e8a54eb86c9440ac5",
  "artemis-ii-koch.jpg": "d8cbc50cc5dd90df6db421fb16be0c95b621f82cda3b882805dd6b619416a529",
  "artemis-ii-hansen.jpg": "788d60aeb7998f14b05c7f6361aecae88a7533acac4902c7b8176f0eeb4d65db",
  "airdesign-home.png": "d838da3375738a7a4d25c0a75b68496766727c7447c79e903f520f4e779eb24b",
  "airdesign-editor.png": "87a47fa7e08bdc481401518b42a78e2da316035cc63b8ab7a3c6d8616a04c0aa",
  "airdesign-present.jpg": "9f749d5435c43789e8da7c48127f614ff3c32710258530a284a343c063177791",
  "artemis-ii-clip.jpg": "dc7cfd27aa1ee7fcd4ff6b84cafe646e1f276a31ac6e89d129b63693d826d1c4",
} as const

const files: ReadonlyMap<string, string> = new Map(Object.entries(samplePictures).map(([file, asset]) => [asset, file]))

export function addressed(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(addressed)
  if (typeof value === "object" && value !== null)
    return Object.fromEntries(Object.entries(value).map(([key, each]) => [key, addressed(each)]))
  const file = typeof value === "string" ? files.get(value) : undefined
  return file === undefined ? value : `https://${sampleHost}/${file}`
}
