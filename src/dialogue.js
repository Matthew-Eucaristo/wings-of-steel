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
  seam: [0.39, 3.75, "Red thread. Last of the spool.", "Benang merah. Ini sisa terakhir."],
  wing: [4.2, 8.18, "I've stitched it into your wings, along the edge.", "Kujahit benang ini di tepi sayapmu."],
  coat: [8.63, 12.24, "Same thread I used on my sister’s coat.", "Benang ini juga kupakai untuk menjahit mantel adikku."],
  familyDax: [12.69, 16.82, "Our brother Dax says she can outrun the wind.", "Kakak kami, Dax, bilang dia bisa mendahului angin."],
  finder: [17.27, 20.4, "Let's see if we can catch her.", "Coba kita susul dia."],
  torches: [21.24, 25.04, "Light the three towers! Show them the way home!", "Nyalakan ketiga menara! Tunjukkan jalan pulang!"],
  first: [25.49, 29.02, "First light! I can see the road!", "Suar pertama menyala! Jalannya kelihatan!"],
  second: [29.47, 33.32, "Two burning! Keep moving, pilot!", "Dua sudah menyala! Terus melaju, pilot!"],
  last: [33.77, 37.14, "One more push! Cover the bridge!", "Sedikit lagi! Lindungi jembatan!"],
  crossing: [37.98, 41.53, "Look! They’re crossing! All of them!", "Lihat! Mereka menyeberang! Semuanya!"],
  sister: [41.98, 46.12, "There’s my sister. She’s carrying my coat.", "Itu adikku. Dia membawa mantelku."],
  lead: [46.57, 50.56, "She’s right at the front. Of course she is.", "Dia paling depan. Sudah kuduga."],
  lan: [51.01, 53.98, "Tess! Over here!", "Tess! Di sini!"],
  allIn: [54.43, 58.37, "Thirty names. That's everyone.", "Tiga puluh nama. Semua selamat."],
  marks: [58.82, 61.17, "Dax wanted you to have this.", "Dax titip ini untukmu."],
  tied: [61.62, 65.28, "Oh! You're giving him a win?", "Oh! Kau biarkan dia menang sekali?"],
  shared: [65.73, 69.96, "One mark for each of you.", "Satu goresan untuk kalian masing-masing."],
  homeward: [70.41, 72.89, "Let's go home, little sister.", "Ayo pulang, Dik."],
  hitPlate: [73.73, 75.95, "You split the armor!", "Zirahnya terbelah!"],
  feather: [76.4, 80.82, "Look at you fly!", "Lihat, kau bisa terbang!"],
  unfurl: [81.27, 84.71, "Clear the roof. Open your wings!", "Lewati atap. Buka sayapmu!"],
  pushDown: [85.16, 89.24, "Nose down for speed! Pull up to climb!", "Tukik untuk menambah laju! Dongak untuk naik!"],
  sundial: [89.69, 94.0, "See those wind wheels? Ride the updraft!", "Lihat kincir itu? Ikuti arus udara naik!"],
  slipstream: [94.45, 98.17, "That's it! All three in one flight!", "Berhasil! Tiga kincir dalam satu penerbangan!"],
  edgeDive: [98.62, 102.14, "Dive on his back! Cut through the plate!", "Tukik dari belakang! Tembus zirahnya!"],
  noAir: [102.59, 106.16, "You're too slow! Drop your nose!", "Kau terlalu lambat! Menukiklah!"],
  watchRocks: [106.61, 109.98, "Incoming! Fold up and turn!", "Awas! Lipat sayap dan belok!"],
  getUp: [110.43, 114.46, "Take a breath, pilot. Try again.", "Tarik napas dulu. Coba lagi."],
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

const coach = {
  aimHigh: [
    0.12,
    3.61,
    'See that giant? Hook high, just below the head.',
    'Lihat raksasa itu? Kaitkan kabel tepat di bawah kepalanya.',
  ],
  holdLine: [
    3.97,
    7.42,
    'Hold the line. Let it swing you round.',
    'Tahan kabelnya. Biarkan ayunanmu membawamu ke belakang.',
  ],
  waitGold: [
    7.72,
    11.41,
    'Wait for gold. Then cut across the nape.',
    'Tunggu tanda emas. Lalu tebas tengkuknya.',
  ],
  catchNext: [
    11.79,
    15.13,
    'Good! Catch the next one before you land!',
    'Bagus! Sambar yang satu lagi sebelum mendarat!',
  ],
  twinCable: [15.63, 19.43, 'Pick a rooftop. Fire both cables.', 'Bidik atap. Tembakkan kedua kabel.'],
  reelIn: [
    19.78,
    23.7,
    'Reel in. Use the gas to build speed.',
    'Tarik kabelnya. Pakai gas untuk menambah kecepatan.',
  ],
  letGo: [
    24.08,
    27.87,
    'Let go at the bottom. Feel that lift?',
    'Lepas di titik terendah. Terasa dorongannya?',
  ],
  fireNape: [
    28.54,
    32.45,
    'Behind the neck. Keep firing as you pass.',
    'Bidik tengkuknya. Terus tembak sambil melintas.',
  ],
  flyHome: [
    32.94,
    36.6,
    'You’ve got it. Now bring them home.',
    'Kamu sudah siap. Sekarang bawa mereka pulang.',
  ],
  tryAgain: [
    37.05,
    40.74,
    'Lost the angle? Release, and hook again.',
    'Sudutnya meleset? Lepas, lalu kaitkan lagi.',
  ],
  otherSide: [41.02, 45.16, 'Other side! The armor’s gone!', 'Sisi satunya! Zirahnya sudah hancur!'],
  doubleCut: [45.4, 49.31, 'Two in one swing. That’s how it’s done.', 'Dua dalam sekali ayun. Begitu caranya.'],
  sidestep: [49.82, 53.5, 'Incoming! Cut left or right, now!', 'Awas! Mengelak ke kiri atau kanan, sekarang!'],
  loaded: [54.05, 57.77, 'Those guns are still loaded. Use them.', 'Pistolmu masih terisi. Gunakan!'],
  sendBack: [
    58.24,
    62.27,
    'Catch the rock with your blades. Send it back.',
    'Tangkis batunya dengan pedang. Pantulkan balik.',
  ],
};

const airmail = {
  seats: [
    0.22,
    4.13,
    'Thirty seats on the rescue train. We filled every one.',
    'Kereta evakuasi punya tiga puluh kursi. Semuanya terisi.',
  ],
  sack: [
    4.53,
    8.52,
    'But someone left a bag of letters on the platform.',
    'Tapi ada sekantong surat tertinggal di peron.',
  ],
  borrow: [
    9.09,
    13.1,
    'So I borrowed a ship. Think you can get us through?',
    'Jadi kupinjam kapal ini. Bisa bantu kami menyeberang?',
  ],
  offBow: [
    13.73,
    17.52,
    'Wings off the bow! Hook one and swing behind it!',
    'Musuh bersayap di depan! Kait satu, lalu ayun ke belakangnya!',
  ],
  redTrace: [
    18.23,
    21.71,
    'Look for the flare. He’s lining up a shot!',
    'Awas suar merah! Dia sedang membidik!',
  ],
  spar: [
    22.34,
    25.9,
    'Cut his wing, or go straight for the neck!',
    'Tebas sayapnya atau langsung incar tengkuknya!',
  ],
  breath: [
    26.52,
    29.78,
    'Good hit! We’ve got a moment to breathe.',
    'Bagus! Sekarang kita bisa bernapas sebentar.',
  ],
  twoMore: [
    30.57,
    33.93,
    'Two more coming in. Take the closest first!',
    'Dua lagi datang. Habisi yang terdekat dulu!',
  ],
  ironBird: [
    34.44,
    38.22,
    'That big one’s wearing iron. Crack it open!',
    'Yang besar pakai zirah besi. Hancurkan!',
  ],
  haul: [
    38.88,
    42.61,
    'Grab the lift line. I’ll haul you back up.',
    'Raih tali katrolnya. Biar kutarik ke atas.',
  ],
  motor: [
    43.19,
    46.52,
    'We just lost an engine. Keep them off us!',
    'Satu mesin mati! Jauhkan mereka dari kapal!',
  ],
  mayday: [
    47.21,
    50.58,
    'One more hit like that and we’re going down!',
    'Sekali lagi kena seperti itu, kita jatuh!',
  ],
  board: [
    51.33,
    55.62,
    'That’s the last of them. You’d better come aboard.',
    'Itu yang terakhir. Ayo naik ke kapal.',
  ],
  address: [56.16, 60.55, 'Look at this one. It’s addressed to me.', 'Lihat yang ini. Suratnya untukku.'],
  dearMa: [
    61.27,
    65.88,
    'Dear Ma. I saved you a seat on the train.',
    'Untuk Ibu. Sudah kusisakan satu kursi di kereta.',
  ],
  nextTrain: [66.58, 70.25, 'Well. I’ll have to catch the next one.', 'Yah, aku harus naik kereta berikutnya.'],
};
const express = {
  circle: [0.19, 4.24, 'The rescue train. It’s been circling the valley all night.', 'Kereta penyelamat. Semalaman kereta itu mengitari lembah.'],
  boots: [4.69, 8.81, 'So I put my boots on, and I caught it.', 'Jadi kupakai sepatu botku dan kukejar keretanya.'],
  onRoof: [9.26, 13.35, 'Look up. They’re coming for the engine!', 'Lihat ke atas! Mereka mengincar lokomotif!'],
  east: [13.81, 18.05, 'Swing out over the edge. Take the one on the right!', 'Berayunlah ke luar. Habisi yang di kanan!'],
  fist: [18.51, 22.31, 'That arm! Cut it before he hits the train!', 'Lengan itu! Potong sebelum dia menghantam kereta!'],
  rush: [22.83, 26.51, 'Two of them! One on either side!', 'Ada dua! Di kiri dan kanan!'],
  lastCar: [27.0, 30.79, 'Watch the last car. There are people in there!', 'Awas gerbong terakhir! Ada orang di dalamnya!'],
  wire: [31.33, 35.23, 'Use the rescue cable. I’ll pull you back up.', 'Pakai kabel penyelamat. Kutarik kau ke atas.'],
  breakfast: [35.75, 39.38, 'Good. Catch your breath while you can.', 'Bagus. Tarik napas dulu selagi sempat.'],
  warden: [39.96, 44.23, 'Oh, that one’s huge. He’s wearing iron!', 'Besar sekali. Dia pakai zirah besi!'],
  bell: [44.83, 48.59, 'Hit the plate. Then turn back and hit him again!', 'Hantam pelatnya. Lalu berbalik dan serang lagi!'],
  bent: [49.19, 53.12, 'We’re losing steam! We can’t take another hit!', 'Tekanan uap turun! Sekali lagi kena, kita tamat!'],
  clearLine: [53.66, 57.6, 'The line is clear! Get back on board!', 'Jalur aman! Kembali ke kereta!'],
  whistle: [58.17, 62.45, 'Hear that? Two whistles. We’re through the pass.', 'Dengar? Dua siulan. Kita sudah melewati celah.'],
  ticket: [63.03, 67.26, 'I thought she’d be asleep by the time I got here.', 'Kukira dia sudah tidur waktu aku sampai di sini.'],
  window: [67.96, 72.73, 'But there she was. Saving me the window seat.', 'Ternyata dia masih menungguku. Menyisakan kursi di jendela.'],
};
const toll = {
  counting: [1.18, 4.56, 'She likes counting the bells when we get home.', 'Tiap pulang, dia suka menghitung bunyi lonceng.'],
  eighth: [4.91, 9.37, 'There are eight towers on the hill. She counted nine.', 'Ada delapan menara di bukit. Dia menghitung sembilan.'],
  walking: [9.76, 14.51, 'Then she took my hand and said, “Mum, that one’s walking.”', 'Dia menggenggam tanganku. “Bu, yang itu berjalan.”'],
  aboard: [14.91, 19.73, 'There are people inside that thing. Take out the locks!', 'Ada orang di dalamnya. Hancurkan penguncinya!'],
  brassPin: [20.14, 24.81, 'Put a hook in the brass pin. Reel it out!', 'Kaitkan kabel ke pasak kuningan. Tarik sampai lepas!'],
  pinSpear: [25.18, 29.49, 'Or use a spear. Aim for the light.', 'Atau pakai tombak. Bidik cahayanya.'],
  tollJump: [29.89, 33.49, 'Bell’s swinging! Get off the ground!', 'Lonceng berayun! Cepat naik!'],
  foundYou: [33.84, 37.52, 'It’s got your range. Break away!', 'Kamu dibidik. Menghindar!'],
  clearArm: [37.9, 41.02, 'Clear the arm! Now!', 'Jauhi lengannya! Sekarang!'],
  pinFree: [41.37, 44.81, 'Pin’s out! Go for the cut!', 'Pasaknya lepas! Tebas sekarang!'],
  nextTower: [45.32, 49.74, 'First tower’s down. Swing across to the other one!', 'Menara pertama runtuh. Berayun ke sebelahnya!'],
  engineRoom: [50.02, 54.75, 'There! Between the spires. That’s the drive!', 'Itu! Di antara kedua menara. Mesin penggeraknya!'],
  liftOff: [55.02, 59.1, 'You’re too low! Catch the updraft!', 'Terlalu rendah! Manfaatkan semburan uap!'],
  wholeHill: [59.54, 63.23, 'The whole hill’s coming apart!', 'Seluruh bukit mulai runtuh!'],
  bentKnee: [63.65, 67.86, 'That did it! She’s going down!', 'Berhasil! Bentengnya turun!'],
  listenClose: [68.51, 72.99, 'When it knelt, I put my ear to the door.', 'Saat benteng itu berlutut, kudekatkan telinga ke pintunya.'],
  codeKnock: [73.44, 78.29, 'I knocked twice. Waited. Then once more.', 'Kuketuk dua kali. Kutunggu. Lalu sekali lagi.'],
  answerBack: [78.77, 83.18, 'Someone knocked back. And then someone else.', 'Ada yang membalas. Lalu terdengar balasan lain.'],
  hundred: [83.95, 89.27, 'My little girl counted all the way to a hundred.', 'Putriku terus menghitung sampai seratus.'],
};
const flight = {
  lineGone: [0.05, 2.82, 'I’m hit! My line’s gone!', 'Kena! Kabelku putus!'],
  miraDown: [2.89, 6.03, 'Mira’s down! Find the gold flare!', 'Mira jatuh! Cari suar emas!'],
  renoDown: [6.1, 8.84, 'Reno’s down! Go!', 'Reno jatuh! Cepat!'],
  daxUp: [8.91, 11.75, 'That was close. Thanks for the lift.', 'Nyaris saja. Terima kasih sudah menjemputku.'],
  gunLine: [11.82, 14.74, 'Mark’s clear. Guns are ready.', 'Sasaran terlihat. Meriam siap.'],
  markLine: [14.81, 17.66, 'I see your flare. Moving in.', 'Suarmu terlihat. Aku mendekat.'],
  helpLine: [17.73, 20.44, 'Hang on! I’ll cut you loose!', 'Bertahan! Kupotong tangannya!'],
  legLine: [20.51, 23.35, 'Mira’s got the leg. Take the neck!', 'Mira melumpuhkan kakinya. Tebas tengkuknya!'],
  armLine: [23.42, 26.14, 'He’s winding up. I’ll take the arm!', 'Dia mau melempar. Kutangani lengannya!'],
  cartLine: [26.21, 29.02, 'I’ve got the wagon. You go ahead.', 'Aku jaga gerobak. Kau duluan.'],
  pealLine: [29.09, 31.97, 'That bell! They can hear it!', 'Lonceng itu! Mereka bisa mendengarnya!'],
  daxHome: [32.04, 34.63, 'Still here, Captain. Still here.', 'Aku masih di sini, Kapten. Masih di sini.'],
};
const lookout = {
  twoFlares: [0.55, 4.12, 'Two flares. Those are our tree runners.', 'Dua suar. Itu regu pengintai kita.'],
  snarled: [4.91, 8.66, 'Their lines are tangled. They can’t get down.', 'Kabel mereka kusut. Mereka tak bisa turun.'],
  ifHear: [9.77, 13.45, 'Pip! If you can hear me, whistle!', 'Pip! Kalau kau bisa dengar, bersiullah!'],
  heardYou: [15.1, 17.23, 'I hear you, kid.', 'Kudengar, Nak.'],
  goldHitch: [18.05, 21.2, 'Hook the gold clasp. Reel it open!', 'Kaitkan kabel ke pengunci emas. Tarik sampai lepas!'],
  freedOne: [21.84, 24.95, 'One loose. She’s got her reserve line.', 'Satu sudah bebas. Dia pakai kabel cadangan.'],
  wrongWay: [25.94, 29.21, 'The second flare’s moving! Follow the smoke!', 'Suar kedua bergerak! Ikuti asapnya!'],
  foundPip: [30.61, 33.03, 'There he is! Above the trail!', 'Itu dia! Di atas jalan!'],
  pipClear: [34.06, 36.57, 'Pip’s clear! We’re all here.', 'Pip selamat! Kita lengkap.'],
  snarePost: [38.78, 41.38, 'I’ve rigged a tripwire across the trail.', 'Kupasang kawat jebakan melintasi jalan.'],
  pullCatch: [42.41, 45.15, 'Reel that wheel to set the trap.', 'Tarik roda itu untuk mengencangkan kawat.'],
  standBy: [45.82, 48.93, 'The line’s tight. Stay off the road.', 'Kawatnya tegang. Jauhi jalan.'],
  followRuts: [49.62, 53.06, 'Follow the tracks. He’ll make for the outpost.', 'Ikuti jejaknya. Dia menuju pos kita.'],
  snared: [54.41, 56.98, 'He’s down! Hit him now!', 'Dia jatuh! Serang sekarang!'],
  dodgedWire: [57.85, 61.26, 'He’s past the wire! Take out a leg!', 'Dia lolos! Putuskan urat kakinya!'],
  hideBark: [62.51, 65.68, 'Incoming! Put a tree between you and him!', 'Awas! Berlindung di balik pohon!'],
  recall: [67.94, 70.13, 'I taught him that whistle.', 'Aku yang mengajarinya bersiul.'],
  forgot: [72.13, 74.49, 'He’d forget the way back to camp, see.', 'Dulu dia sering lupa jalan pulang ke perkemahan.'],
  answerIt: [75.96, 78.93, 'He’d whistle once. I’d whistle back.', 'Dia bersiul sekali. Aku membalasnya.'],
  leadWay: [79.71, 83.59, 'Today, he led the way home.', 'Hari ini, dia yang menuntun kami pulang.'],
};
const ledger = {
  stall: [0.48, 4.26, 'Pilot! Above the market!', 'Pilot! Di atas pasar!'],
  carbon: [4.81, 9.25, 'Three couriers. Three pages from the same book.', 'Tiga kurir. Tiga halaman dari buku yang sama.'],
  inRain: [9.82, 14.52, 'Every family outside the wall is in that book.', 'Semua keluarga di luar tembok tercatat di situ.'],
  roofWatch: [14.94, 19.28, 'Bring them here. I’ll keep the lamp lit.', 'Antar mereka kemari. Kujaga lampunya tetap menyala.'],
  idOrrin: [19.72, 23.67, 'There’s Orrin! On the west roof!', 'Itu Orrin! Di atap barat!'],
  catchHint: [24.15, 28.41, 'Aim at his harness. Fire the rescue line!', 'Bidik sabuknya. Tembakkan kabel penyelamat!'],
  returnLight: [28.96, 32.56, 'Follow the blue lamps back to me!', 'Ikuti lampu biru untuk kembali kemari!'],
  clearOrrin: [33.09, 37.13, 'Orrin’s here. First page is dry.', 'Orrin tiba. Halaman pertama masih kering.'],
  idJune: [37.61, 41.68, 'East roof! June’s waving you down!', 'Atap timur! June melambaikan tangan!'],
  eastSafe: [42.13, 45.72, 'June, come on in. I’ve got you.', 'June, masuklah. Kau aman di sini.'],
  idKit: [46.15, 49.86, 'Kit’s alone out there. South of the clock.', 'Kit sendirian di selatan menara jam.'],
  airMail: [50.38, 54.26, 'You caught him in midair! Nice work!', 'Kau menangkapnya di udara! Bagus sekali!'],
  groundPost: [54.82, 58.58, 'That roof’s gone! Look down in the street!', 'Atapnya runtuh! Lihat jalan di bawahmu!'],
  snapPost: [59.15, 62.52, 'Line’s caught! Try another angle!', 'Kabel tersangkut! Coba dari arah lain!'],
  threeSafe: [63.08, 67.14, 'Three pages! Now get those giants out of here!', 'Tiga halaman lengkap! Sekarang usir para raksasa itu!'],
  wetInk: [67.74, 71.85, 'Look. The ink ran right through the paper.', 'Lihat. Tintanya merembes sampai ke belakang.'],
  copyNames: [72.38, 76.69, 'I can still read the names. All thirty.', 'Aku masih bisa membaca namanya. Tiga puluh orang.'],
  coatLine: [77.17, 81.83, 'My sister borrowed my red coat this morning.', 'Adikku meminjam mantel merahku tadi pagi.'],
  windowLamp: [82.25, 84.55, 'I’ll leave the light on.', 'Akan kubiarkan lampunya menyala.'],
};
const apple = {
  spool: [0.39, 2.66, 'See these little cuts in the brass?', 'Lihat goresan kecil di kuningan ini?'],
  tally: [
    3.11,
    7.03,
    'My sister kept score every time we raced.',
    'Adikku selalu mencatat hasil balapan kami.',
  ],
  tallyLoss: [7.48, 10.99, 'Every single one of those is a loss.', 'Tiap goresan itu tandanya aku kalah.'],
  dare: [11.44, 14.74, 'Blue gates. Straight down the avenue.', 'Gapura biru. Lurus menyusuri jalan utama.'],
  stake: [
    15.19,
    18.92,
    'First one to the wall gets my last apple.',
    'Yang pertama sampai tembok dapat apel terakhirku.',
  ],
  offMark: [19.76, 21.93, 'On your left!', 'Aku di kirimu!'],
  upGate: [
    22.38,
    25.92,
    "Next one's high! Hook the brass rail!",
    'Berikutnya di atas! Kaitkan kabel ke palang kuningan!',
  ],
  gateWon: [26.37, 29.66, 'You beat me! Fair and square.', 'Kau menang! Aku mengaku kalah.'],
  gateLost: [30.11, 33.57, 'I won! I actually won!', 'Aku menang! Benar-benar menang!'],
  shortRide: [34.02, 37.01, 'Both winches, above the gate!', 'Kedua kerekan, di atas gerbang!'],
  gateHalf: [37.46, 41.35, "That's one! Swing across for the other!", 'Satu beres! Ayunkan badan ke seberang!'],
  gateUp: [41.8, 45.88, 'Wheels locked! Raise the iron!', 'Kerekan terkunci! Angkat segelnya!'],
  kingAwake: [
    46.33,
    50.84,
    "That's the Sovereign! Don't let him call for help!",
    'Itu Sang Penguasa! Cegah dia memanggil bala bantuan!',
  ],
  kingCall: [51.29, 53.83, 'Strike his eyes! Now!', 'Serang matanya! Sekarang!'],
  kingFail: [54.28, 56.94, 'You cut him off. Good work.', 'Kau menghentikannya. Bagus.'],
  gateRush: [57.39, 61.11, "The wagon's pinned! Clear the road!", 'Gerobak terkepung! Buka jalan!'],
  fruit: [61.95, 65.04, 'Here. Half each.', 'Nih. Kita bagi dua.'],
  noTally: [65.49, 67.66, 'My sister could have beaten us both.', 'Adikku pasti bisa mengalahkan kita berdua.'],
  goEast: [68.11, 72, "She's out there somewhere, by the aqueduct.", 'Dia ada di luar sana, dekat akuaduk.'],
  nextMark: [
    72.45,
    74.74,
    "Think I'll let her make the next mark.",
    'Biar dia yang menggoreskan tanda berikutnya.',
  ],
};

const garrison = {
  watchW: [0.39, 3.7, 'I rang that night bell for forty years.', 'Empat puluh tahun aku membunyikan lonceng malam itu.'],
  watchE: [4.15, 8.12, 'My wife heard it all the way down at the bakery.', 'Istriku bisa mendengarnya sampai ke toko roti.'],
  farBell: [8.57, 11.4, 'Last winter, we melted it down.', 'Musim dingin lalu kami melebur lonceng itu.'],
  brassGun: [11.85, 14.57, 'Made a good gun, didn’t it?', 'Jadi meriam bagus, kan?'],
  lineHold: [15.02, 18.53, 'Keep one gun standing. That’s all we need.', 'Pertahankan satu meriam. Itu sudah cukup.'],
  smelt: [19.37, 21.66, 'West gun, look alive!', 'Meriam barat, bersiap!'],
  eastCrew: [22.11, 24.4, 'East crew, get down!', 'Regu timur, tiarap!'],
  landBrass: [24.85, 28.13, 'Stay by the gun. I can fix that wheel.', 'Tetap di dekat meriam. Bisa kuperbaiki rodanya.'],
  mountBell: [28.58, 31.16, 'Take the gun. Make it count.', 'Pegang kendalinya. Bidik baik-baik.'],
  launchBell: [31.61, 34.69, 'Use the recoil to launch yourself!', 'Manfaatkan hentakannya untuk melesat!'],
  caughtBell: [35.14, 37.43, 'Now that’s how you fly!', 'Begitu caranya terbang!'],
  slingBell: [37.88, 40.25, 'Look up! Cut it out of the sky!', 'Lihat ke atas! Sambar di udara!'],
  groundBell: [40.7, 43.41, 'Lost a wheel. We can still fire!', 'Rodanya lepas. Kita masih bisa menembak!'],
  forgeBell: [43.86, 47.22, 'There. See that hammer in his hand?', 'Itu dia. Lihat palu di tangannya?'],
  slagBell: [47.67, 49.96, 'Send that one back to him!', 'Kembalikan proyektil itu padanya!'],
  bellCounter: [50.41, 52.7, 'Right through the armour!', 'Tembus zirahnya!'],
  neckBell: [53.15, 56.04, 'His neck’s exposed. Get behind him!', 'Tengkuknya terbuka. Serang dari belakang!'],
  fellBell: [56.49, 59.21, 'One gun left. Hold the road!', 'Tinggal satu meriam. Pertahankan jalan!'],
  allQuiet: [60.05, 62.93, 'Hold your fire. Listen.', 'Tahan tembakan. Dengar.'],
  rainBell: [63.38, 66.05, 'That’s coming from the bakery.', 'Bunyinya dari toko roti.'],
  replyBell: [66.5, 70.11, 'Three short taps for the end of my shift.', 'Tiga ketukan pendek, tanda waktu jagaku usai.'],
  bakerBell: [70.56, 73.82, 'She says it’s time I came home.', 'Katanya aku harus pulang.'],
};
export const lines = new Map();
for (const [track, entries] of Object.entries({ command, operations, veya, coach, airmail, express, toll, flight, lookout, ledger, garrison, apple })) {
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
    case 'toll':
    case 'express':
    case 'airmail':
    case 'coach':
      return 'RHEA';
    case 'apple':
    case 'lookout':
    case 'flight':
    case 'operations':
      return 'DAX';
    case 'garrison':
      return 'GARRAN';
    case 'ledger':
    case 'veya':
      return 'VEYA';
    default:
      return language === 'id' ? 'KOMANDO' : 'COMMAND';
  }
}

const chapters = {
  spool: 'V  ·  SEGEL BAJA',
  tally: 'DAX  ·  KOPRAL',
  tallyLoss: 'CATATAN KEKALAHAN',
  dare: 'JALAN SELATAN',
  stake: 'SATU APEL TERAKHIR',
  fruit: 'DI ATAS GERBANG',
  noTally: 'PEMENANG SEJATI',
  goEast: 'KE TIMUR',
  nextMark: 'GORESAN BERIKUTNYA',
  watchW: 'IV  ·  BENTENG TERKEPUNG',
  watchE: 'GARRAN  ·  PENJAGA LONCENG',
  farBell: 'MUSIM DINGIN LALU',
  brassGun: 'LONCENG MALAM',
  lineHold: 'JALAN SELATAN',
  allQuiet: 'SETELAH TEMBAKAN TERAKHIR',
  rainBell: 'TOKO ROTI',
  replyBell: 'TIGA KETUKAN',
  bakerBell: 'WAKTU PULANG',
  stall: 'II  ·  BAYANGAN MENARA JAM',
  carbon: 'TIGA KURIR',
  inRain: 'VEYA  ·  PENJAGA SUAR',
  roofWatch: 'ATAP MARKAS',
  wetInk: 'BUKU DAFTAR',
  copyNames: 'TIGA PULUH NAMA',
  coatLine: 'MANTEL MERAH',
  windowLamp: 'LAMPU DI JENDELA',
  seats: 'BAB VII · SURAT TERAKHIR',
  sack: 'PELABUHAN UDARA ASTER',
  borrow: 'RHEA · PILOT ORIEL',
  address: 'SATU SURAT TERSISA',
  dearMa: 'UNTUK IBU',
  nextTrain: 'PULANG',
  counting: 'IX  ·  LONCENG KESEMBILAN',
  eighth: 'BUKIT CARILLON',
  walking: 'RHEA  ·  PILOT ORIEL',
  aboard: 'BENTENG LONCENG',
  listenClose: 'SETELAH DENTANG TERAKHIR',
  codeKnock: 'PINTU BARAT',
  answerBack: 'BALASAN',
  hundred: 'SERATUS',
  circle:'VIII  ·  KURSI DI JENDELA',
  boots:'RHEA  ·  PILOT ORIEL',
  onRoof:'JALUR LEMBAH',
  whistle:'DUA SIULAN',
  ticket:'GERBONG ENAM',
  window:'KURSI DUA BELAS',
  couriers: 'BAB II · BAYANGAN MENARA JAM',
  trees: 'BAB III · HUTAN PARA RAKSASA',
  twoFlares: 'III  ·  HUTAN PARA RAKSASA',
  snarled: 'REGU PENGINTAI',
  ifHear: 'DAX  ·  SAYAP EMPAT',
  heardYou: 'BALASAN',
  recall:'POS KANOPI',
  forgot:'DAX  ·  SAYAP EMPAT',
  answerIt:'SIULAN',
  leadWay:'JALAN PULANG',
  crews: 'BAB IV · BENTENG TERKEPUNG',
  timber: 'BAB V · SEGEL BAJA',
  home: 'DISTRIK HALVARD',
  gate: 'GERBANG SELATAN',
  engineers: 'TEMBOK JEBOL',
  seam: 'VI  ·  SUAR FAJAR',
  wing: 'VEYA  ·  PENJAGA SUAR',
  coat: 'MANTEL MERAH',
  familyDax: 'KELUARGA',
  finder: 'JALUR ANGIN',
  sister: 'TIGA PULUH NAMA',
  lead: 'TERDEPAN',
  lan: 'TESS',
  allIn: 'SEMUA SELAMAT',
  marks: 'TITIPAN DAX',
  tied: 'SATU KEMENANGAN',
  shared: 'SERI',
  homeward: 'PULANG',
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
    if (this.audio.game?.departure) this.audio.game.departure.lineCue = null;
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
    const departure = this.audio.game?.departure;
    if (departure) {
      departure.lineCue = [key, priority, cinematic];
      // The announcement is reserved. Its voice and subtitle clocks
      // both start when the first frame is actually visible.
      this.cooldown = Infinity;
      return;
    }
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
