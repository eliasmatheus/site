/** In time. The lights wait for the raised hand, then follow the same inclined
 * plane as the accretion disk. Sound.entry lands at dawn - 0.05. */
import { REJOIN_K } from '../core/bands';
import { knotIndex } from '../core/journey';
import type { StageModule } from '../core/stage';
import { MathUtils } from 'three';
import { frameDisk } from './blackhole';
import { createConductorLayer } from './conductor';

export const dawn: StageModule = {
  id: 'dawn',
  owner: 'astra',
  create({ mobile, reduced }) {
    const conductor = createConductorLayer(mobile);
    const entry = knotIndex('dawn');
    const photo = knotIndex('photograph');
    const smooth = MathUtils.smoothstep;
    return {
      group: conductor.group,
      update(f) {
        const reveal =
          smooth(f.k, entry - 1.45, REJOIN_K) * (1 - smooth(f.k, entry + 0.32, photo - 0.12));
        conductor.group.visible = reveal > 0.005;
        if (!conductor.group.visible) return;
        frameDisk(conductor.group, f.camera, mobile);
        conductor.update(
          reduced ? 0 : f.time,
          reveal,
          smooth(f.k, REJOIN_K, entry - 0.1),
          smooth(f.k, entry - 0.14, entry - 0.02),
          f.pointer,
          f.dt,
        );
      },
    };
  },
};
