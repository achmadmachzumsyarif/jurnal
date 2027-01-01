# Workflow Aplikasi Jurnal Pribadi

Dokumen ini adalah acuan untuk Claude Code. Kerjakan per tahap, jangan sekaligus.

## 1. Tujuan

Aplikasi jurnal harian untuk satu pengguna di **satu HP Android**. Tidak perlu mendukung laptop, tablet, iPhone, atau HP lain. Dari membuka aplikasi sampai mulai mengetik cukup satu ketukan.

**Prinsip**

- Menulis harus cepat. Judul, tag, dan foto semuanya opsional.
- Tulisan tidak boleh hilang: simpan otomatis dan sediakan cadangan.
- Data hanya ada di perangkat. Tidak ada akun, server, iklan, atau analitik.
- Tetap berfungsi tanpa internet.
- Bahasa antarmuka: Indonesia.

**Tidak dibuat:** sinkronisasi, pindah antarperangkat, tampilan layar lebar, fitur sosial, fitur AI, multi-pengguna.

**Ditunda, jangan dikerjakan tanpa diminta:** tema terang, bagian Makan di Lembar, kartu "Hari ini, tahun lalu".

## 2. Keputusan teknis

| Bagian | Pilihan | Alasan |
|---|---|---|
| Bentuk | PWA (web yang bisa dipasang di layar utama) | Dipasang langsung dari Chrome, tanpa Play Store |
| Kerangka | React + TypeScript + Vite | Umum dan mudah dirawat |
| Penyimpanan | IndexedDB lewat Dexie | Kuat untuk teks dan foto, berjalan offline |
| Tampilan | CSS biasa dengan variabel warna | Ringan dan mudah dirawat |
| Tes | Vitest + Playwright | Logika data dan alur utama, hanya Chromium dengan layar HP 390 x 844 dan 360 x 800 |
| Hosting | Hosting statis dengan HTTPS | HTTPS diperlukan agar PWA bisa dipasang; yang diunggah hanya kode aplikasi, bukan isi jurnal |

**Alamat aplikasi harus tetap.** Data browser terikat pada alamat web dan pada browser yang dipakai. Tentukan alamat dan pasang aplikasi sebelum pengguna mulai menulis jurnal sungguhan, lalu jangan menggantinya. Selama Tahap 1, pakai hanya data percobaan.

**Alamat tetap (diputuskan 1 Januari 2027):** https://achmadmachzumsyarif.github.io/jurnal/. Nama akun GitHub dan repositori jangan diganti.

**Cadangan tetap wajib** walaupun hanya satu HP. Jurnal hilang jika HP rusak, hilang, direset, atau data Chrome dihapus.

**Hari jurnal.** Semua fitur memakai satu fungsi `journalDate()`. Hari berganti pukul 04.00 waktu HP dan bisa diubah di Atur Lembar. Contoh: pukul 00.30 tanggal 28 masih dihitung tanggal 27. Jam yang tercatat pada catatan tetap jam sebenarnya. Mengubah jam pergantian tidak memindahkan catatan lama.

## 3. Alur pengguna

### Menulis
1. Buka aplikasi, masuk ke Beranda.
2. Ketuk **Tulis**. Kursor langsung aktif di kolom isi.
3. Ketik. Aplikasi menyimpan otomatis sekitar 1 detik setelah berhenti mengetik, dan saat aplikasi ditutup atau pindah ke latar belakang.
4. Opsional: tambah judul, tag, atau foto.
5. Kembali ke Beranda. Catatan yang benar-benar kosong tidak disimpan.

### Membaca kembali
1. Beranda menampilkan catatan terbaru, dikelompokkan per tanggal.
2. Cari lewat kata kunci, tag, skor bahagia, atau kalender.
3. Ketuk catatan untuk membuka halaman Hari, lalu ikon pensil untuk mengubah atau ikon tempat sampah untuk menghapus.

### Membuka jurnal lewat tanggal
1. Buka **Kalender**. Bulan berjalan tampil, hari ini diberi bingkai putih.
2. Tanggal yang punya foto menampilkan foto itu di kotaknya.
3. Pindah bulan lewat tombol panah atau geser kiri/kanan. Ketuk nama bulan untuk melompat ke bulan dan tahun lain.
4. Ketuk tanggal:
   - ada catatan: buka halaman Hari berisi semua catatan dan foto tanggal itu;
   - belum ada catatan: buka Editor dengan tanggal tersebut sudah terisi;
   - tanggal yang belum tiba: tidak bisa diketuk.

### Mengisi Lembar
1. Buka **Lembar**, atau ketuk pintasannya di Beranda. Sebelum pukul 15.00 tampil **Pagi**, sesudahnya **Malam**. Pengguna bisa berpindah kapan saja.
2. **Pagi:** terima atau lewati tugas **Dari sebelumnya**, tulis **Isi kepala**, ketuk catatan untuk menjadikannya tugas, lalu pilih waktunya.
3. **Malam:** ketuk irisan roda **Bahagia** (0 sampai 8), tulis **Cerita hari ini**, centang **Kebiasaan**, lalu isi **Untuk besok**.
4. Semua bagian boleh kosong dan tersimpan otomatis.

### Melihat rekap
1. Buka **Rekap minggu** dari Beranda. Yang tampil minggu lengkap terakhir, Minggu sampai Sabtu.
2. Ketuk satu batang untuk membaca cerita hari itu.
3. Hari yang tidak diisi tampil kosong, bukan 0, dan tidak ikut dihitung dalam rata-rata.

### Menghapus
1. Ketuk ikon tempat sampah di halaman Hari. Catatan pindah ke Sampah dan muncul tombol **Urungkan**.
2. Bisa dipulihkan dari Sampah selama 30 hari, termasuk fotonya.
3. Setelah itu dihapus permanen saat aplikasi dibuka.

### Mencadangkan
1. Buka Pengaturan, ketuk **Cadangkan**.
2. Pertama kali: buat kata sandi cadangan dan ketik dua kali. Kata sandi diminta setiap kali mencadangkan dan tidak disimpan.
3. Aplikasi membuat satu file terenkripsi, lalu membuka menu Bagikan Android agar bisa dikirim ke Google Drive. Jika berbagi file tidak didukung, file diunduh ke HP.
4. Tanggal cadangan terakhir dicatat setelah file selesai dibuat. Jika lebih dari 14 hari, Beranda menampilkan pengingat kecil yang bisa ditutup.

### Memulihkan
1. Ketuk **Pulihkan** di Pengaturan atau di Beranda saat jurnal kosong, pilih file, lalu masukkan kata sandinya.
2. Tampilkan dulu tanggal file serta jumlah catatan, foto, dan Lembar, baru minta konfirmasi.
3. Data digabung, tidak pernah menghapus yang sudah ada. Jika id atau tanggal Lembar sama, pakai `updatedAt` yang terbaru.
4. Pemulihan berhasil seluruhnya atau tidak mengubah apa pun. File rusak dan kata sandi salah mendapat pesan yang jelas.

## 4. Halaman

| Halaman | Isi |
|---|---|
| Beranda | Tombol Tulis, pintasan Lembar dan Rekap, pengingat cadangan, daftar catatan; punya tampilan khusus saat kosong |
| Editor | Isi, judul, tanggal, tag, foto, status simpan |
| Kalender | Tampilan satu bulan dengan foto sebagai penanda tanggal (rincian di bawah) |
| Hari | Semua catatan dan foto satu tanggal, skor bahagia, ubah, hapus, tombol Tulis, geser ke hari sebelum/sesudahnya |
| Lembar | Bullet journal per hari dengan dua isian pendek: Pagi dan Malam |
| Cari | Kata kunci dan filter |
| Rekap | Grafik bahagia, cerita, dan kebiasaan selama satu minggu |
| Pengaturan | Cadangkan, Pulihkan, kunci aplikasi, Atur Lembar, Sampah |
| Atur Lembar | Daftar kebiasaan, jam pergantian hari, jam mulai Lembar malam |
| Sampah | Catatan terhapus, sisa hari, Pulihkan |
| Kunci | Kata sandi untuk membuka jurnal |

Navigasi bawah: Beranda, Kalender, Lembar, Cari, Pengaturan.

### Rincian halaman Kalender

Satu panel kaca: nama bulan dan tahun di kiri atas, tombol panah di kanan atas, lalu 7 kolom Min sampai Sab. Tampilannya sederhana agar foto yang menonjol.

| Keadaan tanggal | Tampilan kotak |
|---|---|
| Ada foto | Foto memenuhi kotak, angka tanggal di kiri atas dengan lapisan gelap tipis agar terbaca |
| Lebih dari satu foto | Foto sampul, ditambah jumlah foto di sudut kanan bawah |
| Ada catatan atau Lembar tanpa foto | Angka tanggal dengan titik `#FFC58F` di bawahnya |
| Kosong | Angka tanggal saja |
| Hari ini | Bingkai putih |
| Belum tiba | Angka redup, tidak bisa diketuk |

- Foto sampul: foto yang dipilih lewat **Jadikan sampul** di halaman Hari. Jika belum dipilih, pakai foto pertama yang ditambahkan pada tanggal itu.
- Jika foto sampul dihapus, sampul berpindah ke foto berikutnya. Foto dari catatan di Sampah tidak ditampilkan.
- Muat hanya thumbnail untuk bulan yang dibuka, bukan foto ukuran penuh.

### Rincian halaman Lembar

Satu panel kaca berpola titik, tanpa blur tambahan di dalamnya. Judul bagian dan Isi kepala memakai huruf Caveat, selebihnya Plus Jakarta Sans. Keduanya disimpan di dalam aplikasi.

**Pagi**

- **Dari sebelumnya:** isi Untuk besok dan tugas yang belum selesai dari Lembar terakhir yang diisi, walaupun sudah lewat beberapa hari. Ditawarkan satu per satu dengan **Jadikan tugas** atau lewati; tidak pindah sendiri dan tidak hilang sebelum dijawab.
- **Isi kepala:** catatan tersebar mengelilingi awan. Jika lebih dari 6, tampilkan sebagai daftar biasa agar tidak bertumpuk.
- **Tugas:** setiap tugas punya waktu yang dikaitkan dengan kegiatan, misalnya "Setelah sarapan". Tugas baru menampilkan **Pilih waktu**. Waktu boleh dikosongkan. Di aplikasi, ketukan membuka daftar pilihan dan isian bebas.

**Malam**

- **Bahagia:** satu-satunya skor perasaan di aplikasi, satu per hari. Mengetuk irisan ke-5 langsung mengisi 5; mengetuk irisan terakhir yang terisi menguranginya satu. Editor tidak memiliki mood terpisah.
- **Cerita hari ini:** satu atau dua kalimat dengan pertanyaan "Apa yang paling terasa, dan kenapa?". **Tulis lebih panjang** membuka Editor dengan tulisan yang sama.
- **Kebiasaan:** disarankan 3-4. Tampilkan titik Minggu sampai Sabtu, tanpa hitungan beruntun dan tanpa pesan yang menyalahkan saat bolong. Mengubah daftar tidak mengubah lembar hari sebelumnya.
- **Untuk besok:** tugas spesifik yang muncul di Lembar pagi berikutnya yang dibuka.

**Pengingat:** aplikasi web tanpa server tidak bisa diandalkan untuk notifikasi terjadwal. Jangan membuatnya; pengguna memakai alarm HP.

**Dasar penelitian**

| Keputusan | Rujukan |
|---|---|
| Isi kepala dijadikan rencana | Masicampo & Baumeister (2011), doi 10.1037/a0024192 |
| Tugas punya waktu dan tempat | Gollwitzer & Sheeran (2006), Advances in Experimental Social Psychology 38 |
| Cerita menanyakan perasaan dan alasannya | Ullrich & Lutgendorf (2002), doi 10.1207/S15324796ABM2403_10 |
| Kebiasaan dicatat | Harkin dkk. (2016), doi 10.1037/bul0000025 |
| Tanpa hitungan beruntun | Lally dkk. (2010), doi 10.1002/ejsp.674 |
| Untuk besok diisi malam hari | Scullin dkk. (2018), doi 10.1037/xge0000374 |
| Isian pendek | Eisele dkk. (2022), doi 10.1177/1073191120957102 |
| Makan ditunda | Cordeiro dkk. (2015), doi 10.1145/2702123.2702155 |

Pembagian pagi/malam, batas 3-4 kebiasaan, dan pukul 15.00 adalah pilihan rancangan, bukan temuan penelitian.

### Acuan tampilan

Ikuti desain "Desain aplikasi jurnal": https://claude.ai/artifact/LCgaUxZi6hP25NqpqAsSCi

Jika tautan tidak bisa dibuka, minta pengguna mengirim gambar tiap layar, lalu pakai nilai berikut.

**Gaya: glassmorphism.** Latar gelap dengan pendar warna, lalu panel kaca buram di atasnya.

| Unsur | Nilai |
|---|---|
| Warna dasar | `#1B1431` |
| Pendar latar (radial-gradient) | `#7A3361` kanan atas, `#523B98` kiri tengah, `#7D4436` kanan bawah |
| Panel kaca | isi `rgba(255,255,255,.11)`, `backdrop-filter: blur(22px) saturate(140%)` |
| Tepi panel | garis 1 px `rgba(255,255,255,.24)`, kilau atas `inset 0 1px 0 rgba(255,255,255,.22)` |
| Kaca gelap (navigasi, lembar di atas foto) | isi `rgba(30,20,52,.62)` sampai `.66`, blur 20-26 px |
| Teks utama / sekunder | `#FFFFFF` / `#EAE4F4` |
| Tautan dan aksi teks | `#FFDDEC` |
| Batang grafik / terpilih | `#C9719F` / `#FFB3D6` |
| Tombol utama dan pilihan aktif | isi `#FFFFFF`, teks `#2A1B45` |
| Penanda hari ini / titik catatan | bingkai `#FFFFFF` / titik `#FFC58F` |
| Garis pemisah | `rgba(255,255,255,.2)` |
| Huruf | Plus Jakarta Sans, dan Caveat untuk judul bagian Lembar serta Rekap; disimpan di dalam aplikasi agar tampil saat offline |
| Ukuran huruf | Judul halaman 30, judul catatan 16-18, isi jurnal 16-17, keterangan 13-14 px |
| Sudut | Panel 28-30, foto kalender 12, tombol utama dan navigasi berbentuk pil |
| Kotak tanggal | Tinggi 82 px, jarak 4 px |
| Area sentuh | Minimal 44 px |

**Aturan efek kaca**

- Blur hanya untuk panel besar, navigasi, dan tombol di atas foto, sekitar 2-4 lapis per layar. Kotak tanggal dan baris daftar cukup warna transparan tanpa blur, agar tetap lancar di HP.
- Teks di atas foto wajib memakai kaca gelap. Kontras teks minimal 4,5:1, uji juga dengan foto yang sangat terang.
- Jika `backdrop-filter` tidak didukung atau pengguna mengurangi transparansi, ganti panel dengan warna padat `#3A2D59`.
- Navigasi melayang di atas isi; beri ruang kosong di bawah halaman agar isi terakhir tidak tertutup.

Foto dalam desain hanya gambar contoh. Tema ini satu-satunya tema.

## 5. Struktur data

**entries**

| Kolom | Tipe | Catatan |
|---|---|---|
| id | string (UUID) | Kunci utama |
| entryDate | string YYYY-MM-DD | Tanggal lokal, bukan UTC |
| title | string | Boleh kosong |
| body | string | Teks biasa |
| source | "editor" atau "lembar" | "lembar" untuk Cerita hari ini, paling banyak satu per tanggal |
| tags | string[] | Huruf kecil, tanpa duplikat |
| createdAt, updatedAt | string ISO | |
| deletedAt | string ISO atau null | Terisi jika ada di Sampah |

**photos**

| Kolom | Tipe | Catatan |
|---|---|---|
| id | string (UUID) | Kunci utama |
| entryId | string | Catatan pemilik foto; tanggal foto mengikuti `entryDate` catatan ini |
| blob | Blob | Sisi terpanjang diperkecil menjadi 1600 px |
| thumb | Blob | Potongan persegi 240 px untuk Kalender, dibuat saat foto ditambahkan |
| createdAt | string ISO | |

**dayCovers:** entryDate (kunci utama), photoId. Hanya terisi jika pengguna memilih sampul sendiri.

**settings:** key, value. Termasuk jam pergantian hari, jam mulai Lembar malam, dan tanggal cadangan terakhir.

**sheets** (Lembar, satu per tanggal)

| Kolom | Tipe | Catatan |
|---|---|---|
| date | string YYYY-MM-DD | Kunci utama |
| carry | {id, text}[] | Tawaran Dari sebelumnya yang belum dijawab. Saat Lembar dibuat, isi dengan `tomorrow`, tugas yang belum selesai, dan sisa `carry` dari Lembar terakhir |
| dump | {id, text, taskId}[] | Isi kepala; taskId terisi jika sudah jadi tugas |
| tasks | {id, text, done, when}[] | when berupa teks atau null |
| tomorrow | {id, text}[] | Ditawarkan pada Lembar berikutnya yang dibuka |
| joy | 0-8 atau null | Bahagia; null berarti belum diisi |
| habits | {id, name, done}[] | Salinan daftar kebiasaan saat lembar dibuat |
| updatedAt | string ISO | |

**habitList:** id, name, order, active.

Cerita hari ini disimpan di **entries**, bukan di sheets, agar ikut muncul di Beranda, Kalender, Hari, dan Cari. Di daftar, Cerita tanpa judul memakai "Cerita hari ini". Lembar baru disimpan setelah ada isinya. Tanggal yang hanya punya Lembar juga diberi titik di Kalender. Satu hari boleh memiliki lebih dari satu catatan.

## 6. Tahap pengerjaan

Selesaikan satu tahap, jalankan tes, lalu berhenti agar pengguna bisa mencoba.

### Tahap 1: Bisa menulis
- Siapkan proyek, database, `journalDate()`, Beranda, tampilan kosong, dan Editor.
- Halaman Hari versi sederhana (baca, ubah, hapus, urungkan) serta Sampah.
- Simpan otomatis.

**Selesai jika:** catatan tetap ada setelah aplikasi ditutup paksa dan dibuka lagi, dan catatan pukul 00.30 masuk tanggal sebelumnya. Gunakan data percobaan saja.

### Tahap 2: Aman dan terpasang di HP
- Bersama pengguna, tentukan alamat tetap lalu pasang aplikasi di HP-nya.
- Mode offline dan permintaan penyimpanan persisten ke browser.
- Cadangkan dan Pulihkan dengan file terenkripsi (PBKDF2 dan AES-GCM, format berversi, siap ditambah foto).

**Selesai jika:** aplikasi terbuka dalam mode pesawat; cadangkan, hapus semua data, lalu pulihkan menghasilkan isi yang sama; isi file tidak terbaca tanpa kata sandi. **Setelah ini jurnal boleh dipakai sungguhan.**

### Tahap 3: Foto dan Kalender, lalu pencarian
Kerjakan berurutan:
1. Tambah foto di Editor beserta thumbnail, dan sertakan foto serta pilihan sampul dalam cadangan.
2. Kalender berpenanda foto, dan foto di halaman Hari.
3. Tag dan Cari. Filter **Hari bahagia** (skor 6 ke atas) menyusul di Tahap 4.

**Selesai jika:**
- foto yang ditambahkan langsung muncul di tanggal yang benar, dan ikut pindah saat tanggal catatan diubah;
- bulan dengan 31 foto tetap lancar digeser di HP;
- cadangkan lalu pulihkan mengembalikan semua foto dan sampulnya;
- pencarian pada 1.000 catatan contoh terasa langsung.

### Tahap 4: Lembar dan Rekap
Kerjakan berurutan:
1. Lembar Pagi dan Malam, Atur Lembar, serta pintasan di Beranda.
2. Filter Hari bahagia dan skor di halaman Hari.
3. Rekap minggu.
4. Lembar dan kebiasaan ikut dalam cadangan.

**Selesai jika:** semua bagian tersimpan per tanggal; catatan di Isi kepala bisa jadi tugas; Untuk besok tetap muncul walaupun sehari terlewat atau tawarannya belum dijawab; Cerita bisa ditemukan lewat Cari; lembar lama tidak berubah saat daftar Kebiasaan diubah; hari kosong tidak menurunkan rata-rata di Rekap.

### Tahap 5: Kunci dan enkripsi
- Buat satu kunci data acak. Kunci itu dibungkus dengan kunci dari kata sandi (PBKDF2), sehingga mengganti kata sandi tidak perlu mengenkripsi ulang semua data.
- Enkripsi teks, judul, tag, isi Lembar, foto, dan thumbnail dengan AES-GCM. Yang boleh tetap terbaca hanya id, tanggal, dan waktu, karena dipakai untuk menyusun Kalender.
- Setelah dibuka, pencarian berjalan di memori. Kosongkan memori saat terkunci.
- Terkunci otomatis setelah 5 menit tidak aktif. Simpan dulu tulisan yang sedang diketik sebelum mengunci.
- Wajibkan cadangan baru sebelum mengenkripsi data lama.
- Beri peringatan jelas: jika kata sandi lupa, jurnal tidak bisa dipulihkan.

**Selesai jika:** isi jurnal tidak terbaca di IndexedDB, kata sandi salah selalu ditolak, dan tidak ada tulisan hilang saat terkunci otomatis.

### Tahap 6: Perapian
- Pesan galat, aksesibilitas, tombol kembali Android, papan ketik yang tidak menutupi isian, dan kelancaran efek kaca di HP pengguna.

**Selesai jika:** semua alur di bagian 3 nyaman dipakai di HP pengguna.

## 7. Aturan untuk Claude Code

- Baca dokumen ini sebelum mulai dan kerjakan hanya tahap yang diminta.
- Hanya untuk satu HP Android. Jangan membuat tampilan atau kode khusus perangkat lain.
- Jangan menambah fitur atau pustaka besar tanpa bertanya.
- Setiap perubahan struktur database wajib memakai migrasi dan tidak boleh menghapus data.
- Tampilkan pesan jika penyimpanan gagal; jangan pernah gagal diam-diam.
- Jangan kirim isi jurnal ke layanan mana pun atau menulisnya ke log.
- Akhiri setiap tahap dengan: apa yang jadi, cara mencobanya, hasil tes, dan apa yang belum.
- Buat satu commit git per bagian yang sudah berfungsi.

## 8. Prompt siap pakai

**Memulai**

> Baca WORKFLOW-JURNAL.md. Buat rencana untuk Tahap 1 saja dan tunjukkan dulu sebelum menulis kode.

**Lanjut tahap**

> Tahap [nomor] sudah aku coba dan aman. Lanjut ke tahap berikutnya sesuai WORKFLOW-JURNAL.md.

**Melaporkan masalah**

> Saat aku [langkah], yang terjadi [hasil], padahal seharusnya [harapan]. Cari penyebabnya, perbaiki, lalu tambahkan tes agar tidak terulang.
