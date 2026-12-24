---
name: archetype-elevation
description: "Run this to draw a 2D wall elevation (mặt đứng nội thất), joinery, a TV or media wall, wardrobe, bed wall, kitchen run or Vietnamese altar wall (bàn thờ). Show fixtures straight on with dimensions, a scale bar and material codes."
---

# Wall elevation

{{deck}}
Run this script in one execute call on a wide deck. For a single elevation, start on the first slide and skip the cover. Use a separate slide for any requested 3D view.
{{page}}
Run this script in one execute call.
{{end}}

{{page}}
On a page, draw on the page you have, leave out any cover, title or new slide, and scale the drawing: its coordinates are for a slide 1920 wide.

{{end}}
Edit the first line. Choose media for a TV, wardrobe for fitted storage, bed for a headboard, run for kitchen cabinets or shrine for an altar wall. Use whole millimetres from the plan. W is the wall width, H the clear height and bay the width at each end. The centre takes the rest. The person is 1700 mm tall. Treat unmeasured sizes as proposals. Match the codes, names and colours to `finish-board`. Check where each leader lands with `screenshot`.

```
const kind="media",W=4200,H=2700,bay=900;
const i=["media","wardrobe","bed","run","shrine"].indexOf(kind);
if(i<0)throw Error("Set kind to media, wardrobe, bed, run or shrine");
const min=[1600,600,1800,1200,1200][i];
for(const [name,n,a,b] of [["H",H,2400,3400],["bay",bay,500,1200],["W",W,2*bay+min,Math.min(5400,2*bay+3000)]])if(!Number.isInteger(n)||n<a||n>b)throw Error("Set "+name+" to whole mm from "+a+" to "+b);
const A=bay,B=W-A,C=B-A,M=W/2,Z=[500,850,500,900,1270][i];
const slides=get().slides,first=slides[0],nodes=get({target:first}).nodes,fresh=slides.length==1&&nodes.length==2&&nodes.map(n=>n.role+n.text).join("|")=="titleUntitled|subtitleSubtitle";
if(fresh){remove({targets:get({target:first}).children});variables({colors:{background:"#fcfaf5",background2:"#eae5dc",text:"#302d26",text2:"#655f54",accent1:"#775c21",accent2:"#6b7259",accent3:"#bf9166"},fonts:{heading:"Spectral",body:"Be Vietnam Pro"}})};
const s=fresh?first:insert({kind:"slide"}),ink="text",fine="text+22",dim="text+45",gray="text2",gold="accent1",oak="accent3+57",stone="background2",sage="accent2",paper="background",nil="none";
const k=Math.min(930/W,760/H),L=840-W*k/2,F=470+H*k/2,X=x=>L+k*x,Y=y=>F-k*y,p=(x,y)=>[X(x),Y(y)];
const paths=[],words=[],path=(d,fill=nil,stroke=fine,strokeWidth=1.6,name="Detail")=>paths.push({d,fill,stroke,strokeWidth,name});
const line=(a,b,c=dim,t=1.5)=>path("M"+a+"L"+b,nil,c,t);
const box=(x,y,w,h,f=paper,n,c=fine,t=1.7)=>path("M"+p(x,y)+"h"+w*k+"v"+(-h*k)+"h"+(-w*k)+"Z",f,c,t,n);
const dot=(x,y,r,f,c=nil,n)=>path("M"+[x-r,y]+"a"+r+","+r+" 0 1 0 "+2*r+",0a"+r+","+r+" 0 1 0 "+(-2*r)+",0Z",f,c,2,n);
const label=(text,x,y,w=96,color=gray,textStyle="caption",align="center",h=36,rotation=0)=>words.push({text:String(text),box:{x:x-w/2,y:y-h/2,w,h},color,textStyle,align,rotation});
const wood=(x,y,w,h,n="Panel")=>{
box(x,y,w,h,oak,n);
let d="";
for(let a=32;a<w;a+=46)d+="M"+p(x+a,y)+"v"+(-h*k);
path(d,nil,"accent3+32",1)};
const pull=(x,y)=>box(x-90,y-9,180,18,gold,"Pull",gold);
const doors=(x,y,w,h,count,knobs=true)=>{
const u=w/count;
for(let j=0;j<count;j++){
const a=x+j*u;
wood(a,y,u,h,"Door");
if(knobs)pull(a+u/2,y+h-75)}};
const top=(x,w)=>box(x,Z-40,w,40,stone,"Stone top",ink,2.4);
const vase=(x,y)=>path("M"+p(x-66,y)+"q"+[-90*k,-120*k]+" "+[30*k,-205*k]+"v"+(-65*k)+"h"+(72*k)+"v"+(65*k)+"q"+[120*k,85*k]+" "+[30*k,205*k]+"Z","accent2+54",sage);
const lamp=x=>{
line(p(x,H),p(x,1610),gold,3);
box(x-25,1550,50,95,gold,"Socket",gold);
dot(X(x),Y(1460),95*k,paper,gold,"Pendant")};
box(0,0,W,H,"accent3+91","Wall",ink,4);
const R=W-A/2;
let wd=[W-160,H-210],st=[W-140,Z-20],mt=[R,Z-115],uses=["Cabinet fronts","Ledge","Drawer pulls"];
if(i==0||i==3){
box(0,0,W,90,fine,"Plinth");
for(const [x,w] of [[0,A],[A,C],[B,A]])doors(x,90,w,Z-130,x==A?Math.ceil(C/600):1);
top(0,W)};
if(i==0){
wood(A,Z,C,H-Z,"Slatted panel");
for(const x of [0,B]){
box(x,Z,A,H-Z,"accent2+83","Bookcase");
for(let j=0;j<5;j++){
const y=Z+(H-Z)*j/5;
if(j)box(x,y,A,30,oak,"Shelf");
if(j==(x?2:1))vase(x+A/2,y+30);
else if(j==3&&x||j==2&&!x)for(let b=0;b<3;b++)box(x+A-380+b*10,y+30+b*47,310-b*20,47,b%2?oak:paper,"Book");
else if(j!=4)for(let b=0;b<4+j%2;b++)box(x+(j%2?A-315:65)+b*49,y+(j?30:0),49,190+[10,65,40,85,25][b],b%2?oak:paper,"Book")}};
const w=Math.min(1450,C-160),h=w*9/16;
box(M-w/2,1200-h/2,w,h,ink,"Screen",ink);
box(M-w/2+22,1222-h/2,w-44,h-44,"text+14");
box(M-390,525,780,62,fine,"Speaker");
wd=[B-130,H-215];uses[0]="Slatted TV panel"};
if(i==1||i==3){
for(const x of [0,B]){
const z=i==1?90:Z;
if(i==1)box(x,0,A,z,fine,"Plinth");
doors(x,z,A,2100-z,2,false);
if(i==1||x)for(const dx of [-45,45])box(x+A/2+dx-10,i==1?910:1050,20,350,gold,"Handle",gold);
doors(x,2100,A,H-2100,2,false)};
if(i==1){
box(A,0,C,90,fine);
const n=Math.ceil(C/1200),u=C/n;
for(let j=0;j<3;j++)for(let b=0;b<n;b++){
const y=90+j*240;
box(A+u*b,y,u,240,oak,"Drawer");pull(A+u*(b+.5),y+120)};
top(A,C);
box(A,Z,C,2100-Z,"accent2+85","Niche");
const r=Math.min(440,C/2-55);
if(C>1450)for(const x of [A+130,B-130])vase(x,Z);
dot(X(M),Y(1475),r*k,paper,gold,"Mirror");
for(const a of [.35,.56])line(p(M-r*a,1475-r*.18),p(M+r*.18,1475+r*a),dim);
doors(A,2100,C,H-2100,Math.ceil(C/550),false);
st=[B-135,Z-20];mt=[B-u/2,690];uses[1]="Dressing shelf"}
else{
doors(A,1550,C,H-1550,Math.ceil(C/550),false);
box(A,Z,C,650,stone,"Splashback");
box(M-275,Z,550,26,paper,"Sink");
path("M"+p(M-90,Z)+"v"+(-275*k)+"a"+[90*k,90*k]+" 0 0 1 "+[180*k,0]+"v"+(70*k),nil,gold,6,"Tap");
box(0,1050,A,540,ink,"Oven");
box(60,1110,A-120,320,fine);
pull(A/2,1510);uses[1]="Worktop"}};
if(i==2){
wood(0,0,W,1250,"Panelling");
box(A,0,C,1100,"accent2+68","Headboard");
for(const x of [A/2,R]){
lamp(x);box(x-230,140,460,320,oak,"Drawer");top(x-230,460);pull(x,355)};
for(const x of [M-760,M+40])box(x,540,720,230,paper,"Pillow");
for(const x of [M-750,M+690])box(x,0,60,90,fine,"Bed leg");
box(M-850,90,1700,510,paper,"Bed");
box(M-870,190,1740,370,"accent2+82","Quilt");
box(M-870,430,1740,125,"accent2+59","Throw");
wd=[W-125,980];st=[R+125,Z-20];mt=[R,355];uses=["Panelling","Bedside tops","Drawer pulls"]};
if(i==4){
wood(A,0,C,H,"Screen");
box(A+125,Z,C-250,H-Z-150,stone,"Stone inset");
box(A,0,C,Z,oak,"Offering table",ink,3);
box(A-35,Z-60,C+70,60,oak,"Cap",ink,3);
doors(A+70,170,C-140,Z-300,4,false);
for(const x of [M-55,M+55])box(x-10,760,20,140,gold,"Pull",gold);
for(const x of [A+260,B-260])vase(x,Z);
box(M-120,Z,240,115,gold,"Bowl");
for(const dx of [-30,0,30])line(p(M+dx,Z+115),p(M+dx,Z+320),fine,2);
wd=[B-65,H-100];st=[B-200,Z+550];mt=[M+55,830];uses=["Timber surround","Stone inset","Cabinet pulls"]};
const person=[[-180,0],[-151,93],[-100,412],[-126,789],[-124,936],[-160,703],[-213,698],[-202,1100],[-146,1380],[-49,1444],[-42,1504],[-94,1564],[-109,1644],[-55,1700],[58,1690],[98,1640],[97,1594],[120,1550],[99,1546],[92,1496],[41,1482],[47,1429],[111,1396],[140,1153],[244,972],[204,931],[83,1090],[110,832],[100,752],[162,449],[186,70],[260,28],[260,0],[109,0],[69,317],[-14,675],[-15,371],[-89,60],[-28,22],[-28,0]];
const px=L-254;
path("M"+person.map(([x,y])=>[px+x*k,Y(y)]).join("L")+"Z",fine,nil,1,"Person");
line([px-75,F],[px+86,F]);
box(0,-60,W,60,ink,"Floor");
let hatch="";
for(let x=0;x<W-60;x+=42)hatch+="M"+p(x,0)+"L"+p(x+60,-60);
path(hatch,nil,"text+60",1,"Floor hatch");
const tick=(x,y)=>line([x-8,y+8],[x+8,y-8],gray,2.4);
for(const x of [0,A,B,W]){
line([X(x),F+25],[X(x),F+([A,B].includes(x)?63:133)]);
tick(X(x),F+52)};
for(const y of [52,122])line([L,F+y],[X(W),F+y]);
for(const x of [0,W])tick(X(x),F+122);
for(const [x,w] of [[0,A],[A,C],[B,A]])label(w,X(x+w/2),F+79);
label(W,X(M),F+149,120,gold,"label");
for(const z of [0,Z,H]){
line([L-10,Y(z)],[L-(z==Z?53:126),Y(z)]);
tick(L-42,Y(z))};
for(const d of [42,114])line([L-d,F],[L-d,Y(H)]);
for(const y of [F,Y(H)])tick(L-114,y);
for(const [z,h] of [[0,Z],[Z,H-Z],[0,H]])label(h,L-(h==H?142:70),Y(z+h/2),86,h==H?gold:gray,h==H?"label":"caption","center",36,-90);
const side=(t,y,c=ink,a="body2",h=44)=>label(t,1620,y,480,c,a,"left",h);
side("WALL ELEVATION    /    mm",100,gold,"label");
side(["Media wall","Wardrobe","Bed wall","Kitchen run","Bàn thờ"][i],185,ink,"title",90);
side(["Open shelves frame the screen.","Full-height storage surrounds a dressing mirror.","Two pendants frame the bed.","Tall units flank the sink.","Confirm the height and placement with the family."][i],302,ink,"body2",130);
for(const [j,[x,y]] of [wd,st,mt].entries()){
const v=432+j*146;
path("M"+p(x,y)+"H"+(X(W)+14)+"L1355,"+v+"H1365",nil,gold,1.7,"Leader");
dot(X(x),Y(y),6,gold,paper);
side(["WD-01","ST-01","MT-01"][j],v,gold,"label");
side(["Oak","Quartz","Brass"][j]+"   /   "+uses[j],v+47)};
side("Check dimensions on site.",964,gray,"caption",86);
draw({parent:s,paths,name:"Wall elevation"});
paths.length=0;
path("M1380,864h"+k*1000+"v12h"+(-k*1000)+"Z",paper,ink,1.5);
path("M1380,864h"+k*500+"v12h"+(-k*500)+"Z",ink,ink,1);
draw({parent:s,paths,name:"Scale bar"});
label("0",1380,902,48);
label("1 m",1380+k*1000,902);
for(const t of words)insert({kind:"text",parent:s,alignV:"center",...t});
s;
```
