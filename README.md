# 3D-Tools · Ubah PNG Menjadi 3D

Alat berbasis browser untuk mengubah logo transparan atau gambar sederhana menjadi model 3D dengan cara ekstrusi (memberi ketebalan pada bentuk datar). Konversi berjalan di browser Anda, sehingga gambar tidak dikirim ke server aplikasi.

![Pratinjau 3D-Tools Ubah PNG Menjadi 3D](docs/preview.jpg)

## Fitur

- Mengunggah gambar PNG, JPG, atau WebP berukuran maksimal 15 MB.
- Mendeteksi siluet gambar, lalu membentuknya menjadi geometri 3D.
- Menghapus latar belakang polos yang tersambung ke tepi gambar (opsional).
- Mengatur ambang transparansi, ketebalan model, bevel (kemiringan tepi), dan warna sisi.
- Melihat hasil di tampilan 3D interaktif (Three.js): putar, perbesar, dan kembalikan ke posisi awal.
- Menampilkan perkiraan jumlah segitiga, dimensi model, dan jumlah siluet yang terpisah.
- Mengekspor ke **GLB** beserta tekstur gambar, atau ke **STL** jika hanya memerlukan bentuknya.
- Bisa dipakai tanpa akun atau API key. Pemrosesan gambar dan ekspor dilakukan di browser.

## Cara menggunakan

1. Buka halaman yang sudah di-deploy, atau jalankan aplikasi di komputer Anda.
2. Pilih berkas PNG, JPG, atau WebP, atau seret berkas ke area pratinjau.
3. Gunakan gambar transparan agar garis luarnya rapi. Penghapusan latar belakang bekerja paling baik pada latar yang polos dan seragam.
4. Atur ambang transparansi, ketebalan, bevel, atau warna sisi. Pratinjau diperbarui setiap kali pengaturan diubah.
5. Seret tampilan 3D untuk memutar model, dan gulir untuk memperbesar atau memperkecil.
6. Pilih GLB atau STL, lalu klik **Unduh model**.

GLB menyertakan tekstur gambar. STL hanya menyimpan bentuk, cocok untuk kebutuhan yang tidak memerlukan warna atau tekstur.

## Menjalankan di komputer sendiri

Anda memerlukan Node.js 20 atau lebih baru dan npm.

```sh
npm ci
npm run dev
```

Buka URL lokal yang ditampilkan oleh Vite. Untuk membuat dan mencoba versi produksi:

```sh
npm run build
npm run preview
```

## Deployment

Aplikasi ini berupa situs statis, sehingga bisa di-hosting di GitHub Pages, Cloudflare Pages, Netlify, Vercel, atau layanan hosting statis lainnya.

- **GitHub Pages:** workflow yang tersedia akan membangun dan menerbitkan folder `dist` setiap kali ada push ke `main`. Di pengaturan repositori, pilih **Pages → Build and deployment → GitHub Actions**.
- **Hosting statis lain:** hubungkan repositori ini, gunakan `npm ci` sebagai perintah instalasi dan `npm run build` sebagai perintah build. Atur folder output ke `dist`.
- **Situs web sendiri:** sajikan isi folder `dist` dari subpath atau layanan aset statis. Jika hosting memerlukan lokasi aset tertentu, atur `BASE_PATH` saat build.

Konversi tidak memerlukan proses server, database, layanan berbayar, secret, atau token environment.

## Konfigurasi

Berkas `config.js` berisi batas ukuran unggahan, resolusi gambar dan kontur, toleransi latar belakang di tepi gambar, serta ambang alpha. Semua pengaturan ini berlaku di sisi klien dan aman dilihat publik. Jangan menyimpan kredensial apa pun di proyek ini.

## Privasi dan keterbatasan

- Gambar yang dipilih diproses di browser dan tidak diunggah oleh aplikasi ini.
- Tekstur GLB dibuat dari gambar yang Anda unggah. Perhatikan hak atas gambar tersebut sebelum membagikan modelnya.
- Penghapusan latar belakang otomatis hanya menghapus warna serupa yang tersambung ke tepi gambar. Fitur ini bukan segmentasi berbasis AI.
- Detail kecil bisa menjadi lebih sederhana karena keterbatasan resolusi saat siluet dibaca. Untuk hasil terbaik, gunakan gambar berkontras tinggi dengan garis luar yang jelas.
- STL tidak mendukung tekstur gambar asli.

## Ketentuan nonkomersial

Proyek ini **hanya untuk penggunaan nonkomersial**. Dilarang menjual, memberikan sublisensi, atau menyertakan kode sumber, aplikasi, maupun versi modifikasinya dalam paket yang dijual. Lihat [LICENSE](./LICENSE). Gambar pratinjau disediakan untuk dokumentasi proyek dan tidak memberikan izin untuk menjual kembali desain di dalamnya atau model apa pun yang dihasilkan.

## Pengujian

```sh
npm test
```

## Coba langsung

Ingin mencoba tanpa memasang apa pun? Kunjungi web saya di [familiacommunity.my.id](https://familiacommunity.my.id) dan gunakan alat ini langsung dari browser Anda.
