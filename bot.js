// Bot Omset staff: one employee per bot task. Used by the page, and by server.mjs --selftest.

// Firebase Realtime Database the bot writes to (OFFICE_DB in Apps Script). Public by design: the page reads kantor/ from it.
export const DB = 'https://kantor-omset-bsj-default-rtdb.firebaseio.com';

// [task key, name, gender, job]
export const STAFF = [
  ['omset', 'Raka Pratama', 'm', '/omset · Input omset harian'],
  ['laporan', 'Nadia Kirana', 'f', '/laporan · Ringkasan omset bulan ini'],
  ['pdf', 'Dimas Arkana', 'm', '/pdf · PDF laporan bulanan'],
  ['hari', 'Alya Maharani', 'f', '/hari · Rincian omset satu tanggal'],
  ['hapus', 'Bima Satria', 'm', '/hapus · Hapus omset satu tanggal'],
  ['hapussemua', 'Sekar Ayudia', 'f', '/hapussemua · Hapus semua data omset'],
  ['batal', 'Rangga Aditya', 'm', '/batal · Batalkan input terakhir'],
  ['cabang', 'Kirana Larasati', 'f', '/cabang · Daftar cabang'],
  ['tambahcabang', 'Arya Wiratama', 'm', '/tambahcabang · Tambah cabang'],
  ['ubahcabang', 'Tasya Amelia', 'f', '/ubahcabang · Ubah nama cabang'],
  ['hapuscabang', 'Galih Saputra', 'm', '/hapuscabang · Hapus cabang'],
  ['impor', 'Zahra Putri', 'f', '/impor · Impor chat WhatsApp'],
  ['backup', 'Reza Mahendra', 'm', '/backup · File JSON untuk aplikasi'],
  ['bantuan', 'Citra Anindya', 'f', '/bantuan · Resepsionis, cara pakai bot'],
  ['pengingat', 'Bayu Samudra', 'm', 'Pengingat omset kosong, tiap 09.00'],
  ['laporanbulanan', 'Laras Ayuningtyas', 'f', 'Kurir PDF bulan lalu, tiap tanggal 1'],
];

const STALE_MS = 10 * 60_000; // a question nobody answered for 10 minutes stops holding anyone at the desk

// "/omset", "omset" and reply steps like "hapus_ya" or "impor_bulan" all belong to one employee
export const staffKey = task => { const k = String(task).replace(/^\//, '').split('_')[0]; return ['start', 'help'].includes(k) ? 'bantuan' : k; };

/** Records one bot event {task, s: 'start'|'wait'|'done', t} into jobs (Map key -> {s, t}); older events never overwrite newer ones. */
export function jobState(jobs, ev) {
  const k = staffKey(ev.task), prev = jobs.get(k);
  if (STAFF.some(([x]) => x === k) && ['start', 'wait', 'done'].includes(ev.s) && (!prev || ev.t >= prev.t)) jobs.set(k, { s: ev.s, t: ev.t });
  return jobs;
}

export const isBusy = (job, now) => !!job && job.s !== 'done' && now - job.t < STALE_MS;
