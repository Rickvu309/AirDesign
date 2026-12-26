import { expect, it } from "vitest"
import { plainSvg } from "./svg-plain.js"
import { blueHex } from "./testing/colors-art.js"

const room = { width: 400, height: 400 }
const drawn = (inside: string, root = `viewBox="0 0 100 100"`, asked = room) =>
  plainSvg(new TextEncoder().encode(`<svg xmlns="http://www.w3.org/2000/svg" ${root}>${inside}</svg>`), asked)

const box = `<rect width="50" height="50" fill="${blueHex}"/>`
const ramp = (stops: string, more = "") =>
  `<linearGradient id="a" ${more}>${stops}</linearGradient><rect width="90" height="90" fill="url(#a)"/>`
const twoStops = `<stop offset="0" stop-color="red"/><stop offset="1" stop-color="blue"/>`

const line = `<path d="M5 50H95" stroke="black" stroke-width="6"`

const plain: Readonly<Record<string, string>> = {
  "shapes and paths": `${box}<path d="M0 0L9 9a4 4 0 01 5 5z"/><circle cx="20" cy="20" r="9"/><polygon points="0,0 9,9 0,9"/>`,
  "a thick stroke": `<path d="M0 0H90" stroke="black" stroke-width="2" stroke-dasharray="4 3"/>`,
  "a broad stroke round a true corner": `<path d="M10 50V30A20 20 0 0 1 30 10H50" stroke="black" stroke-width="12"/>`,
  "a round dot": `<path d="M20 20h.01" stroke="black" stroke-width="4" stroke-linecap="round"/>`,
  "a gradient": ramp(twoStops, `gradientTransform="rotate(45)"`),
  "groups that move and fade": `<g transform="translate(5 5) rotate(30)" opacity=".5">${box}</g>`,
  "see-through art in units far larger than a slide": `<g transform="scale(.001)" opacity=".5"><path d="M0 0H90000V90000z"/></g>`,
  "a clip of one shape": `<clipPath id="c"><circle cx="50" cy="50" r="40"/></clipPath><g clip-path="url(#c)">${box}</g>`,
  "even-odd shapes after plain ones": `<path d="M0 0H9V9z"/><path d="M0 0H9V9z" fill-rule="evenodd"/>${box}`,
  "moves with one comma or none between them": `<g transform=" translate( 5 , 5 )rotate(30), scale(.5 .5)">${box}</g>`,
  "inline styles": `<rect width="50" height="50" style="fill:rgb(1,2,3);fill-opacity:.5"/>`,
}

const other: Readonly<Record<string, string>> = {
  text: `<text x="1" y="20">Hi</text>`,
  "a picture inside": `<image href="data:image/png;base64,AAAA" width="5" height="5"/>`,
  "a style sheet": `<style>rect{fill:red}</style>${box}`,
  "a copied shape": `<g id="g">${box}</g><use href="#g"/>`,
  "a mask": `<mask id="m">${box}</mask><rect width="9" height="9" mask="url(#m)"/>`,
  "a filter": `<rect width="50" height="50" filter="url(#f)"/>`,
  "a pattern": `<pattern id="p">${box}</pattern><rect width="50" height="50" fill="url(#p)"/>`,
  "HTML inside": `<foreignObject width="9" height="9"/>`,
  "a drawing in a drawing": `<svg width="9" height="9">${box}</svg>`,
  "an attribute it does not know": `<rect width="50" height="50" pathLength="9"/>`,
  "a unit it does not know": `<rect width="5mm" height="50"/>`,
  "a colour it does not know": `<rect width="50" height="50" fill="navy"/>`,
  "a move written as a style": `<rect width="50" height="50" style="transform:translate(5px,5px)"/>`,
  "a move it does not know": `<rect width="50" height="50" transform="skewX(10)"/>`,
  "an override": `<rect width="50" height="50" style="fill:red !important"/>`,
  "a blend": `<rect width="50" height="50" style="mix-blend-mode:multiply"/>`,
  "a broken path": `<path d="M0 0L9 9 L nine"/>`,
  "a paint that is not there": `<rect width="50" height="50" fill="url(#gone)"/>`,
  "one name used twice": `<g id="a"/><g id="a"/>`,
  "a stroke with a gradient": `${ramp(twoStops)}<path d="M0 0H90" stroke="url(#a)" stroke-width="3"/>`,
  "a gradient that repeats": ramp(twoStops, `spreadMethod="repeat"`),
  "a gradient that fades out": ramp(`<stop offset="0" stop-color="red"/><stop offset="1" stop-opacity="0"/>`),
  "a hard edge in a gradient": ramp(
    `<stop offset=".5" stop-color="red"/><stop offset=".5" stop-color="blue"/><stop offset="1"/>`,
  ),
  "a clip of two shapes": `<clipPath id="c">${box}${box}</clipPath><g clip-path="url(#c)">${box}</g>`,
  "a hairline": `<path d="M0 0H90" stroke="black" stroke-width=".2"/>`,
  "square dots": `<path d="M0 0H90" stroke="black" stroke-width="4" stroke-linecap="square" stroke-dasharray="0 9"/>`,
  "a dot smaller than its stroke": `<circle cx="9" cy="9" r=".01" stroke="black" stroke-width="4"/>`,
  "dashes without end": `<path d="M0 0H90" stroke="black" stroke-width="1" stroke-dasharray=".00001"/>`,
  "a stroke pulled wider than tall": `<path d="M0 0H9" stroke="black" stroke-width="4" transform="scale(3 1)"/>`,
  "dashes round a bend": `<path d="M0 0Q50 90 90 0" stroke="black" stroke-width="2" stroke-dasharray="4 3"/>`,
  "a dashed box": `<rect width="50" height="50" stroke="black" stroke-width="2" stroke-dasharray="4 3"/>`,
  "a broad stroke round a tight bend": `<path d="M10 90C40 10 50 10 60 90" fill="none" stroke="black" stroke-width="12"/>`,
  "an arc that swings far outside": `<path d="M10 10A2 166 87 1 1 58 90"/>`,
  "flat dots": `<path d="M0 0H90" stroke="black" stroke-width="4" stroke-dasharray="0 9"/>`,
  "a stroke round a sliver": `<ellipse cx="50" cy="50" rx="1" ry="40" stroke="black" stroke-width="2"/>`,
  "a square dot left by a path that starts over": `<path d="M20 20ZL90 90" stroke="black" stroke-width="4" stroke-linecap="square"/>`,
  "a gradient that turns within a hair": ramp(
    `<stop offset=".5" stop-color="red"/><stop offset=".55" stop-color="blue"/>`,
  ),
  "a stroke thicker than its round bar": `<rect y="9" width="40" height="1" rx="9" stroke="black" stroke-width="4"/>`,
  "a gradient on a path that also moves for nothing": `${ramp(twoStops)}<path d="M0 0H9V9zM90 90" fill="url(#a)"/>`,
  "an even-odd shape and then a path": `<path d="M0 0H9V9z" fill-rule="evenodd"/><path d="M0 0H9V9z"/>`,
  "too many shapes": box.repeat(1_501),
  "too many see-through groups": `<g opacity=".5">${box}</g>`.repeat(61),
  "a move the PDF would round": `<g transform="scale(.0004)"><rect width="90000" height="90000"/></g>`,
  "an ellipse with one radius": `<ellipse cx="50" cy="50" rx="40"/>`,
  "a number that ends in a dot": `<rect width="50." height="50"/>`,
  "a path with a number that ends in a dot": `<path d="M10. 10H90V90Z"/>`,
  "a point that ends in a dot": `<polygon points="0,0 90.,0 90,90"/>`,
  "a dash that ends in a dot": `${line} stroke-dasharray="10. 10"/>`,
  "a move that ends in a dot": `<rect width="40" height="40" transform="translate(50.,50)"/>`,
  "a stop that ends in a dot": ramp(`<stop offset="0." stop-color="red"/><stop offset="1" stop-color="blue"/>`),
  "two commas in points": `<polygon points="0,0,,90,0 90,90"/>`,
  "two commas in dashes": `${line} stroke-dasharray="10,,10"/>`,
  "two commas in a move": `<rect width="40" height="40" transform="translate(50,,50)"/>`,
  "two commas between moves": `<rect width="40" height="40" transform="translate(9),,scale(.5)"/>`,
  "a comma after a move": `<rect width="40" height="40" transform="translate(9),"/>`,
  "a comma where a move should be": `<rect width="40" height="40" transform=","/>`,
  "a no-break space in points": `<polygon points="0,0\u00a090,0 90,90"/>`,
  "a no-break space in dashes": `${line} stroke-dasharray="10\u00a010"/>`,
  "a no-break space in a path": `<path d="M0 0\u00a0H90V90z"/>`,
  "a no-break space in a move": `<rect width="40" height="40" transform="translate(9\u00a09)"/>`,
  "a form feed": `<rect id="a\f" width="40" height="40"/>`,
  "dashes that start before the line": `${line} stroke-dasharray="9 9" stroke-dashoffset="-4"/>`,
  "a style name with a capital letter": `<rect width="50" height="50" style="fillOpacity:.1"/>`,
  "a rule inside a comment": `<rect width="50" height="50" style="font-family:/*;fill:red;font-size:*/a"/>`,
  "a rule inside a bracket": `<rect width="50" height="50" style="font-family:rgb(;fill:red;font-size:)"/>`,
  "a rule inside a brace": `<rect width="50" height="50" style="font-family:{;fill:red;font-size:}"/>`,
  "a rule inside quotes": `<rect width="50" height="50" style="font-family:'a;fill:red;font-size:b'"/>`,
  "a rule with an escape": `<rect width="50" height="50" style="font-family:a\\;fill:red"/>`,
  "a style in single quotes": `<rect width="50" height="50" style='fillOpacity:.1'/>`,
  "a clip the PDF would round": `<clipPath id="c"><circle cx=".05" cy=".05" r=".0444"/></clipPath><g transform="scale(1000)" clip-path="url(#c)"><g transform="scale(.001)">${box}</g></g>`,
  "a stroke the PDF would round": `<g transform="scale(1000)"><path d="M0 .05H.09" stroke="black" stroke-width=".0104"/></g>`,
  "a corner the PDF would round off": `${line} stroke-miterlimit="1.41422"/>`,
  "a corner the PDF would turn": `<polygon points="10,10.0007 90,10 50,90 10.0002,10" stroke="black" stroke-width="9"/>`,
  "dashes whose rounding adds up": `<g transform="scale(100)"><path d="M0 .5H1" stroke="black" stroke-width=".02" stroke-dasharray=".0205"/></g>`,
  "a gradient the PDF would round": `<linearGradient id="a" gradientUnits="userSpaceOnUse" x2=".0504" gradientTransform="scale(1500)">${twoStops}</linearGradient><rect width="90" height="90" fill="url(#a)"/>`,
  "a clip of nothing it knows": `<clipPath id="c"><defs/></clipPath><g clip-path="url(#c)">${box}</g>`,
}

it.each(Object.entries(plain))("takes %s as vectors", (_, inside) => {
  expect(drawn(inside)).toBe(true)
})

it.each(Object.entries(other))("leaves %s to the picture", (_, inside) => {
  expect(drawn(inside)).toBe(false)
})

it("leaves a drawing to the picture when its root fades, or it or its strokes would be too thin on the slide", () => {
  expect(drawn(box, `viewBox="0 0 100 100" opacity=".5"`)).toBe(false)
  const line = `<path d="M0 0H90" stroke="black" stroke-width="2"/>`
  expect(drawn(line, undefined, { width: 60, height: 400 })).toBe(true)
  expect(drawn(line, undefined, { width: 40, height: 400 })).toBe(false)
  expect(drawn(box, undefined, { width: 8, height: 400 })).toBe(true)
  expect(drawn(box, undefined, { width: 7, height: 400 })).toBe(false)
  expect(drawn(box, `viewBox="0 0 1000 3"`)).toBe(false)
  expect(drawn(box, `viewBox="0,0,,100,100"`)).toBe(false)
})

it("reads no file that is not an SVG", () => {
  expect(plainSvg(new TextEncoder().encode("hello"), room)).toBe(false)
  expect(plainSvg(new Uint8Array(300_000), room)).toBe(false)
})
