/** One draw for the agents and their fine orbital arcs, in shadow radii.
 * The back of each orbit disappears behind the opaque central silhouette. */
import * as THREE from 'three';
import type { PointerField } from '../core/pointer';

export function createConductorLayer(mobile: boolean) {
  const group = new THREE.Group();
  const geometry = new THREE.BufferGeometry();
  const tracks = 4;
  const samples = mobile ? 480 : 960;
  const seeds: number[] = [];
  for (let lane = 0; lane < tracks; lane++) {
    for (let i = 0; i < samples; i++) seeds.push(i / samples, lane, 0);
    for (let i = 0; i < 7; i++) seeds.push((i + lane * 0.19) / 7, lane, 1);
  }
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(seeds, 3));
  const uniforms = {
    uTime: { value: 0 },
    uReveal: { value: 0 },
    uPoise: { value: 0 },
    uSync: { value: 0 },
    uPx: { value: Math.min(window.devicePixelRatio || 1, mobile ? 1.5 : 2) },
    // The visitor's hand as a baton, in the plane of the orbits: where each lane sees it (the
    // outer ones a little later), and how present it is.
    uBaton: { value: Array.from({ length: tracks }, () => new THREE.Vector3()) },
  };
  const lights = new THREE.Points(
    geometry,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms,
      vertexShader: `
      uniform float uTime,uReveal,uPoise,uSync,uPx;
      varying float vStar,vLight;
      uniform vec3 uBaton[${tracks}];
      void main(){
        float lane=position.y;
        vStar=position.z;
        float seed=6.283185*position.x;
        float angle=seed+vStar*(uTime*.12+lane*.61);
        float radius=${mobile ? '1.46+lane*.19' : '1.74+lane*.26'};
        vec2 p=vec2(radius*cos(angle),.49+(.47+.062*lane)*sin(angle)+.12*radius*cos(angle));
        float scatter=(1.-uPoise)*vStar;
        p+=scatter*vec2(cos(seed*17.+lane),sin(seed*11.-lane));
        // The stretch of the orbit nearest the baton rises to it, and its lights play louder.
        vec3 baton=uBaton[int(lane+.5)];
        vec2 to=baton.xy-p;
        float led=baton.z*exp(-dot(to,to)*.75);
        p+=to*led*.72;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,.02,1.);
        float pulse=.6+.4*sin(uTime*3.1+(1.-uSync)*seed);
        float clear=smoothstep(1.15,1.56,length(p));
        vLight=clear*uReveal*mix(.29*uSync,1.6+pulse*2.,vStar)*(1.+3.5*led);
        gl_PointSize=mix(1.35,7.+5.*pulse,vStar)*uPx;
      }`,
      fragmentShader: `
      varying float vStar,vLight;
      void main(){
        vec2 c=gl_PointCoord-.5;
        float d=dot(c,c);
        float core=mix(1.,exp(-d*62.)+.16*exp(-d*14.),vStar);
        gl_FragColor=vec4(vec3(1.,.81,.57)*vLight*core,1.);
      }`,
    }),
  );
  lights.frustumCulled = false;
  lights.renderOrder = 1;
  group.add(lights);
  const plane = new THREE.Plane();
  const face = new THREE.Vector3();
  const hit = new THREE.Vector3();
  return {
    group,
    update(
      time: number,
      reveal: number,
      poise: number,
      sync: number,
      pointer: PointerField,
      dt: number,
    ) {
      // They follow once he has given the entry, not before.
      const on = pointer.active * sync;
      group.updateMatrixWorld();
      plane.setFromNormalAndCoplanarPoint(
        face.setFromMatrixColumn(group.matrixWorld, 2).normalize(),
        group.position,
      );
      if (pointer.active > 0.01 && pointer.ray.intersectPlane(plane, hit)) group.worldToLocal(hit);
      else hit.set(0, 0, 0);
      uniforms.uBaton.value.forEach((b, lane) => {
        const e = 1 - Math.exp((-dt * 11) / (1 + lane * 0.9));
        if (b.z < 0.02) b.set(hit.x, hit.y, b.z);
        else if (pointer.active > 0.01) {
          b.x += (hit.x - b.x) * e;
          b.y += (hit.y - b.y) * e;
        }
        b.z += (on - b.z) * e;
      });
      uniforms.uTime.value = time;
      uniforms.uReveal.value = reveal;
      uniforms.uPoise.value = poise;
      uniforms.uSync.value = sync;
    },
  };
}
