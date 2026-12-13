---
name: study-heart
description: "Run this to draw the heart and trace the vessels that carry blood to the lungs and body."
---

# Heart, anterior view

The patient's right is on the left of the slide. Blue marks oxygen-poor blood, including the blood in the pulmonary trunk. The open ends show where the view stops. Trace the two outflows before adding more coronary branches.

```
const slide = insert({kind:"slide"});
insert({kind:"text",parent:slide,textStyle:"title",text:"Blood leaves the heart by two routes"});
const materials = [
  {name:"muscle",color:"#b75444",roughness:0.68},
  {name:"atrium",color:"#9c4240",roughness:0.68},
  {name:"artery",color:"#d33327",roughness:0.68},
  {name:"vein",color:"#406c9d",roughness:0.68},
  {name:"blood",color:"#591c2a",roughness:0.68},
  {name:"dark",color:"#20324b",roughness:0.68},
  {name:"fat",color:"#eaa15e",roughness:0.68}
];
const parts = [];
const add = (name,material,shape,at=[0,0,0],options={}) =>
  parts.push({name,material,shape,at,...options});
const oval = (at,radii,angle=0) => ({kind:"ellipsoid",at,radii,rotate:[0,angle,0]});
const sculpt = (name,material,primitives,blend) =>
  add(name,material,{kind:"sculpt",resolution:36,blend,primitives});
const sections = [
  [-55,2,2,27,7],[-53,8,7,26,7],[-46,18,14,22,6],[-35,28,22,14,4],
  [-19,39,28,6,2],[-4,45,32,0,0],[10,44,31,-2,0],[21,37,26,-2,-1],
  [29,25,19,0,-3],[34,7,6,0,-3]
];
add("Ventricles","muscle",{kind:"loft",sections,segments:72});
sculpt("Right atrium","atrium",[
  oval([-37,1,21],[17,22,24],-12),oval([-29,16,28],[11,12,13],20),
  oval([-22,20,33],[10,7,6],19)
],6);
sculpt("Left atrium","atrium",[
  oval([10,-19,23],[27,16,17]),oval([32,1,25],[11,13,15],-22),
  oval([29,11,29],[8,8,9],-32)
],5);
const tube = (name,material,radius,points) =>
  add(name,material,{kind:"tube",radius,points,segments:20});
const vessel = (name,material,r,points,rotate) => {
  tube(name,material,r*0.98,points);
  const at = points[points.length-1];
  const rim = {kind:"cylinder",radius:r,bore:r*0.76,height:r,bevel:r*0.06};
  add(name+" rim",material,rim,at,{rotate});
  add(name+" lumen",material==="artery"?"blood":"dark",
    {kind:"cylinder",radius:r*0.77,height:r*0.36},at,{rotate});
};
vessel("Superior vena cava","vein",9,[[-38,2,24],[-38,1,51],[-41,1,68]],[0,-10,0]);
tube("Inferior vena cava","vein",9,[[-39,-9,16],[-38,-14,-6],[-36,-14,-26]]);
tube("Aorta","artery",12,[[-9,4,16],[-10,4,44],[-6,2,57],[5,-4,64],
  [19,-14,63],[27,-22,52],[27,-26,28],[24,-29,-24]]);
for (const [name,x,y,z,dx,r] of [
  ["Brachiocephalic trunk",-5,1,58,-9,5.5],["Left common carotid",6,-5,64,1,4],
  ["Left subclavian",18,-14,62,10,4.5]
]) vessel(name,"artery",r,[[x,y,z],[x+dx*0.4,y,z+15],[x+dx,y,z+26]],
  [0,Math.atan(dx*0.6/11)*180/Math.PI,0]);
tube("Pulmonary trunk","vein",10,[[1,19,13],[6,21,30],[13,13,43],[14,2,45]]);
vessel("Left pulmonary artery","vein",7.5,[[12,4,44],[27,0,45],[47,-3,46]],[0,90,0]);
vessel("Right pulmonary artery","vein",7.5,[[14,1,44],[0,-12,46],[-49,-11,46]],[0,-90,0]);
for (const side of [-1,1]) for (const z of [21,32])
  vessel("Pulmonary vein "+side+" "+z,"artery",4.6,[[8,-21,z],[side*48,-18,z]],[0,90*side,0]);
const surface = (z,x) => {
  const i = sections.findIndex(row=>row[0]>=z);
  const a = sections[i-1], b = sections[i];
  const [h,w,d,c,y] = b.map((v,k)=>a[k]+(v-a[k])*(z-a[0])/(b[0]-a[0]));
  return [x,y+d*Math.sqrt(1-((x-c)/w)**2),h];
};
const branch = (name,r,path) => {
  const points = path.map(([z,x])=>surface(z,x));
  const strand = (id,material,w,lift) => {
    const vertices = [], faces = [];
    points.forEach(([x,y,z],i)=>{
      const radius = w*(1-0.93*(i/(points.length-1))**2);
      for (let k=0;k<8;k++) {
        const a = k*Math.PI/4, u = 8*i+k, v = 8*i+(k+1)%8;
        vertices.push([x+radius*Math.cos(a),y+lift*radius+radius*Math.sin(a),z].map(n=>Math.round(n*1000)/1000));
        if (i) faces.push([u-8,u,v,v-8]);
      }
    });
    const last = vertices.length-8;
    for (let k=1;k<7;k++) faces.push([0,k,k+1],[last,last+k+1,last+k]);
    add(id,material,{kind:"mesh",vertices,faces,subdivide:2});
  };
  strand(name+" bed","fat",r*1.9,0.12);
  strand(name,"artery",r,1.55);
};
branch("Anterior interventricular artery",1.65,[[22,10],[11,10],[2,13],[-14,17],[-32,24],[-47,28],[-53,29]]);
branch("Right coronary artery",1.7,[[25,-13],[19,-24],[9,-33],[-3,-37],[-14,-31]]);
branch("Marginal branch",1,[[9,-33],[4,-22],[-11,-13],[-25,0],[-33,10]]);
branch("Diagonal branch",1,[[2,13],[-2,23],[-14,32],[-28,37]]);
branch("Apical branch",0.85,[[-15,17],[-22,25],[-34,31],[-41,32]]);
const pins = [
  {on:"Superior vena cava",label:"Superior vena cava from the upper body"},
  {on:"Right atrium",label:"Right atrium receives returning blood"},
  {on:"Aorta",label:"Aorta to the body"},
  {on:"Pulmonary trunk",label:"Pulmonary trunk to the lungs"},
  {on:"Anterior interventricular artery",label:"Coronary artery feeds heart muscle"}
];
insert({kind:"block",block:"figure",parent:slide,parts,pins,
  camera:{azimuth:93,elevation:16},studio:{materials,shadows:{occlusion:0},exposure:1.1,light:[-0.6,-0.9,0.7],ground:0}});
```
