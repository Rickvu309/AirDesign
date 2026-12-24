---
name: studio-furniture
description: "Run this to furnish a studio room with seating, tables, a bed, textiles, plants and lamps."
---

# Studio furniture

## Put the chaise by the window

{{deck}}
Run this on a wide slide. The window is on the left. Keep the room size and change the furniture, finishes or view. Check the nearest edge of the table and the clearance beside the chaise in a screenshot.
{{page}}
On a page, draw on the page you have, leave out any cover, title or new slide, and scale the drawing: its coordinates are for a slide 1920 wide. The window is on the left. Keep the room size and change the furniture, finishes or view. Check the nearest edge of the table and the clearance beside the chaise in a screenshot.
{{end}}

```
const s=insert({kind:"slide"}),parts=[],materials=[];
for(const [name,color,extra] of [
 ["Plaster","f4ecdd"],["Oak","b99473",{pattern:{kind:"wood",pitch:3,strength:.45,bump:.18}}],
 ["Walnut","71442f"],["Dark","42281f"],["Flax","d6c5ad"],["Clay","b75531"],["Wool","e2d3ba"],
 ["Leaf","46512b"],["Olive","7b834c"],["Glass","f7f8f6",{finish:"glass",roughness:.08,emission:.72}],
 ["Paper","fff2db",{emission:.38}]
])materials.push({name,color:"#"+color,roughness:.86,...extra});
const put=(name,material,at,shape,more={})=>parts.push({name,material,at,shape,...more});
const box=(name,material,at,size,more={})=>put(name,material,at,{kind:"box",size,bevel:0},more);
const row=(count,x,y=0)=>({repeat:{count,step:[x,y,0]}});
box("Floor","Oak",[0,-190,-1],[500,19.9,2],row(20,0,20));
box("Back","Plaster",[0,206,63],[524,12,126]);
box("Upper","Plaster",[0,206,198],[524,12,144]);
box("Right","Plaster",[256,50,135],[12,300,270]);
box("Ceiling","Plaster",[0,0,276],[524,400,12]);
box("Sill","Plaster",[-256,0,10],[12,400,20]);
box("Head","Plaster",[-256,0,260],[12,400,20]);
box("Pier","Plaster",[-256,-155,135],[12,90,230]);
box("Return","Plaster",[-256,175,135],[12,50,230]);
box("Window","Glass",[-256,20,135],[1,260,230]);
box("Frame","Dark",[-254,-109,135],[9,3,230],row(4,0,86));
box("Print","Dark",[-42,197,158],[145,6,99]);
box("Mount","Wool",[-42,193,158],[141,2,95]);
put("Sun","Clay",[-68,191,165],{kind:"cylinder",radius:21,height:2},{rotate:[90,0,0]});
put("Hill","Walnut",[0,190,0],{kind:"extrude",height:1,outline:[[-108,120],[-108,144],[-32,131],[23,165],[23,120]]},{rotate:[90,0,0]});
box("Walnut panel","Walnut",[176,199,135],[148,2,270]);
box("Battens","Dark",[110,196,135],[2,4,270],row(18,8));
box("Plinth","Dark",[184,164,5],[104,32,10]);
box("Credenza","Walnut",[184,164,40],[120,45,60]);
box("Doors","Oak",[155,140,40],[54,3,54],row(2,58));
box("Pulls","Dark",[179,137,40],[1.6,3,16],row(2,10));
put("Drapes","Plaster",[-236,151,0],{kind:"curtain",width:76,height:270},{rotate:[0,0,90]});
put("Rug","Wool",[-18,4,0],{kind:"rug",finishes:{binding:"Walnut"}});
put("Sofa","Flax",[-20,138,0],{kind:"sofa",chaise:"left",finishes:{base:"Dark",cushions:"Clay"}});
put("Table","Walnut",[28,4,2],{kind:"coffeeTable",finishes:{top:"Oak"}});
put("Fig","Wool",[-197,109,0],{kind:"plant",finishes:{stem:"Dark",leaves:"Leaf",shoots:"Olive"}});
put("Lantern","Dark",[177,146,150],{kind:"pendant",finishes:{shade:"Paper"}});
const camera={azimuth:-90,elevation:10,target:"Back",lens:18,zoom:.735};
const studio={materials,light:[-1,-.38,.6],exposure:1.04,shadows:{softness:.28,occlusion:1,radius:40},environment:{preset:"dark",intensity:1.28,lights:[{direction:[-.45,-.28,1],color:"#fff5ec",size:.68,intensity:1.25}]}};
const v=variables({}),margin=v["layout.margin.side"],w=v["layout.region.body.w"]+2*margin;
insert({kind:"block",block:"figure",parent:s,box:{x:0,y:margin/2,w,h:w/2},camera,studio,parts});
```

## Fit a piece

One piece is one studio part. Use centimetres and place `at` at the centre of its footprint on the floor or supporting surface. It faces -y. Turn it with `rotate:[0,0,90]` to face +x. For a label use `pins:[{on:"Table",label:"Oak",at:[0,0,36]}]` on the figure. The point is local to the piece. Omit the point to pick a visible spot.

Set the part's `material` first. Override any listed surface in `shape.finishes` with a name from `studio.materials`. Change the shape in `parts` to resize it. Sizes below are defaults in width, depth, height order. Use `width` for diameter.

- `sofa` 280 × 98, seat at 42. Set `seats` (2 to 6 as space allows), `arms` (width of each, 18), `cushions` (0 to 2) and `chaise` ("left", "right" as seen from the front or "none"). The chaise extends 82 toward you. Keep the centre of the regular sofa at `at`. `armchair` 90 × 88 has one seat, 14 arms and at most one cushion. Both take base, seat, back and cushions finishes.
- `chair` 48 × 52 × 82 and `stool` 42 × 65 take seat. Pair the chair with a 75 high table.
- `coffeeTable` 92 × 36 and `diningTable` 180 × 90 × 75 take top. Use `form:"round"` or `form:"rectangle"`. Only rectangles take `depth`.
- `bed` 180 × 200 × 107 takes base, headboard, pillows, shams, duvet and throw. Set mattress width and depth and headboard height. Leave 13 beyond each side and both ends for bedding and frame. For two bunks use one `{kind:"bed",bunk:true,width:90,depth:190,finishes:{base:"Oak",ladder:"Oak"}}`. Both mattresses share a footprint. Turn the end ladder toward the aisle. Keep the upper guard visible.
- `rug` 324 × 224 × 2 takes binding. `curtain` 100 × 12 × 260 takes rail and 3 to 32 `pleats`.
- `pendant` 52 × 120, `floorLamp` 46 × 155 and `tableLamp` 32 × 48 take shade. A pendant starts at the shade bottom and ends at the ceiling rose. Emission brightens the shade itself.
- `plant` about 94 × 185 takes stem, leaves and shoots. The part material colours the pot.
