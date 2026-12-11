export const sampleHost = "images.verify.test"

export const samplePictures = {
  "orbital-oblique.png": "f3750dcf19d5fa16ba5b1a902f4a064cddf2d45557a06683325c7759e2a637d8",
  "orbital-axial.png": "e696653937288d70883f3c8fea1e884e3113d3c2a5debbb4e780417f802eb108",
  "coastal-canopy.png": "4b4d9f35db2c3141e075041b460a7aa61c1fdf1d9c63684f0438f8a02042738e",
  "coastal-temperature.png": "bcd1ac5dda2e9db2f1d0f420df74379e978f247cf1b4ef8fdcc7a8059de0308b",
  "lighthouse-at-dusk.jpg": "8106a005be5ae3b12cb6384d65bb2c73a243b6d04eefc7144b9f5f87fd349064",
  "groynes-at-dusk.jpg": "bb3c478dd22e55ccf690adfe48ecadf92fa8a7591e371a3d4b0ab6d4aaeff5c5",
  "rock-breakwater.jpg": "47b3eeda0442574f83c69249f29bdfe5c4350785a4164ddc8c2d640c7a185180",
  "concrete-armour.jpg": "6134dfcda2fc3127a596e8b8714ca064202542a0b5818a0569ab18a14b2eb933",
  "salt-marsh.jpg": "91f355de9dea2e77e63786fb33d8034d079b9663680847c0571cac11914265fb",
  "grass-dunes.jpg": "2eb8628b756aef5de1416028cba8c544f702372438047f18f2e03ca0869cff61",
  "groynes-in-surf.jpg": "34a10c13f57d9bb2d9b2fa4d069a06d6a81cf8dfaee40645a659d415f362e766",
  "airdesign-agent-at-work.png": "fbb3f7dac98046b63836894c90ff223ec2945616ce01823f56e203e7851586cc",
  "artemis-ii-wiseman.jpg": "3b5601571237451d69e90283d8fe986629bc851a75dd7a6748426ee83f4d1321",
  "artemis-ii-glover.jpg": "8b273f9b3bbbea9b88316933a1db9a5f640522ca7bd8255e8a54eb86c9440ac5",
  "artemis-ii-koch.jpg": "d8cbc50cc5dd90df6db421fb16be0c95b621f82cda3b882805dd6b619416a529",
  "artemis-ii-hansen.jpg": "788d60aeb7998f14b05c7f6361aecae88a7533acac4902c7b8176f0eeb4d65db",
  "airdesign-home.png": "d838da3375738a7a4d25c0a75b68496766727c7447c79e903f520f4e779eb24b",
  "airdesign-editor.png": "87a47fa7e08bdc481401518b42a78e2da316035cc63b8ab7a3c6d8616a04c0aa",
  "airdesign-present.jpg": "9f749d5435c43789e8da7c48127f614ff3c32710258530a284a343c063177791",
  "artemis-ii-clip.jpg": "dc7cfd27aa1ee7fcd4ff6b84cafe646e1f276a31ac6e89d129b63693d826d1c4",
  "warehouse-dispatcher.jpg": "df6bfe74bedef6c756bb64c069eef1de4a6567249bca77a8884b062291afb870",
  "constitution-senate-manual-p569.png": "1abc94d440f7d5fc6ce764e753af437c7f69dcdffa6001f9749dfa245d544af5",
  "perseverance-three-forks.jpg": "8a2edd50ad4c0e777d9d41929c979d859cac88249f93f46848dd217437942c00",
  "cliff-beach.jpg": "ca7d35df4d3d8330ef546966de08079a2ae246a15b8d2e76f048eba2dc6e099d",
  "logo-react.png": "6569153d639828fbda81b2dc9b3635b08dcf99bd8b87e42c94b516668e646c5d",
  "logo-node-js.png": "3b4f27b93cbb4cb09a87459221940b9130f16677bad157d2d432b576466d955a",
  "logo-astro.png": "69b4d8e5001c4790d028e8a0afc2f5f7a3f0294d77069c969392e56362215121",
  "logo-lucide.png": "e8c9ab7206d0845ac02d30a192a587257e822b23937135187d27a837280f37f4",
  "logo-typescript.png": "bfc345e6fbc8b00fcb49d7291f85e63925a16e59c26436415550561681f569b0",
  "logo-fast-check.png": "b7dafbb6a94b598efc33c845349813235985ee54e65032c07908872a87693ae3",
  "logo-pnpm.png": "ff7119c65b3788f87a401674a236e3543819f8d1238ea620a9271dbc5737c323",
  "logo-github.png": "79e158098ab0642290a89f772a9411ea8f4bbd2b1d7a4dcb5480b9f44bf85156",
  "logo-vite.png": "0a94f28f89e395db53f7b812c16c45c29f90aba0b131f1f2c42c1a064ab4fc0b",
  "logo-vitest.png": "886c0300e0fa6b6ee04eff5fc0617ee1cd80ef100e1c66669bc6ad963dd16996",
  "logo-fontsource.png": "32382d536873f2574eabcdaee990697606918e3485f3348aae6f3ab37953e157",
  "logo-terrazzo.png": "bfdb5e33a1cdd4d8dc408e986448ca427acb718844c881e16dd24cc66fd6da97",
  "logo-json-schema.png": "c13dba5403bb322cab56917caff9e699882315f80b39256fa32d022d00005f5c",
} as const

const files: ReadonlyMap<string, string> = new Map(Object.entries(samplePictures).map(([file, asset]) => [asset, file]))

export function addressed(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(addressed)
  if (typeof value === "object" && value !== null)
    return Object.fromEntries(Object.entries(value).map(([key, each]) => [key, addressed(each)]))
  const file = typeof value === "string" ? files.get(value) : undefined
  return file === undefined ? value : `https://${sampleHost}/${file}`
}
