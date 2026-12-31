const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export const updateCropSelection = (crop, mode, deltaX, deltaY) => {
  const minSize = 0.12;
  let left = crop.x;
  let top = crop.y;
  let right = crop.x + crop.width;
  let bottom = crop.y + crop.height;

  if (mode === 'move') {
    left = clamp(crop.x + deltaX, 0, 1 - crop.width);
    top = clamp(crop.y + deltaY, 0, 1 - crop.height);
    return { ...crop, x: left, y: top };
  }

  if (mode.includes('w')) left = clamp(crop.x + deltaX, 0, right - minSize);
  if (mode.includes('e')) right = clamp(crop.x + crop.width + deltaX, left + minSize, 1);
  if (mode.includes('n')) top = clamp(crop.y + deltaY, 0, bottom - minSize);
  if (mode.includes('s')) bottom = clamp(crop.y + crop.height + deltaY, top + minSize, 1);

  return { x: left, y: top, width: right - left, height: bottom - top };
};

export const getPixelCropBounds = (crop, imageWidth, imageHeight) => {
  if (!Number.isInteger(imageWidth) || imageWidth < 1 ||
      !Number.isInteger(imageHeight) || imageHeight < 1) {
    throw new RangeError('Image dimensions must be positive integers.');
  }

  const x = clamp(Number(crop?.x) || 0, 0, 1);
  const y = clamp(Number(crop?.y) || 0, 0, 1);
  const right = clamp(x + Math.max(0, Number(crop?.width) || 0), x, 1);
  const bottom = clamp(y + Math.max(0, Number(crop?.height) || 0), y, 1);
  const sx = Math.min(imageWidth - 1, Math.floor(x * imageWidth));
  const sy = Math.min(imageHeight - 1, Math.floor(y * imageHeight));
  const ex = Math.min(imageWidth, Math.max(sx + 1, Math.ceil(right * imageWidth)));
  const ey = Math.min(imageHeight, Math.max(sy + 1, Math.ceil(bottom * imageHeight)));

  return { sx, sy, sw: ex - sx, sh: ey - sy };
};
