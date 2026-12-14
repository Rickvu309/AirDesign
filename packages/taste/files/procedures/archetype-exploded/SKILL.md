---
name: archetype-exploded
description: "Run this for a product with no recipe of its own: an exploded view or teardown that pulls its covers, screen, board, battery and base apart on one axis, each layer labelled."
---

# Exploded product

An archetype: one product pulled apart into its layers, back to front, each with a label. The sample is a smart thermostat. Each `layer` becomes a group that travels `gap` further in `direction` than the one before at `apart` 1, so the stack opens like a fan and every layer stays visible. `apart:0` shows it assembled.

## Silhouette first

Draw the main body before any detail, so the figure reads as your subject from its outline alone. Walk 6 to 10 points down one side: [z, radius] for a `lathe` (a round body), or [x, y] around a flat body for an `extrude`. Render it, fix the outline until it reads, then build the example below around that part. The step below traces the thermostat: a domed base and a chamfered dial, each a `lathe`.

```
const slide = insert({kind:"slide"});
insert({kind:"text",parent:slide,textStyle:"title",text:"A smart thermostat is a dial on a domed base"});
const parts = [
  {name:"Base",material:"Shell",shape:{kind:"lathe",profile:[[0,0],[0,42],[4,42],[8,38],[12,30],[12,0]],segments:72}},
  {name:"Dial",material:"Dial",shape:{kind:"lathe",profile:[[0,0],[0,40],[2,42],[12,42],[14,39],[15,30],[15,0]],segments:72},at:[0,0,12]}
];
insert({kind:"block",block:"figure",parent:slide,parts,pins:[{on:"Base",label:"Base"},{on:"Dial",label:"Dial"}],
  camera:{azimuth:-58,elevation:28},studio:{materials:[{name:"Shell",finish:"plastic",color:"#f1f1ee"},{name:"Dial",finish:"aluminum"}]}});
```

Change these to make your product:

- Rename the layers from the back or bottom to the front or top. Each item is `[part, material, shape, at, more]`, with `at` where it sits when assembled.
- Use a `box` with `size:[w,d,h]` for a flat rectangular product, a `loft` for a shaped shell, `print` for words on a screen or key.
- Raise `gap` until no layer hides the next. For a tall product use `direction:[0,0,1]` and a wide one `[1,0,0.32]`.
- Copy the slide with `pose:{apart:0}` and a `smartMove` transition to show it assembled.
- Keep one pin per layer, written as what that layer does.

```
const size=84;
const gap=60;
const apart=1;
const direction=[1,0,0.32];
const angle=-58;
const slide=insert({kind:"slide"});
insert({kind:"text",parent:slide,textStyle:"title",text:"A smart thermostat is six layers stacked behind one dial"});
const materials=[
{name:"Shell",finish:"plastic",color:"#f1f1ee"},
{name:"Dial",finish:"aluminum",pattern:{kind:"knurl",pitch:1.2,bump:0.5}},
{name:"Glass",finish:"glass",color:"#cfe6f2"},
{name:"Screen",color:"#11161c",roughness:0.25},
{name:"Board",color:"#1f6b4a",roughness:0.55},
{name:"Chip",color:"#24282d",roughness:0.4},
{name:"Metal",finish:"steel"},
{name:"Copper",finish:"copper"}];
const parts=[];
const groups=[];
const layers=[];
const r=size/2;
const layer=(name,label,items)=>{
const at=layers.length;
layers.push(name);
groups.push({name:name+" layer",apart:direction.map(d=>Math.round(d*gap*at*100)/100)});
for (const [part,material,shape,place=[0,0,0],more={}] of items) parts.push({name:part,material,shape,at:place,group:name+" layer",...more});
pins.push({on:items[0][0],label});
};
const pins=[];
const disc=(radius,height,more={})=>({kind:"cylinder",radius,height,segments:72,...more});
layer("Wall plate","Wall plate screws to the wall box",[
["Wall plate","Shell",disc(r,3),[0,0,1.5]],
["Screw left","Metal",{kind:"fastener",form:"socket screw",size:"M4",length:10,thread:false},[-r*0.62,0,3]],
["Screw right","Metal",{kind:"fastener",form:"socket screw",size:"M4",length:10,thread:false},[r*0.62,0,3]]]);
layer("Base","Base holds the wire terminals",[
["Base","Shell",disc(r*0.86,10),[0,0,8]],
["Terminals","Copper",{kind:"fastener",form:"hex bolt",size:"M3",length:4,thread:false},[-15,r*0.45,13],{repeat:{count:6,step:[6,0,0]}}]]);
layer("Circuit board","Circuit board with the temperature sensor",[
["Circuit board","Board",disc(r*0.8,1.6),[0,0,16]],
["Processor","Chip",{kind:"box",size:[12,12,2]},[-8,4,17.6]],
["Radio","Chip",{kind:"box",size:[9,7,1.6]},[12,-6,17.6]],
["Connector","Chip",{kind:"box",size:[16,4,4]},[-4,r*0.55,18.8]],
["Sensor","Metal",disc(2.5,3),[0,-r*0.6,18]]]);
layer("Battery","Battery keeps the clock running",[
["Battery","Metal",disc(r*0.34,6),[0,0,22]]]);
layer("Display","Round display",[
["Display","Screen",disc(r*0.7,2.4),[0,0,27],{print:[{text:"21",size:9,at:[0,0,1.3],facing:"+z",turn:28,color:"#f3f4f6"}]}],
["Setpoint ring","Copper",{kind:"torus",radius:r*0.56,tube:0.9,sweep:250,segments:72},[0,0,28.4]]]);
layer("Dial","Dial and cover glass turn to set the temperature",[
["Dial","Dial",disc(r,14,{bore:r*0.78}),[0,0,33]],
["Cover glass","Glass",disc(r*0.8,1.6),[0,0,39]]]);
insert({kind:"block",block:"figure",parent:slide,parts,groups,pins,pose:{apart},camera:{azimuth:angle,elevation:28},
studio:{materials,ground:0.35,exposure:1.1,environment:{preset:"softbox",rotation:30,intensity:1.2},
shadows:{softness:0.5,occlusion:0.8,radius:18}}});
```
