// Shift the lens to the clear part of the screen. Keep the camera level so
// shoes and head stay in frame even with a translated, multi-line outfit card.
export function portraitFrame(stage, width, height, fov) {
  const pixels = Math.max(1, Math.min(stage.height * 0.87, stage.width * 1.3));
  return {
    distance: (height * 2.05) / (2 * pixels * Math.tan(fov * Math.PI / 360)),
    x: (width - stage.width) / 2 - stage.left,
    y: (height - stage.height) / 2 - stage.top,
  };
}
