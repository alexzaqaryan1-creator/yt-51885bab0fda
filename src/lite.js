import { isTouchDevice } from './game/touch.js';

export const LITE = typeof window !== 'undefined' && isTouchDevice();

function dropCanvas(texture) {
  const canvas = texture.image;
  texture.onUpdate = null;
  canvas.width = 1;
  canvas.height = 1;
}

export function releaseCanvas(texture) {
  if (LITE) {
    texture.onUpdate = dropCanvas;
  }
  return texture;
}

export function halve(data, size) {
  const half = size >> 1;
  const out = new Uint8Array(half * half * 4);
  for (let y = 0; y < half; y++) {
    for (let x = 0; x < half; x++) {
      const a = (y * 2 * size + x * 2) * 4;
      const b = a + size * 4;
      const p = (y * half + x) * 4;
      for (let c = 0; c < 4; c++) {
        out[p + c] = (data[a + c] + data[a + 4 + c] + data[b + c] + data[b + 4 + c] + 2) >> 2;
      }
    }
  }
  return out;
}

export function shrinkBitmaps() {
  const decode = window.createImageBitmap;
  if (typeof decode !== 'function') {
    return;
  }
  window.createImageBitmap = async (source, ...rest) => {
    const bitmap = await decode.call(window, source, ...rest);
    if (!(source instanceof Blob) || bitmap.width < 1024 || bitmap.width !== bitmap.height) {
      return bitmap;
    }
    const options = { premultiplyAlpha: 'none', colorSpaceConversion: 'none', resizeWidth: bitmap.width >> 1, resizeHeight: bitmap.height >> 1, resizeQuality: 'medium' };
    try {
      const small = await decode.call(window, bitmap, options);
      bitmap.close();
      return small;
    } catch (error) {
      return bitmap;
    }
  };
}
