import * as T from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';

export function water() {
  const sea = new Reflector(new T.PlaneGeometry(1200, 1200), {
    textureWidth: 640,
    textureHeight: 384,
    multisample: 0,
    shader: {
      uniforms: {
        textureMatrix: { value: null },
        tDiffuse: { value: null },
        color: { value: null },
        clock: { value: 0 },
      },
      vertexShader: `
 uniform mat4 textureMatrix;
 varying vec4 projected;
 varying vec3 world;
 void main(){
 world=(modelMatrix*vec4(position,1.)).xyz;
 projected=textureMatrix*vec4(position,1.);
 gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
 }`,
      fragmentShader: `
 uniform sampler2D tDiffuse;
 uniform float clock;
 varying vec4 projected;
 varying vec3 world;
 float hash(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711,.005838))));}
 float wave(vec2 p){
 vec2 f=fract(p),i=floor(p);
 f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y)-.5;
 }
 void main(){
 vec2 p=world.xz*vec2(2.,15.);
 float t=clock*.65;
 float ripple=wave(p+vec2(t,t))+wave(p*.41-t)*.75+wave(p*2.5+t)*.38;
 vec2 uv=projected.xy/projected.w;
 uv+=vec2(.006,.065)*ripple/(1.+length(cameraPosition-world)*.045);
 vec3 c=texture2D(tDiffuse,uv).rgb;
 gl_FragColor=vec4(.52*c+vec3(.002,.006,.012)*(1.+ripple),1.);
 #include <colorspace_fragment>
 }`,
    },
  });
  sea.rotation.x = -Math.PI / 2;
  return sea;
}

const luminous = { transparent: true, blending: T.AdditiveBlending, depthWrite: false };
export function brackets() {
  const group = new T.Group();
  for (const sign of [-1, 1]) {
    const arc = new T.Mesh(
      new T.PlaneGeometry(12, 19),
      new T.ShaderMaterial({
        ...luminous,
        side: T.DoubleSide,
        vertexShader: `varying vec2 v;
 void main(){v=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader: `varying vec2 v;
 void main(){
 float r=length(v+vec2(8.,0.));
 float d=abs(r-10.);
 float y=abs(v.y);
 float edge=1.-smoothstep(6.6,7.6,y);
 float width=.008+edge*.035;
 float hot=exp(-d*1.25)+2.*exp(-d*7.);
 float core=1.-smoothstep(width,width+fwidth(d),d);
 float a=(1.-smoothstep(6.5,7.8,y))*(1.-smoothstep(4.,6.,abs(v.x)));
 gl_FragColor=vec4(vec3(1.,.25,.065)*hot*.46+vec3(1.,.87,.58)*core*edge,a);
 }`,
      }),
    );
    arc.scale.x = sign;
    arc.position.set(sign * 4.3, 7.8, 0);
    group.add(arc);
  }
  return group;
}

// Each seed follows a separate orbit. Increasing exposure opens the bundle into a fan.
export function emulsion(count: number, dust = false) {
  const geometry = new T.BufferGeometry();
  const seeds = new Float32Array(count * 3);
  let state = 9;
  for (let i = 0; i < seeds.length; i++) {
    state = (state * 16807) % 2147483647;
    seeds[i] = state / 2147483647;
  }
  geometry.setAttribute('position', new T.BufferAttribute(seeds, 3));
  const material = new T.ShaderMaterial({
    ...luminous,
    uniforms: { clock: { value: 0 }, exposure: { value: 0 }, pixel: { value: 1 } },
    defines: dust ? { DUST: 1 } : {},
    vertexShader: `
 uniform float clock,exposure,pixel;
 varying vec3 tint;
 void main(){
 vec3 s=position;
 float t=clock;
 float size;
 vec3 p;
 #ifdef DUST
 p=s*vec3(52.,24.,124.)-vec3(26.,0.,111.);
 p.x+=sin(t*.26+87.*s.y)*.6;
 p.y+=.45*sin(t*.6+s.z*111.);
 size=40.+65.*s.x;
 tint=mix(vec3(.39,.72,1.),vec3(1.,.45,.14),step(.7,fract(s.y*111.)))*(.65+.34*sin(t+s.z*546.));
 #else
 float lane=floor(s.z*9.);
 float phase=fract(s.x+t*.019+lane*.13);
 float angle=phase*6.28318;
 float scatter=pow(s.y,5.)*4.+.036;
 float a=angle+t*.18;
 float r=13.+3.*sin(3.*a+lane*.21+t*.22)+scatter*sin(600.*s.z);
 p=vec3(r*cos(a)*1.28,10.+r*sin(2.*a+lane*.09)*.43+scatter*cos(790.*s.z),-89.+12.*sin(a+lane*.16)+lane*.9);
 p.y+=4.*sin(p.x*.136+t*.34+lane*.08);
 p.y=max(.03,p.y);
 tint=mix(vec3(.02,.86,1.),vec3(1.,.095,.05),smoothstep(-.45,.45,cos(a*2.+lane*.22)));
 tint=mix(tint,vec3(1.,.66,.13),pow(sin(a*3.+t*.1)*.5+.5,4.));
 tint*=exposure*(.71+1.8*pow(s.y,8.));
 size=95.+82.*pow(s.y,5.);
 #endif
 vec4 mv=modelViewMatrix*vec4(p,1.);
 gl_Position=projectionMatrix*mv;
 gl_PointSize=clamp(pixel*size/max(.5,-mv.z),1.,27.);
 tint*=smoothstep(.3,2.,-mv.z);
 }`,
    fragmentShader: `
 varying vec3 tint;
 void main(){
 float d=length(gl_PointCoord-.5)*2.;
 gl_FragColor=vec4(tint,exp(-d*d*6.));
 }`,
  });
  const points = new T.Points(geometry, material);
  points.frustumCulled = false;
  return points;
}
