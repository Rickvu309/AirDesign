---
name: mood-board
description: "Run this for a mood board with a colour palette and a furnished room view."
---

# Mood board

Lead with one idea. For a wide House deck use the study below when no photos came with the brief. Keep existing branding by using `variables({})` in a styled deck. Adapt the objects and words to the room.

```
const v=variables({colors:{background:"#fcfaf5",background2:"#eae5dc",text:"#302d26",text2:"#655f54",accent1:"#805929",accent2:"#6b7259",accent3:"#bf9166"},fonts:{heading:"Spectral",body:"Be Vietnam Pro"}});
const slide=insert({kind:"slide"});
const at=(x,y,w,h)=>({x,y,w,h});
const say=(textStyle,text,x,y,w,color="text",lines=1)=>insert({parent:slide,kind:"text",textStyle,text,color,box:at(x,y,w,lines*Math.ceil(v["text."+textStyle].fontSize*v["text."+textStyle].lineHeight))});
say("label","MOOD BOARD",120,76,600,"accent1");
say("title","Oak, linen and clay",120,125,910);
const materials=[["Oak","#b28760","wood"],["Linen","#eee3cf","fabric"],["Clay","#994c31","stone"],["Brass","#bd9960"],["Leather","#673b2a","leather"],["Plaster","#e9dfd0","stone"]].map(([name,color,kind])=>({name,color,roughness:name==="Brass"?0.32:0.83,metalness:name==="Brass"?0.9:0,...(kind?{pattern:{kind,pitch:kind==="wood"?15:0.35,strength:0.56,bump:0.48}}:{})}));
const slab=(material,place,size,turn)=>({name:material,material,at:place,shape:{kind:"box",size,bevel:0.28},rotate:[0,0,turn]});
const parts=[
slab("Plaster",[-14,7,1],[38,34,2],0),
slab("Oak",[8,4,3.4],[39,28,2.8],-7),
slab("Linen",[-13,-11,5.6],[26,21,1.6],6),
slab("Leather",[6,-13,6.8],[16,14,0.8],-9),
{name:"Handle",material:"Brass",at:[-2,-12,8],shape:{kind:"cylinder",radius:0.8,height:25,segments:48},rotate:[0,90,-9]},
{name:"Vase",material:"Clay",at:[15,6,4.8],shape:{kind:"lathe",segments:72,profile:[[0,0],[0,4],[2,5],[6,6],[10,5.2],[13,2.8],[16,2.8]],wall:0.5}},
];
insert({kind:"block",block:"figure",parent:slide,box:at(712,52,1088,976),camera:{azimuth:-88,elevation:63,zoom:1},parts,studio:{materials,light:[-0.7,-0.3,0.68],ground:0.42,exposure:1.03,shadows:{softness:0.6,occlusion:0.9}}});
for (const [j,[topic,copy]] of [["Underfoot","Wide oak boards run under the bed."],["At the window","Linen softens the light at the bedside."],["Within reach","Chestnut leather and a clay vase pick up the warm grain."]].entries()) {
say("label",topic,120,238+j*216,490,"accent1");
say("body2",copy,120,289+j*216,530,"text",2);
};
say("caption","Material study in 3D",120,967,510,"text2");
```

For a colour palette, carry the sample colours through in order of area. Name the colour and where it goes. Keep codes beside the samples on a separate palette if requested. For the room itself, read `archetype-room`, `studio-light` and `studio-furniture`. Face the headboard straight on. Show a real `bed`, draped duvet, two lamps and a low rug. Repeat the linen, oak and clay in that view.

## With photos

Use only supplied or linked images. Read `show-the-real-thing`. Pass the local `mood` helper an array of eight uploaded hashes or supplied URLs and a credit line. Put the room first, a tall detail next, then six choices. Adapt the six names. Credit precedents as references. With fewer images enlarge the room and use a smaller `picture-grid` or one detail. Never leave an empty tile.

```
const mood=(images,credit)=>{
const v=variables({});
const slide=insert({kind:"slide"});
const at=(x,y,w,h)=>({x,y,w,h});
const say=(textStyle,text,x,y,w,color="text",lines=1)=>insert({parent:slide,kind:"text",textStyle,text,color,box:at(x,y,w,lines*Math.ceil(v["text."+textStyle].fontSize*v["text."+textStyle].lineHeight))});
say("label","MOOD BOARD",120,76,540,"accent1");
say("title","Light through linen",120,125,1640);
const [room,detail,...choices]=images;
const photo=(image,x,w)=>insert({kind:"picture",parent:slide,fit:"fill",fill:{image},box:at(x,246,w,688)});
photo(room,120,594);
photo(detail,730,276);
const tiles=["Window seat","Oak slats","Low table","Low sofa","Oak panels","Indoor tree"].map((label,i)=>({picture:choices[i],label}));
insert({kind:"block",parent:slide,block:"picture-grid",title:"",box:at(1022,238,778,696),tiles});
say("caption",credit,120,972,1680,"text2");
return slide;
};
```
