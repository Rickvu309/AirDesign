---
name: studio-forms
description: "Run this to make soft shells, organic studio forms and landforms from subdivided meshes, sculpted solids and terrain."
---

# Studio forms

These notes extend `studio`. Read that first.

## Subdivide a mesh

- For `{kind:"mesh",vertices:[[x,y,z],...],faces:[[0,1,2],...]}` share seam vertices. List 3 or 4 indices per face counterclockwise from outside. `subdivide` 1 to 4 rounds the cage (Loop for triangles alone, Catmull-Clark otherwise). Try 2 (32 triangles per quad). Sharpen with `creases:[[0,1],...]`. `smooth` sets the shading angle (0 to 180°, default 40). Unit `normals` per vertex require triangles without `subdivide`, `creases` or `smooth`.

Subdivide a quad cage for a soft shell. Creases keep the base flat.

```
const slide = insert({kind:"slide"});
const vertices = [[-30,-18,0],[30,-14,0],[30,14,0],[-30,18,0],[-30,-18,30],[30,-14,16],[30,14,16],[-30,18,30]];
const faces = [[0,3,2,1],[4,5,6,7],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]];
insert({kind:"block",block:"figure",parent:slide,studio:{materials:[{name:"Shell",color:"#e9e7e2",coat:0.5}],ground:0.5},
  parts:[{name:"Shell",material:"Shell",shape:{kind:"mesh",vertices,faces,subdivide:3,creases:[[0,1],[1,2],[2,3],[3,0]]}}]});
```

## Sculpt an organic form

Keep `blend` below finger gaps. Use one part per colour.

```
const slide = insert({kind:"slide"});
const pear = {kind:"sculpt",blend:8,resolution:64,primitives:[
  {kind:"sphere",at:[0,0,14],radius:14},
  {kind:"capsule",points:[[0,0,14],[2,0,36]],radius:[11,6]},
  {kind:"sphere",at:[0,0,-1],radius:3,subtract:true}]};
const stem = {kind:"sculpt",primitives:[{kind:"capsule",points:[[2,0,38],[4,0,46]],radius:1}]};
insert({kind:"block",block:"figure",parent:slide,studio:{materials:[{name:"Skin",color:"#a8b832"},{name:"Wood",color:"#5a3d22"}],ground:0.5},
  parts:[{name:"Pear",material:"Skin",shape:pear},{name:"Stem",material:"Wood",shape:stem}]});
```

- Join up to 64 `primitives` in order. Use `at` for `sphere` (`radius`), `ellipsoid` (`radii`), `box` (`size`, `round`) and `torus` (`radius`, `tube`). The last three accept `rotate`. Give a `capsule` 2 to 32 `points` and one `radius` or one per point.
- `blend` softens joints over a distance (default 0). Override it per primitive. `subtract:true` carves prior solids.
- `resolution` sets 16 to 96 cells along the longest side (default 48). Keep details at least two cells wide.

## Model a landform

A `terrain` draws a block of land from a grid of heights, smooth between them, with cut sides down to its `base`. This dune has a gentle windward slope and a steep slip face.

```
const slide = insert({kind:"slide"});
const heights = [];
for (let j=0;j<=24;j++) { const row = []; for (let i=0;i<=32;i++) { const d = i-16-3*Math.sin(j/4); row.push(Math.round(140*Math.exp(-((d/(d<0?8:2.5))**2)))/10); }; heights.push(row); };
insert({kind:"block",block:"figure",parent:slide,studio:{materials:[{name:"Sand",color:"#e2c48e",roughness:0.9}],ground:0.5},
  parts:[{name:"Dune",material:"Sand",shape:{kind:"terrain",size:[64,48],heights,base:-4}}]});
```

- `heights` holds 2 to 65 rows from front (-y) to back, each with 2 to 65 heights from left (-x) to right, all rows the same length. `size:[width, depth]` spans the grid, centred on `at`.
- `base` is the flat bottom, below the lowest height (default: a tenth of the shorter side below it).
- Compute heights in the script from a function of x and y. Put rivers, ice and lakes on top as their own parts.
- For a whole landform with rock beds on its cut sides, water and process arrows, run `archetype-landform`.

A living thing with no recipe starts from `archetype-layers` (concentric or stacked layers), `archetype-branching` (tapering tubes) or `archetype-organelle` (one membrane compartment).
