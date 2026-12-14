import { readFileSync, statSync } from 'node:fs';
import { PropertyBinding } from 'three';
import { describe, expect, it } from 'vitest';

// The Start's traveller is a binary exported from Blender. src/start/main.ts finds its clips,
// bones and materials by name, so a re-export that renames one leaves him standing still or
// unworn without an error. This reads the GLB's JSON chunk and holds it to those names.
const FILE = new URL('../../public/models/start/traveller.glb', import.meta.url);
/** It loads with the first scene: about 2.64 MB today, with room for a small change. */
const MAX_BYTES = 2_700_000;

interface Gltf {
  nodes: { name?: string }[];
  materials: { name?: string }[];
  animations?: { name?: string; channels: { target: { node?: number } }[] }[];
  skins?: { joints: number[] }[];
  extensionsRequired?: string[];
}

const readGltf = (): Gltf => {
  const glb = readFileSync(FILE);
  expect(glb.toString('ascii', 0, 4)).toBe('glTF');
  const length = glb.readUInt32LE(12);
  expect(glb.toString('ascii', 16, 20)).toBe('JSON');
  return JSON.parse(glb.toString('utf8', 20, 20 + length)) as Gltf;
};

describe('the Start traveller model', () => {
  const gltf = readGltf();
  // Three's GLTFLoader names objects the same way ("mixamorig:Hips" becomes "mixamorigHips").
  const nodes = gltf.nodes.map((n) => PropertyBinding.sanitizeNodeName(n.name ?? ''));
  const materials = gltf.materials.map((m) => m.name ?? '');
  const clips = (gltf.animations ?? []).map((a) => a.name ?? '');

  it('stays under its byte ceiling', () => {
    expect(statSync(FILE).size).toBeLessThanOrEqual(MAX_BYTES);
  });

  it('needs no extension the loader is not set up for', () => {
    expect(gltf.extensionsRequired ?? []).toEqual([]);
  });

  it('has the clips the idle loop and the walk play', () => {
    for (const name of ['Breathing', 'Neutral', 'LookAround']) expect(clips).toContain(name);
    expect(clips.some((c) => c === 'Stride' || c === 'Walk')).toBe(true);
  });

  it('animates the bones of its skin', () => {
    const joints = new Set(gltf.skins?.[0]?.joints ?? []);
    expect(joints.size).toBeGreaterThan(0);
    for (const clip of gltf.animations ?? []) {
      for (const { target } of clip.channels) expect(joints.has(target.node ?? -1)).toBe(true);
    }
  });

  it('has the bones that turn towards the visitor and centre him', () => {
    expect(nodes).toContain('mixamorigSpine2');
    expect(nodes).toContain('mixamorigHips');
  });

  it('names the materials that get the wear and the dimmed lamps', () => {
    for (const part of ['Suit', 'Shell', 'Harness', 'Rubber']) {
      expect(materials.some((m) => m.includes(part))).toBe(true);
    }
    expect(materials.some((m) => m.includes('lamps'))).toBe(true);
  });
});
