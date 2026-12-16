---
name: home
description: "Run this for a whole apartment or house deck, a client presentation of several rooms of one home: one description draws its plan, eye-level views, a dollhouse and a product list with the budget by room."
---

# Home

Open with a full-height view from inside; the plan after it marks where you stand. Rerun after edits.

Copy the `plan` helper unchanged above this script, from `const plan=` up to `const F=`.

- `rooms`: outlines, doors and windows as on the `plan` page; windows also take `sill` and `height`. `floor` names a finish.
- `finishes`: `[code, name, hex, more]`. A piece's `finish` and a room's `floor` name a code, so the finish board and the rows use the same codes.
- `pieces`: a `kind` from `studio-furniture` or `studio-fixtures`, `room`, `at` in metres, `turn` and `shape` in cm with `finishes`. A `product` (`name`, `price` in `unit`, `quantity`, `picture`) makes a `product-list` row.
- `views` in plan metres. Look from `from` toward `to`; the eye backs toward the wall behind, short of furniture. Aim across the window light. For a dollhouse pass `{room}` to the local `figure` helper or `{}` for the whole floor.
- Set `area` to the brief's m² including walls.

```
if (typeof plan!=='function') throw 'Copy the plan helper from the plan page above this script';
const drawn=plan;
const home={area:70,unit:'Million VND',height:270,walls:'PL-01',
finishes:[['PL-01','Warm white plaster','f4ecdd'],['WD-01','Oiled oak boards','c49a6c',{pattern:{kind:'planks',pitch:18}}],['TL-01','Pale stone tile','e4e2dc',{pattern:{kind:'tile',pitch:30}}],['WD-02','Walnut veneer','71442f',{pattern:{kind:'wood',pitch:30,strength:.9}}],['FB-01','Cream linen','d6c5ad',{pattern:{kind:'fabric',pitch:1.6,strength:.5,bump:.55}}],['RG-01','Wool rug','e2d3ba',{pattern:{kind:'fabric',pitch:2.1,strength:.6,bump:.6}}],['ST-01','Travertine','ddc9aa',{pattern:{kind:'stone',pitch:3.2}}],['LT-01','Chestnut leather','7a3d24'],['DK-01','Dark bronze','42281f'],['GL-01','Clear glass','f7f8f6',{finish:'glass',roughness:.08}],['SH-01','Paper shade','fff2db',{emission:.6}],['LF-01','Leaf green','5f6b3a']],
rooms:[
{name:'Living',zone:'public',floor:'WD-01',outline:[[3.55,.2],[3.55,3.4],[9.8,3.4],[9.8,.2]],doors:[{wall:1,at:.35,width:.9}],windows:[{wall:3,at:1.3,width:2.4,sill:.3,height:2.1}]},
{name:'Kitchen',zone:'public',floor:'TL-01',outline:[[6.65,4.6],[6.65,6.8],[9.8,6.8],[9.8,4.6]],doors:[{wall:3,at:.85,width:.75}],windows:[{wall:2,at:.35,width:1}]},
{name:'Main bedroom',zone:'sleep',floor:'WD-01',outline:[[.2,.2],[.2,3.4],[3.45,3.4],[3.45,.2]],doors:[{wall:1,at:2.15,width:.8}],windows:[{wall:3,at:.7,width:1.5}]},
{name:'Guest room',zone:'sleep',floor:'WD-01',outline:[[.2,4.6],[.2,6.8],[3.45,6.8],[3.45,4.6]],doors:[{wall:3,at:.3,width:.75}],windows:[{wall:1,at:.45,width:1.3}]},
{name:'Bathroom',zone:'wet',floor:'TL-01',outline:[[4.8,4.6],[4.8,6.8],[6.55,6.8],[6.55,4.6]],doors:[{wall:3,at:.25,width:.7,hinge:'end'}],windows:[{wall:1,at:.85,width:.6,sill:1.4,height:.6}]},
{name:'Hall',floor:'WD-01',outline:[[.2,3.5],[.2,4.5],[3.55,4.5],[3.55,6.8],[4.7,6.8],[4.7,4.5],[9.8,4.5],[9.8,3.5]],doors:[{wall:3,at:.15,width:.85,name:'Entry'}]}],
pieces:[
{kind:'rug',room:'Living',at:[7.1,1.55],finish:'RG-01',shape:{width:300,depth:180},product:{name:'Wool rug',price:14}},
{kind:'sofa',room:'Living',at:[7.1,2.88],turn:180,finish:'FB-01',shape:{width:240,depth:90,seats:3,finishes:{base:'DK-01',cushions:'LT-01'}},product:{name:'Linen sofa',price:62}},
{kind:'coffeeTable',room:'Living',at:[7.1,1.55],finish:'WD-02',shape:{form:'round',width:90},product:{name:'Round walnut table',price:9.5}},
{kind:'wardrobe',room:'Living',at:[9.55,1.38],turn:90,finish:'WD-02',shape:{width:160,depth:44,height:210,doors:4,finishes:{handles:'DK-01',base:'DK-01'}},product:{name:'Walnut cabinet',price:18}},
{kind:'plant',room:'Living',at:[8.97,2.65],finish:'ST-01',shape:{finishes:{stem:'DK-01',leaves:'LF-01',shoots:'LF-01'}}},
{kind:'pendant',room:'Living',at:[7.1,1.55],finish:'DK-01',shape:{finishes:{shade:'SH-01'}},product:{name:'Paper pendant',price:4.2}},
{kind:'kitchen',room:'Kitchen',at:[8.4,6.45],turn:180,finish:'WD-02',shape:{width:240},product:{name:'Walnut kitchen run',price:95}},
{kind:'diningTable',room:'Kitchen',at:[7.6,5.45],finish:'WD-02',shape:{form:'round',width:95},product:{name:'Round dining table',price:16}},
{kind:'bed',room:'Main bedroom',at:[1.95,1.35],finish:'FB-01',shape:{width:140,depth:190},product:{name:'Linen bed',price:38}},
{kind:'wardrobe',room:'Main bedroom',at:[.52,2.6],turn:-90,finish:'WD-02',shape:{width:130},product:{name:'Walnut wardrobe',price:42}},
{kind:'bed',room:'Guest room',at:[1.35,5.85],turn:180,finish:'FB-01',shape:{width:140,depth:180},product:{name:'Guest bed',price:24}},
{kind:'shower',room:'Bathroom',at:[5.3,6.3],finish:'TL-01',product:{name:'Shower tray',price:12}},
{kind:'wc',room:'Bathroom',at:[6.15,6.4],turn:180,finish:'ST-01',product:{name:'Wall-hung WC',price:9}},
{kind:'basin',room:'Bathroom',at:[6.2,5.15],turn:90,finish:'ST-01',shape:{width:60},product:{name:'Stone basin',price:11}}],
views:[{room:'Living',from:[3.82,.52],to:[7.42,2.18]}]};
const S={sofa:[280,98],armchair:[90,88],chair:[48,52],stool:[42,42],coffeeTable:[92,60],diningTable:[180,90],bed:[180,200],rug:[324,224],plant:[94,94],floorLamp:[46,46],wardrobe:[180,60],kitchen:[300,65],island:[210,95],shelf:[100,32],altar:[153,69],fridge:[80,70],oven:[60,58],washer:[60,60],wc:[38,68],basin:[80,50],shower:[90,90]};
const named=home.pieces.map((p,i)=>({...p,name:p.product?.name??p.kind+' '+(i+1)}));
const sized=p=>{const s=S[p.kind]??[60,60],f=p.shape?.form,o=f==='round'||p.kind==='coffeeTable'&&f!=='rectangle',w=p.shape?.width??(o&&p.kind==='diningTable'?110:s[0]),d=o||p.kind==='stool'?w:p.shape?.depth??s[1],e=p.kind==='bed'?26:0;return [(w+e)/100,(d+e)/100]};
const planRooms=home.rooms.map(r=>({...r,furniture:named.filter(p=>p.room===r.name&&S[p.kind]).map(p=>({kind:p.kind,at:p.at,size:sized(p),turn:p.turn??0}))}));
const cm=([x,y])=>[Math.round(x*100),Math.round(-y*100)];
const centi=o=>Object.fromEntries(Object.entries(o).map(([k,x])=>[k,k!=='wall'&&typeof x==='number'?Math.round(x*100):x]));
const stand=v=>{const o=home.rooms.find(r=>r.name===v.room).outline,[a,b]=v.to,n=Math.hypot(v.from[0]-a,v.from[1]-b),x=(v.from[0]-a)/n,y=(v.from[1]-b)/n;let h=1/0;o.forEach((p,i)=>{const q=o[(i+1)%o.length],e=q[0]-p[0],f=q[1]-p[1],k=x*f-y*e,s=((p[0]-a)*f-(p[1]-b)*e)/k,w=((p[0]-a)*y-(p[1]-b)*x)/k;if(k&&s>0&&w>=0&&w<=1)h=Math.min(h,s)});for(const p of home.pieces.filter(p=>p.room===v.room&&S[p.kind]&&p.kind!=='rug')){const c=(p.at[0]-a)*x+(p.at[1]-b)*y,r=Math.max(...sized(p))/2+.1;if(c>n&&Math.abs((p.at[0]-a)*y-(p.at[1]-b)*x)<r)h=Math.min(h,c-r+.5)};const t=Math.max(n,h-.5);return {...v,from:[a+x*t,b+y*t]}};
home.views=home.views.map(stand);
const look=home.views[0],M=drawn(planRooms,{camera:[...look.from,Math.atan2(look.to[1]-look.from[1],look.to[0]-look.from[0])*180/Math.PI]});
if (Math.abs(M.footprint.area-home.area)>home.area*.05) throw 'The plan covers '+M.footprint.area+' m² and the brief asks for '+home.area+' m²: resize the outlines';
const shell=home.rooms.map(r=>({name:r.name,outline:r.outline.map(cm),doors:(r.doors??[]).map(({name,...d},i)=>({...centi(d),into:M.swings.filter(s=>s.room===r.name)[i].into})),windows:(r.windows??[]).map(centi)}));
const materials=home.finishes.map(([name,label,color,more])=>({name,color:'#'+color,roughness:.9,...more}));
const azimuthOf=v=>Math.atan2(v.to[1]-v.from[1],v.from[0]-v.to[0])*180/Math.PI;
const figure=({room,view})=>{
const cut=view?undefined:24;
const show=room?[room]:home.rooms.map(r=>r.name);
const rooms={kind:'rooms',rooms:shell,show,height:home.height,wall:20,finishes:{floor:home.rooms.find(r=>r.name===show[0]).floor,skirting:home.walls,frames:'DK-01',glass:'GL-01',doors:'WD-02'}};
const parts=[{name:'Home',material:home.walls,shape:{...rooms,...cut!==undefined?{cut,toward:-55}:{}}}];
for (const r of home.rooms.filter(r=>show.includes(r.name))) {
if (r.floor!==rooms.finishes.floor) parts.push({name:r.name+' floor',material:r.floor,at:[0,0,.1],shape:{kind:'extrude',outline:shell.find(s=>s.name===r.name).outline,height:.1}});
parts.push({name:r.name+' ceiling',material:home.walls,seen:!!view,at:[0,0,home.height],shape:{kind:'extrude',outline:shell.find(s=>s.name===r.name).outline,height:6}});
};
if (cut!==undefined) parts.push({name:'Full walls',material:home.walls,seen:false,shape:rooms});
for (const p of named.filter(p=>show.includes(p.room))) parts.push({name:p.name,material:p.finish,at:[...cm(p.at),p.kind==='pendant'?home.height-120:0],rotate:[0,0,-(p.turn??0)],shape:{kind:p.kind,...p.shape}});
const pins=view?[]:named.filter(p=>p.product&&show.includes(p.room)&&p.kind!=='rug').slice(0,4).map(p=>({on:p.name,label:p.finish+'  '+p.name}));
const camera=view?{eye:[...cm(view.from),122],azimuth:azimuthOf(view),elevation:9,lens:M.areas[view.room]>10?25:20}:{azimuth:-55,elevation:room?38:48};
return {parts,pins,camera,studio:{materials,room:{sun:[-.12,1,.64],sky:2},exposure:1.04}};
};
const items=named.filter(p=>p.product).map(p=>({room:p.room,name:p.name,code:p.finish,size:sized(p).map(n=>Math.round(n*100)).join(' x ')+' cm',quantity:p.product.quantity??1,price:p.product.price,...p.product.picture?{picture:p.product.picture}:{}}));
const v=variables({colors:{background:'#fcfaf5',background2:'#eae5dc',text:'#302d26',text2:'#655f54',accent1:'#805929',accent2:'#6b7259',accent3:'#bf9166',negative:'#1d4e89'},fonts:{heading:'Spectral',body:'Be Vietnam Pro'}});
const m=v['layout.margin.side'],w=v['layout.region.body.w'],u=v['gap.group'],top=v['gap.section'],titleH=top+u,low=top+titleH+u,tall=v['layout.region.body.y']+v['layout.region.body.h']-low,side=w-580;
const text=(parent,text,textStyle,box,color,align)=>insert({kind:'text',parent,text,textStyle,box,alignV:'center',...color?{color}:{},...align?{align}:{}});
const view=home.views[0];
const cover=insert({kind:'slide'});
const frame=(x,y,w,h)=>({x,y,w,h});
text(cover,view.room.toUpperCase(),'label',frame(48,68,286,48),'accent1');
text(cover,'A seat in the sun','title',frame(48,300,286,300));
text(cover,home.area+' m² footprint','body2',frame(48,916,286,110),'text2');
insert({kind:'block',block:'figure',parent:cover,box:frame(368,0,1552,1080),...figure({room:view.room,view})});
const one=insert({kind:'slide'});
text(one,'Furnished plan','title',{x:m,y:top,w,h:titleH});
const row=64,column=w-side-u;
const k=Math.min(side/M.view[2],tall/M.view[3]),deep=Math.round(k*M.view[3]),X=x=>m+(x-M.view[0])*k,Y=y=>low+(y-M.view[1])*k;
draw({parent:one,viewBox:M.view,box:{x:m,y:low,w:Math.round(k*M.view[2]),h:deep},paths:M.paths});
for (const e of M.labels.filter(e=>e!==M.entry)) {const o=2.2*k;insert({kind:'text',parent:one,text:e.text,textStyle:'caption',color:'text2',align:'center',alignV:'center',box:{x:X(e.x)-o/2,y:Y(e.y)-u*.75,w:o,h:u*1.5},...e.turn?{rotation:e.turn}:{}});};
M.keys.forEach((r,i)=>{const x=m+side+u,y=low+row+i*row;
text(one,r.code,'label',{x:X(r.x)-k/2,y:Y(r.y)-row/2,w:k,h:row},'accent1','center');
text(one,r.code,'label',{x,y,w:row,h:row},'accent1');
text(one,r.name,'caption',{x:x+row,y,w:column-row*3-u,h:row});
text(one,r.area.toFixed(1)+' m\u00b2','caption',{x:x+column-row*2-u,y,w:row*2,h:row},'text2','right');});
text(one,'Clear area by room','body2',{x:m+side+u,y:low,w:column,h:row});
const cost=insert({kind:'slide'});
text(cost,'Allowances by room','title',{x:m,y:top,w,h:titleH});
insert({kind:'block',block:'product-list',parent:cost,unit:home.unit,view:'rooms',items});
({footprint:M.footprint.area,items});
```

One figure per run. For a whole-floor dollhouse, keep the script above `const cover=` and end with:

```
const two=insert({kind:'slide'});
text(two,'Every room opens off the hall','title',{x:m,y:top,w,h:titleH});
insert({kind:'block',block:'figure',parent:two,box:{x:m,y:low,w,h:tall},...figure({})});
```
