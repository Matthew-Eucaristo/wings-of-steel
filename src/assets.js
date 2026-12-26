// A normal site streams files from public/. In the portable edition the
// packager embeds the exact same resources as data URLs before this module.
export function asset(path) {
  return globalThis.__HALVARD_FILES__?.[path] ?? import.meta.env.BASE_URL + path;
}
