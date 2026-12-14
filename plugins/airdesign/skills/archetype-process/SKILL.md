---
name: archetype-process
description: "Run this to draw any industrial process as stations in order, such as a treatment works, power station, refinery, digester, mill, factory or production line: cut-open tanks, baths, rollers, belts and reels, with the liquid piped between them or a solid sheet, bar or parts running through every station, one flow arrow and each stage labelled."
---

# Process archetype

Use this when no recipe draws your subject and a material or energy passes through stations in order. Each station is cut open on the side facing the camera, and one arrow runs through every station in order. The example dyes cloth: a solid sheet runs through every station and changes colour as it goes.

## Silhouette first

Draw the main body before any detail, so the figure reads as your subject from its outline alone. Walk 6 to 10 points down one side: [z, radius] for a `lathe` (a round body), or [x, y] around a flat body for an `extrude`. Render it, fix the outline until it reads, then build the example below around that part. The step below traces one station: a hopper and the pipe that leaves it.

```
const slide = insert({kind:"slide"});
insert({kind:"text",parent:slide,textStyle:"title",text:"A hopper narrows into the pipe that feeds the line"});
const parts = [
  {name:"Hopper",material:"shell",shape:{kind:"lathe",profile:[[0,0],[0,4],[16,20],[44,20],[45,22],[48,22],[48,0]],segments:64},at:[0,0,10]},
  {name:"Outlet",material:"pipe",shape:{kind:"tube",points:[[0,0,11],[0,0,4],[6,0,0],[30,0,0]],radius:3}}
];
insert({kind:"block",block:"figure",parent:slide,parts,pins:[{on:"Hopper",label:"Hopper"},{on:"Outlet",label:"Outlet pipe"}],
  camera:{azimuth:232,elevation:30},studio:{materials:[{name:"shell",finish:"enamel",color:"#dfe3e7"},{name:"pipe",finish:"steel",color:"#9aa3ab"}]}});
```

Change these to make your subject:

- `claim`: the title, one sentence that names the stages.
- `product`: what passes through. `"sheet"` (paper, cloth, foil, glass, strip), `"bar"` (rod, wire, log, beam) or `"parts"` (bottles, loaves, boards) for a solid product that runs through the stations on one line. `"none"` for only a liquid or gas (water, oil, steam): pipes join the stations and the arrow runs through their contents.
- `across`: [width, thickness] of the sheet or bar, or the size of each part. `line`: the height it runs at. A station's own `across` changes it there, as when a strip thins.
- `stations`: one entry per stage, in flow order. `form` is `box` (a basin, bath, oven or furnace), `tank` (an upright cylinder), `hopper` (a tank with a cone base), `drum` (a lying cylinder with rotor discs, for a turbine, pump or kiln), `tower` (a cooling tower), `rolls` (a pair of rollers that press the product; with `count`, a row of cylinders it runs over and under), `belt` (a conveyor or forming table) or `reel` (it winds into a roll). `size` is [length along the flow, depth, height]. `stage` names the product's material in that station, so it changes as it goes; leave it out where only liquid is held, and a pipe feeds the next station. `holds` is the contents material (default `liquid`) and `fill` its level from 0 to 1. `layers` stacks bed materials on a box floor, bottom first. `bars` adds a screen. `label` names the stage and what happens there.
- `materials`: add one for each stage and layer you name.
- Keep five to seven stations, so the labels stay readable.

```
const claim = "Cotton cloth is washed, dyed, squeezed and dried in one pass, then wound into a roll";
const product = "sheet";
const across = [24,0.8];
const line = 12;
const stations = [
  {name:"Wash bath",form:"box",size:[40,34,22],fill:0.75,stage:"raw cloth",label:"Washing: hot water lifts out the starch"},
  {name:"Dye bath",form:"box",size:[44,34,22],fill:0.75,holds:"dye",stage:"dyed cloth",label:"Dyeing: the cloth soaks up indigo dye"},
  {name:"Squeeze rolls",form:"rolls",size:[14,30,24],count:1,stage:"dyed cloth",label:"Squeezing: rubber rolls press out the dye"},
  {name:"Drying cans",form:"rolls",size:[48,30,26],count:3,stage:"dry cloth",label:"Drying: steam-heated cans dry the cloth"},
  {name:"Winder",form:"reel",size:[24,30,22],stage:"dry cloth",label:"Winding: the finished cloth rolls up"}
];
const gap = 8;
const angle = 232;
const slide = insert({kind:"slide"});
insert({kind:"text",parent:slide,textStyle:"title",text:claim});
const materials = [
  {name:"shell",finish:"enamel",color:"#dfe3e7"},
  {name:"concrete",finish:"stone",color:"#bdb8ae"},
  {name:"steel",finish:"steel"},
  {name:"rotor",color:"#a7afb7",roughness:0.35},
  {name:"liquid",color:"#7db8e3",roughness:0.15,coat:0.4},
  {name:"dye",color:"#2c3f8f",roughness:0.15,coat:0.4},
  {name:"raw cloth",color:"#e8dcc0",roughness:0.9},
  {name:"dyed cloth",color:"#1f2f6b",roughness:0.6},
  {name:"dry cloth",color:"#6f8fd8",roughness:0.9},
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
  const [w,d,h] = s.size, cx = r1(x+w/2), level = r1(h*(s.fill??0)), holds = s.holds??"liquid";
  const left = x;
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
    if (level>floor) add(`${s.name} contents`,holds,{kind:"box",size:[w-2*wall,d/2-wall,r1(level-floor)]},[cx,r1(d/4-wall/2),r1((level+floor)/2)]);
    else inside = s.name;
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
    add(`${s.name} contents`,holds,{kind:"cylinder",radius:R-wall,height:3,segments:48},[cx,0,1.5]);
  } else if (s.form==="rolls") {
    const n = s.count??1, step = w/n, R = r1(Math.min(step/2-0.5,(h-line)/2,(line-1)/2)), lift = across[1]/2+R;
    const spots = n>1 ? [...Array(n)].map((_,k) => [r1(left+step*(k+0.5)),k%2?-lift:lift]) : [[cx,lift],[cx,-lift]];
    spots.forEach(([rx,dz],k) => add(`${s.name} roll ${k+1}`,"steel",{kind:"cylinder",radius:R,height:across[0]+2,segments:40},[rx,0,r1(line+dz)],{rotate:[90,0,0]}));
    add(`${s.name} frame`,"shell",{kind:"box",size:[w,2,r1(line+lift+R+2)]},[cx,r1(across[0]/2+3),r1((line+lift+R+2)/2)]);
    inside = `${s.name} roll 1`;
  } else if (s.form==="belt") {
    add(s.name,"steel",{kind:"box",size:[w,across[0]+2,1.2]},[cx,0,r1(line-across[1]/2-0.6)]);
    add(`${s.name} legs`,"shell",{kind:"box",size:[w-4,2,r1(line-2)]},[cx,r1(across[0]/2+2),r1(line/2-1)]);
  } else if (s.form==="reel") {
    const R = r1(Math.min(w,h)/2-1);
    add(s.name,s.stage??"steel",{kind:"cylinder",radius:R,height:across[0],segments:48},[cx,0,r1(line+R)],{rotate:[90,0,0]});
    add(`${s.name} stand`,"shell",{kind:"box",size:[6,2,r1(line+R)]},[cx,r1(across[0]/2+2),r1((line+R)/2)]);
    inside = s.name;
  } else {
    const R = w/2, cone = s.form==="hopper" ? r1(h*0.3) : 0;
    const outside = cone ? [[0,2],[cone,R],[h,R]] : [[0,R],[h,R]];
    add(s.name,"shell",{kind:"lathe",profile:[[0,0],...outside],wall,sweep:180,segments:64},[cx,0,0],{rotate:[0,0,turn]});
    const fill = cone ? [[wall,0],[wall,0.8],[cone+wall,R-wall],[level,R-wall]] : [[wall,0],[wall,R-wall],[level,R-wall]];
    top = [0,r1((R-wall)/2),level];
    add(`${s.name} contents`,holds,{kind:"lathe",profile:[...fill,[level,0]],sweep:180,segments:64},[cx,0,0],{rotate:[0,0,turn]});
    if (cone) add(`${s.name} legs`,"steel",{kind:"cylinder",radius:1,height:cone,segments:12},[r1(cx+R*0.75),0,r1(cone/2)],{repeat:{count:4,turn:90,center:[cx,0,0]}});
  }
  if (product!=="none" && s.stage) {
    const [pw,pt] = s.across??across, end = s.form==="reel" ? cx : (s===stations.at(-1) ? left+w : left+w+gap), len = r1(end-left);
    const piece = `${s.name} ${product}`;
    if (product==="parts") add(piece,s.stage,{kind:"box",size:[pw/2,pw/2,pt]},[r1(left+pw/4+1),0,r1(line+pt/2)],{repeat:{count:Math.max(1,Math.floor(len/pw)),step:[pw,0,0]}});
    else add(piece,s.stage,{kind:"box",size:[len,product==="bar"?pt:pw,pt]},[r1(left+len/2),0,line]);
    if (s.form!=="reel" && s.form!=="rolls") { inside = piece; top = product==="parts" ? undefined : [r1(w/2-len/2),-r1(pw/4),r1(pt/2)]; }
  }
  route.push({cx,w,level,floor,inside,top,solid:product!=="none" && !!s.stage});
});
const low = r1(Math.max(3+Math.max(...route.map(s => s.floor)),0.45*Math.min(...route.map(s => s.level||line))));
route.slice(1).forEach((b,i) => {
  const a = route[i];
  if (!a.solid) add(`Pipe ${i+1}`,"pipe",{kind:"tube",points:[[r1(a.cx+a.w/2-wall),0,low],[r1(b.cx-b.w/2+wall),0,low]],radius:2.2,segments:20},[0,0,0]);
});
const front = -r1(across[0]/2+3), first = route.findIndex(s => s.solid);
const ends = [r1(route[0].cx-route[0].w/2-12),r1(route.at(-1).cx+route.at(-1).w/2+16)];
const path = first<0 ? [[ends[0],-3,low],[ends[1],-3,low]] : first===0 ? [[ends[0],front,line],[ends[1],front,line]]
  : [[ends[0],-3,low],[r1(route[first].cx-route[first].w/2-gap),-3,low],[r1(route[first].cx-route[first].w/2),front,line],[ends[1],front,line]];
add("Flow","flow",{kind:"arrow",points:path,radius:1.2,head:8},[0,0,0]);
const pins = stations.map((s,i) => ({on:route[i].inside,...(route[i].top?{at:route[i].top}:{}),label:s.label}));
insert({kind:"block",block:"figure",parent:slide,parts,pins,camera:{azimuth:angle,elevation:30},
  studio:{materials,ground:0.5,exposure:1.05}});
```
