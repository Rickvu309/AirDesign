export type Place = readonly [east: number, north: number]

const table = `
usa -98 39,america -98 39,us -98 39,canada -106 56,mexico -102 23,brazil -52 -10,argentina -64 -34,chile -71 -30
colombia -74 4,peru -75 -9,uk -1 52,britain -1 52,england -1 52,london 0 51.5,ireland -8 53,france 2 47,paris 2 48.8
spain -4 40,madrid -4 40,portugal -8 39,lisbon -9 38.7,germany 10 51,berlin 13 52.5,italy 12 42,rome 12 42
netherlands 5 52,amsterdam 5 52,belgium 4 50,switzerland 8 47,austria 14 47,poland 19 52,sweden 16 62,stockholm 18 59
norway 10 62,denmark 10 56,finland 26 63,greece 22 39,turkey 35 39,istanbul 29 41,ukraine 31 49,russia 60 60
egypt 30 27,morocco -6 32,nigeria 8 9,lagos 3 6.5,ghana -1 8,kenya 38 1,nairobi 37 -1,ethiopia 39 9,africa 20 4
israel 35 31,uae 54 24,dubai 55 25,saudi 45 24,qatar 51 25,pakistan 70 30,india 79 22,mumbai 73 19,bangalore 77.6 13
bangladesh 90 24,thailand 101 15,bangkok 100.5 14,vietnam 107 16,hanoi 106 21,saigon 106.7 11,cambodia 105 12
laos 103 18,myanmar 96 21,malaysia 102 4,singapore 104 1.3,indonesia 114 -2,jakarta 107 -6,philippines 122 13
manila 121 14.6,china 104 35,beijing 116 40,shanghai 121 31,shenzhen 114 22.5,hong-kong 114 22.3,taiwan 121 24
korea 128 36,seoul 127 37.5,japan 138 37,tokyo 139.7 35.7,australia 134 -25,sydney 151 -34,melbourne 145 -38
zealand 174 -41,europe 14 50,asia 95 34,california -120 37,texas -99 31,nyc -74 40.7,york -74 40.7,chicago -87.6 41.9
boston -71 42,toronto -79 43.6`

export const places: ReadonlyMap<string, Place> = new Map(
  table
    .trim()
    .split(/[\n,]/)
    .map((entry) => {
      const [name = "", east, north] = entry.split(" ")
      return [name, [Number(east), Number(north)]]
    }),
)
