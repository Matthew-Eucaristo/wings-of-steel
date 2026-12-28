export const controls = {
  Soundtrack: 'Musik',
  'Enable audio': 'Aktifkan suara',
  'Mute audio': 'Bisukan suara',
  'Enter fullscreen': 'Layar penuh',
  'Exit fullscreen': 'Keluar dari layar penuh',
  'INVERT Y-AXIS': 'BALIK SUMBU Y',
  'COMBAT SOUNDTRACK': 'MUSIK TEMPUR',
  'CAMERA SHAKE': 'GUNCANGAN KAMERA',
  'AUTO-CYCLE CABLES': 'KAIT OTOMATIS',
  'FPS COUNTER': 'PENGHITUNG FPS',
  'PRESS KEY…': 'TEKAN TOMBOL…',
  'INTRO CUTSCENE': 'PROLOG',
  'FIELD TUTORIAL': 'LATIHAN AWAL',
  'START CROWN DUEL': 'MULAI DUEL MAHKOTA',
  'START NAPE RUN': 'MULAI KEJAR TENGKUK',
  'SCOUT · DUAL BLADES': 'PENGINTAI · PEDANG GANDA',
  'Solo flight. Your best time and route are still recorded.':
    'Terbang sendiri. Waktu dan rute terbaikmu tetap dicatat.',
  'Follow the cyan pilot to match the gold medal time.': 'Ikuti penerbang biru muda untuk meraih medali emas.',
  'Chase the gold pace until you set your first record.': 'Ikuti laju emas untuk mencetak rekor pertamamu.',
  'Move Forward': 'Maju',
  'Move Backward': 'Mundur',
  'Move Left': 'Ke kiri',
  'Move Right': 'Ke kanan',
  'Left Grapple Hook': 'Kait kiri',
  'Right Grapple Hook': 'Kait kanan',
  'Orbit Target (Hold)': 'Orbit sasaran (tahan)',
  'Winch Reel / Jump / Wall-Kick': 'Tarik / Lompat / Tolak dinding',
  'Gas Boost / Vector Steer': 'Dorong dengan gas / Arahkan',
  'Swap Blades / Reload Pistols': 'Ganti bilah / Isi pistol',
  'Replace Gas Canister': 'Ganti tabung gas',
  'Fire / Detonate Thunder Spear': 'Tembak / Ledakkan Tombak Petir',
  'Squad Order & Artillery': 'Perintah regu dan artileri',
  'Mount Cannon / Revive Squad': 'Gunakan meriam / Tolong rekan',
  'Parkour Landing Roll': 'Berguling saat mendarat',
  'Smart / Focus Aim': 'Bidikan Cerdas / Fokus',
  'Toggle Camera View (1st / 3rd)': 'Ganti sudut pandang',
  'Toggle Controls Overlay': 'Tampilkan kontrol',
  'Restart Trial': 'Ulangi latihan',
  'Cycle Flight Ghost': 'Ganti bayangan pacu',
  'Watch Blade Replay': 'Lihat rekaman tebasan',
  'Tactical Map': 'Peta taktis',
  'Left / Right / Dual Hooks': 'Kait kiri / kanan / ganda',
  'Hold to orbit · A / D choose side': 'Tahan untuk orbit · A / D pilih sisi',
  'Momentum Boost & Steer': 'Dorong dan arahkan',
  'Air Brake': 'Rem udara',
  'Sidestep on EVADE': 'Mengelak saat HINDAR',
  'Slash or shoot · Hold to spin / fire': 'Tebas atau tembak · Tahan untuk beruntun',
  'Swap Blades / Gas Canister': 'Ganti bilah / tabung gas',
  'Smart / Focus aim · Limbs & anchors': 'Cerdas / Fokus · Bidik anggota tubuh dan kait',
  'Camera View / Controls': 'Kamera / Kontrol',
  'Tactical Map & Waypoint': 'Peta taktis dan penanda',
  'Face rock · Slash on PARRY': 'Hadapi batu · Tebas saat TANGKIS',
  'Mount / Dismount cannon': 'Naik / Turun meriam',
  'View distance': 'Jarak pandang',
  Off: 'Mati',
  Near: 'Dekat',
  Far: 'Jauh',
  Panoramic: 'Panorama',
  'Render scale': 'Skala render',
  'Adaptive resolution': 'Resolusi adaptif',
  'Adaptive target': 'Target adaptif',
  'Sun shadows': 'Bayangan matahari',
  'Indirect light · probe grid': 'Cahaya tak langsung',
  'Window interiors': 'Interior jendela',
  'Volumetric fog': 'Kabut volumetrik',
  'Cutscene depth of field': 'Fokus sinematik',
  'Fog & SSAO detail': 'Detail kabut dan SSAO',
  Balanced: 'Seimbang',
  Native: 'Penuh',
  'Speed blur & lens effects': 'Efek laju dan lensa',
  'Screen-space reflections': 'Pantulan ruang layar',
  'Steady camera · fixed FOV': 'Kamera stabil · FOV tetap',
  'Film grain': 'Butiran film',
  'Grass & particles': 'Rumput dan partikel',
  'Wings / rescue cable / cannon': 'Sayap / kabel penyelamat / meriam',
  'Rescue cable / cannon': 'Kabel penyelamat / meriam',
  'Low disables shadows, bloom, AO, reflections and fog. SMAA and TAA fall back to FXAA.':
    'Mode rendah mematikan bayangan, bloom, AO, pantulan, dan kabut. SMAA dan TAA beralih ke FXAA.',
  'Resolution adapts to the target FPS and your display during combat.':
    'Saat bertempur, resolusi mengikuti target FPS dan kemampuan layar.',
  'Fixed resolution. Render scale is limited by your preset and display.':
    'Resolusi tetap. Skala render mengikuti kualitas grafis dan ukuran layar.',
  'ENTER ROOM': 'MASUK RUANG',
  DISCONNECT: 'PUTUSKAN',
  'VR READY': 'VR SIAP',
};

// All guide keys are derived from the same bindings as the flight controls.
// Only the authored markup is parsed. Key names never become HTML here.
export function guideKeys(sequence, key, id) {
  const actions = sequence.split(' ');
  const or = id ? ' atau ' : ' or ';
  if (actions[1] === 'middle') return key(actions[0]) + or + (id ? 'tombol tengah' : 'Middle Mouse');
  const keys = actions.map(key);
  if (keys.length === 1) return keys[0];
  if (keys.length === 2) return keys.join(actions[1] === 'boost' ? ' + ' : ' / ');
  if (keys.length === 3) return keys[0] + ' + ' + keys[1] + or + keys[2];
  const movement = keys.slice(1);
  return keys[0] + ' + ' + movement.join(movement.every((s) => s.length === 1) ? '' : ' / ');
}
