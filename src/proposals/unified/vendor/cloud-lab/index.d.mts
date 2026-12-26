// Types for the parts of Cloud Lab this site uses (stages/cloudsea.ts). MIT, see LICENSE.
export interface CloudCamera {
  position: [number, number, number];
  yaw: number;
  pitch: number;
  roll?: number;
  fov: number;
}
export interface CloudScene {
  bearing: number;
  elevation: number;
  exposure: number;
  [key: string]: unknown;
}
export interface CloudRenderer {
  draw(state: CloudScene, camera: CloudCamera, seconds: number, options?: object): HTMLCanvasElement;
  still(state: CloudScene, camera: CloudCamera, seconds: number, passes?: number): HTMLCanvasElement;
  dispose(): void;
}
export function createCloudRenderer(canvas: HTMLCanvasElement): Promise<CloudRenderer>;
export function scene(options?: Record<string, unknown>): CloudScene;
export const lighting: Record<string, Record<string, unknown>>;
