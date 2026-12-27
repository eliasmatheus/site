import * as T from 'three';

// Two strata of gas, sampled at different distances. Absorption in the nearer
// sheet cuts branching dark lanes across the more distant emission.
export function createDust(scene: T.Scene) {
  const uniforms = { travel: { value: 0 }, time: { value: 0 }, aspect: { value: 1 } };
  const material = new T.ShaderMaterial({
    uniforms,
    depthWrite: false,
    transparent: true,
    vertexShader: `
 varying vec2 vUv;
 void main(){vUv=uv;gl_Position=vec4(position.xy, .99999,1.);}
 `,
    fragmentShader: `
 varying vec2 vUv;
 uniform float travel,time,aspect;
 float hash(vec2 p){
 vec3 q=fract(p.xyx*vec3(.1031,.11369,.13787));
 q+=dot(q,q.yzx+19.19);
 return fract((q.x+q.y)*q.z);
 }
 float noise(vec2 p){
 vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
 }
 float fbm(vec2 p){
 float v=0.;
 float a=.54;
 for(int i=0;i<7;i++){
 v+=a*noise(p);
 p=mat2(1.68,-1.22,1.22,1.68)*p+23.74;
 a*=.49;
 }
 return v;
 }
 void main(){
 bool tall=aspect<1.;
 vec2 q=(vUv-(tall?vec2(.48,.39):vec2(.67,.48)))*vec2(aspect,1.);
 q*=tall?1.52:1.;
 float yaw=atan(cameraPosition.x,cameraPosition.z+67.);
 vec2 p=q*(1.-.16*travel);
 p.y-=.41*p.x+.114*sin(p.x*4.65-.6)+.024;
 p.x+=.12*yaw;
 vec2 off=vec2(.003*time,-.001*time);
 float w=fbm(p*3.+off);
 p.y+=.235*(w-.53);
 float gas=fbm(p*vec2(6.,10.)+w*1.9+off);
 float knots=fbm(p*28.+gas*2.8);
 float den=pow(max(.0,gas+knots*.44-.43),2.)*exp(-abs(p.y)*7.4);
 vec2 front=p*vec2(8.,15.)+vec2(.68*yaw,0.)+off*3.;
 float lane=p.y-.071*sin(p.x*7.)+.18*(fbm(front+gas)-.52);
 float absorb=smoothstep(.004,.049,abs(lane)+.035*(knots-.52));
 vec3 color=mix(vec3(.047,.19,.39),vec3(.74,.20,.047),smoothstep(.34,.73,w+q.x*.14));
 float guard=tall?1.-smoothstep(.14,.33,q.y):smoothstep(-.56,-.11,q.x);
 vec3 light=vec3(.002,.004,.009)+guard*color*(.024*gas+den*(.08+absorb*1.13));
 gl_FragColor=vec4(light,1.-smoothstep(.48,1.,travel));
 }
 `,
  });
  const veil = new T.Mesh(new T.PlaneGeometry(2, 2), material);
  veil.renderOrder = -4;
  veil.frustumCulled = false;
  scene.add(veil);
  return (s: number, time: number, aspect: number) => {
    veil.visible = s < 0.115;
    uniforms.travel.value = s / 0.115;
    uniforms.time.value = time;
    uniforms.aspect.value = aspect;
  };
}
