---
name: small-room
description: "Run this for a 3D view or finish board of a small room, bathroom, shower, powder room or laundry. See the whole fixture wall at eye level."
---

# Small room

{{deck}}
For a wet room or a room up to 10 m², face the whole fixture wall. Run this on a wide slide. Set `shower=false` for a powder room or replace the fittings with the pieces in the brief. Set `board=true` for samples beside the room. Keep the person's branding with `variables({})` on an existing deck.
{{page}}
For a wet room or a room up to 10 m², face the whole fixture wall. On a page, draw on the page you have, leave out any cover, title or new slide, and scale the drawing: its coordinates are for a slide 1920 wide. Set `shower=false` for a powder room or replace the fittings with the pieces in the brief. Set `board=true` for samples beside the room. Keep the person's branding with `variables({})`.
{{end}}

- Measure in cm. Put the main pieces against the back wall at +y. Keep the opposite wall in the light calculation with `seen:false`. Stand back through it at `eye:[0,back-reach,127]` looking toward +y with `azimuth:-90`. Keep the side window out of the centre. Raise it with `sill`, the bottom of the window above the floor.
- Fit the vanity and shower to the measured width. Leave the entrance clear. For a wall elevation, use the same widths, heights and materials here. Change the samples and their labels together. A fluted screen takes the glass finish on the shower. Leave the window clear.
- Check a screenshot. Both edges of each requested piece should be visible. Increase `reach` to include the nearest corner. If the screen shows only wall, check the direction first. For a cutaway use `archetype-room`.

```
const shower=true;
const board=false;
const W=300,D=240,H=250;
variables({colors:{background:"#fcfaf5",text:"#302d26",text2:"#655f54",accent1:"#805929"},fonts:{heading:"Spectral",body:"Be Vietnam Pro"}});
const slide=insert({kind:"slide"});
const frame=(x,y,w,h)=>({x,y,w,h});
const materials=[
{name:"Tile",color:"#e7e6da",pattern:{kind:"tile",pitch:10}},
{name:"Floor",color:"#c3b9a6",pattern:{kind:"terrazzo",pitch:4}},
{name:"Oak",color:"#a77148",pattern:{kind:"wood",pitch:3}},
{name:"Screen",pattern:{kind:"fluted",pitch:3}},
{name:"Metal",finish:"brass",roughness:.33},
{name:"Basin",color:"#fdfcf6",roughness:.22},
{name:"Mirror",color:"#97a5a3",roughness:.18,coat:.5},
{name:"Trim",color:"#433329"},{name:"Glass",finish:"glass",emission:.12},
{name:"Shade",color:"#fff4ce",emission:.65}];
const parts=[];
const put=(name,material,at,shape,more={})=>parts.push({name,material,at,shape,...more});
const box=(name,material,at,size,more={})=>put(name,material,at,{kind:"box",size,bevel:0},more);
const back=D/2,side=W/2;
box("Floor","Floor",[0,0,-3],[W,D,6]);
box("Ceiling","Basin",[0,0,H+3],[W,D,6]);
box("Behind camera","Tile",[0,-back-5,H/2],[W,10,H],{seen:false});
box("Back wall","Tile",[0,back+5,H/2],[W,10,H]);
box("Right wall","Tile",[side+5,0,H/2],[10,D,H]);
const sill=110,head=H-20;
box("Sill","Tile",[-side-5,0,sill/2],[10,D,sill]);
box("Lintel","Tile",[-side-5,0,(H+head)/2],[10,D,H-head]);
box("Pier","Tile",[-side-5,back-40,(head+sill)/2],[10,80,head-sill]);
put("Window","Trim",[-side-5,-40,sill],{kind:"window",panes:2,width:D-80,height:head-sill,depth:10,finishes:{glass:"Glass"}},{rotate:[0,0,90]});
const x=-side/2;
const vanity=Math.min(114,side-32);
const tray=Math.min(120,side-12);
box("Floating vanity","Oak",[x,back-26,54],[vanity,52,44]);
box("Shadow gap","Trim",[x,back-52,54],[vanity-2,1,1]);
box("Counter","Basin",[x,back-27,78],[vanity+2,54,4]);
put("Washbasin","Basin",[x,back-27,80],{kind:"lathe",profile:[[0,0],[0,15],[13,20],[13,18],[2,13],[2,0]]});
put("Tap","Metal",[x,back-4,80],{kind:"tube",points:[[0,0,0],[0,0,24],[0,-17,24],[0,-17,20]],radius:1.4});
const disc=(name,material,y,r)=>put(name,material,[x,back-y,153],{kind:"cylinder",height:2,radius:r},{rotate:[90,0,0]});
disc("Mirror rim","Metal",1,40);
disc("Mirror","Mirror",3,38);
put("Soap","Trim",[x+vanity/3,back-27,80],{kind:"lathe",profile:[[0,0],[0,4],[12,4],[14,2],[17,2],[17,0]]});
box("Pump","Metal",[x+vanity/3-1,back-27,97.5],[5,2,1]);
const lamp=x+52;
box("Stem","Metal",[lamp,back-16,(H+158)/2],[1,1,H-158]);
put("Opal","Shade",[lamp,back-16,158],{kind:"sphere",radius:10});
if(shower){
put("Shower","Metal",[side-tray/2,back-49,0],{kind:"shower",width:tray,depth:98,height:216,finishes:{glass:"Screen",hardware:"Metal",base:"Floor"}});
}else{
put("WC","Basin",[side/2,back-34,0],{kind:"wc",finishes:{hardware:"Metal"}});
box("Ledge","Oak",[side/2,back-10,115],[76,20,5]);
put("Vase","Mirror",[side/2+19,back-10,117.5],{kind:"lathe",profile:[[0,0],[0,6],[8,9],[15,8],[20,4],[26,4]],wall:.8});
box("Frame","Trim",[side/2,back-2,166],[58,4,70]);
box("Paper","Basin",[side/2,back-4.5,166],[55,1,67]);
put("Ochre","Oak",[side/2,back-6,171],{kind:"cylinder",radius:18,height:2},{rotate:[90,0,0]});
};
const reach=Math.max(400,W+90);
const camera={eye:[0,back-reach,127],azimuth:-90,elevation:3,lens:29};
const studio={materials,room:{sun:[-1,-.28,.85],sky:1.6}};
const say=(text,textStyle,x,y,w,h,color="text")=>insert({kind:"text",parent:slide,text,textStyle,box:frame(x,y,w,h),color});
const title=shower?"Shower room":"Powder room";
if(board){
say("FINISHES","label",136,65,400,52,"accent1");
say(title,"title",136,122,446,100);
const samples=[
["TL-01","Tile","Glazed tile","Walls"],
["WD-01","Oak","Oak","Vanity"],
shower?["GL-01","Screen","Fluted glass","Shower"]:["FL-01","Floor","Terrazzo","Floor"],
["MT-01","Metal","Brass","Tap and trim"]];
const swatches=[];
samples.forEach(([code,material,label,place],i)=>{
const y=235+i*195;
say(code,"label",358,y+14,230,50,"accent1");
say(label,"body2",358,y+61,236,56);
say(place,"caption",358,y+111,230,48,"text2");
const cy=30-i*20;
if(material==="Screen")swatches.push({name:"Behind glass",material:"Tile",shape:{kind:"box",size:[18,16,1]},at:[0,cy,.5]});
swatches.push({name:code,material,shape:{kind:"box",size:[18,16,1.5],bevel:.25},at:[0,cy,material==="Screen"?1.75:.75]});
});
insert({kind:"block",block:"figure",parent:slide,box:frame(0,240,480,740),parts:swatches,camera:{azimuth:-90,elevation:90},studio:{materials,ground:0,light:[-.4,-.5,1]}});
}else{
say(title.toUpperCase(),"label",40,68,328,52,"accent1");
say("Oak and\nporcelain","title",40,388,328,256);
say(shower?"Fluted glass":"Brass fittings","body2",40,916,328,112,"text2");
};
insert({kind:"block",block:"figure",parent:slide,box:board?frame(600,100,1320,880):frame(368,0,1552,1080),parts,camera,studio});
```
