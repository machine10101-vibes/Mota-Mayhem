// Limit the cost of the multisampled colour and depth buffers on dense displays.
// Explicit chunky modes still address one buffer pixel per N CSS pixels.
export function renderScale(width, height, deviceScale, coarse, pixelScale) {
  if (pixelScale > 1) return 1;
  const desired = Math.max(coarse ? 1 : 1.25, deviceScale || 1);
  const pixels = coarse ? 1_800_000 : Math.min(8_294_400, Math.max(3_700_000, width * height));
  return Math.min(desired, coarse ? 2.25 : 2, Math.sqrt(pixels / (width * height)));
}
