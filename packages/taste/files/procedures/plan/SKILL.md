---
name: plan
description: "Run this for a floor plan, a furnished plan, a house plan or a room layout of an apartment, home, house or residential interior, with walls, doors, windows and furniture."
---

# Furnished plan

{{deck}}
For one plan skip the cover. Run the script below in `airdesign_execute`. Pick a layout, set **lot to the brief's outside dimensions in metres** and keep just that room list. The house outlines and fittings follow L across the slide and D down it. Check the resulting footprint and total before you finish.
{{page}}
Run the script below in `airdesign_execute`. Pick a layout, set **lot to the brief's outside dimensions in metres** and keep just that room list. The house outlines and fittings follow L across the page and D down it. Check the resulting footprint and total before you finish.
{{end}}

- `terrace` runs from street at left to garden at right. Set lot to [depth, frontage]. Both long walls are party walls. `garage` has a double garage and L stair. Set lot to [frontage, depth] with street below. Adapt for other houses. Set `street` and any `party` sides using left, right, top or bottom. Both front and garage doors must face the street. Put windows only on exposed walls.
- `apartment` has 70 m² clear. For a requested clear area pass `{clearArea:70}` with that number changed to the brief. For a footprint use `{lot:[L,D]}` including walls. Fix mismatches by resizing outlines. The dimension lines measure inside for one room, outside for a whole plan.
- List inside corners anticlockwise, y down. The script's `R` takes x and y at top left, then width and depth. Walls run 0 down the left, 1 along the bottom, 2 up the right, 3 back across the top. Leave 0.1 m between rooms. Outer walls add 0.2 m each side unless you set `wall`. Use one outline for an open room. Name up to eight rooms. Tint with `public`, `sleep` or `wet`.
- Measure openings from the start of each wall. List each once. `E` takes wall, offset, width and hinge. It swings from 'start' or 'end'. Add 'front' for an entry arrow or 'garage' for an overhead door. Use `N` with wall, offset and width for a window.
- `F` takes kind, centre x and y, width, depth and clockwise turn in degrees. The car nose and stair ascent point up at 0°. A straight stair climbs right at 90°. The L stair turns right on a 1 m landing and continues in dashes past the cut. Check furniture, door swings, room labels and the route from entry to stair on a screenshot. Put a short name in each room. Move the `mark` labels into clear space away from openings and furniture. Keep the full names in the schedule.
- `floorPlan({rooms,lot,street,party,clearArea,north,camera})` returns drawing paths and editable labels. Each key gives the inside size (maximum spans for irregular rooms) and area. For a room spread, `floorPlan({rooms,camera:[9.2,2.4,184]}).locator` gives paths and viewBox without dimensions. The camera looks clockwise from the right. Pass `north:true` only when north is up.

{{page}}
On a page, leave `size` out of `variables`, since it would resize the file, set `W` and `H` from `get().size`, and draw on the page you have.

{{end}}
```js
const plan=(rooms,options)=>{const p=floorPlan({rooms,...options});if(p.entry)p.entry=p.labels.at(-1);return p};
const F=(kind,x,y,w,d,turn=0)=>({kind,at:[x,y],size:[w,d],turn});
const E=(wall,at,width,hinge='start',kind='door')=>({wall,at,width,hinge,kind});
const N=(wall,at,width)=>({wall,at,width});
const R=(x,y,w,d)=>[[x,y],[x,y+d],[x+w,y+d],[x+w,y]];
const layout='apartment';
const terrace=layout==='terrace',garage=layout==='garage';
const lot=terrace?[12,5.8]:[13.6,10.2], [L,D]=lot;
const options=terrace?{lot,street:'left',party:['top','bottom']}:garage?{lot,street:'bottom'}:{clearArea:70};
const a=Math.round(L*5.6)/10,b=(a+L)/2,c=(L+10.3)/2;
const rooms=terrace?[
  {name:'Entry and stair',outline:R(.2,.2,a-.2,2.3),doors:[E(0,1.05,1,'end','front')],furniture:[F('stair',3.8,.76,1,4.2,90)]},
  {name:'Sitting room',zone:'public',outline:R(.2,2.6,a-2,D-2.8),doors:[E(3,.26,.9)],windows:[N(0,.28,D-3.36)],
   furniture:[F('sofa',2.2,D-.69,2.45,.88,180),F('rug',2.2,D-1.8,3,1.65),F('table',2.2,D-1.84,1.12,.65),F('plant',.61,D-.61,.62,.62)]},
  {name:'WC',zone:'wet',outline:R(a-1.7,2.6,1.7,D-2.8),doors:[E(3,.15,.8)],furniture:[F('wc',a-.55,D-.6,.4,.7,180),F('basin',a-1.45,D-1.37,.6,.45,-90)]},
  {name:'Kitchen and dining',zone:'public',outline:R(a+.1,.2,L-a-.3,D-.4),doors:[E(0,1.08,1),E(2,D-1.8,1,'end')],windows:[N(2,.84,D-2.95)],
   furniture:[F('kitchen',b-.05,D-.54,L-a-.36,.62,180),F('dining',b,2.53,1.5,1.05),F('plant',a+.6,.72,.64,.64)]}
]:garage?[
  {name:'Entry and stair',outline:[[6.2,D-6.2],[6.2,D-.2],[8.7,D-.2],[8.7,D-2.4],[10.4,D-2.4],[10.4,D-6.2]],
   doors:[E(1,.55,1.05,'start','front'),E(4,1.6,.95)],windows:[N(1,1.82,.52)],furniture:[F('stairL',7.8,D-4.6,3.1,3.1)]},
  {name:'Garage',outline:R(.2,D-6.2,5.9,6),doors:[E(1,.35,5.2,'start','garage'),E(2,1.45,.9)],windows:[N(0,.55,1.6)],
   furniture:[F('car',1.72,D-3.1,1.82,4.56),F('car',4.55,D-3.1,1.86,4.68)]},
  {name:'Powder room (WC)',zone:'wet',outline:R(8.8,D-2.3,1.6,2.1),doors:[E(0,.12,.8)],windows:[N(1,.3,.9)],
   furniture:[F('wc',9.96,D-.6,.42,.7,180),F('basin',10.14,D-1.77,.65,.45,90)]},
  {name:'Open living area',zone:'public',outline:[[.2,.2],[.2,D-6.3],[10.5,D-6.3],[10.5,D-.2],[L-.2,D-.2],[L-.2,.2]],
   windows:[N(0,.66,1.9),N(3,.34,L-11.38),N(4,4,2.8),N(5,1,3),N(5,L-8.5,3.1),N(5,L-4.9,3.6)],
   furniture:[F('kitchen',2.56,.53,4.6,.62),F('dining',7.25,(D-6.1)/2,1.82,1.1),F('plant',L-.78,.82,.78,.78),F('rug',c,D-2.4,2.5,3),F('sofa',L-.7,D-2.33,2.6,.9,90),F('table',c-.38,D-2.4,.6,1.14),F('sofa',c-.23,D-.72,1,.84,180)]}
]:[
{name:'Living',zone:'public',outline:[[3.85,.2],[3.85,3.4],[9.75,3.4],[9.75,.2]],doors:[E(1,.3,.9)],windows:[N(3,1.3,2.6)],furniture:[F('rug',6.8,1.55,3.1,1.7),F('sofa',7.2,2.9,2.3,.82,180),F('sofa',5.8,1.36,.85,.8,-64),F('table',7,1.62,.9,.9),F('plant',9.2,.62,.46,.46)]},
{name:'Kitchen and dining',zone:'public',outline:[[6.05,3.5],[6.05,7.8],[9.75,7.8],[9.75,3.5]],doors:[E(0,.2,.85)],windows:[N(2,1.7,1.8)],furniture:[F('dining',8.1,5.15,1.1,1.1),F('kitchen',7.9,7.45,3.6,.6)]},
{name:'Main bedroom',zone:'sleep',outline:[[.2,.2],[.2,3.4],[3.75,3.4],[3.75,.2]],doors:[E(1,2.4,.85)],windows:[N(3,.8,1.8)],furniture:[F('bed',2.22,1.3,1.55,2),F('table',1.02,.6,.45,.45),F('table',3.35,.6,.45,.45),F('wardrobe',.53,2.48,1.7,.6,-90)]},
{name:'Guest bedroom',zone:'sleep',outline:[[.2,4.8],[.2,7.8],[3.75,7.8],[3.75,4.8]],doors:[E(3,.25,.8)],windows:[N(1,1.9,1.4)],furniture:[F('bed',1.25,5.64,1.35,2,-90),F('desk',2.9,7.45,1.2,.55,180),F('wardrobe',1.15,7.45,1.7,.6,180)]},
{name:'Bathroom',zone:'wet',outline:[[3.85,4.8],[3.85,7.8],[5.95,7.8],[5.95,4.8]],doors:[E(3,.25,.8,'end')],windows:[N(1,1,.6)],furniture:[F('shower',4.45,7.2,1,1),F('wc',5.5,7.4,.4,.66,180),F('basin',5.7,5.4,.6,.4,90)]},
{name:'Entry hall',outline:[[.2,3.5],[.2,4.7],[5.95,4.7],[5.95,3.5]],doors:[E(0,.15,.9)]}];
const M=plan(rooms,options);
const W=1920,H=1080,m=120,t=90,col=504,X=W-m-col,rule=2;
variables({size:{w:W,h:H},colors:{background:'#fcfaf5',background2:'#eae5dc',text:'#302d26',text2:'#655f54',accent1:'#775c21',accent2:'#6b7259',accent3:'#bf9166'},fonts:{heading:'Spectral',body:'Be Vietnam Pro'}});
const S=insert({kind:'slide'}),art=draw({parent:S,viewBox:M.view,box:{x:m,y:t,w:X-m,h:H-2*t-(options.street?100:0)},paths:M.paths}),B=get({target:art.id}).box,[x,y,w,h]=art.space.viewBox,T=(f,k,I,A,p='text',b='caption',Y='left',Q=0,Z=36)=>insert({kind:'text',parent:S,textStyle:b,color:p,align:Y,alignV:'center',box:{x:k,y:I,w:A,h:Z},text:f,rotation:Q}),gold='accent1',gray='text2';
for(const f of M.labels){const k=Math.max(92,f.text.length*14);T(f.text,B.x+(f.x-x)*B.w/w-k/2,B.y+(f.y-y)*B.h/h-18,k,gray,'caption','center',f.turn)};
const mark=(name,u,v,turn=0)=>T(name,B.x+(u-x)*B.w/w-149,B.y+(v-y)*B.h/h-18,298,gold,'label','center',turn);
if(garage){
 mark('Garage',3.15,D-3.2,-90);mark('Stair up',8.30,D-4.18);mark('WC',9.34,D-.95);
 mark('Kitchen',2.56,(D-5.4)/2);mark('Dining',9.75,(D-6.1)/2);mark('Living',c,D-4.8);
}else if(terrace){
 mark('Entry',1,.76);mark('Stair up',3.8,1.87);mark('Sitting room',2.05,2.9);
 mark('WC',a-.63,D-1.65);mark('Kitchen and dining',b,D-1.39);
}else {
 mark('Living',8.97,1.65);mark('Kitchen',6.91,6.58);mark('Dining',8.85,6.58);
 mark('Main',1.7,2.85);mark('Guest bedroom',2.13,6.65);
 mark('Bath',4.63,5.88);mark('Entry hall',2.71,4.08);
};
T('FURNISHED PLAN',X,t,500,gold,'label');
T((options.street?'Ground floor,':'Two bedrooms,')+'\n'+M.total+' m² clear',X,133,col,'text','title','left',0,144);
const value=(f,k,I='text',A='body2')=>T(f,1640,k,160,I,A,'right');
T('Room and inside size',X,302,346,gray);value('Clear m²',302,gray,'caption');
let row=356,step=Math.min(98,474/M.keys.length);
for(const f of M.keys){
 const left=X;
 T(f.name,left,row,324,'text','body2');value(f.area.toFixed(2),row);
 T(f.size,left,row+31,330,gray);row+=step;
};
insert({parent:S,kind:'shape',shape:'rect',fill:'text+65',box:{x:X,y:row-6,w:col,h:rule}});
T('Total clear area',X,row+4,330,'text','label');value(M.total.toFixed(2),row+4,'text','label');
T(M.footprint.area+' m² footprint including walls. Clear area excludes walls and thresholds.',X,876,col,gray,'caption','left',0,110);
if(options.street){
 const light=(side,room)=>M.windows.filter(f=>f.side===side&&f.room===room).reduce((n,f)=>n+f.width,0).toFixed(2)+' m';
 const note=(p,title,detail)=>{T(title,p,908,535,gold,'label');T(detail,p,946,550,gray)};
 if(terrace){
  note(m,'Street daylight',light('left','Sitting room')+' window lights the sitting room');
  note(m+555,'Garden daylight',light('right','Kitchen and dining')+' window lights the dining table');
 }else{
  note(m,'Street side','Living area, '+(L-10.7).toFixed(2)+' × 6.10 m');
  note(m+555,'Kitchen and dining',light('top','Open living area')+' of rear windows');
 }
};
({areas:M.areas,swings:M.swings,footprint:M.footprint})
```
