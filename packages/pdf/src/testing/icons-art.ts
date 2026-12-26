import type { PdfIcon } from "../input.js"

export const lineIcon: PdfIcon = {
  kind: "line",
  viewBox: "0 0 24 24",
  nodes: [
    ["path", { d: "M2 2h20" }],
    ["circle", { cx: "12", cy: "16", r: "4", fill: "currentColor" }],
  ],
}

export const packIcon: PdfIcon = {
  kind: "pack",
  viewBox: "0 0 40 10",
  nodes: [
    [
      "defs",
      {},
      [
        [
          "linearGradient",
          { id: "fade", x1: "0", x2: "1", y1: "0", y2: "0" },
          [
            ["stop", { offset: "0", stopColor: "#ff0000" }],
            ["stop", { offset: "1", stopColor: "#0000ff" }],
          ],
        ],
        ["clipPath", { id: "left" }, [["rect", { x: "10", y: "0", width: "5", height: "10" }]]],
        [
          "mask",
          { id: "hole", maskUnits: "userSpaceOnUse", x: "20", y: "0", width: "10", height: "10" },
          [
            ["rect", { x: "20", y: "0", width: "10", height: "10", fill: "#fff" }],
            ["rect", { x: "24", y: "4", width: "2", height: "2", fill: "#000" }],
          ],
        ],
      ],
    ],
    ["rect", { x: "0", y: "0", width: "10", height: "10", fill: "url(#fade)" }],
    ["rect", { x: "10", y: "0", width: "10", height: "10", fill: "#00ff00", clipPath: "url(#left)" }],
    ["rect", { x: "20", y: "0", width: "10", height: "10", fill: "#0000ff", mask: "url(#hole)" }],
    ["path", { d: "M30 0h10v10H30zM33 3v4h4V3z", fillRule: "evenodd", transform: "translate(0 0)" }],
  ],
}

export const vectorLogo = `<?xml version="1.0"?>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="200" height="100" viewBox="0 0 20 10">
  <!-- a comment -->
  <defs><rect id="half" width="10" height="10"/></defs>
  <use xlink:href="#half" style="fill: #ff0000"/>
  <g transform="translate(10 0)"><rect width="10" height="10" fill="rgb(0, 0, 255)" opacity="0.5"/></g>
</svg>`

export const textLogo = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 10"><text x="0" y="8">Ab</text></svg>`

export const tintedIcon: PdfIcon = {
  kind: "pack",
  viewBox: "0 0 80 80",
  nodes: [
    [
      "linearGradient",
      { id: "clear", gradientUnits: "userSpaceOnUse", x2: "0", y2: "1", gradientTransform: "scale(20 80)" },
      [
        ["stop", { offset: "0", stopColor: "#fff" }],
        ["stop", { offset: "1", stopColor: "#fff", stopOpacity: "0" }],
      ],
    ],
    [
      "mask",
      { id: "symbol", fill: "#fff" },
      [
        ["path", { d: "M0 5h80", fill: "none", stroke: "#fff", strokeWidth: "10" }],
        ["g", { transform: "matrix(0 1 -1 0 80 0)" }, [["path", { d: "M70 0h10v80h-10z", fill: "url(#clear)" }]]],
        ["rect", { y: "10", width: "10", height: "60" }],
      ],
    ],
    ["rect", { width: "80", height: "80", fill: "#ff0000", mask: "url(#symbol)" }],
  ],
}
