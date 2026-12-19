import * as T from 'three';

// One program for four silhouettes. Distances are in metres, measured from
// the waterline. The mirror camera sees the same light and its ground haze.
const temperatures = [0xffc285, 0x9dccff, 0xff7532, 0x669bea];
const lights = new WeakMap<T.Group, { value: number }>();

export function setExitLight(group: T.Group, active: number) {
  const power = lights.get(group);
  if (power) power.value = T.MathUtils.clamp(active, 0, 1);
}

export function createExit(index: number) {
  const group = new T.Group();
  const active = { value: 0 };
  lights.set(group, active);
  const mat = new T.ShaderMaterial({
    uniforms: {
      shape: { value: index },
      tint: { value: new T.Color(temperatures[index]) },
      power: active,
    },
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    forceSinglePass: true,
    blending: T.AdditiveBlending,
    vertexShader: `
      varying vec2 p;
      void main(){
        p=position.xy;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec2 p;
      uniform float shape,power;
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
        float haze=exp(-.11*q.x*q.x-.86*q.y*q.y);
        float gain=.38+1.9*power;
        vec3 light=tint*(halo+.31*haze)+mix(tint,vec3(1.),.15*power)*core*2.6;
        gl_FragColor=vec4(light*gain*(1.-smoothstep(5.,7.,q.x))*(1.-smoothstep(8.,10.,q.y)),1.);
      }`,
  });
  group.add(new T.Mesh(new T.PlaneGeometry(14, 12).translate(0, 4, 0), mat));
  return group;
}
