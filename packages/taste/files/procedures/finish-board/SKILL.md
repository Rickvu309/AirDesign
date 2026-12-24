---
name: finish-board
description: "Run this for a material and finish board beside a 3D kitchen island or room view."
---

# Finish board

For a wet room or up to 10 m² use `small-room` with `board=true` to show the whole fixture wall beside matching samples.

Run this wide House example as one slide. Two figures share the same materials. Lay physical samples on the left, lit from one side with real thickness and a soft shadow, and show the island at eye level in the light from the side window. Keep existing branding with `variables({})` in a styled deck.

{{page}}
On a page, draw on the page you have, leave out any cover, title or new slide, and scale the drawing: its coordinates are for a slide 1920 wide.

{{end}}
```
const v=variables({colors:{background:"#fcfaf5",background2:"#eae5dc",text:"#302d26",text2:"#655f54",accent1:"#805929",accent2:"#6b7259",accent3:"#bf9166"},fonts:{heading:"Spectral",body:"Be Vietnam Pro"}});
const slide=insert({kind:"slide"});
const at=(x,y,w,h)=>({x,y,w,h});
const say=(textStyle,text,x,y,w,color="text",lines=1)=>insert({parent:slide,kind:"text",textStyle,text,color,box:at(x,y,w,lines*Math.ceil(v["text."+textStyle].fontSize*v["text."+textStyle].lineHeight))});
say("label","KITCHEN FINISHES",72,48,680,"accent1");
say("title","Walnut and brass below a pale quartz top",72,98,1680);
const samples=[
["ST-01","Quartz","Worktop",150,{color:"#ede8dd",pattern:{kind:"quartz",pitch:1}}],
["WD-01","Walnut","Cabinet fronts",178,{color:"#77452d",pattern:{kind:"wood",pitch:4}}],
["MT-01","Brass","Bar pulls",102,{finish:"brass",color:"#dfb15b",roughness:.34,grain:{kind:"brushed",pitch:.15}}],
["TZ-01","Terrazzo","Kitchen floor",202,{color:"#d9cdbb",pattern:{kind:"terrazzo",pitch:4}}]];
const materials=[...samples.map(([name,,,,finish])=>({name,...finish})),{name:"Backing",color:"#ede6d9",roughness:.95},
{name:"Frame",color:"#38221d"},{name:"Glass",color:"#f7f8f6",finish:"glass",roughness:.08},{name:"Shade",color:"#fff2db",emission:.53}];
const figure=(box,camera,parts)=>insert({parent:slide,kind:"block",block:"figure",box,camera,parts,studio:{materials,ground:0,...camera.eye?{room:{sun:[-1,-.65,.56],sky:2},exposure:.85}:{light:[-.55,-.7,.7]}}});
const boards=[];
let y=228;
for(const [code,name,place,h] of samples){
const cy=(568-y-h/2)/10;
const t=code==="ST-01"?2:1.8;
boards.push({name,material:code==="MT-01"?"WD-01":code,at:[0,cy,t/2],shape:{kind:"box",size:[30,h/10-2,t],bevel:.3}});
say("label",code,435,y+h/2-48,180,"accent1");
say("body2",name,435,y+h/2-13,210);
say("caption",place,435,y+h/2+26,212,"text2");
y+=h+16;
};
boards.push({name:"Pull",material:"MT-01",at:[0,boards[2].at[1],2.8],shape:{kind:"cylinder",height:23,radius:1,bevel:.12},rotate:[0,90,0]});
boards.push({name:"Board",material:"Backing",at:[0,0,-.4],shape:{kind:"box",size:[35,70.4,.8],bevel:.2}});
figure(at(0,216,480,704),{azimuth:-90,elevation:90},boards);
figure(at(638,186,1282,804),{eye:[151,-249,147],azimuth:-59,elevation:15,lens:24},[
{name:"Kitchen",material:"Backing",shape:{kind:"rooms",height:270,rooms:[{name:"Kitchen",outline:[[-240,-260],[240,-260],[240,235],[-240,235]],windows:[{wall:3,at:50,width:245,sill:28,height:210}],doors:[{wall:0,at:60,width:90}]}],finishes:{floor:"TZ-01",frames:"Frame",doors:"WD-01",glass:"Glass"}}},
{name:"Ceiling",material:"Backing",at:[0,-12.5,273],shape:{kind:"box",size:[480,495,6]}},
{name:"Counter",material:"WD-01",at:[12,202.5,0],shape:{kind:"kitchen",width:400,finishes:{base:"Frame",top:"ST-01",handles:"MT-01",sink:"MT-01",hardware:"MT-01",hob:"Frame"}}},
{name:"Pendant",material:"Frame",at:[0,0,154],shape:{kind:"pendant",height:116,width:38,finishes:{shade:"Shade"}}},
{name:"Island",material:"WD-01",at:[0,0,0],shape:{kind:"island",width:230,doors:4,drawers:3,finishes:{top:"ST-01",handles:"MT-01"}}},
{name:"Bowl",material:"MT-01",at:[52,-6,90],shape:{kind:"lathe",profile:[[0,0],[0,8],[2,10],[10,19],[10,18],[2,8],[2,0]]}},
{name:"Vessel",material:"ST-01",at:[-65,10,90],shape:{kind:"lathe",profile:[[0,0],[0,7],[6,10],[20,8],[25,4],[34,4]],wall:.6}}]);
say("caption","3D finish study. Compare physical samples in the kitchen before ordering.",72,1006,1680,"text2");
```

## Adapt the board

- Read `studio-materials` and `studio-fixtures`. Keep grain and speckle at real scale in centimetres. Show a brass pull on the door finish. For a room use `PL-01` plaster with `pattern:{kind:"concrete",pitch:60,strength:.25}`, `WD-01` oak floor with `pattern:{kind:"planks",pitch:18}`, or `TL-01` glazed tile with `pattern:{kind:"tile",pitch:7.5,laying:"bond"}`. Use the matching view from `archetype-room`.
- Size samples by surface area. For measured faces multiply the available height after gutters by each face’s share of the total area. Give very small hardware its own detail on the joinery as shown. Keep the floor low. For a different set change the pull and its backing together.
- Keep each code beside its sample and on the product list. Name the finish, location, maker and reference when supplied. Prefer the person's actual supplier images at full opacity for approvals. Keep illustrative renders labelled and check physical samples in daylight.
