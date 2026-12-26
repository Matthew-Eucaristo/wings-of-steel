// The offsets are measured in the decoded voice takes. Titles and camera cuts
// run on the story clock, so the audio decoder never gates subtitles.
const command = {
  home: [
    0.3,
    3.55,
    'That bell used to call us home for supper.',
    'Dulu, bunyi lonceng itu memanggil kami pulang untuk makan malam.',
  ],
  gate: [
    4.96,
    7.86,
    'Tonight, it means the south gate’s gone.',
    'Malam ini, itu tandanya gerbang selatan jebol.',
  ],
  engineers: [
    8.34,
    11.23,
    'Get those engineers through the square!',
    'Kawal para teknisi melintasi alun-alun!',
  ],
  blades: [11.57, 14.22, 'Blades out! Hold the line!', 'Hunus pedang! Tahan barisan!'],
  incoming: [15.08, 17.62, 'Watch the rooftops! Incoming!', 'Awasi atap! Serangan datang!'],
  hit: [18.05, 20.55, 'Good hit! Keep moving!', 'Kena! Terus bergerak!'],
  rally: [21.02, 23.7, 'Regroup at the green flare!', 'Berkumpul di suar hijau!'],
  armor: [24.02, 26.64, 'Armor’s cracked! Strike now!', 'Zirahnya retak! Serang sekarang!'],
  clear: [27.08, 29.9, 'That’s the last of them. Well done!', 'Itu yang terakhir. Kerja bagus!'],
};
const veya = {
  sealed: [0.13, 3.61, 'They sealed the gate an hour ago.', 'Mereka menutup gerbang satu jam yang lalu.'],
  family: [
    3.78,
    7.58,
    'My sister’s still out there with the refugees.',
    'Adikku masih di luar sana bersama para pengungsi.',
  ],
  torches: [
    7.72,
    11.48,
    'Light the three towers. Show them the way home.',
    'Nyalakan ketiga menara. Tunjukkan jalan pulang kepada mereka.',
  ],
  first: [11.9, 14.92, 'First light! I can see the road!', 'Suar pertama menyala! Jalannya kelihatan!'],
  second: [15.3, 18.79, 'Two burning. Keep moving, pilot!', 'Dua sudah menyala. Terus melaju, pilot!'],
  last: [18.99, 22.52, 'One more push! Cover the bridge!', 'Sedikit lagi! Lindungi jembatan!'],
  crossing: [22.7, 26.28, 'Look! They’re crossing! All of them!', 'Lihat! Mereka menyeberang! Semuanya!'],
  sister: [26.48, 30.91, 'There’s my sister. She’s carrying my coat.', 'Itu adikku. Dia membawa mantelku.'],
};
const operations = {
  couriers: [0.18, 3.65, 'Three couriers are trapped above the market.', 'Tiga kurir terjebak di atap pasar.'],
  extract: [
    3.9,
    7.57,
    'Pick them up. Fly them back to headquarters.',
    'Jemput mereka. Bawa terbang kembali ke markas.',
  ],
  trees: [
    8,
    11.66,
    'The trees are shaking, but there’s no wind.',
    'Pohonnya bergoyang, padahal tak ada angin.',
  ],
  stones: [
    11.82,
    15.75,
    'Watch for falling stone. Find the one throwing it.',
    'Awas, hujan batu. Cari pelemparnya.',
  ],
  crews: [
    16,
    19.79,
    'Two guns left. One on each side of the road.',
    'Tersisa dua meriam. Satu di tiap sisi jalan.',
  ],
  lastWave: [
    19.9,
    23.7,
    'Keep those crews alive until the last wave.',
    'Lindungi awak meriam sampai gelombang terakhir.',
  ],
  timber: [
    23.96,
    27.84,
    'The gate crew’s on its last load of timber.',
    'Regu gerbang sedang mengangkut muatan kayu terakhir.',
  ],
  lastLoad: [28, 31.84, 'Stay with the wagon. Get that gate shut.', 'Kawal gerobaknya. Tutup gerbang itu.'],
  sling: [32, 35.11, 'I’ve got you. Hold on tight.', 'Kamu aman. Pegangan yang erat.'],
  safe: [35.23, 38.65, 'All three are safe. Thank you.', 'Ketiganya selamat. Terima kasih.'],
  guns: [38.81, 42.51, 'They’re on the guns! Get over there!', 'Mereka menyerang meriam! Cepat ke sana!'],
  lastGun: [42.65, 46.23, 'One gun down. Protect the other!', 'Satu meriam hancur. Lindungi yang tersisa!'],
};

export const lines = new Map();
for (const [track, entries] of Object.entries({ command, operations, veya })) {
  for (const [key, [start, end, en, id]] of Object.entries(entries)) {
    lines.set(key, { track, start, duration: end - start, en, id });
  }
}

export function subtitle(key, language) {
  const line = lines.get(key);
  if (!line || language === 'off') return '';
  return language === 'id' ? line.id : line.en;
}

export function voiceName(key, language) {
  switch (lines.get(key)?.track) {
    case 'operations':
      return 'DAX';
    case 'veya':
      return 'VEYA';
    default:
      return language === 'id' ? 'KOMANDO' : 'COMMAND';
  }
}

const chapters = {
  couriers: 'BAB II · BAYANGAN MENARA JAM',
  trees: 'BAB III · HUTAN PARA RAKSASA',
  crews: 'BAB IV · BENTENG TERKEPUNG',
  timber: 'BAB V · SEGEL BAJA',
  home: 'DISTRIK HALVARD',
  gate: 'GERBANG SELATAN',
  engineers: 'TEMBOK JEBOL',
  sealed: 'SATU JAM SETELAH GERBANG DITUTUP',
  family: 'VEYA · PENJAGA SUAR',
  torches: 'CAHAYA YANG KITA JANJIKAN',
  crossing: 'JEMBATAN TINGGI',
};
export const chapterTitle = (key, en, language) => (language === 'id' ? chapters[key] || en : en);

// Gameplay lines and the cinematic captions both work with Web Audio disabled.
// Use one clock per take so a newly unlocked context cannot revive an old cue.
export class Dialogue {
  constructor(audio, el) {
    this.audio = audio;
    this.el = el;
    this.cancel();
  }
  cancel() {
    this.until = this.cooldown = 0;
    this.key = null;
    this.clock = null;
    this.audio.samples?.stopVoice();
    this.el.hidden = true;
  }
  get time() {
    return this.clock ? this.clock.currentTime : performance.now() * 0.001;
  }
  say(key, priority = false, cinematic = false) {
    const line = lines.get(key);
    if (!line || (!priority && this.time < this.cooldown)) return;
    this.cancel();
    this.key = key;
    this.clock = this.audio.ok() ? this.audio.ctx : null;
    this.until = this.time + line.duration;
    this.cooldown = priority ? this.until : this.time + 6;
    this.cinematic = cinematic;
    this.audio.samples?.voice(line);
    this.sync();
  }
  sync() {
    const lang = this.audio.game.prefs.subtitles;
    const show = this.key && !this.cinematic && this.time < this.until && lang !== 'off';
    this.el.hidden = !show;
    if (!show) return;
    this.el.lang = lang;
    this.el.firstElementChild.textContent = voiceName(this.key, lang);
    this.el.lastElementChild.textContent = subtitle(this.key, lang);
  }
  update() {
    if (!this.el.hidden && this.time >= this.until) this.el.hidden = true;
  }
}
