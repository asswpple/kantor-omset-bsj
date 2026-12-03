# Kantor Omset BSJ

Kantor virtual 3D yang bergerak mengikuti Bot Telegram Omset BSJ. Setiap tugas bot punya satu karyawan. Begitu bot menerima pesan, karyawan yang mengurus tugas itu berlari ke meja kerja di studio. Selama bot menunggu balasan, dia menunggu di meja. Setelah tugasnya selesai, dia kembali bersantai di lounge, ruang game, klinik, club, smoking room, bengkel, atau kolam renang.

Arahkan kursor ke seorang karyawan untuk melihat namanya dan tugasnya.

## Cara kerja

```
Telegram -> Bot (Google Apps Script) -> ntfy.sh (topik di bot.js) -> halaman ini di browser
```

Bot mengirim tiga sinyal ke [ntfy.sh](https://ntfy.sh): `start` saat pesan diterima, `wait` saat bot bertanya balik, dan `done` saat selesai. Yang dikirim hanya nama tugas, misalnya `/omset`. Angka omset, nama cabang, dan isi pesan tidak pernah dikirim.

Topik ntfy bersifat publik. Siapa pun yang tahu namanya bisa melihat kapan sebuah perintah dipakai, dan bisa mengirim sinyal palsu yang membuat karyawan bergerak. Sinyal palsu tidak bisa menyentuh bot atau datanya.

## Menyambungkan bot

Di editor Apps Script bot, buka **Setelan proyek → Properti skrip**, lalu tambahkan:

| Properti | Nilai |
|---|---|
| `OFFICE_TOPIC` | nilai `TOPIC` di [`bot.js`](bot.js) |

Tanpa properti ini bot tidak mengirim apa pun ke kantor.

## Daftar karyawan

Nama, gender, dan tugas ada di `STAFF` dalam [`bot.js`](bot.js).

## Mode lokal

`node server.mjs` lalu buka `http://127.0.0.1:4777`. Selain karyawan bot, halaman juga menampilkan sesi Claude Code yang sedang berjalan di komputer itu. Server hanya mendengarkan di `127.0.0.1`, karena data sesi berisi path dan perintah pribadi.

Uji logika: `node server.mjs --selftest`.
