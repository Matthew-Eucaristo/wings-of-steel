// Worker boundary for immutable surface streams. Keep positions, hit volumes
// and joint transforms at full precision. Normals need a little extra precision
// for highlights on curved metal. A rig never needs a 32-bit bone index.
export function packStream(name, attribute) {
  const { array, itemSize: size, normalized } = attribute;
  const keep = { array, size, normalized };
  if (normalized || name === 'position') return keep;
  if (name === 'skinIndex' && array instanceof Uint16Array) {
    for (let i = 0; i < array.length; i++) if (array[i] > 255) return keep;
    return { array: new Uint8Array(array), size, normalized: false };
  }
  if (!(array instanceof Float32Array)) return keep;
  const signed = name === 'normal',
    byte = name === 'skinWeight';
  if (!signed && !byte && name !== 'color' && name !== 'uv') return keep;
  const scale = byte ? 255 : signed ? 32767 : 65535;
  const low = signed ? -1 : 0;
  // Some vertex paints have HDR highlights and some surfaces use tiling UVs.
  // Keep the whole attribute as floats if even one sample is out of range.
  const out = byte
    ? new Uint8Array(array.length)
    : signed
      ? new Int16Array(array.length)
      : new Uint16Array(array.length);
  for (let i = 0; i < array.length; i++) {
    const x = array[i];
    if (!(x >= low && x <= 1)) return keep;
    const v = Math.round(x * scale);
    if (byte && v / scale !== x) return keep;
    out[i] = v;
  }
  return { array: out, size, normalized: true };
}
