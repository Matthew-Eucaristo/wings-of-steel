import { buttonName } from '../input/prompts.js';
import { STORY_CHAPTERS } from '../progression.js';

// Hints describe the first action rather than a generic mission objective.
// Re-read the current bindings on every departure, including chapter changes.
export function flightTip(g) {
  const local = g.prefs.language === 'id';
  const k = (action) => buttonName(g, action);
  const fire = g.input.usingPad ? 'X' : local ? 'klik kiri' : 'left click';
  const gun = g.playerClass === 'gunslinger' || g.player?.combatStyle === 'pistols';
  if (g.mode === 'training' && g.exercise !== 'duel' && g.exercise !== 'nape')
    return local
      ? `Bidik tinggi. Tahan ${k('hookL')} atau ${k('hookR')} lalu ${k('reel')} untuk menarik diri ke gerbang emas.`
      : `Aim high. Hold ${k('hookL')} or ${k('hookR')}, then ${k('reel')} to reel towards the gold gate.`;
  if (g.mode === 'endless' && g.arena === 'aqueduct')
    return local
      ? `Tekan ${k('interact')} di atap untuk meluncur. Lewati ketiga kincir dan tukik ke tengkuk lawan.`
      : `Press ${k('interact')} on the roof to launch. Ride the wind wheels and dive at a nape.`;
  const ch = g.mode === 'campaign' && STORY_CHAPTERS[g.chapterIdx];
  switch (ch?.id) {
    case 'ch2':
      return local
        ? `Lintasi cincin emas untuk menjemput kurir. Buka peta dengan ${k('map')} untuk mencari jalan pulang.`
        : `Fly through a gold ring to pick up a courier. Open the map with ${k('map')} to plan your return.`;
    case 'ch3':
      if (!gun)
        return local
          ? `Hadapi batu yang meluncur ke arahmu. Serang dengan ${fire} sesaat sebelum terkena untuk memantulkannya.`
          : `Face an incoming boulder. Strike with ${fire} just before impact to send it back.`;
      break;
    case 'ch4':
      return local
        ? `Bidik raksasa di dekat meriam. Tekan ${k('command')} agar regumu mengeroyoknya.`
        : `Aim at a giant by the guns. Press ${k('command')} to call your squad onto the same target.`;
    case 'ch5':
      return local
        ? `Bidik roda emas. Tahan ${k('hookL')} dan ${k('reel')} untuk menarik kerekan dan mengunci gerbang.`
        : `Aim at a gold wheel. Hold ${k('hookL')} and ${k('reel')} to turn the winch and seal the gate.`;
    case 'ch6':
      return local
        ? `Tahan ${k('hookL')} atau ${k('hookR')} dan ${k('reel')} ke menara barat. Saat suar menyala, tekan ${k('interact')} untuk membuka sayap.`
        : `Hold ${k('hookL')} or ${k('hookR')} and ${k('reel')} to climb the west tower. Press ${k('interact')} to open your wings when it lights.`;
    case 'ch7':
      return local
        ? `Tahan ${k('orbit')} untuk mengejar penyerang. Jika terjatuh, tekan ${k('interact')} untuk naik ke geladak Oriel.`
        : `Hold ${k('orbit')} to chase a raider. If you fall, press ${k('interact')} to return to the Oriel.`;
    case 'ch8':
      return local
        ? `Bidik roda di tepi rel. Tahan ${k('hookL')} dan ${k('reel')} untuk menarik tuas sebelum kereta lewat.`
        : `Aim at a trackside wheel. Hold ${k('hookL')} and ${k('reel')} to pull the switch before the train passes.`;
    case 'ch9':
      return local
        ? `Tahan ${k('orbit')} untuk mengait pasak kuningan. Sambil tetap mengait, tahan ${k('reel')} sampai pasak tercabut.`
        : `Hold ${k('orbit')} to hook a brass pin. Keep the cable attached and hold ${k('reel')} to pull it free.`;
  }
  if (gun)
    return local
      ? `Tahan ${k('orbit')} untuk mengitari sasaran. Tahan ${fire} saat melintasi titik lemah.`
      : `Hold ${k('orbit')} to swing around your target. Hold ${fire} as you cross the weak spot.`;
  return local
    ? `Bidik raksasa dan tahan ${k('orbit')} untuk mengitarinya. Saat penanda berubah emas, serang dengan ${fire}.`
    : `Aim at a giant and hold ${k('orbit')} to swing behind it. Strike with ${fire} when the marker turns gold.`;
}
