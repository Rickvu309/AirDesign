---
name: archetype-process
description: "Run this to draw any industrial process as stations in order, such as a treatment works, power station, mill, factory line, refinery, digester or recycling plant: cut-open tanks, basins and drums joined by pipes, one flow arrow through them and each stage labelled."
---

# Process archetype

Use this when no recipe draws your subject and a material or energy passes through stations in order. Each station is cut in half on the side facing the camera, so its contents show, and one arrow runs through every station in order. The example cleans river water.

Change these to make your subject:

- `claim`: the title, one sentence that names the stages.
- `stations`: one entry per stage, in flow order. `form` is `box` (a basin or chamber), `tank` (an upright cylinder), `hopper` (a tank with a cone base), `drum` (a lying cylinder with rotor discs, for a turbine, pump or kiln) or `tower` (a cooling tower). `size` is [length along the flow, depth, height]. `fill` is the contents level from 0 to 1. `layers` stacks bed materials on a box floor, bottom first. `bars` adds a screen. `label` names the stage and what happens there.
- `materials`: add one for each layer you name, and recolour `liquid` for oil, steam or molten metal.
- Keep five to seven stations, so the labels stay readable.

```
const claim = "River water is screened, settled, filtered and disinfected before it reaches the tap";
const stations = [
  {name:"Intake screen",form:"box",size:[20,30,30],fill:0.75,bars:4,label:"Screen: bars catch leaves and fish"},
  {name:"Mixing tank",form:"tank",size:[30,30,38],fill:0.8,label:"Mixing: a coagulant clumps the dirt"},
  {name:"Settling basin",form:"box",size:[56,34,26],fill:0.8,layers:["sludge"],label:"Settling: clumps sink as sludge"},
  {name:"Sand filter",form:"box",size:[32,32,36],fill:0.85,layers:["gravel","sand"],label:"Filtering: sand traps fine particles"},
  {name:"Chlorine tank",form:"hopper",size:[28,28,44],fill:0.75,label:"Disinfection: chlorine kills germs"},
  {name:"Clean water store",form:"tank",size:[40,40,34],fill:0.8,label:"Storage: clean water waits"},
  {name:"Pump",form:"drum",size:[22,16,16],fill:1,label:"A pump sends it to homes"}
];
const gap = 10;
const angle = 232;
const slide = insert({kind:"slide"});
insert({kind:"text",parent:slide,textStyle:"title",text:claim});
const materials = [
  {name:"shell",finish:"enamel",color:"#dfe3e7"},
  {name:"concrete",finish:"stone",color:"#bdb8ae"},
  {name:"steel",finish:"steel"},
  {name:"rotor",color:"#a7afb7",roughness:0.35},
  {name:"liquid",color:"#7db8e3",roughness:0.15,coat:0.4},
  {name:"sludge",color:"#6b5a44",roughness:0.95},
  {name:"gravel",color:"#8a8178",roughness:0.95},
  {name:"sand",color:"#e0c992",roughness:0.9},
  {name:"pipe",finish:"steel",color:"#9aa3ab"},
  {name:"flow",color:"#e0452b",roughness:0.35}
];
const parts = [];
const add = (name,material,shape,at,options={}) => parts.push({name,material,shape,at,...options});
const r1 = v => Math.round(v*10)/10;
const wall = 1.5, turn = angle-270;
const width = stations.reduce((sum,s) => sum+s.size[0],0)+gap*(stations.length-1);
let x = -width/2;
const route = [];
stations.forEach(s => {
  const [w,d,h] = s.size, cx = r1(x+w/2), level = r1(h*s.fill);
  x += w+gap;
  let floor = wall, inside = `${s.name} contents`, top;
  if (s.form==="box") {
    add(s.name,"concrete",{kind:"boolean",op:"subtract",shapes:[{kind:"box",size:[w,d,h]},
      {kind:"box",size:[w-2*wall,d-2*wall,h],at:[0,0,wall]},{kind:"box",size:[w+2,d/2+1,h+2],at:[0,-d/4-0.5,0]}]},[cx,0,h/2]);
    (s.layers??[]).forEach(m => {
      const t = r1((level-wall)*(s.layers.length>1?0.32:0.16));
      add(`${s.name} ${m}`,m,{kind:"box",size:[w-2*wall,d/2-wall,t]},[cx,r1(d/4-wall/2),r1(floor+t/2)]);
      floor += t; inside = `${s.name} ${m}`;
    });
    top = [0,0,r1((level-floor)/2)];
    if (s.layers) top = [0,-r1((d/2-wall)/2),0];
    add(`${s.name} contents`,"liquid",{kind:"box",size:[w-2*wall,d/2-wall,r1(level-floor)]},[cx,r1(d/4-wall/2),r1((level+floor)/2)]);
    if (s.bars) add(`${s.name} bars`,"steel",{kind:"box",size:[1,d/2-wall,h-wall]},[r1(cx-w/2+5),r1(d/4-wall/2),r1(wall+(h-wall)/2)],{repeat:{count:s.bars,step:[3.5,0,0]}});
    if (s.bars) { inside = `${s.name} bars`; top = undefined; }
  } else if (s.form==="drum") {
    const R = d/2;
    add(s.name,"shell",{kind:"lathe",profile:[[0,0],[0,R],[w,R],[w,0]],wall,sweep:180,segments:48},[r1(cx-w/2),0,R],{rotate:[0,90,0]});
    add(`${s.name} contents`,"rotor",{kind:"cylinder",radius:R-wall-1,height:1.2,segments:32},[r1(cx-w/2+4),0,R],{rotate:[0,90,0],repeat:{count:Math.floor((w-6)/3),step:[3,0,0]}});
    floor = R*0.4;
  } else if (s.form==="tower") {
    const R = w/2;
    add(s.name,"concrete",{kind:"lathe",profile:[[0,R],[h*0.55,R*0.62],[h,R*0.72]],wall,sweep:180,segments:64},[cx,0,0],{rotate:[0,0,turn]});
    add(`${s.name} contents`,"liquid",{kind:"cylinder",radius:R-wall,height:3,segments:48},[cx,0,1.5]);
  } else {
    const R = w/2, cone = s.form==="hopper" ? r1(h*0.3) : 0;
    const outside = cone ? [[0,2],[cone,R],[h,R]] : [[0,R],[h,R]];
    add(s.name,"shell",{kind:"lathe",profile:[[0,0],...outside],wall,sweep:180,segments:64},[cx,0,0],{rotate:[0,0,turn]});
    const fill = cone ? [[wall,0],[wall,0.8],[cone+wall,R-wall],[level,R-wall]] : [[wall,0],[wall,R-wall],[level,R-wall]];
    top = [0,r1((R-wall)/2),level];
    add(`${s.name} contents`,"liquid",{kind:"lathe",profile:[...fill,[level,0]],sweep:180,segments:64},[cx,0,0],{rotate:[0,0,turn]});
    if (cone) add(`${s.name} legs`,"steel",{kind:"cylinder",radius:1,height:cone,segments:12},[r1(cx+R*0.75),0,r1(cone/2)],{repeat:{count:4,turn:90,center:[cx,0,0]}});
  }
  route.push({cx,w,level,floor,inside,top});
});
const low = r1(Math.max(3+Math.max(...route.map(s => s.floor)),0.45*Math.min(...route.map(s => s.level))));
route.slice(1).forEach((b,i) => {
  const a = route[i];
  add(`Pipe ${i+1}`,"pipe",{kind:"tube",points:[[r1(a.cx+a.w/2-wall),0,low],[r1(b.cx-b.w/2+wall),0,low]],radius:2.2,segments:20},[0,0,0]);
});
const ends = [r1(route[0].cx-route[0].w/2-12),r1(route.at(-1).cx+route.at(-1).w/2+16)];
add("Flow","flow",{kind:"arrow",points:[[ends[0],-3,low],[ends[1],-3,low]],radius:1.2,head:8},[0,0,0]);
const pins = stations.map((s,i) => ({on:route[i].inside,...(route[i].top?{at:route[i].top}:{}),label:s.label}));
insert({kind:"block",block:"figure",parent:slide,parts,pins,camera:{azimuth:angle,elevation:30},
  studio:{materials,ground:0.5,exposure:1.05}});
```
