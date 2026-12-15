---
name: room-spreads
description: "Run these layouts for a project cover, a plan beside a room view, before and after, and a budget by room."
---

# Present the home

Use House wide. On a new unbranded deck set the variables in the cover once. Keep existing colours and fonts with `variables({})`. Set a short section at (120,76), a one-line title at (120,125) and start the body at 238. Write only client-facing words in text and table cells.

## Cover

Read `archetype-room`, `studio-furniture` and `studio-light`. Use the project shell with the shaped sofa, rug, coffee table, curtain and plant. For a window on the left try `studio.room={sun:[-.7,-.25,.5]}`. Use the standing eye in `studio-explain`, starting with a 35 mm lens. Step back until the seat, light source and floor read together. Check the picture.

In the room script keep its parts, studio and camera. In place of the final slide and figure inserts, define the `cover` helper below. Pass it the room figure props, project name, location and short brief including any known limit. Use a line break in a long name. For another view read the saved figure with `get({target}).origin.props`.

```
const cover=({camera,studio,parts},name,place,brief)=>{
const v=variables({colors:{background:"#fcfaf5",background2:"#eae5dc",text:"#302d26",text2:"#655f54",accent1:"#805929",accent2:"#6b7259",accent3:"#bf9166"},fonts:{heading:"Spectral",body:"Be Vietnam Pro"}});
const slide=insert({kind:"slide"});
const at=(x,y,w,h)=>({x,y,w,h});
const say=(textStyle,text,x,y,w,color="text",lines=1)=>insert({parent:slide,kind:"text",textStyle,text,color,box:at(x,y,w,lines*Math.ceil(v["text."+textStyle].fontSize*v["text."+textStyle].lineHeight))});
say("label","INTERIOR CONCEPT",120,100,540,"accent1");
say("display",name,120,350,510,"text",2);
say("body2",place,120,592,490,"text2");
say("caption",brief,120,946,540,"text2");
insert({parent:slide,kind:"block",block:"figure",box:at(626,0,1190,1080),camera,studio,parts});
return slide;
};
```

## Plan beside the room

Reuse the furnished drawing from `plan`. Keep the full plan with dimensions for its own page. Here use just its walls, openings and furniture centred in the left column, preserving scale. Add an ochre dot and pale fan in plan coordinates from the eye toward the seat. Convert centimetres to metres and reverse y for a plan with y down. Place a second view of the same room on the right. Keep labels outside. Name one clear path through the room.

Pass the `spread` helper the locator drawing, room figure props, room name, title and note. Supply the drawing’s paths and viewBox (the plan helper returns it as `view`). Include the camera mark in the paths. Keep one scale by matching the locator box to the viewBox ratio.

```
const spread=({paths,viewBox},{camera,parts,studio},room,title,note)=>{
const slide=insert({kind:"slide"});
const at=(x,y,w,h)=>({x,y,w,h});
const margin=120,planWidth=560,planHeight=600,midY=590;
const text=(textStyle,text,y,color="text")=>insert({kind:"text",parent:slide,textStyle,text,color,box:at(margin,y,1920-2*margin,textStyle==="title"?65:40)});
text("label",room,76,"accent1");
text("title",title,125);
const k=Math.min(planWidth/viewBox[2],planHeight/viewBox[3]);
const w=viewBox[2]*k,h=viewBox[3]*k;
draw({parent:slide,paths,viewBox,box:at(margin+(planWidth-w)/2,midY-h/2,w,h)});
insert({kind:"block",block:"figure",parent:slide,box:at(712,238,1088,698),camera,parts,studio});
text("body2",note,960);
return slide;
};
```

## Before and after

Only with a supplied site photo. Match the actual camera height and location, azimuth, tilt and equivalent lens in the proposed scene. Align two fixed corners and the window sill. Crop the photo to the same 3:2 field as the standing view. Allow for the figure inset on every edge. Pass the `compare` helper the upload hash or supplied URL and the calibrated figure props. Check both crops in a screenshot. If registration is uncertain, label the view approximate. Without the photo show the proposal alone.

```
const compare=(image,{camera,studio,parts})=>{
const v=variables({});
const slide=insert({kind:"slide"});
const at=(x,y,w,h)=>({x,y,w,h});
const say=(textStyle,text,x,y,w,color="text",lines=1)=>insert({parent:slide,kind:"text",textStyle,text,color,box:at(x,y,w,lines*Math.ceil(v["text."+textStyle].fontSize*v["text."+textStyle].lineHeight))});
say("label","LIVING ROOM",120,76,660,"accent1");
say("title","The chaise catches the afternoon sun",120,125,1680);
const inset=6,top=276,width=822,height=width*2/3,right=978;
insert({kind:"picture",parent:slide,fill:{image},fit:"fill",box:at(120,top,width,height)});
insert({kind:"block",block:"figure",parent:slide,box:at(right-inset,top-inset,width+2*inset,height+2*inset),camera,parts,studio});
say("label","Before  /  Existing room",120,861,width,"accent1");
say("label","After  /  Proposed view",right,861,width,"accent1");
return slide;
};
```

## Budget by room

These figures show an illustrative allocation. Use the actual room names and costs. When the brief gives only a limit, propose a clearly labelled split within it and separate the reserve. Never present the limit as a quote. Use null for an unknown amount. Give known inclusions, exclusions and the pricing date. Tie the next decision to what still needs checking.

```
const v=variables({});
const slide=insert({kind:"slide"});
const at=(x,y,w,h)=>({x,y,w,h});
const say=(textStyle,text,x,y,w,color="text",lines=1)=>insert({parent:slide,kind:"text",textStyle,text,color,box:at(x,y,w,lines*Math.ceil(v["text."+textStyle].fontSize*v["text."+textStyle].lineHeight))});
say("label","ROOM BUDGET",120,76,600,"accent1");
say("title","The kitchen and living room take priority",120,125,1680);
const costs=[["Living room",155,"Sofa, oak wall, lighting and rug"],["Kitchen",165,"Cabinets, island and stools"],["Main bedroom",87,"Bed, bedside tables and wardrobe"],["Guest room",57,"Daybed, desk and storage"],["Bathroom",55,"Shower, tile and fittings"],["Hall",21,"Flooring and lighting"],["Reserve",60,"Site changes and price increases"]];
const complete=costs.every(row=>Number.isFinite(row[1]));
const total=costs.reduce((v,row)=>v+(Number.isFinite(row[1])?row[1]:0),0);
insert({kind:"block",parent:slide,block:"table",box:at(120,262,1170,640),title:"",rows:[["Room","Million VND","What it covers"],...costs.map(([k,n,t])=>[k,Number.isFinite(n)?String(n):"Pending",t]),[complete?"Total":"Subtotal",String(total),""]]});
say("label","SCOPE",1370,308,430,"accent1");
say("body2","Includes fitting and delivery. Your appliances stay.",1370,369,430,"text",3);
say("label","NEXT STEP",1370,655,430,"accent1");
say("body2","Approve the layout for a site visit and quotes.",1370,715,430,"text",3);
say("caption","Illustrative allowances. Design fees and VAT are excluded.",120,963,1630,"text2");
```
