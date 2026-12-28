# Grafis, performa dan pengujian

[Main di GitHub Pages](https://matthew-eucaristo.github.io/wings-of-steel/) · [Panduan terbang](MEMULAI.md) · [Menjalankan kode](../README.md)

## Memilih pengaturan

Mulailah dengan **Resolusi adaptif** aktif dan **Target adaptif** 60 FPS. Nyalakan **Penghitung FPS** lalu coba lintasan yang sama selama beberapa putaran. Pertahankan ukuran jendela, cuaca, sudut pandang dan kode peta. Ubah satu pilihan setiap kali agar perbedaannya terlihat. Tombol **G** mengganti tingkat kualitas ketika bermain.

| Prioritas | Pengaturan awal yang disarankan |
| --- | --- |
| Kualitas gambar | Tinggi, skala 100%, SMAA, GTAO, detail kabut Penuh dan jarak pandang Panoramik. Perhatikan biaya GPU di tengah hujan. |
| Pertempuran cepat | Tinggi atau sedang, skala 100%, FXAA, SSAO, detail Seimbang dan jarak pandang Jauh. Aktifkan resolusi adaptif. |
| GPU terintegrasi | Sedang, skala 80%, FXAA, detail Seimbang. Matikan pantulan ruang layar terlebih dulu. Jika masih berat, pilih Rendah dan coba target 30 FPS. |
| Kamera nyaman | Aktifkan Kamera stabil dan FOV tetap. Matikan guncangan serta efek laju dan lensa. Coba sudut pandang orang ketiga dengan V. |

Pilihan ini adalah titik awal untuk pengujian. Kemampuan GPU, driver, beban CPU dan laju penyegaran layar menentukan hasilnya. Pada tingkat Rendah, bayangan matahari, bloom, AO, pantulan ruang layar dan kabut volumetrik nonaktif. SMAA dan TAA beralih ke FXAA. Pilihan awal kembali saat kualitas dinaikkan.

## Istilah yang berguna saat menilai gambar

| Istilah | Cara kerjanya di Wings of Steel | Batas yang terlihat |
| --- | --- | --- |
| **PBR**, physically based rendering | Material standar Three.js memakai kekasaran dan sifat logam. Normal map menambahkan relief pada batu dan permukaan lain. Lingkungan langit disaring dengan PMREM untuk pantulan kasar. | Sebagian detail kecil memakai warna verteks, material sederhana, atau tekstur yang dibuat saat permainan dimuat. |
| **Ambient occlusion** atau AO | SSAO memeriksa sepuluh sampel kedalaman dalam pola spiral. Alternatif GTAO memakai pencarian horizon dan penyaring derau Three.js. Keduanya memperjelas kontak pada lekuk dan sambungan. | Hanya satu metode aktif sekaligus. Informasi di luar layar terbatas. HBAO dan RTAO bukan pilihan di build ini. |
| **Indirect lighting** dan GI | Kisi probe menghitung perkiraan pantulan difus pertama dan bagian langit yang tertutup pada enam ketinggian. Lingkungan sekitar diperbarui saat bangunan berubah. | Pantulan tambahan dari setiap benda bergerak tidak dihitung seperti pada path tracing. |
| **Shadow maps** | Peta bayangan dekat mengikuti pemain atau kamera film. Peta jauh menyimpan bentuk bangunan, jembatan, pohon dan kapal dalam versi sederhana. Peralihan halus di tepi area dekat mengurangi perubahan mencolok. | Detail jauh lebih kasar. Ukuran peta dekat 2048 pada tingkat tinggi dan 1024 pada tingkat sedang. |
| **Aerial perspective** dan **volumetric fog** | Kabut jarak mengurangi kontras objek jauh. Sepuluh langkah di sepanjang sinar kamera memperkirakan kerapatan menurut ketinggian, gerak udara, cahaya dan bayangan matahari. | Integrasi volumetrik dibatasi hingga 540 meter. Efek ini berbeda dari blur lensa yang bergantung pada jarak fokus. |
| **Screen-space reflections**, SSR | Sinar pantulan berjalan di buffer kedalaman untuk genangan dan air. Langkah tambahan memperhalus letak perpotongan. | Pantulan akan memudar saat sumber keluar dari layar. Pencahayaan lingkungan tetap tersedia. Tidak ada akselerasi ray tracing perangkat keras. |
| **HDR, bloom dan tone mapping** | Warna terang dipisahkan sebelum konversi ke layar. Beberapa tingkat resolusi menyebarkan pancaran, lalu kurva ACES Filmic dan konversi sRGB menjaga detail sorotan. | Jalur pengolahan internal memakai rentang dinamis tinggi. Output browser menggunakan sRGB. |
| **Depth of field** atau Fokus sinematik | Kamera mengikuti wajah, apel, surat atau kursi dalam adegan dekat Bab II, III, IV, V, VII, VIII dan IX. Kedalaman tiap piksel membatasi sampel latar agar warna di tepi subjek tidak menyebar. | Nonaktif saat bertarung, pada kualitas Rendah atau saat Kamera stabil aktif. Kabut jarak punya kontrol sendiri. |
| **Anti-aliasing** | FXAA menghaluskan tepi dengan biaya rendah. SMAA memeriksa pola tepi untuk menjaga bentuk kabel dan siluet. | Keduanya bekerja pada bingkai saat ini. Detail yang lebih kecil dari satu piksel masih bisa berkedip saat kamera bergerak. |
| **TAA** | Menggabungkan detail dari delapan posisi sampel secara bergiliran. Pilih opsi ini untuk atap, dedaunan dan detail kecil saat mengamati kota. | Memakai satu tekstur riwayat RGBA16F, sekitar 15,8 MiB pada 1920 × 1080. Gerak karakter, cahaya transparan dan kabel bisa meninggalkan jejak singkat. |
| **LOD, instancing dan culling** | Derajat detail menyesuaikan jarak dan ukuran proyeksi. Geometri berulang berbagi data. Kelompok bangunan dipilih per bagian kota. Rumput berulang mengikuti posisi kamera. | Ini pendekatan WebGL 2. Nanite milik Unreal Engine menggunakan sistem geometri virtual tersendiri. |

### Detail saat kamera bergerak

[TAA](../src/temporal.js) menggeser proyeksi dunia kurang dari setengah piksel untuk setiap sumbu. Kedalaman pandang dan matriks kamera membawa sampel lama ke koordinat layar saat ini. Filter kubik dan pemeriksaan warna tetangga di ruang YCoCg mengurangi tepian ganda. Penajaman berjalan setelah pemetaan nada supaya tidak menumpuk di riwayat. Pembidikan, antarmuka, serta lengan dan senjata orang pertama berada di luar riwayat. Saat pindah kamera, melompat ke waktu lain dalam tayangan ulang, mengubah resolusi atau memulihkan WebGL, penggabungan dimulai lagi.

Untuk membandingkan mode AA, amati angka di menara jam dengan skala tetap, butiran film dan efek kecepatan mati. Putar perlahan, lalu terbang melintasi bidang jam. TAA menjaga detail kecil lebih stabil pada kamera tenang. Saat melihat jejak pada benda bergerak, coba SMAA. [Tes proyeksi](../tests/temporal.test.mjs) memeriksa perpindahan titik dunia, pemulihan kamera, perubahan ukuran dan kegagalan render. Uji Chromium juga membaca hasil render saat hujan dengan GTAO.

## Mengapa performa bisa berbeda

- **Resolusi.** Skala 80% berarti sekitar 64% jumlah piksel pada ukuran keluaran yang sama sebelum pembatas lain diterapkan. Mode Seimbang menghitung kabut dan SSAO pada separuh lebar dan tinggi, lalu menggabungkannya memakai bobot kedalaman. Senjata orang pertama dan antialiasing tetap memakai resolusi keluaran.
- **Anggaran bingkai.** Target 30, 60, 90, 120 dan 144 FPS memberi sekitar 33,3, 16,7, 11,1, 8,3 dan 6,9 milidetik per bingkai. Jika browser mendukung pengukuran GPU asinkron, sistem mempertimbangkan waktu GPU sebelum menurunkan resolusi. Skala adaptif pulih bertahap saat beban turun.
- **Simulasi.** Gerakan dan kontak memakai langkah kecil sesuai kecepatan dan ukuran tubuh. Uji simulasi 144 Hz memeriksa konsistensi fisika. Untuk mengukur FPS sungguhan, hitung waktu antarbingkai yang ditampilkan pada perangkat tujuan.
- **CPU dan memori.** Worker menyiapkan geometri tubuh untuk digunakan kembali. Panel dan atap yang hancur memanfaatkan fragmen bersama. Mengurangi skala gambar paling berguna saat waktu GPU mendominasi. Perhatikan juga nilai 1% terendah untuk melihat sentakan singkat.
- **Peta dan fisika.** Kode Aster menghasilkan susunan bengkel yang dapat diulang. Posisi atap, titik kait, karakter dan gerbong menggunakan koordinat yang sama. Bagian tembok tertentu dapat pecah, tetapi objek latar, lereng jauh dan viaduk kereta tetap utuh.
- **Audio.** Musik pengejaran, sulih suara dan suara roda kereta dimuat saat dibutuhkan. Takarir punya jam sendiri. Jika audio terlambat dimuat, kalimat dimulai dari posisi waktu yang sesuai. File HTML mandiri menyertakan aset di dalamnya.

## Hutan dan jarak pandang

- Tujuh puluh [batang pohon](../src/forest/trunk.js) menyempit ke atas. Sinar kait, kontak dengan badan dan lintasan kabel mengikuti bentuk kerucut terpancung. Bagian atasnya datar dan bisa dipijak. Relief kulit kayu dan akar kecil berfungsi sebagai detail visual.
- [Geometri batang](../src/forest/woodlot.js) disimpan per kelompok. Daftar indeks berubah saat jarak ke tiap pohon melewati ambang detail. Selisih dua ambang sepanjang sebelas meter mengurangi kedipan saat kamera bergerak bolak-balik. Kanopi dan semak memakai instancing. Pakis di dekat kamera memiliki tiga ruas yang bisa menekuk dan disederhanakan sampai satu ruas pada jarak jauh.
- [Jejak](../src/forest/tracks.js) memakai peta satu kanal dengan dua piksel per meter. Simulasi memperbarui piksel yang aktif sepuluh kali per detik dan berhenti saat jeda. Ledakan membuat cekungan bundar, sedangkan langkah raksasa menekan rumput sesuai arah telapak. Kedua bentuk ini bersifat visual dan tidak mengubah permukaan untuk mendarat.
- Kerapatan kabut volumetrik dan [suara satwa](../src/forest/canopy.js) mengikuti posisi kamera relatif terhadap sabuk hutan. Suara diunduh saat dibutuhkan. Hujan, malam, pertempuran dan langkah raksasa yang dekat meredam kicau burung. Serbuk sari dan kunang-kunang hanya muncul jika dedaunan aktif, kualitas minimal Sedang dan Kamera stabil mati.
- Empat sudut pos berbagi pola lampu yang sama. Shader menilai jarak terhadap lentera terdekat untuk mewarnai permukaan dan tanah. Pengulangan pola menghemat perhitungan dua belas sumber cahaya terpisah.

### Penyelamatan di kanopi

[Pengunci](../src/forest/hunt.js) memakai pengait kerekan gerbang. Arah kamera menentukan calon sasaran, lalu jalur dari pinggang ke pengunci diuji terhadap geometri peta. Putusnya kabel menghentikan tarikan. Checkpoint menyimpan jarak turun Pip, posisi putaran pengunci, jumlah penyintas dan putaran roda perangkap.

[Lintasan penyelamatan](../src/forest/pursuit.js) mengambil titik tumpuan dari cabang pohon di dunia permainan. Setelah jatuh bebas 0,39 detik, kabel cadangan melengkungkan lintasan pengintai ke atas cabang. Uji kaki Pelempar Batu memakai segmen antara dua posisi pergelangan kaki terhadap kedua ujung kawat. Jika ia mengitari ujung kawat, pengejaran dan serangan tetap berlanjut.

[Adegan Dax](../src/forest/film.js) menghitung posisi pergelangan tangan dari posisi pipi, arah siku dan panjang kedua tulang lengan. Gerak mulut mengikuti amplitudo dialog yang diukur 24 kali per detik. Suara latar hutan, 20 dialog, siulan dan musik kejaran dimuat sesuai arena dan bab. Takarir tetap mengikuti waktu adegan jika suara belum tersedia.

### Lepas dari sudut dinding

Dua kabel yang saling menahan dapat membuat pilot diam walaupun kecepatan sebelum koreksi posisi masih tinggi. `src/physics/wall-turn.ts` memeriksa perpindahan selama 0,44 detik, kontak dinding dan perintah pemain. Saat pilot terus maju dan menarik kedua pengait otomatis, sistem mencari sisi terbuka di kiri dan kanan. Di atap, dua kabel pendek bisa dilepas dengan lompatan setelah memeriksa ruang di atas kepala. Gerak dijalankan lewat perubahan kecepatan. Tabrakan dan penggunaan gas tetap berlaku. Kemudi samping, bidikan manual, kabel tunggal dan tarikan pada musuh mempertahankan kendali langsung.

## Kabel penyelamat di pasar

`src/couriers/cable.ts` memisahkan waktu tempuh pengait, tarikan dan gerak penumpang setelah tersambung. Jangkauan awal 55 m. Periksa garis dari sabuk ke kurir selama pengait meluncur pada 160 m/detik dan sepanjang tarikan. Kabel terlepas saat tertutup benda padat, jarak melewati 76 m, pilot tertangkap atau proses melebihi 3,65 detik. Kapsul yang sudah terangkat tetap bergerak, jatuh dan bisa dijemput lagi.

Saat membawa penumpang, simulasi memecah setiap langkah menjadi interval paling lama 1/120 detik. Posisi sasaran mengikuti kecepatan pilot. Redaman, inersia, benturan dan batas panjang 3,12 m menjaga jarak ke pilot. `grip.js` menghitung sudut kedua siku dalam koordinat dada. Saat kabel berada di belakang tubuh, kedua tangan beralih ke sabuk. Satu mesh berkerangka per kurir mencakup tas, syal dan sarung tangan.

Cincin biasa memakai uji lintasan sepanjang gerak per frame dengan pemeriksaan atap dan dinding. Selama penarikan, radius jemput menyusut dari 7 ke 2,55 m. Sembilan tiang lampu hanya aktif di Bab II dan titik kaitnya ikut hilang bila gedung roboh. Tes di `tests/couriers.test.mjs` mencakup kabel putus, jemput ulang, tabrakan dan perilaku sabuk pada beberapa laju simulasi.

## Artileri Gerbang Selatan

- [Perhitungan intersepsi](../src/bastion/volley.ts) memakai dua percepatan vertikal. Peluru meriam melaju 132 m/detik dengan gravitasi 32 m/detik². Peluru musuh memakai gravitasi 18 m/detik². Waktu tempuh diperbarui sembilan kali untuk menentukan arah laras. Cincin membiru hanya ketika lintasannya terbuka, meriam terisi, dan sudut bidik cukup dekat (4° untuk mouse dan 7° untuk stik). Arah peluru tetap setelah keluar dari laras.
- [Simulasi tembakan](../src/combat/artillery.ts) memotong lintasan di permukaan pertama. Pemeriksaan jarak relatif memakai selang waktu yang sama untuk kedua proyektil, hingga titik benturan itu. Ledakan yang terhalang permukaan padat tidak menggagalkan lemparan.
- [Pegas pelontar](../src/bastion/spring.ts) memeriksa ruang kepala dan arah gerak sebelum melepas pilot. Laju mendatar awal 34 m/detik. Gerak vertikal mengikuti elevasi laras. [Gerak tangan](../src/entities/reach.js) memakai panjang lengan atas dan bawah pada model untuk menjangkau gagang dan pemukul.
- [Pertahanan menara](../src/bastion/watch.js) memakai lawan yang hidup di arena. Melumpuhkan lengan selama ancang-ancang mencegah lemparan. Setelah peluru lepas, pergantian fase menunggu hingga peluru mengenai sesuatu, ditangkis atau diledakkan. [Pengujian](../tests/bastion.test.mjs) memeriksa balistik pada 30, 60 dan 144 langkah simulasi per detik. Ini mengukur konsistensi perhitungan fisika. Laju gambar dipengaruhi perangkat dan pilihan grafis.

## Lintasan Jalan Selatan

- [Pencatat waktu](../src/avenue/race.ts) menguji ruas lintasan terhadap bidang bukaan setiap gapura. Waktu melintas dihitung di titik potong, termasuk jika pemain bergerak lebih dari dua meter per langkah. Jam tiap penerbang dimulai saat melintasi gapura pertama. Penentuan pemenang menggunakan pembulatan ke seperseratus detik seperti pada layar.
- [Dax](../src/squad.js) memakai simulasi kabel anggota regu. Batas lajunya 53, 73 atau 85 m/s sesuai tingkat kesulitan. Ia dapat terhalang, jatuh atau menerima perintah selama balapan. Hanya penerbang yang mencapai finis mendapat catatan waktu.
- [Bantuan arah](../src/avenue/challenge.js) membelokkan kecepatan tanpa menambah besar vektornya. Pemain masih mengatur pelepasan dan bisa berbelok sendiri. Untuk memindahkan kabel ke kerekan, kedua pelontar harus punya jalur yang bebas. Cincin kembali terbuka saat bab dimulai ulang. Mengulang fase tidak memulai balapan baru.
- [Peringatan raungan](../src/avenue/crown.js) mengikuti kedua sendi mata. Ketiga bidang transparan memakai dua shader dan pengujian kedalaman. [Serangan](../src/entities/shifters.ts) bisa digagalkan selama 2,83 detik di Bab V. Setelah pelepasan, serangan tetap mengenai sasaran dalam radius 32 m yang tidak terlindung.

## Penerbangan di akuaduk

- [Model sayap](../src/sail/flight.ts) membagi tarikan gravitasi ke awal dan akhir langkah fisika. Kecepatan, sudut kemiringan dan lebar bukaan sayap menentukan daya angkat dan hambatan. Pelontar, kincir dan gas menambah energi. Di bawah 13 m/s, turunkan hidung untuk memulihkan kecepatan.
- Setiap kincir menguji titik potong lintasan dengan lingkaran berjari-jari 14 m. Satu kincir memberi dorongan sekali dalam satu penerbangan dan perlu 4,5 detik untuk pulih. [Benturan kedua ujung sayap](../src/sail/school.js) melipat rangka sebelum simulasi melanjutkan gerak tubuh.
- Tebasan tukik membutuhkan sayap terbuka lebih dari 91%, sudut turun lebih dari 0,24 radian dan kecepatan minimal 43 m/s. Tersedia 1,38 detik untuk mengenai tengkuk. Bonus serangan sebesar 36%. Saat pelat pecah, kerusakan yang lolos dibatasi 24% dari HP maksimum dan menyisakan minimal satu HP.
- [Batu akuaduk](../src/aqueduct.js) memakai proyeksi tekstur dan peta normal dari tiga sumbu. [Pancuran](../src/sail/river.js) memakai satu mesh untuk aliran, busa dan percikan. Suara air mengikuti jarak kamera ke kedua pancuran. Jumlah lapisan daun dan bilah rumput mengikuti jarak dan kualitas grafis.

## Regu udara

[Pengendali lintasan](../src/physics/wingman.ts) memeriksa permukaan yang terlihat, memilih lintasan di atas atap atau di samping batang, lalu menguji dua bola tubuh setiap 42 cm atau kurang. Posisi kait ikut bergerak bersama lawan. Kabel dilepas saat tumpuan hancur atau ada penghalang di antara pilot dan kait. [Serangan regu](../src/combat/formation.js) memakai sendi yang dituju serta waktu kontak pukulan lawan.

[Kabel darurat](../src/combat/squadRescue.ts) memakai satu pemeriksaan jarak, arah dan penghalang untuk tombol interaksi serta petunjuk HUD. [Tes regu](../tests/formation.test.mjs) mencakup pendaratan di atap pada 24–240 Hz, benturan saat menukik, bantuan di balik tembok dan pergantian sasaran.

## Gerbang selatan dan konvoi

- Benteng Halvard memiliki 160 [ruas tembok](../src/ramparts.js). Tiga batu pelindung pada setiap ruas berbagi indeks spasial dengan temboknya. Pemain bisa mengait tiap batu, mendarat di atasnya atau terbang melalui celah. Saat penyangga pecah, kabel terlepas dan ornamen di atasnya ikut hilang. [Pos jaga](../src/city/watch.js) yang berdiri di atas fondasi terpisah tetap utuh. Model jauh memakai bentuk datar yang mempertahankan posisi lampu dan ambang jendela.
- [Batu kapur](../src/city/limestone.js) memakai peta warna dan normal yang dibuat dari relief yang sama. Dua lapisan variasi berskala dunia menyambungkan noda air dan lumut di antara ruas. Hujan mengurangi kekasaran permukaan batu yang basah. [Uji tembok](../tests/ramparts.test.mjs) memeriksa tabrakan, celah, peralihan detail dan pemulihan setelah keruntuhan.
- [Menara jam](../src/city/horology.js) menggerakkan 12 jarum dalam satu panggilan gambar. Saat pemain menekan jeda, jarum dan waktu umpan berhenti. Papan lantai, tembok rendah, pilar dan balok penyangga memiliki bentuk tabrakan terpisah. Empat bagian cembung mengikuti bentuk [lonceng](../src/city/curfew.js) agar tali dapat melintasi sela pilar. [Tes menara](../tests/clocktower.test.mjs) memeriksa lintasan, arah jarum serta perilaku umpan.
- [Prolog Bab I](../src/campaign/breach.js) menguji lintasan tangan raksasa di antara dua bingkai. Titik perpotongan dengan batas gerbang menentukan lokasi awal keruntuhan. Batu pecah menyebar dari titik itu. Pintu dan penyangga di bawahnya menyusul sesuai jarak. Musik, suara dan takarir berjalan mengikuti waktu adegan.
- [Gerbang](../src/city/southGate.js) terdiri dari 273 blok batu dan 292 bagian pintu serta ornamen. Dua kelompok instans dipakai untuk gerbang utuh maupun saat runtuh. Simulasi puing memakai langkah tetap 1/120 detik dan memperhitungkan permukaan tanah serta bangunan yang masih berdiri. Puing visual tidak menghalangi pemain. Tembok yang diperbaiki memakai bentuk tabrakan tersendiri.
- [Teknisi](../src/entities/crew.js) menggunakan jarak tempuh untuk mengatur langkah kaki. Dua ruas lengan mengikuti pegangan gerobak ketika kru naik. Saat prolog berakhir, bentuk gerbang, lonceng, gerobak, kamera dan partikel diatur ulang agar percobaan berikutnya bersih. [Uji gerbang](../tests/southGate.test.mjs) membandingkan semua matriks pada 24, 30, 60 dan 144 Hz. [Uji konvoi](../tests/convoy.test.mjs) memeriksa posisi kaki dan tangan di dunia 3D.

## Menilai waktu muat

Menu dan dunia punya waktu siap yang berbeda. Di panel Performance pada DevTools, periksa penanda `halvard-menu` saat kontrol menu terpasang dan `halvard-ready` ketika konstruksi dunia selesai. Keduanya mengukur pekerjaan aplikasi. Waktu tampilan pertama dan latensi interaksi perlu diperiksa tersendiri. Driver masih bisa berhenti sejenak untuk menyiapkan WebGL, menautkan shader atau mengunggah geometri pertama.

- Hingga dua worker melukis tekstur dengan OffscreenCanvas. Jika browser membatasi worker, permainan melukis sisa tekstur satu per satu di utas utama. Geometri karakter memakai worker terpisah.
- Pantulan kasar memakai peta lingkungan HDR langit awal. Salinan CubeUV disimpan dalam `public/light/halvard-r170.bin` sebagai selisih bit FP16 per baris, lalu dikompresi dengan gzip. Jalankan `npm run bake-sky` setelah mengubah sumber langit. Jika berkas hilang atau dekompresi gagal, permainan menghitung PMREM saat dimuat. Arah matahari, cuaca, cahaya dan bayangan tetap dinamis.
- Menu menyiapkan shader dalam kelompok kecil. Saat berangkat, ilustrasi bab menutupi persiapan area dan kompilasi terakhir. Jam simulasi, dialog dan kerusakan baru berjalan setelah tahap ini selesai. Untuk membandingkan versi, gunakan bab yang sama, ukuran jendela yang sama, pengaturan yang sama dan beberapa sesi browser baru. Pisahkan pengukuran dari sesi dengan shader yang sudah tersimpan.

## Memeriksa perubahan

1. Jalankan `npm ci`, `npm run typecheck` dan `npm test`. Uji gerak relatif, tebasan, sinyal dan pengereman ada di [rail.test.mjs](../tests/rail.test.mjs). Uji pijakan, perpindahan ke mahkota bersayap, penumpang, pecahan dan kendali kabel ada di [bellwalker.test.mjs](../tests/bellwalker.test.mjs).
2. Jalankan `npm run verify` dengan Chromium terpasang. Skenario ini mencakup input permainan, pembacaan piksel, penghancuran bangunan, pemutaran ulang dan alur misi. Pembacaan piksel menyinkronkan GPU sehingga waktunya kurang cocok untuk membandingkan performa.
3. Jalankan `npm run build` dan `npm run preview`. Aktifkan penghitung FPS. Selesaikan satu putaran pemanasan, lalu ulangi pengujian. Catat GPU, browser, resolusi, pengaturan, rata-rata dan 1% terendah. Periksa juga momen hancurnya bangunan dan pertarungan di cuaca buruk.
4. Jalankan `npm run portable` dan periksa salinan lokal dengan jaringan dimatikan. Kebijakan sebagian browser membatasi berkas lokal. Jika dibatasi, sajikan folder `portable` melalui server HTTP lokal, misalnya `python3 -m http.server 8080 --bind 127.0.0.1 --directory portable`.
5. Untuk VR, gunakan perangkat WebXR dan kontroler fisik di **Uji Bidik**. Periksa skala sasaran, kenyamanan, pelacakan, jeda, keluar sesi, lalu kembali ke layar desktop. Simulasi input WebXR saja belum menguji kenyamanan atau laju bingkai headset.

## Kode dan bacaan teknis

- [Pengolahan gambar](../src/post.js), [integrasi atmosfer dan pantulan](../src/transport.js), [bloom](../src/bloom.js), [probe cahaya](../src/irradiance.js) dan [bayangan](../src/sunfield.js).
- [Anggaran bingkai](../src/frameBudget.js), [pengukuran GPU](../src/gpuTimer.js), [gerak kabel](../src/physics/orbit.ts) dan [integrasi fisika](../src/physics/integration.ts).
- [Three.js r170 tentang objek dalam jumlah besar](https://github.com/mrdoob/three.js/blob/r170/manual/en/optimize-lots-of-objects.html), [bayangan](https://github.com/mrdoob/three.js/blob/r170/manual/en/shadows.html), [GTAOPass](https://github.com/mrdoob/three.js/blob/r170/examples/jsm/postprocessing/GTAOPass.js) dan [SMAAPass](https://github.com/mrdoob/three.js/blob/r170/examples/jsm/postprocessing/SMAAPass.js).
- [Epic Games tentang kabut volumetrik](https://dev.epicgames.com/documentation/en-us/unreal-engine/volumetric-fog-in-unreal-engine) dan [geometri virtual Nanite](https://dev.epicgames.com/documentation/en-us/unreal-engine/nanite-virtualized-geometry-in-unreal-engine). Referensi ini menjelaskan terminologi Unreal Engine.
- [Glenn Fiedler tentang langkah waktu simulasi](https://gafferongames.com/post/fix_your_timestep/), [dasar WebXR di MDN](https://developer.mozilla.org/en-US/docs/Web/API/WebXR_Device_API/Fundamentals) dan [pemulihan konteks WebGL](https://developer.mozilla.org/en-US/docs/Web/API/HTMLCanvasElement/webglcontextrestored_event).
