import { expect, it } from 'vitest';
import { PerspectiveCamera, Vector3 } from 'three';
import { portraitFrame } from '../app/game/showcase.js';

it.each([
  [320, 568, 84, { left: 10, top: 68, width: 300, height: 196 }],
  [390, 844, 84, { left: 16, top: 70, width: 358, height: 392 }],
  [640, 360, 55, { left: 16, top: 68, width: 300, height: 276 }],
  [1440, 900, 55, { left: 16, top: 68, width: 970, height: 816 }],
])('frames the whole runner at %i × %i', (w, h, fov, stage) => {
  const cam = new PerspectiveCamera(fov, w / h, 0.1, 500);
  const frame = portraitFrame(stage, w, h, fov);
  cam.position.set(0, 0.98, -frame.distance);
  cam.lookAt(0, 0.98, 0);
  cam.updateMatrixWorld();
  cam.setViewOffset(w, h, frame.x, frame.y, w, h);
  for (const y of [0, 1.96]) {
    const ndc = new Vector3(0, y, 0).project(cam);
    expect((1 + ndc.x) * w / 2).toBeCloseTo(stage.left + stage.width / 2);
    const screenY = (1 - ndc.y) * h / 2;
    expect(screenY).toBeGreaterThan(stage.top);
    expect(screenY).toBeLessThan(stage.top + stage.height);
  }
});
