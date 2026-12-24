---
name: studio-fixtures
description: "Run this to fit kitchens, bathrooms, storage, doors, windows and stairs into a studio room."
---

# Studio fixtures

For a wet room or up to 10 m² run `small-room`. Its eye view frames the whole fixture wall.

## Seat three at the island

{{deck}}
Run this on a wide slide. Place stools on the overhang side. The drawers face the cook, who stands between the two worktops. Look from above to check appliance and aisle clearances.
{{page}}
On a page, draw on the page you have, leave out any cover, title or new slide, and scale the drawing: its coordinates are for a slide 1920 wide. Place stools on the overhang side. The drawers face the cook, who stands between the two worktops. Look from above to check appliance and aisle clearances.
{{end}}

```
const s=insert({kind:"slide"}),parts=[],materials=[];
for(const [name,color,extra] of [
 ["Plaster","f4ecdd"],["Oak","b99473",{pattern:{kind:"wood",pitch:3,strength:.45,bump:.18}}],
 ["Walnut","865338",{pattern:{kind:"wood",pitch:2.4,strength:.48,bump:.18}}],["Dark","352721"],["Stone","e3d7c2",{pattern:{kind:"stone",pitch:4,strength:.3}}],
 ["Jade","285c50"],["Glass","f7f8f6",{finish:"glass",roughness:.08,emission:.72}],
 ["Steel","b1aaa3",{finish:"steel"}],["Brass","b58a52",{finish:"brass"}],["Paper","fff2db",{emission:.38}]
])materials.push({name,color:"#"+color,roughness:.76,...extra});
const put=(name,material,at,shape,more={})=>parts.push({name,material,at,shape,...more});
const box=(name,material,at,size,more={})=>put(name,material,at,{kind:"box",size,bevel:0},more);
const row=(count,x,y=0)=>({repeat:{count,step:[x,y,0]}});
box("Floor","Oak",[0,-190,-1],[500,19.9,2],row(20,0,20));
box("Back","Plaster",[0,206,43],[524,12,86]);
box("Upper","Plaster",[0,206,178],[524,12,184]);
box("Right","Plaster",[256,0,135],[12,400,270]);
box("Ceiling","Plaster",[0,0,276],[524,400,12]);
box("Sill","Plaster",[-256,0,10],[12,400,20]);
box("Head","Plaster",[-256,0,260],[12,400,20]);
box("Pier","Plaster",[-256,-155,135],[12,90,230]);
box("Return","Plaster",[-256,175,135],[12,50,230]);
box("Splashback","Stone",[-40,196,122],[340,8,64]);
box("Ledge","Walnut",[-40,185,155],[340,30,5]);
box("Sides","Walnut",[138,164,109],[12,72,218],row(2,104));
box("Bridge","Walnut",[190,164,202],[92,72,32]);
put("Jar","Jade",[-68,179,157.5],{kind:"lathe",profile:[[0,0],[0,7],[4,12],[20,11],[25,5],[32,5],[32,0]]});
put("Dish","Oak",[-29,182,157.5],{kind:"lathe",profile:[[0,0],[0,6],[9,18],[9,16],[2,6],[2,0]]});
put("Light","Dark",[-100,-12,175],{kind:"pendant",height:95,width:42,finishes:{shade:"Paper"}},row(2,117));
put("Stools","Dark",[-113,-71,0],{kind:"stool",finishes:{seat:"Oak"}},row(3,73));
put("Window","Dark",[-256,20,20],{kind:"window",width:260,height:230,panes:4,finishes:{glass:"Glass"}},{rotate:[0,0,90]});
put("Run","Walnut",[-40,164,0],{kind:"kitchen",width:340,finishes:{base:"Dark",top:"Stone",handles:"Brass",hardware:"Steel",sink:"Steel",hob:"Dark"}});
put("Island","Jade",[-40,-12,0],{kind:"island",width:246,finishes:{base:"Dark",top:"Stone",handles:"Brass"}},{rotate:[0,0,180]});
put("Fridge","Steel",[190,159,0],{kind:"fridge",width:90,finishes:{handles:"Dark",base:"Dark"}});
const camera={azimuth:-90,elevation:12,target:"Back",lens:18,zoom:.64};
const studio={materials,light:[-1,-.38,.6],exposure:1.04,shadows:{softness:.28,occlusion:1,radius:40},environment:{preset:"dark",intensity:1.28,lights:[{direction:[-.45,-.28,1],color:"#fff5ec",size:.68,intensity:1.25}]}};
const v=variables({}),margin=v["layout.margin.side"],w=v["layout.region.body.w"]+2*margin;
insert({kind:"block",block:"figure",parent:s,box:{x:0,y:margin/2,w,h:w/2},camera,studio,parts});
```

## Fit a fixture

Use centimetres. Each shape makes one part facing -y, with `at` at the centre of its bottom face. Give `shape` a `width`, `depth` and `height` as needed. Defaults below follow that order. Set `material` on the part and override listed surfaces in `shape.finishes` with names from `studio.materials`. Use the part name in `pins`. See `studio-furniture` for seating and lamps.

- `kitchen` 300 × 65 × 90 and `island` 210 × 95 × 90. Set `doors` for the number of bays and `drawers` for the stack in the last bay (0 for a door). Both `sink` and `hob` default to true on a kitchen and false on an island. The worktop height excludes the tap. The island overhang is on the +y side. Finishes include base, doors, drawers, handles, top, sink, hob and hardware for the tap and rings.
- `wardrobe` 180 × 60 × 230 takes the same doors and drawers, with base, doors, drawers and handles finishes. `shelf` 100 × 32 × 180 takes `bays` for the number of openings from bottom to top, plus back and shelves finishes. `altar` 153 × 69 × 127 is a timber altar cabinet with recessed panels and handles. Check its dimensions and position with the household.
- `fridge` 80 × 70 × 185 takes doors, handles and base. `oven` 60 × 58 × 60 and `washer` 60 × 60 × 85 take glass, handles and base.
- `door` 90 × 12 × 220 takes `hinge:"left"` or `"right"`, plus frame, trim and handles. `window` 180 × 10 × 150 takes 1 to 8 `panes` and frame and glass finishes. Window and shower panes default to glass. Leave a matching opening in the wall.
- `stair` 90 wide. Height defaults to 18 per step (12 to 22 allowed). Set `steps` (16), `tread` (27), `turn` ("straight", "left" or "right") and a treads finish. It rises toward +y from the front. For a turn, centre the lower flight including its square landing at `at`.
- `wc` 38 × 68 × 78 takes lid and hardware. `basin` 80 × 50 × 85 takes base and hardware. `shower` 90 × 90 × 210 takes glass, hardware and base.
