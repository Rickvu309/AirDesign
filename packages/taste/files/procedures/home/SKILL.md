---
name: home
description: "Run this for a whole apartment or house deck, a client presentation of several rooms of one home: one description draws its plan, eye-level views, a dollhouse and a product list with the budget by room."
---

# Home

Adapt this 70 m² plan. Use metres, y down, and cm for shapes. Set limit in millions or null. List requested rooms in views. For four slides use two views. **Run each returned next script separately.** Check pictures. Rerun after edits.

{{page}}
This makes several slides. On a page, draw one view instead: `plan` for the layout or `archetype-room` for a room.

{{end}}
Use null for unknown prices. Fee, works and reserve are proposed allowances. See `room-spreads` for details.

```
const room=(name,zone,floor,x,y,a,b,door,window,mark)=>({name,zone,floor,outline:[[x,y],[x,b],[a,b],[a,y]],doors:[door],windows:[window],mark});
const piece=(kind,room,at,finish,shape,turn,name,price)=>({kind,room,at,finish,shape,turn,product:name?{name,price}:null});
const home={area:70,limit:600,fee:36,reserve:60,unit:'Million VND',height:270,walls:'PL-01',
finishes:[['PL-01','f4ecdd'],['WD-01','c49a6c',{pattern:{kind:'planks',pitch:18}}],['TL-01','e4e2dc',{pattern:{kind:'tile',pitch:30}}],['WD-02','71442f',{pattern:{kind:'wood',pitch:30,strength:.9}}],['FB-01','d6c5ad',{pattern:{kind:'fabric',pitch:1.6,strength:.5,bump:.55}}],['RG-01','e2d3ba',{pattern:{kind:'fabric',pitch:2.1,strength:.6,bump:.6}}],['ST-01','ddc9aa',{pattern:{kind:'stone',pitch:3.2}}],['LT-01','7a3d24'],['DK-01','42281f'],['GL-01','f7f8f6',{finish:'glass',roughness:.08}],['SH-01','fff2db',{emission:.6}],['LF-01','5f6b3a']],
rooms:[
room('Living','public','WD-01',3.55,.2,9.8,3.4,{wall:1,at:.35,width:.9},{wall:3,at:1.3,width:2.4,sill:.3,height:2.1},[5,1.8]),
room('Kitchen','public','TL-01',6.65,4.6,9.8,6.8,{wall:3,at:.85,width:.75,into:false},{wall:2,at:.35,width:1},[8.94,5.5]),
room('Main bedroom','sleep','WD-01',.2,.2,3.45,3.4,{wall:1,at:2.15,width:.8},{wall:3,at:.7,width:1.5},[1.55,2.88]),
room('Guest room','sleep','WD-01',.2,4.6,3.45,6.8,{wall:3,at:.3,width:.75},{wall:1,at:.45,width:1.3},[2.79,5.95]),
room('Bath','wet','TL-01',4.8,4.6,6.55,6.8,{wall:3,at:.25,width:.7,hinge:'end'},{wall:1,at:.85,width:.6,sill:1.4,height:.6},[5.42,5.67]),
{name:'Hall',floor:'WD-01',outline:[[.2,3.5],[.2,4.5],[3.55,4.5],[3.55,6.8],[4.7,6.8],[4.7,4.5],[9.8,4.5],[9.8,3.5]],doors:[{wall:3,at:.15,width:.85,name:'Entry'}],mark:[4.83,3.96]}],
pieces:[
piece('rug','Living',[7.1,1.55],'RG-01',{width:300,depth:180},0,'Wool rug',14),
{kind:'sofa',room:'Living',at:[7.1,2.88],turn:180,finish:'FB-01',shape:{width:240,depth:90,seats:3,finishes:{base:'DK-01',cushions:'LT-01'}},product:{name:'Linen sofa',price:62}},
piece('coffeeTable','Living',[7.1,1.55],'WD-02',{form:'round',width:90},0,'Round walnut table',9.5),
piece('wardrobe','Living',[9.55,1.38],'WD-02',{width:160,depth:44,height:210,doors:4,finishes:{handles:'DK-01',base:'DK-01'}},90,'Walnut cabinet',18),
piece('plant','Living',[8.97,2.65],'ST-01',{finishes:{stem:'DK-01',leaves:'LF-01',shoots:'LF-01'}},0),
piece('pendant','Living',[7.1,1.55],'DK-01',{finishes:{shade:'SH-01'}},0,'Paper pendant',4.2),
piece('kitchen','Kitchen',[8.4,6.45],'WD-02',{width:240},180,'Walnut kitchen run',95),
piece('diningTable','Kitchen',[7.55,5.56],'WD-02',{form:'round',width:90},0,'Round dining table',16),
piece('bed','Main bedroom',[1.95,1.35],'FB-01',{width:140,depth:190,finishes:{headboard:'WD-02',throw:'LT-01',duvet:'RG-01'}},0,'Linen bed',38),
piece('wardrobe','Main bedroom',[.52,2.6],'WD-02',{width:130},-90,'Walnut wardrobe',42),
piece('bed','Guest room',[1.32,5.65],'FB-01',{width:120,depth:180,finishes:{headboard:'WD-02',throw:'LT-01',duvet:'RG-01'}},-90,'Guest bed',24),
piece('shower','Bath',[5.3,6.3],'TL-01',{},0,'Shower tray',12),
piece('wc','Bath',[6.15,6.4],'ST-01',{},180,'Wall-hung WC',9),
piece('basin','Bath',[6.2,5.15],'ST-01',{width:60},90,'Stone basin',11)],
views:[
{room:'Living',from:[3.82,.52],to:[7.42,2.18],title:'Sunlit oak'},
{room:'Kitchen',from:[6.76,4.78],to:[8.67,6.02],title:'Walnut'},
{room:'Main bedroom',from:[1.51,3.29],to:[1.88,1.22],title:'Daybreak'},
{room:'Guest room',from:[3.34,6.28],to:[1.38,5.81],title:'Guest bed'}]};
const S={sofa:[280,98],armchair:[90,88],chair:[48,52],stool:[42,42],coffeeTable:[92,60],diningTable:[180,90],bed:[180,200],rug:[324,224],plant:[94,94],floorLamp:[46,46],wardrobe:[180,60],kitchen:[300,65],island:[210,95],shelf:[100,32],altar:[153,69],fridge:[80,70],oven:[60,58],washer:[60,60],wc:[38,68],basin:[80,50],shower:[90,90]};
const named=home.pieces.map((p,i)=>({...p,name:p.product?.name??p.kind+' '+(i+1)}));
const sized=p=>{const s=S[p.kind]??[60,60],f=p.shape?.form,o=f==='round'||p.kind==='coffeeTable'&&f!=='rectangle',w=p.shape?.width??(o&&p.kind==='diningTable'?110:p.shape?.bunk?90:s[0]),d=o||p.kind==='stool'?w:p.shape?.depth??s[1],e=p.kind==='bed'?26:0;return [(w+e)/100,(d+e)/100]};
const planRooms=home.rooms.map(r=>({...r,furniture:named.filter(p=>p.room===r.name&&S[p.kind]).map(p=>({kind:p.kind,at:p.at,size:sized(p),turn:p.turn??0}))}));
const cm=([x,y])=>[Math.round(x*100),Math.round(-y*100)];
const centi=o=>Object.fromEntries(Object.entries(o).map(([k,x])=>[k,k!=='wall'&&typeof x==='number'?Math.round(x*100):x]));
const stand=v=>{const o=home.rooms.find(r=>r.name===v.room).outline,[a,b]=v.to,n=Math.hypot(v.from[0]-a,v.from[1]-b),x=(v.from[0]-a)/n,y=(v.from[1]-b)/n;let h=1/0;o.forEach((p,i)=>{const q=o[(i+1)%o.length],e=q[0]-p[0],f=q[1]-p[1],k=x*f-y*e,s=((p[0]-a)*f-(p[1]-b)*e)/k,w=((p[0]-a)*y-(p[1]-b)*x)/k;if(k&&s>0&&w>=0&&w<=1)h=Math.min(h,s)});for(const p of home.pieces.filter(p=>p.room===v.room&&S[p.kind]&&p.kind!=='rug')){const c=(p.at[0]-a)*x+(p.at[1]-b)*y,r=Math.max(...sized(p))/2+.1;if(c>n&&Math.abs((p.at[0]-a)*y-(p.at[1]-b)*x)<r)h=Math.min(h,c-r+.5)};const t=Math.max(n,h-.5);return {...v,from:[a+x*t,b+y*t]}};
home.views=home.views.map(stand);
const angle=v=>Math.atan2(v.to[1]-v.from[1],v.to[0]-v.from[0])*180/Math.PI;
const map=v=>floorPlan({rooms:planRooms,camera:[...v.from,angle(v)]});
const M=map(home.views[0]);
if (Math.abs(M.footprint.area-home.area)>home.area*.05) throw 'The plan covers '+M.footprint.area+' m² and the brief asks for '+home.area+' m²: resize the outlines';
const shell=home.rooms.map(r=>({name:r.name,outline:r.outline.map(cm),doors:(r.doors??[]).map(({name,...d},i)=>({...centi(d),into:M.swings.filter(s=>s.room===r.name)[i].into})),windows:(r.windows??[]).map(centi)}));
const materials=home.finishes.map(([name,color,more])=>({name,color:'#'+color,roughness:.9,...more}));

const figure=({room,view})=>{

const show=room?[room]:home.rooms.map(r=>r.name);
const rooms={kind:'rooms',rooms:shell,show,height:home.height,wall:20,finishes:{floor:home.rooms.find(r=>r.name===show[0]).floor,skirting:home.walls,frames:'DK-01',glass:'GL-01',doors:'WD-02'}};
const parts=[{name:'Home',material:home.walls,shape:{...rooms,...view?{}:{cut:24,toward:-55}}}];
for (const r of home.rooms.filter(r=>show.includes(r.name))) {
if (r.floor!==rooms.finishes.floor) parts.push({name:r.name+' floor',material:r.floor,at:[0,0,.1],shape:{kind:'extrude',outline:shell.find(s=>s.name===r.name).outline,height:.1}});
parts.push({name:r.name+' ceiling',material:home.walls,seen:!!view,at:[0,0,home.height],shape:{kind:'extrude',outline:shell.find(s=>s.name===r.name).outline,height:6}});
};
if(!view) parts.push({name:'Full walls',material:home.walls,seen:false,shape:rooms});
for (const p of named.filter(p=>show.includes(p.room))) parts.push({name:p.name,material:p.finish,at:[...cm(p.at),p.kind==='pendant'?home.height-120:0],rotate:[0,0,-(p.turn??0)],shape:{kind:p.kind,...p.shape}});
const pins=view?[]:named.filter(p=>p.product&&show.includes(p.room)&&p.kind!=='rug').slice(0,4).map(p=>({on:p.name,label:p.finish+'  '+p.name}));
const camera=view?{eye:[...cm(view.from),122],azimuth:(540-angle(view))%360,elevation:9,lens:M.areas[view.room]>10?25:20}:{azimuth:-55,elevation:room?38:48};
return {parts,pins,camera,studio:{materials,room:{sun:[-.12,1,.64],sky:2},exposure:1.04}};
};
const items=named.filter(p=>p.product).map(p=>({room:p.room,name:p.name,code:p.finish,size:sized(p).map(n=>Math.round(n*100)).join(' x ')+' cm',quantity:p.product.quantity??1,price:p.product.price,...p.product.picture?{picture:p.product.picture}:{}}));
const {limit,fee,reserve,unit}=home;
if(limit!=null){
const known=items.every(i=>i.price!=null),rest=Math.round((limit-items.reduce((a,i)=>a+Math.round(i.price*100)*i.quantity,0)/100-fee-reserve)*100)/100;
if(rest<0)throw 'Over limit by '+(-rest)+' '+unit+'. Revise the scope or show the overrun.';
for(const [room,name,price] of [['Design fee','Survey and drawings',fee],[known?'Works':'Unassigned',known?'Finishing and installation':'Unpriced items and works',rest],['Reserve','Site changes',reserve]])items.push({room,name,price,quantity:1});
};
variables({colors:{background:'#fcfaf5',background2:'#eae5dc',text:'#302d26',text2:'#655f54',accent1:'#805929',accent2:'#6b7259',accent3:'#bf9166',negative:'#1d4e89'},fonts:{heading:'Spectral',body:'Be Vietnam Pro'}});
const frame=(x,y,w,h)=>({x,y,w,h});
const text=(parent,text,textStyle,box,color='text',align='left')=>insert({kind:'text',parent,text,textStyle,box,color,align,alignV:'center'});
const slide=()=>insert({kind:'slide'}),cover=slide(),one=slide(),next=[];
let hero;
for(const [i,view] of home.views.entries()){
const {room}=view,parent=i?slide():cover;
const rail=insert({kind:'frame',parent,box:frame(0,0,368,1080)});
const {paths,viewBox}=map(view).locator,k=Math.min(320/viewBox[2],310/viewBox[3]);
text(rail,room.toUpperCase(),'label',frame(24,52,320,50),'accent1');
text(rail,view.title,'title',frame(24,160,320,270));
text(rail,M.areas[room]+' m² clear','body2',frame(24,450,320,60),'text2');
if(!i&&home.limit!=null)text(rail,home.limit+' '+home.unit+' limit','caption',frame(24,514,320,66),'text2');
draw({parent:rail,paths,viewBox,box:frame(24,650,k*viewBox[2],k*viewBox[3])});
const {camera,parts,studio}=figure({room,view}),block={kind:'block',block:'figure',parent,box:frame(368,0,1552,1080),camera};
if(!i)hero=insert({...block,parts,studio});
else {
const json=JSON.stringify,{show,finishes}=parts.shift().shape;
next.push('const {parts:[wall],studio}=get({target:'+json(hero)+'}).origin.props;insert({...'+json(block)+',studio,parts:[{...wall,shape:{...wall.shape,...'+json({show,finishes})+'}},...'+json(parts)+']})');
}
};
text(one,'Furnished plan','title',frame(120,66,1600,90));
const k=Math.min(1110/M.view[2],838/M.view[3]),X=x=>120+(x-M.view[0])*k,Y=y=>190+(y-M.view[1])*k;
draw({parent:one,viewBox:M.view,box:frame(120,190,k*M.view[2],k*M.view[3]),paths:M.paths});
for(const e of M.labels)insert({kind:'text',parent:one,text:e.text,textStyle:'caption',align:'center',alignV:'center',box:frame(X(e.x)-94,Y(e.y)-18,188,36),rotation:e.turn??0});
M.keys.forEach((r,i)=>{
const y=230+Math.min(92,640/M.keys.length)*i;
const [x,b]=home.rooms[i].mark??[r.x,r.y];
text(one,r.name.replace(/ (bed)?room$/,''),'label',frame(X(x)-110,Y(b)-18,220,36),'accent1','center');
text(one,r.name,'body2',frame(1270,y,345,48));
text(one,r.area.toFixed(2)+' m²','caption',frame(1610,y,190,48),'text2','right');
text(one,r.size,'caption',frame(1270,y+42,430,36),'text2');
});
text(one,M.total+' m² clear   /   '+M.footprint.area+' m² footprint','body2',frame(1270,880,570,80));
const cost=slide();
text(cost,'Proposed allowances by room','title',frame(120,60,1670,92));
text(cost,'Confirm measurements before requesting quotes.','caption',frame(120,961,1670,48),'text2');
insert({kind:'block',block:'product-list',parent:cost,unit,view:'rooms',items});
({next,footprint:M.footprint.area,items});
```

For a dollhouse replace everything from `const frame=` with:

```
insert({kind:'block',block:'figure',parent:insert({kind:'slide'}),...figure({})});
```
