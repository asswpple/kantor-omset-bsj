# Kantor Omset BSJ

Kantor virtual 3D yang bergerak mengikuti Bot Telegram Omset BSJ. Setiap tugas bot punya satu karyawan. Begitu bot menerima pesan, karyawan yang mengurus tugas itu berlari ke meja kerja di studio. Selama bot menunggu balasan, dia menunggu di meja. Setelah tugasnya selesai, dia kembali bersantai di lounge, ruang game, klinik, club, smoking room, bengkel, atau kolam renang.

Arahkan kursor ke seorang karyawan untuk melihat namanya dan tugasnya.

## Cara kerja

```
Telegram -> Bot (Google Apps Script) -> Firebase Realtime Database (kantor/) -> halaman ini di browser
```

Bot menulis status setiap tugas ke `kantor/<tugas>` di Firebase: `start` saat pesan diterima, `wait` saat bot bertanya balik, dan `done` saat selesai. Halaman mendengarkan perubahan itu secara langsung. Yang dikirim hanya nama tugas, misalnya `/omset`. Angka omset, nama cabang, dan isi pesan tidak pernah dikirim.

Cabang `kantor/` di database bisa dibaca dan ditulis siapa saja (aturan keamanan hanya menerima nama tugas dan status, bagian lain database tertutup). Siapa pun bisa melihat kapan sebuah perintah dipakai, dan bisa menulis status palsu yang membuat karyawan bergerak. Status palsu tidak bisa menyentuh bot atau datanya.

## Menyambungkan bot

Di editor Apps Script bot, buka **Setelan proyek → Properti skrip**, lalu tambahkan:

| Properti | Nilai |
|---|---|
| `OFFICE_DB` | nilai `DB` di [`bot.js`](bot.js) |

Tanpa properti ini bot tidak mengirim apa pun ke kantor. Untuk memeriksa, jalankan fungsi `cekKantor` di editor: log harus menampilkan `start 200, done 200`.

## Daftar karyawan

Nama, gender, dan tugas ada di `STAFF` dalam [`bot.js`](bot.js).

## Mode lokal

`node server.mjs` lalu buka `http://127.0.0.1:4777`. Selain karyawan bot, halaman juga menampilkan sesi Claude Code yang sedang berjalan di komputer itu. Server hanya mendengarkan di `127.0.0.1`, karena data sesi berisi path dan perintah pribadi.

Uji logika: `node server.mjs --selftest`.
