---
name: archetype-house
description: "Run this for a section through a tube house or townhouse (nhà ống, nhà phố). Draw a whole house or multi-storey home in cross-section through all floors, with party walls, hatched slabs, the stair, a skylight lightwell, the rear garden, the altar room and drying yard, floor levels and each floor's rooms."
---

# Tube house section

{{deck}}
For a renovation pitch, run this script in one execute call on a new wide deck. Show the section on the first slide. Skip the cover. The example replaces only the starter title and subtitle. For a furnished plan use `plan`. For one room use `archetype-room`.
{{page}}
Run this script in one execute call. For a furnished plan use `plan`. For one room use `archetype-room`.
{{end}}

Edit the first lines in metres. W and L give the lot width and depth. The street is left. The stair returns beside the lightwell (giếng trời). The small plan shows the cut between the two party walls. Each floors row gives the storey height, then short front and rear room names in English and Vietnamese. Match the furniture to the names if you change the use, for example to a garage (nhà xe). Draw the street and garden doors, windows and stair returns. Mark each level and give the front and rear floor areas, finishes and access beside the cut. Treat unmeasured dimensions as proposals.

{{page}}
On a page, draw on the page you have, leave out any cover, title or new slide, and scale the drawing: its coordinates are for a slide 1920 wide.

{{end}}
```
const W=4,L=16,garden=3,well=1.8;
const floors=[
[3.6,"Living room","Phòng khách","Kitchen","Bếp"],
[3.3,"Bedroom","Phòng ngủ","Study","Phòng học"],
[3.3,"Bedroom","Phòng ngủ","Bedroom","Phòng ngủ"],
[3.3,"Altar room","Phòng thờ","Drying yard","Sân phơi"]];
if(!(Number.isFinite(W)&&W>=3.5&&W<=5))throw Error("Use W from 3.5 to 5 m");
if(!(Number.isFinite(garden)&&garden>=2.6&&garden<=5))throw Error("Use garden from 2.6 to 5 m");
if(!(Number.isFinite(well)&&well>=1.6&&well<=2.5))throw Error("Use well from 1.6 to 2.5 m");
if(!(Number.isFinite(L)&&L>=+(garden+well+10.9).toFixed(2)&&L<=19))throw Error("Set L from "+(garden+well+10.9).toFixed(2)+" to 19 m");
if(!Array.isArray(floors)||floors.length!=4||floors.some(r=>!Array.isArray(r)||r.length!=5||!Number.isFinite(r[0])||r[0]<3.2||r[0]>3.7||r.slice(1).some(t=>typeof t!="string"||!t.trim())))throw Error("Give floors four rows with a 3.2 to 3.7 m height and four short room names each");
const D=L-garden,H=floors.reduce((z,r)=>z+r[0],0),A=(D-well-3.4)/2+.25,B=A+3.4,C=B+well;
const slides=get().slides,first=slides[0],fresh=slides.length==1&&get({target:first}).nodes.map(n=>n.role+n.text).join("|")=="titleUntitled|subtitleSubtitle";
if(fresh){remove({targets:get({target:first}).children});variables({colors:{background:"#fcfaf5",background2:"#eae5dc",text:"#302d26",text2:"#655f54",accent1:"#775c21",accent2:"#6b7259",accent3:"#bf9166",accent4:"#f8e29c"},fonts:{heading:"Spectral",body:"Be Vietnam Pro"}})};
const s=fresh?first:insert({kind:"slide"}),paths=[],labels=[],ink="text",gray="text2",fine="text+22",dim="text+45",gold="accent1",oak="accent3+68",leaf="accent2",paper="background",sun=fresh?"accent4+28":"accent3+78";
let k=Math.min(960/L,760/H),ox=270,oy=860;
const X=x=>ox+x*k,Y=y=>oy-y*k,p=(x,y)=>[+X(x).toFixed(2),+Y(y).toFixed(2)];
const path=(d,fill="none",stroke=fine,strokeWidth=1.7,name="Detail")=>paths.push({d,fill,stroke,strokeWidth,name});
const line=(x,y,u,v,c=dim,w=1.5)=>path("M"+p(x,y)+"L"+p(u,v),"none",c,w);
const box=(x,y,w,h,f=paper,c=fine,t=1.7,n)=>path("M"+p(x,y)+"L"+p(x+w,y)+"L"+p(x+w,y+h)+"L"+p(x,y+h)+"Z",f,c,t,n);
const cut=(x,y,w,h,n="Slab")=>{
box(x,y,w,h,ink,ink,1,n);
let d="";
for(let t=.13;t<w+h;t+=.14)d+="M"+p(x+Math.max(0,t-h),y+Math.min(t,h))+"L"+p(x+Math.min(t,w),y+Math.max(0,t-w));
path(d,"none","text+54",1.2,n+" hatch")};
const tick=(x,y)=>line(x-.12,y-.12,x+.12,y+.12,gray,2.5);
const tag=(text,x,y,w,color=ink,textStyle="caption",align="center",h=36,rotation=0)=>labels.push({text,box:{x,y,w,h},textStyle,color,align,rotation});
const mark=(t,x,y,w=180,c=gray,a="caption",r=0)=>tag(t,X(x)-w/2,Y(y)-18,w,c,a,"center",36,r);
const m=x=>x.toFixed(2)+" m";
box(B,0,well,H+.23,sun,"none",1,"Lightwell");
path("M"+p(B,H+.23)+"L"+p(C,H+.23)+"L"+p(B,0)+"Z",fresh?"accent4+73":paper,"none");
box(B-.12,H+.17,well+.24,.09,paper,ink,2.5,"Skylight");
for(const x of [B-.12,C])cut(x,H,.12,.17,"Curb");
mark("Skylight",B+well/2,H+.7,160,gold,"label");

const seat=(x,y)=>{box(x,y,.53,.45,oak);box(x,y,.06,.86)};
const table=(x,y,w)=>{for(const a of [x+.08,x+w-.14])box(a,y,.06,.74);box(x,y+.74,w,.08,oak)};
const bed=(x,y)=>{box(x,y,.12,1,oak);box(x+.12,y+.12,2,.28,oak);box(x+.12,y+.4,2,.2);box(x+.16,y+.6,.48,.14);box(x+.79,y+.4,1.35,.25,"accent2+66")};
let z=0;
line(-.54,0,-.54,H);
for(const [i,[h,f,v,r,u]] of floors.entries()){
const top=z+h,b=top-.22;
box(0,z,A,h,i==0?"accent3+90":"accent2+90","none");
if(i!=3)box(C,z,D-C,h,"accent3+90","none");
cut(0,b,i==3?B:A,.22);
cut(C,b,i==3 ? .65:D-C,.22);
if(i==3)box(C,z,.1,b-z,paper,ink,2.5,"Screen");
else if(i)box(C,z,.07,1.1,paper,ink,2,"Guard");
for(const x of [0,D-.2]){
const sill=i==3&&x?1.1:i ? .78 : 0;
if(sill)cut(x,z,.2,sill,"Sill");
if(i==3&&x)continue;
cut(x,z+2.5,.2,b-z-2.5,"Lintel");
if(i)box(x+.05,z+sill,.1,2.5-sill,"accent2+76",ink,2.5,"Window");
else{
box(x+.05,z,.1,2.14,oak,ink,2,x?"Garden door":"Street door");
box(x+.05,z+2.15,.1,.35,paper,ink,2,"Transom");
line(x-.05,z+1,x+.25,z+1,gold,4)};

line(x,z+2.15,x+.2,z+2.15,ink,3.5)};
line(-.72,top,-.08,top);tick(-.54,top);
mark(m(h),-1.75,z+h/2,120);
mark("+"+z.toFixed(2),-1.75,z,120,gold,"label");
mark("0"+(i+1)+"  "+f,A/2+.1,b-.65,A*k-8,ink,"label");
mark(v,A/2+.1,b-1.22,A*k-10);
mark(r,(C+D)/2,b-.65,(D-C)*k-6,ink,"label");
mark(u,(C+D)/2,b-1.22,(D-C)*k-6);
if(i){
for(const level of [z,z+1.02]){
for(const [x,y] of [[A,B+.26],[C-.26,C]]){
line(x,level,y,level,gray,1.8);
paths.at(-1).dash="dash";
}
}
}
if(i<3){
const a=A+2.43;
cut(a,z+h/2-.16,B-a,.16,"Landing");
for(const j of [0,1]){
const x=j?a:A,y=z+j*h/2,dx=j ? -.27 : .27,c=j?ink:dim;
let d="M"+p(x,y);
for(let t=1;t<=10;t++)d+="L"+p(x+(t-1)*dx,y+t*h/20)+(t<10?"L"+p(x+t*dx,y+t*h/20):"");
path(d+"L"+p(x+9*dx,y+h/2-.18)+"L"+p(x,y-.02)+"Z",j?oak:paper,c,2,"Stair");
line(x,y+.94,x+9*dx,y+h/2+.77,c,2);
for(let t=0;t<=9;t+=3)line(x+t*dx,y+(t+1)*h/20,x+t*dx,y+.94+t*(h/2-.17)/9,c,1.4)};
line(a,z+h/2+.77,B,z+h/2+.77,ink,2);line(B,z+h/2+.77,B,z+h/2,ink,2);
}else{mark("Stair",A+1.85,z+1.72,160,gold,"label")};
if(i==0){
box(.65,.12,2.3,.73,oak);box(.65,.18,2.3,.28);for(const x of [.58,2.76])box(x,0,.26,.65);
line(1.8,.18,1.8,.85);
const person=[[0,0],[-.13,0],[.01,.78],[-.02,1.18],[-.14,.88],[-.2,.92],[-.08,1.37],[.04,1.44],[.19,1.42],[.25,1.15],[.41,.97],[.36,.92],[.19,1.07],[.21,.78],[.36,.06],[.46,.02],[.46,0],[.26,0],[.08,.68]];
path("M"+person.map(([x,y])=>p(3.46+x,y)).join("L")+"Z",fine,"none",1,"Person");
path("M"+p(3.43,1.59)+"a"+.126*k+" "+.126*k+" 0 1 0 "+.252*k+" 0a"+.126*k+" "+.126*k+" 0 1 0 "+(-.252*k)+" 0Z",fine,"none");
table(C+.9,z,1.55);seat(C+.39,z);box(D-.86,z,.64,.9,oak);box(D-.9,.9,.7,.08);
line(D-.46,.98,D-.46,1.24,fine,2);line(D-.46,1.24,D-.65,1.24,fine,2);
line(D-.86,.66,D-.22,.66,fine);
}else if(i<3){bed(.75,z);if(i==2)bed(C+.55,z);else{table(C+1,z,1.8);seat(C+.5,z)}}
else{
table(1,z,2);box(1,z+.18,2,.6,oak);box(.9,z+.82,2.2,.1,oak);
for(const x of [1.2,2.7])box(x,z+.92,.09,.26,oak);
box(1.82,z+.92,.36,.16,oak);
for(const x of [1.94,2,2.06])line(x,z+1.08,x,z+1.28,gold);
for(const x of [1.65,2.35])line(x,z+.18,x,z+.78,fine);
line(C+.55,z,C+.55,z+1.29);line(C+2.6,z,C+2.6,z+1.29);line(C+.55,z+1.29,C+2.6,z+1.29);
for(const x of [C+.72,C+1.53])box(x,z+.48,.65,.81,"accent2+75")};
z=top};
mark("Lightwell   /   Giếng trời",B+well/2,H/2,350,gold,"label",-90);
cut(0,-.23,D,.23);
cut(0,-.52,L,.29,"Ground");
box(D,-.23,garden,.23,leaf,"none");
cut(L-.15,0,.15,1.8,"Boundary");
const tree=D+garden/2;
for(const [x,y,r] of [[-.45,2.4,.79],[.41,2.97,.84],[-.27,3.69,.86],[.34,4.14,.64]]){
let d="";
for(let i=0;i<31;i++){const a=i*.203,q=Math.min(garden/3.7,r)*(1+.09*Math.sin(11*a));d+=(i?"L":"M")+p(tree+x+q*Math.cos(a),y+q*Math.sin(a))};
path(d+"Z","accent2+70",leaf,1,"Tree");
line(tree,1.3,tree+x,y,leaf,2)};
line(tree,0,tree,2.2,leaf,5);
for(let i=0;i<11;i++){
const a=D+.4+i*(garden-.7)/11,r=.25+.18*Math.sin(i*4);
path("M"+p(a,0)+"Q"+p(a-.34,r)+ " "+p(a-.21,2*r)+"Q"+p(a+.16,r)+" "+p(a,0)+"Z","accent2+43",leaf,1)};
if(garden*k<160){
mark("Rear",tree,6.08,110,leaf,"label");
mark("garden",tree,5.46,110,leaf,"label");
}else mark("Rear garden",tree,5.5,160,leaf,"label");
mark("Street",-1.72,.78,110);
mark("+"+H.toFixed(2),-1.75,H,120,gold,"label");
line(-.72,0,-.08,0);tick(-.54,0);
for(const x of [0,D,L]){line(x,-.6,x,x==D?-1.18:-2.12);tick(x,-1)};
for(const y of [-1,-1.97])line(0,y,L,y);
tick(0,-1.97);tick(L,-1.97);
mark("House   "+m(D),D/2,-1.43,260);
mark(m(garden),tree,-1.43,120);
mark("Lot   "+m(L),L/2,-2.43,260);
draw({parent:s,paths,name:"Long section"});
paths.length=0;
ox=1296;oy=838;k=Math.min(504/L,158/W);
box(0,0,D,W,"accent2+90");box(D,0,garden,W,"accent2+68");
for(const y of [0,W-.24])cut(0,y,D,.24,"Party wall");
box(B,.24,well,W-1.5,sun,gold);
box(A,.24,3.4,2);
for(let i=0;i<10;i++)line(A+i*.27,.24,A+i*.27,2.24);
line(A,1.24,A+2.43,1.24);
path("M"+p(0,.8)+"L"+p(L,.8),"none",gold,3,"Section line");
paths.at(-1).dash="dash";
for(const x of [.25,L-.25])path("M"+p(x-.26,.8)+"L"+p(x+.26,.8)+"L"+p(x,1.4)+"Z",gold,"none");

const side=(t,y,c=ink,a="body2",h=82)=>tag(t,1296,y,504,c,a,"left",h);
side("TUBE HOUSE   /   "+W+" × "+L+" m",86,gold,"label",36);
const area=length=>((W-.48)*(length-.2)).toFixed(1)+" m²";
side("A stair beside\nthe lightwell",136,ink,"title",144);
side("The flights turn on oak landings. A gallery behind the "+well+" m lightwell connects the rear rooms.",289,ink,"body2",152);
side("Front bay   "+area(A)+"      Rear bay   "+area(D-C),455,gold,"label",42);
side("Street and garden doors below, tall windows above. Terrazzo at entry, oak in the bedrooms.",506,ink,"caption",102);
side("Nhà ống   /   Party walls on both sides",621,gold,"label",40);
side("Dashed lines show the gallery beyond the cut. Confirm heights and openings on site.",902,gray,"caption",102);
draw({parent:s,paths,name:"Party walls and section line"});
paths.length=0;
for(let i=0;i<2;i++)box(i,-.8,1,.16,i?paper:ink,ink,1);
draw({parent:s,paths,name:"Plan scale"});
mark("2 m",3.1,-.75,70);
for(const t of labels)insert({kind:"text",parent:s,alignV:"center",...t});
s;
```
