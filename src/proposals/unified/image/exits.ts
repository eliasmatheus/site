import * as T from 'three';

// One program for four silhouettes. Distances are in metres, measured from
// the waterline. The mirror camera sees the same light and its ground haze.
const temperatures = [0xffc285, 0x8cc6ff, 0xff7532, 0x477ec6];
const sources = temperatures.map((color) => ({
  color: new T.Color(color),
  position: new T.Vector3(),
  power: { value: 0 },
}));
const lights = new WeakMap<T.Group, (typeof sources)[number]>();

export function brightestExit() {
  return sources.reduce((a, b) => (a.power.value > b.power.value ? a : b));
}

export function setExitLight(group: T.Group, active: number) {
  const source = lights.get(group);
  if (!source) return;
  source.power.value = T.MathUtils.clamp(active, 0, 1);
  group.getWorldPosition(source.position);
  source.position.y += 2.5 * group.scale.y;
}

export function createExit(index: number, next = false) {
  const group = new T.Group();
  const source = next
    ? { color: new T.Color(0x8050ff), position: new T.Vector3(), power: { value: 0 } }
    : sources[index];
  if (!source) throw new RangeError('Unknown exit');
  source.power.value = 0;
  lights.set(group, source);
  const mat = new T.ShaderMaterial({
    uniforms: {
      future: { value: next ? 1 : 0 },
      shape: { value: index },
      tint: { value: source.color },
      power: source.power,
    },
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    forceSinglePass: true,
    blending: next ? T.NormalBlending : T.AdditiveBlending,
    vertexShader: `
      varying vec2 p;
      void main(){
        p=position.xy;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec2 p;
      uniform float shape,power,future;
      uniform vec3 tint;
      void main(){
        vec2 q=vec2(abs(p.x),p.y);
        float d;
        if(shape<.5){
          vec2 b=q-vec2(1.45,6.);
          d=abs(length(max(b,0.))+min(max(b.x,b.y),0.));
        }else if(shape<1.5){
          d=abs(length(vec2(q.x,max(q.y-4.55,0.)))-1.45);
        }else if(shape<2.5){
          vec2 v=vec2(3.45,-6.);
          vec2 a=q-vec2(0.,6.);
          d=length(a-v*clamp(dot(a,v)/dot(v,v),0.,1.));
        }else{
          d=length(vec2(q.x-.92,max(q.y-5.88,0.)));
        }
        float aa=max(.002,fwidth(d)*.62);
        float core=1.-smoothstep(.105-aa,.105+aa,d);
        float halo=.63*exp(-5.*d)+.21*exp(-1.25*d);
        float height=q.y+.15*sin(2.4*p.x)+.06*sin(5.9*p.x);
        float haze=exp(-.086*q.x*q.x-.91*height*height);
        // A rejected threshold can come between the camera and the next
        // destination. Dissolve the near sheet before it fills the lens.
        float clearance=smoothstep(10.,18.,1./gl_FragCoord.w);
        float gain=(.045+1.92*power)*mix(.09,1.,clearance);
        float scattering=halo+.25*haze*smoothstep(-.3,.68,q.y);
        float white=shape<.5?.15:.026;
        vec3 hue=mix(vec3(.16,.36,.61),tint,clearance);
        vec3 light=hue*scattering+mix(hue,vec3(1.),white*power)*core*2.15;
        if(future>.5){
          float glow=exp(-d*1.7);
          vec3 violet=mix(vec3(.031,.008,.095),tint*2.8+vec3(.48,.23,.4)*core,core+.16*glow);
          gl_FragColor=vec4(violet,power*min(1.,core+glow*1.3+.44*step(q.x,1.45)*step(q.y,6.)));
          return;
        }
        gl_FragColor=vec4(light*gain*(1.-smoothstep(5.,7.,q.x))*(1.-smoothstep(8.,10.,q.y)),1.);
      }`,
  });
  group.add(new T.Mesh(new T.PlaneGeometry(14, 12).translate(0, 4, 0), mat));
  return group;
}
