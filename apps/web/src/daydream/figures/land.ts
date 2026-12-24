const bits = `
00c80vv000107g000 00vdo7u00049vv600 vvvvvvvvu3ug00006 fvvue71g7tvvvvvvo
fvvsc300evvvvvvj0 03vs70026vvvvvoc0 01vvfg057vvvvvo80 00vvu000vvvvvvo00
00fvvg01vtnvvvo00 00fvs0035hnvvv400 00fvo0073fnvvp400 00fvo003onvvvt800
007vg007tjvvvs000 001og007vrnvvs000 000o800fvtsvvo000 000o000fvts7e0000
0006000fvuo670000 0001000fvv0432000 00007007vvg200000 00007o07fvg020000
0000fs007v000p000 0000fu007u002sg00 0000fvg03u0000700 0000fvg03u0000000
00007vg03u0000g00 00003vg07ug001q00 00003v003sg007u00 00003u003sg00fv00
00003s003o000fv00 00003s001o0007v00 00003g00000000700 0000300000000000g
00003000000000010 00006000000000000 00006000000000000 00002000000000000
`

export const land: readonly (readonly [east: number, north: number])[] = bits
  .trim()
  .split(/\s+/)
  .flatMap((row, down) =>
    [...row].flatMap((digit, along) =>
      [0, 1, 2, 3, 4]
        .filter((bit) => Number.parseInt(digit, 32) & (16 >> bit))
        .map((bit) => [((along * 5 + bit + 0.5) * 360) / 84 - 170, 78 - ((down + 0.5) * 134) / 36] as const),
    ),
  )
