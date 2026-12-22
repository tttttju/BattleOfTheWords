import * as T from 'three';

// Half-width, height and depth of each cross-section relative to the head joint.
// The narrowing under the cheeks forms the neck without a separate head shell.
const profile=new T.CatmullRomCurve3([
  [.001,-1.596,.001],[.45,-1.56,.43],[.78,-1.41,.717],[.954,-1.14,.873],
  [.973,-.88,.89],[.9,-.67,.807],[.845,-.531,.764],[1.023,-.412,.873],
  [1.16,-.23,.963],[1.174,-.06,.988],[1.12,.13,.983],[1.024,.336,.917],
  [.936,.572,.84],[.75,.848,.706],[.483,1.036,.461],[.232,1.106,.22],[.001,1.132,.001]
].map(p=>new T.Vector3(...p)));
const soft=T.MathUtils.smoothstep;
function falloff(x,y,w,h){return Math.exp(-((x/w)**2+(y/h)**2));}
export function silhouette(){
  const cols=100, rows=76;
  const geo=new T.PlaneGeometry(1,1,cols,rows);
  const p=geo.attributes.position, colors=[];
  for(let j=0;j<=rows;j++){
    const {x:width,y,z:depth}=profile.getPoint(1-j/rows);
    for(let i=0;i<=cols;i++){
      const a=Math.PI*2*(i/cols-.5);
      const x=width*Math.sin(a),u=Math.abs(x);
      const front=Math.max(0,Math.cos(a));
      const cheek=falloff(u-.633,y+.112,.361,.289)*front;
      const socket=falloff(u-.455,y-.283,.244,.222)*front;
      const muzzle=falloff(u,y+.03,.407,.259)*front;
      const z=depth*Math.cos(a)+cheek*.154+muzzle*.134-socket*.059;
      p.setXYZ(j*(cols+1)+i,x,y,z);
      // Distributed cream mask, peach cheek blush, ivory belly, burnt honey nape.
      const rim=.101+.032*Math.cos(8*x)-.099*u**3-.092*(1-front);
      const mask=soft(front,.32,.7)*soft(rim-y,-.049,.058);
      const belly=soft(front,.48,.78)*soft(.68-u,-.12,.12);
      const base=new T.Color(0xb94f19).lerp(new T.Color(0xf9973c),.32+.54*front+.11*y);
      base.lerp(new T.Color(0xffefd5),T.MathUtils.lerp(belly,mask,soft(y,-.58,-.38)));
      base.lerp(new T.Color(0xfc7853),falloff(u-.733,y+.083,.224,.122)*front*.87);
      const shade=1-.5*socket-.4*falloff(u-.729,y-.765,.235,.224)
        -.34*falloff(0,y+.531,1,.085)-.32*falloff(0,y+.969,1,.307)
        -.28*falloff(u,y+.138,.198,.117);
      base.multiplyScalar(shade*(.8+.2*front));
      colors.push(base.r,base.g,base.b);
    }
  }
  geo.computeVertexNormals();
  const normals=geo.attributes.normal;
  for(let j=0;j<=rows;j++){
    const first=j*(cols+1);
    const n=new T.Vector3().fromBufferAttribute(normals,first)
      .add(new T.Vector3().fromBufferAttribute(normals,first+cols)).normalize();
    for(const k of [first,first+cols])normals.setXYZ(k,...n.toArray());
  }
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  return geo;
}

// One continuous cup from the pink inner bowl, over the fur rim to the back.
export function earCup(sign){
  const rings=[[.001,.064],[.081,.071],[.154,.101],[.207,.166],[.257,.212],
    [.309,.233],[.366,.193],[.407,.074],[.392,-.052],[.285,-.154],[.001,-.224]];
  const curve=new T.CatmullRomCurve3(rings.map(([r,z])=>new T.Vector3(r,0,z)));
  const geo=new T.PlaneGeometry(1,1,36,22),colors=[];
  for(let j=0;j<=22;j++){
    const {x:r,z}=curve.getPoint(j/22);
    for(let i=0;i<=36;i++){
      const a=Math.PI*2*i/36;
      const x=r*Math.cos(a);
      geo.attributes.position.setXYZ(j*37+i,x,1.03*r*Math.sin(a),z-sign*.18*x);
      const c=new T.Color(0xc1594b).lerp(new T.Color(0xffac94),soft(r,0,.25));
      c.lerp(new T.Color(0xf89b45),soft(j,7,10));
      c.multiplyScalar(.82+.15*Math.sin(a));
      colors.push(c.r,c.g,c.b);
    }
  }
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.computeVertexNormals();
  return geo;
}

// Graduated radius for the whiskers, brow arches and tufts.
export function taper(points,radii){
  const curve=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
  const segments=16, sides=8;
  const geo=new T.TubeGeometry(curve,segments,1,sides,false);
  const pos=geo.attributes.position;
  for(let i=0;i<=segments;i++){
    const p=curve.getPointAt(i/segments);
    const f=i*(radii.length-1)/segments,k=Math.min(radii.length-2,Math.floor(f));
    const r=T.MathUtils.lerp(radii[k],radii[k+1],f-k);
    for(let j=0;j<=sides;j++){
      const index=i*(sides+1)+j;
      const v=new T.Vector3().fromBufferAttribute(pos,index).sub(p).multiplyScalar(r).add(p);
      pos.setXYZ(index,v.x,v.y,v.z);
    }
  }
  geo.computeVertexNormals();
  return geo;
}
