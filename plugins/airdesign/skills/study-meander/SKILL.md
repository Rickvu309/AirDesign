---
name: study-meander
description: "Run this to show how a river meander erodes, deposits and cuts off an oxbow lake."
---

# Meander and oxbow lake

The fastest water swings to the outside of each bend, so it erodes a steep river cliff there and drops sand on the gentle slip-off slope inside. Bends grow until the neck between two of them is narrow, and a flood cuts through it. The old bend is left as an oxbow lake. The end face cuts across a bend: deep outside, shallow inside. Depth is exaggerated.

```
const slide = insert({kind:"slide"});
insert({kind:"text",parent:slide,textStyle:"title",text:"A meander erodes its outer bank until the neck cuts through"});
const materials = [
  {name:"grass",color:"#8db866",roughness:0.85},
  {name:"silt",color:"#a07a52",roughness:0.9},
  {name:"sand",color:"#e2c98f",roughness:0.85},
  {name:"water",color:"#3d86c8",roughness:0.2},
  {name:"lake",color:"#5b9fcf",roughness:0.2},
  {name:"flow",color:"#1d2733",roughness:0.4},
  {name:"cut",color:"#e0401a",roughness:0.4}
];
const parts = [];
const add = (name,material,shape,at=[0,0,0],options={}) =>
  parts.push({name,material,shape,at,...options});
const r1 = v => Math.round(v*10)/10;
const lam = 80, ds = 2, steps = 120, w = 6.5, D = 5.5;
const river = [];
let x = -72, y = 0;
for (let i=0;i<=steps;i++) {
  const s = i*ds, t0 = (45+65*i/steps)*Math.PI/180, k = 2*Math.PI/lam;
  const th = t0*Math.sin(k*s);
  river.push({x,y,th,curl:t0*k*Math.cos(k*s)});
  x += ds*Math.cos(th); y += ds*Math.sin(th);
};
const mid = (Math.min(...river.map(p=>p.y))+Math.max(...river.map(p=>p.y)))/2;
river.forEach(p => { p.y -= mid; });
const bow = [];
const lake = [15,-22], arm = 7;
for (let i=0;i<=26;i++) { const a = (-115+230*i/26)*Math.PI/180; bow.push({x:lake[0]+arm*Math.sin(a),y:lake[1]-arm*Math.cos(a)}); };
const X0 = -20, X1 = river[steps].x, Y0 = -30, Y1 = 28, base = -12;
const near = (line,px,py) => {
  let best = {d:1e9};
  for (let i=0;i<line.length-1;i++) {
    const a = line[i], b = line[i+1], ex = b.x-a.x, ey = b.y-a.y;
    const t = Math.max(0,Math.min(1,((px-a.x)*ex+(py-a.y)*ey)/(ex*ex+ey*ey)));
    const qx = a.x+t*ex, qy = a.y+t*ey, d = Math.hypot(px-qx,py-qy);
    if (d < best.d) best = {d,i,side:Math.sign(ex*(py-a.y)-ey*(px-a.x))||1};
  };
  return best;
};
const kmax = 110*Math.PI/180*2*Math.PI/lam;
const h = (px,py) => {
  let z = 0.4*Math.sin(px/13)*Math.cos(py/11);
  const n = near(river,px,py);
  if (n.d < w) {
    const p = river[n.i], a = Math.min(1,Math.abs(p.curl)/kmax*1.6), out = -n.side*Math.sign(p.curl||1)*n.d/w;
    const tilt = out < 0.5 ? (out+1)/1.5 : (1-out)/0.5;
    z -= D*(a*tilt+(1-a)*(1-out*out));
  };
  const o = near(bow,px,py);
  if (o.d < 4.5) z -= 3*(1-(o.d/4.5)**2);
  return z;
};
const nx = 46, ny = 28, vertices = [], faces = [], id = (i,j) => j*(nx+1)+i;
for (let j=0;j<=ny;j++) for (let i=0;i<=nx;i++) {
  const px = X0+(X1-X0)*i/nx, py = Y0+(Y1-Y0)*j/ny; vertices.push([r1(px),r1(py),r1(h(px,py))]);
};
for (let j=0;j<ny;j++) for (let i=0;i<nx;i++) faces.push([id(i,j),id(i+1,j),id(i+1,j+1),id(i,j+1)]);
const ring = [];
for (let i=0;i<nx;i++) ring.push(id(i,0));
for (let j=0;j<ny;j++) ring.push(id(nx,j));
for (let i=nx;i>0;i--) ring.push(id(i,ny));
for (let j=ny;j>0;j--) ring.push(id(0,j));
const low = ring.map(k => { vertices.push([vertices[k][0],vertices[k][1],base]); return vertices.length-1; });
ring.forEach((k,n) => { const m = (n+1)%ring.length; faces.push([k,low[n],low[m],ring[m]]); });
vertices.push([(X0+X1)/2,(Y0+Y1)/2,base]);
low.forEach((k,n) => faces.push([vertices.length-1,low[(n+1)%low.length],k]));
add("Floodplain","grass",{kind:"mesh",vertices,faces});
const ys = Array.from({length:ny+1},(_,j)=>Y0+(Y1-Y0)*j/ny);
add("Silt","silt",{kind:"extrude",outline:[...ys.map(py=>[r1(py),r1(h(X1,py))]),[Y1,base],[Y0,base]],height:0.5},[X1,0,0],{rotate:[90,0,90]});
const ribbon = (line,half) => {
  const left = [], right = [];
  line.forEach((p,i) => {
    const q = line[Math.min(i+1,line.length-1)], o = line[Math.max(i-1,0)], tx = q.x-o.x, ty = q.y-o.y, l = Math.hypot(tx,ty);
    left.push([r1(p.x-ty/l*half),r1(p.y+tx/l*half)]); right.push([r1(p.x+ty/l*half),r1(p.y-tx/l*half)]);
  });
  return [...left,...right.reverse()];
};
add("River","water",{kind:"extrude",outline:ribbon(river.filter((_,i)=>i>=34&&i%2===0),0.72*w),height:2.6},[0,0,-3.8]);
add("Oxbow lake","lake",{kind:"extrude",outline:ribbon(bow,3.4),height:1.6},[0,0,-2.6]);
const bend = river.slice(91,111);
const sideOf = (p,f) => ({x:p.x-Math.sin(p.th)*f,y:p.y+Math.cos(p.th)*f});
const thalweg = bend.map(p => sideOf(p,-Math.sign(p.curl)*0.45*w*Math.min(1,Math.abs(p.curl)/kmax*2)));
add("Fastest flow","flow",{kind:"arrow",radius:0.7,points:thalweg.filter((_,i)=>i%3===0).map(p=>[r1(p.x),r1(p.y),0.6])});
const apex = river[100], inner = sideOf(apex,Math.sign(apex.curl)*0.7*w), outer = sideOf(apex,-Math.sign(apex.curl)*1.05*w);
add("Point bar","sand",{kind:"sculpt",resolution:40,primitives:[{kind:"ellipsoid",at:[0,0,0],radii:[9,3.2,0.9]}]},[r1(inner.x),r1(inner.y),r1(h(inner.x,inner.y)+0.2)],{rotate:[0,0,r1(apex.th*180/Math.PI)]});
const neckA = river[90], neckB = river[112];
add("Cut through","cut",{kind:"arrow",radius:0.7,points:[[r1(neckA.x),r1(neckA.y),1.5],[r1((neckA.x+neckB.x)/2),r1((neckA.y+neckB.y)/2),2],[r1(neckB.x),r1(neckB.y),1.5]]});
const pins = [
  {on:"Fastest flow",label:"Fastest water swings to the outer bank"},
  {on:"Floodplain",at:[r1(outer.x),r1(outer.y),r1(h(outer.x,outer.y)-0.5)],label:"River cliff: the outer bank erodes"},
  {on:"Point bar",label:"Slip-off slope: sand settles inside"},
  {on:"Cut through",label:"A flood cuts through the narrow neck"},
  {on:"Oxbow lake",label:"Oxbow lake: a bend left behind"},
  {on:"Silt",label:"Section: deep outside, shallow inside"}
];
insert({kind:"block",block:"figure",parent:slide,parts,pins,
  camera:{azimuth:35,elevation:36},studio:{materials,exposure:1.05,ground:0}});
```
