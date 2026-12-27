import { buttonName } from '../input/prompts.js';
import { ui } from './interface.js';
export function objective(game, op) {
  if (!op) return '';
  const id = game.prefs?.language === 'id';
  if (op.delivered !== undefined && op.pending && !op.carrying && game.prefs?.binds) {
    const key = '[' + buttonName(game, 'interact') + ']';
    return (
      op.delivered +
      (id
        ? '/3 aman  ·  Bidik ' + op.name + ' dan tekan ' + key + ' (55 m) atau lintasi cincin emas.'
        : '/3 safe  ·  Aim at ' + op.name + ' and press ' + key + ' (55 m) or cross the gold ring.')
    );
  }
  if (!id || op === game.engineers?.hunt) return op.objective;
  if (op.delivered !== undefined) {
    const count = op.delivered + '/3 aman  ·  ';
    if (op.done) return count + 'Bersihkan sisa musuh di atap.';
    if (op.wave && !op.pending) return count + 'Jaga alun-alun.';
    return (
      count +
      (op.carrying
        ? 'Ikuti lampu biru ke cincin emas di markas.'
        : 'Terobos lingkaran emas untuk menjemput kurir.')
    );
  }
  if (op.lit !== undefined) {
    const count = op.lit + ' / ' + op.points.length + ' menyala  ·  ';
    if (op.done) return count + 'Amankan jembatan.';
    if (op.lit === op.wave && op.wave > 0) return count + 'Tahan serangan raksasa.';
    return count + 'Lintasi menara ' + ui(game, op.name) + ' untuk memberi tanda kepada pengungsi.';
  }
  if (op.posts) {
    const line = op.posts
      .map((p) => ui(game, p.name) + ' ' + (p.hp ? Math.ceil(p.hp) + '%' : 'hancur'))
      .join('  ·  ');
    return (
      line + '  ·  ' + (op.priority?.danger ? 'Patahkan kepungan!' : 'Dekati meriam untuk memperbaikinya.')
    );
  }
  return op.objective;
}
export function winchText(op, reel) {
  if (op.link) return 'Tahan ' + reel + ' untuk menarik · ' + Math.floor(100 * op.link.travel) + '%';
  if (op.ready) return 'Kedua kerekan terkunci. Lindungi pasukan zeni.';
  return op.count + '/2 kerekan · Bidik roda emas. Tahan klik kanan + ' + reel + ' untuk menarik.';
}
export function duelInstruction(run, p, t, z, slash, retry, g) {
  if (!t.alive)
    return (
      ui(g, run.name) +
      ' tumbang. ' +
      run.crosses +
      ' tebasan silang · −' +
      run.result.bonus.toFixed(2) +
      ' dtk · [' +
      retry +
      '] Ulangi'
    );
  if (p.execLungeT > 0 && p.execTarget === t) return 'Lepas ' + z + ' untuk menyiapkan kait berikutnya.';
  if (p.run.opening) return 'Lepas ' + z + ' lalu tahan lagi saat penanda biru muncul untuk berbalik.';
  if (p.run.returning)
    return 'Tebasan silang! Tekan ' + slash + ' saat emas. Kait lagi setelah tebasan sempurna.';
  if (p.run.target)
    return (
      'Tunggu lingkaran emas. Tekan ' +
      slash +
      (t.armor ? ' untuk memecah zirah.' : ' untuk menyerang dari belakang.')
    );
  if (p.grabbedBy) return 'Tekan ' + slash + ' berulang kali untuk lepas!';
  return 'Tahan ' + z + ' untuk mengitari ' + ui(g, run.name) + '. Lakukan dua tebasan silang.';
}
export function napeInstruction(run, p, changed, orbit, retry, sides = 'A / D', pad = false) {
  if (run.finished)
    return (
      'Kombo ×' +
      p.run.best +
      ' · ' +
      p.run.perfects +
      ' sempurna · −' +
      run.result.bonus.toFixed(2) +
      ' dtk · [' +
      retry +
      '] Ulangi'
    );
  if (changed || p.run.next)
    return 'Lepas lalu tekan ' + orbit + ' lagi untuk sasaran berikut. Tetap di udara!';
  if (p.run.target)
    return (pad ? 'Tekan X' : 'Klik kiri') + ' saat emas. Tunggu lingkaran penuh untuk tebasan sempurna.';
  if (pad) return 'Bidik raksasa. Tahan L3 untuk orbit. Arahkan stik kiri untuk memilih sisi.';
  return 'Bidik raksasa. Tahan ' + orbit + ' atau tombol tengah untuk orbit. ' + sides + ' pilih sisi.';
}
