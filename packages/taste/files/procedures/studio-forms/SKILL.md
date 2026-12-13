---
name: studio-forms
description: "Run this to make soft shells and organic studio forms from subdivided meshes and sculpted solids."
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
