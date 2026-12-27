// R170 PMREM.fromScene emits a 256 px cube packed in 768 x 1024 pixels.
// Keep all four channels and all roughness levels. Each row stores the
// difference of successive half-float *bit patterns* in little-endian order.
// Sky gradients have small residuals. Gzip handles the remaining repetition.
export const WIDTH = 768,
  HEIGHT = 1024;
const pixels = WIDTH * HEIGHT;
const bytes = pixels * 8;
export function packLight(input) {
  if (!(input instanceof Uint16Array) || input.length !== pixels * 4) throw RangeError('Wrong light map size');
  const deltas = new DataView(new ArrayBuffer(bytes));
  let index = 0;
  for (let channel = 0; channel < 4; channel++) {
    for (let y = 0; y < HEIGHT; y++) {
      let previous = 0;
      for (let x = 0; x < WIDTH; x++) {
        const value = input[(y * WIDTH + x) * 4 + channel];
        deltas.setUint16(index, value - previous, true);
        index += 2;
        previous = value;
      }
    }
  }
  return deltas.buffer;
}
export function unpackLight(raw) {
  if (raw?.byteLength !== bytes) throw RangeError('Incomplete light map');
  const deltas = new DataView(raw);
  const output = new Uint16Array(pixels * 4);
  let index = 0;
  for (let channel = 0; channel < 4; channel++) {
    for (let y = 0; y < HEIGHT; y++) {
      let previous = 0;
      for (let x = 0; x < WIDTH; x++) {
        previous = (previous + deltas.getUint16(index, true)) & 65535;
        if ((previous & 0x7c00) === 0x7c00) throw RangeError('Non-finite light sample');
        output[(y * WIDTH + x) * 4 + channel] = previous;
        index += 2;
      }
    }
  }
  return output;
}
