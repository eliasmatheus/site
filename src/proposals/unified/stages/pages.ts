/**
 * A hundred pages: the four-month React contract. Elias parachutes into a vertical field of over
 * a hundred Adobe XD wireframe artboards; each board within his path snaps straight into pixel
 * alignment, gains dimensional thickness and lights up as a real electric-blue UI screen (almost
 * half of the field becomes real, the rest stays wireframe).
 *
 * Owner: Neon (the field, dive and GPU-instanced compilation shader), Astra (electric-blue light).
 */
import * as THREE from 'three';
import type { StageModule } from '../core/stage';
import { knotIndex } from '../core/journey';
import { KNOTS } from '../flight/route';
import { attachInsideOutside } from './inside-outside';

interface BoardSpec {
  basePos: THREE.Vector3;
  chaosRot: THREE.Euler;
  alignedRot: THREE.Euler;
  scaleXY: readonly [number, number];
  /** Almost half (~45%) of the boards compile into real screens as he passes. */
  ships: boolean;
  /** The single already-working board he curves back to refine on the second mile. */
  hero: boolean;
  seed: number;
}

export const pages: StageModule = {
  id: 'pages',
  owner: 'neon',
  create({ mobile, reduced }) {
    const group = new THREE.Group();
    const count = mobile ? 64 : 112;

    const kGate3 = knotIndex('gate3');
    const kPages = knotIndex('pages');
    const kTest = knotIndex('test');

    const pStart = new THREE.Vector3(...(KNOTS[kGate3]?.at ?? [6, 148, -212]));
    const pMid = new THREE.Vector3(...(KNOTS[kPages]?.at ?? [1.8, 138, -228]));
    const pEnd = new THREE.Vector3(...(KNOTS[kTest]?.at ?? [-3.2, 158, -238]));
    const diveCurve = new THREE.CatmullRomCurve3([pStart, pMid, pEnd], false, 'centripetal');

    // Box geometry gives each board physical depth that thickens as it compiles into a real screen.
    const geo = new THREE.BoxGeometry(1.9, 1.22, 0.12);
    const compileArr = new Float32Array(count);
    const refineArr = new Float32Array(count);
    const seedArr = new Float32Array(count);
    const compileAttr = new THREE.InstancedBufferAttribute(compileArr, 1);
    compileAttr.setUsage(THREE.DynamicDrawUsage);
    const refineAttr = new THREE.InstancedBufferAttribute(refineArr, 1);
    refineAttr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aCompile', compileAttr);
    geo.setAttribute('aRefine', refineAttr);

    const mat = new THREE.MeshStandardMaterial({
      color: '#e2f1ff',
      roughness: 0.28,
      metalness: 0.42,
      transparent: true,
      opacity: 0.96,
    });

    const prevCompile = mat.onBeforeCompile;
    mat.onBeforeCompile = (shader, renderer) => {
      prevCompile.call(mat, shader, renderer);
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          attribute float aCompile;
          attribute float aRefine;
          attribute float aSeed;
          varying float vCompile;
          varying float vRefine;
          varying float vSeed;
          varying vec2 vBoardUv;`,
        )
        .replace(
          '#include <uv_vertex>',
          `#include <uv_vertex>
          vCompile = aCompile;
          vRefine = aRefine;
          vSeed = aSeed;
          vBoardUv = uv;`,
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          varying float vCompile;
          varying float vRefine;
          varying float vSeed;
          varying vec2 vBoardUv;`,
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          vec2 p = vBoardUv;
          float bX = min(p.x, 1.0 - p.x);
          float bY = min(p.y, 1.0 - p.y);
          float border = 1.0 - smoothstep(0.018, 0.036, min(bX, bY));

          // Wireframe Adobe XD layout skeleton: header bar, sidebar, two cards, crop marks.
          float headerLine = 1.0 - smoothstep(0.008, 0.02, abs(p.y - 0.80));
          float sideLine = (1.0 - smoothstep(0.008, 0.02, abs(p.x - 0.24))) * step(p.y, 0.80);
          float cardSplit = (1.0 - smoothstep(0.008, 0.02, abs(p.x - 0.62))) * step(0.18, p.y) * step(p.y, 0.68);
          float cardRow = (1.0 - smoothstep(0.008, 0.02, abs(p.y - 0.44))) * step(0.28, p.x) * step(p.x, 0.94);
          float wireLines = clamp(border + headerLine * 0.8 + sideLine * 0.7 + cardSplit * 0.55 + cardRow * 0.5, 0.0, 1.0);

          // Compiled electric-blue pixel-perfect UI fill blocks.
          float inHeader = step(0.81, p.y) * step(0.03, p.x) * step(p.x, 0.97);
          float inSide = step(0.03, p.x) * step(p.x, 0.22) * step(0.05, p.y) * step(p.y, 0.78);
          float inCardA = step(0.27, p.x) * step(p.x, 0.59) * step(0.47, p.y) * step(p.y, 0.75);
          float inCardB = step(0.64, p.x) * step(p.x, 0.95) * step(0.47, p.y) * step(p.y, 0.75);
          float inChart = step(0.27, p.x) * step(p.x, 0.95) * step(0.08, p.y) * step(p.y, 0.40);
          float uiBlocks = clamp(inHeader * 0.9 + inSide * 0.55 + (inCardA + inCardB) * 0.75 + inChart * 0.6, 0.0, 1.0);

          vec3 wireCol = mix(vec3(0.03, 0.07, 0.12), vec3(0.38, 0.62, 0.82), wireLines);
          vec3 compiledBase = mix(vec3(0.02, 0.09, 0.26), vec3(0.11, 0.44, 0.94), uiBlocks);
          vec3 compiledCol = compiledBase + vec3(0.36, 0.76, 1.0) * (border * 0.82 + inHeader * 0.28);

          // Crisp registration pulse right as a board snaps from wireframe to real screen.
          float snapFlash = exp(-pow((vCompile - 0.55) / 0.2, 2.0));
          // Hero board he curves back to: a double offset border snaps into sharp alignment and
          // leaves a bright warm-white refined corner glow on the upper-right edge.
          float refAmt = clamp(vRefine, 0.0, 1.0);
          float heroFlag = step(0.001, vRefine);
          vec2 offP = p + vec2(0.062, -0.046) * (1.0 - refAmt);
          float oX = min(offP.x, 1.0 - offP.x);
          float oY = min(offP.y, 1.0 - offP.y);
          float ghostBorder = (1.0 - smoothstep(0.018, 0.038, min(oX, oY))) * heroFlag;
          float refSnap = exp(-pow((refAmt - 0.82) / 0.18, 2.0)) * heroFlag;
          float cornerDist = length(p - vec2(0.94, 0.91));
          float refinedCorner = exp(-cornerDist * cornerDist * 20.0) * smoothstep(0.4, 1.0, refAmt) * heroFlag;
          vec3 refGlow = vec3(1.0, 0.96, 0.88) * (ghostBorder * (0.55 + 0.72 * refAmt) + refSnap * 0.85 + refinedCorner * 1.55);
          diffuseColor.rgb = mix(wireCol, compiledCol, vCompile) + vec3(0.24, 0.62, 0.96) * snapFlash * 0.55 + refGlow;
          diffuseColor.a = mix(0.42 + wireLines * 0.5, 0.96, max(vCompile, heroFlag));`,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
          float heroGlow = smoothstep(0.35, 1.0, vRefine) * exp(-dot(vBoardUv - vec2(0.94, 0.91), vBoardUv - vec2(0.94, 0.91)) * 18.0);
          totalEmissiveRadiance += mix(vec3(0.03, 0.08, 0.14), vec3(0.07, 0.28, 0.74), vCompile) * (0.24 + 0.42 * vCompile) + vec3(0.95, 0.92, 0.84) * heroGlow * 1.35;`,
        );
    };
    attachInsideOutside(mat);

    const specs: BoardSpec[] = [];
    let seed = 1004;
    const rand = (): number => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    const tmpP = new THREE.Vector3();
    const tmpT = new THREE.Vector3();
    const tmpR = new THREE.Vector3();
    const tmpU = new THREE.Vector3();
    const worldUp = new THREE.Vector3(0, 1, 0);
    const camSpot = pMid.clone().add(new THREE.Vector3(-4.6, 3.1, 6.8));

    for (let i = 0; i < count; i++) {
      // Arrange the 100+ artboards across a layered architectural diving canyon ahead of Elias so
      // dozens of wireframe and compiled electric-blue screens fill the vista without blocking the lens.
      const frac = 0.25 + (i / count) * 0.72;
      diveCurve.getPointAt(frac, tmpP);
      diveCurve.getTangentAt(frac, tmpT);
      tmpR.crossVectors(tmpT, worldUp).normalize();
      tmpU.crossVectors(tmpR, tmpT).normalize();

      const col = (i % 7) - 3;
      const row = (Math.floor(i / 7) % 4) - 1.5;
      const depth = -3.5 - (i / count) * 28.0 + (rand() - 0.5) * 3.5;
      const basePos = pMid
        .clone()
        .add(
          new THREE.Vector3(
            col * 3.2 + (rand() - 0.5) * 1.8 + 1.5,
            row * 2.8 + (rand() - 0.5) * 2.2 - 3.2,
            depth,
          ),
        );
      // Keep a guaranteed clear buffer around the camera lens and Elias's immediate spine.
      if (basePos.distanceTo(camSpot) < 5.5) basePos.z -= 7.5;
      if (basePos.distanceTo(pMid) < 3.4) basePos.x += basePos.x >= pMid.x ? 3.5 : -3.5;

      const isHero = i === 0;
      const finalPos = isHero
        ? pMid
            .clone()
            .lerp(pEnd, 0.4)
            .add(new THREE.Vector3(-0.35, -1.75, -4.8))
        : basePos;
      const ships = isHero || i % 11 < 5; // ~45% of the 100+ artboards ship pixel-perfect.
      const sVal = rand();
      seedArr[i] = sVal;

      specs.push({
        basePos: finalPos,
        chaosRot: isHero
          ? new THREE.Euler(0.06, -0.24, 0.08)
          : new THREE.Euler((rand() - 0.5) * 0.65, (rand() - 0.5) * 0.75, (rand() - 0.5) * 0.4),
        alignedRot: isHero ? new THREE.Euler(0, -0.1, 0) : new THREE.Euler(0, -col * 0.05, 0),
        scaleXY: isHero ? [1.85, 1.85] : [0.85 + rand() * 0.45, 0.85 + rand() * 0.45],
        ships,
        hero: isHero,
        seed: sVal,
      });
    }

    geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seedArr, 1));
    const mesh = new THREE.InstancedMesh(geo, mat, count);
    mesh.frustumCulled = false;
    group.add(mesh);

    const dummy = new THREE.Object3D();
    // Over 100 screens and one frontend dev: a board pointed at gets built, from wireframe to real
    // screen, and stays built. The others keep their own time.
    const asked = new Uint8Array(count);
    const built = new Float32Array(count);
    const inverse = new THREE.Matrix4();
    const placed = new THREE.Matrix4();
    const local = new THREE.Ray();
    const hit = new THREE.Vector3();
    // A little larger than the board (1.9 by 1.22), so its edge is enough.
    const reach = new THREE.Box3(
      new THREE.Vector3(-1.05, -0.72, -0.1),
      new THREE.Vector3(1.05, 0.72, 0.1),
    );
    const boardAt = (ray: THREE.Ray): number => {
      let best = -1;
      let bestD = Infinity;
      for (let i = 0; i < count; i++) {
        mesh.getMatrixAt(i, placed);
        local.copy(ray).applyMatrix4(inverse.copy(placed).invert());
        if (!local.intersectBox(reach, hit)) continue;
        const d = hit.applyMatrix4(placed).distanceTo(ray.origin);
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      }
      return best;
    };

    return {
      group,
      update(f) {
        // Part and shrink the surrounding artboard field early (kPages + 0.06..0.28) so the single
        // already-working hero board stands completely isolated across the return curve
        // (kPages + 0.20..0.58) while its offset border snaps cleanly into alignment.
        const clearOut = THREE.MathUtils.smoothstep(f.k, kPages + 0.06, kPages + 0.28);
        const fade = 1 - THREE.MathUtils.smoothstep(f.k, kPages + 0.56, kPages + 0.66);
        group.visible = f.k > kPages - 1.5 && f.k < kPages + 0.68 && fade > 0.01;
        if (!group.visible) return;

        mat.opacity = 0.96 * fade;
        const t = reduced ? 0 : f.time;
        if (f.pointer.pick) {
          const i = boardAt(f.pointer.ray);
          if (i >= 0) asked[i] = 1;
        }
        const heroRefine = THREE.MathUtils.smoothstep(f.k, kPages + 0.16, kPages + 0.44);
        for (let i = 0; i < count; i++) {
          const sp = specs[i];
          if (!sp) continue;

          const dist = sp.basePos.distanceTo(f.body);
          const behind = sp.basePos.z > f.body.z - 2 ? 1 : 0;
          const prox = 1 - THREE.MathUtils.smoothstep(dist, 11.5, 21.5);
          if (asked[i]) built[i] = reduced ? 1 : Math.min(1, (built[i] ?? 0) + f.dt * 1.8);
          const compiled = sp.hero
            ? 1
            : Math.max(sp.ships ? Math.max(prox, behind * 0.92) : 0, built[i] ?? 0);
          compileArr[i] = compiled;
          refineArr[i] = sp.hero ? 0.02 + 0.98 * heroRefine : 0;

          const hoverY = Math.sin(t * 0.9 + sp.seed * 12) * 0.14 * (1 - compiled * 0.8);
          const sidePush = sp.hero ? 0 : (sp.basePos.x >= pMid.x ? 1 : -1) * clearOut * 22.0;
          const fieldScale = sp.hero ? 1 : Math.max(0.001, 1 - clearOut * 0.95);
          dummy.position.set(sp.basePos.x + sidePush, sp.basePos.y + hoverY, sp.basePos.z);
          const rotMix = sp.hero ? heroRefine : compiled;
          dummy.rotation.set(
            THREE.MathUtils.lerp(sp.chaosRot.x, sp.alignedRot.x, rotMix),
            THREE.MathUtils.lerp(sp.chaosRot.y, sp.alignedRot.y, rotMix),
            THREE.MathUtils.lerp(sp.chaosRot.z, sp.alignedRot.z, rotMix),
          );
          // Physically thicken from flat wireframe sheet into solid dimensional UI card.
          dummy.scale.set(
            sp.scaleXY[0] * fieldScale,
            sp.scaleXY[1] * fieldScale,
            (0.18 + compiled * 0.95) * fieldScale,
          );
          dummy.updateMatrix();
          mesh.setMatrixAt(i, dummy.matrix);
        }
        mesh.instanceMatrix.needsUpdate = true;
        compileAttr.needsUpdate = true;
        refineAttr.needsUpdate = true;
      },
    };
  },
};
