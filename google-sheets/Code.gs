/**
 * =====================================================================
 *  BACKEND GOOGLE SHEETS - WEBSITE DESA TAMBAK BAYA
 * =====================================================================
 *  Script ini dipasang di Google Sheets desa (Extensions > Apps Script).
 *  Fungsinya:
 *    1. Menerima data penduduk, mutasi, dan bantuan dari halaman Operator
 *       lalu menyimpannya otomatis ke tiga sheet: Penduduk, Mutasi, Bantuan.
 *    2. Memberi data ke halaman Operator saat dibuka (supaya semua operator
 *       melihat data yang sama).
 *    3. Memberi REKAP ANONIM ke website publik (tanpa NIK, nama, No. KK,
 *       tanggal lahir, maupun RT/RW per orang).
 *
 *  YANG HARUS DIUBAH: hanya KUNCI_RAHASIA di bawah ini.
 * =====================================================================
 */

// Ganti dengan kalimat acak minimal 12 karakter. Rahasiakan, jangan dikirim ke grup publik.
// Kunci yang sama diisi di halaman Operator (tab "Sheets, Excel & Laporan").
const KUNCI_RAHASIA = 'GANTI-DENGAN-KUNCI-RAHASIA-ANDA';

// ---------------------------------------------------------------------
// Struktur sheet. JANGAN mengubah urutan kolom di Google Sheets.
// ---------------------------------------------------------------------
const KOLOM = {
  Penduduk: ['nik', 'kk', 'nama', 'jk', 'tempat', 'lahir', 'dusun', 'rt', 'rw', 'pendidikan', 'pekerjaan', 'kawin', 'shdk', 'status', 'bpjs', 'nobpjs'],
  Mutasi: ['id', 'tanggal', 'jenis', 'nik', 'nama', 'dusun', 'statusLama', 'dibuat'],
  Bantuan: ['id', 'nik', 'nama', 'dusun', 'program', 'periode', 'nominal', 'status', 'tglSalur', 'ket']
};
const JUDUL = {
  Penduduk: ['NIK', 'No KK', 'Nama Lengkap', 'Jenis Kelamin', 'Tempat Lahir', 'Tanggal Lahir', 'Dusun', 'RT', 'RW', 'Pendidikan', 'Pekerjaan', 'Status Perkawinan', 'Hubungan Keluarga', 'Status Penduduk', 'BPJS Kesehatan', 'Nomor BPJS'],
  Mutasi: ['ID', 'Tanggal', 'Jenis Peristiwa', 'NIK', 'Nama Lengkap', 'Dusun', 'Status Lama', 'Dibuat Otomatis'],
  Bantuan: ['ID', 'NIK', 'Nama Lengkap', 'Dusun', 'Program', 'Periode', 'Nominal', 'Status', 'Tanggal Salur', 'Keterangan']
};
const MAKS_BARIS = 50000;

// ---------------------------------------------------------------------
// Pintu masuk web app
// ---------------------------------------------------------------------

// Dipanggil website publik (GET ?aksi=publik). Hanya mengembalikan rekap anonim.
function doGet(e) {
  const aksi = (e && e.parameter && e.parameter.aksi) || '';
  if (aksi !== 'publik') return json_({ ok: true, pesan: 'Layanan data Desa Tambak Baya aktif.' });
  const kunci = LockService.getScriptLock();
  try { kunci.waitLock(15000); } catch (x) { return json_({ ok: false, galat: 'sibuk', pesan: 'Server sedang sibuk.' }); }
  try {
    siapkan_();
    return json_(publik_());
  } catch (err) {
    return json_({ ok: false, galat: 'server', pesan: pesan_(err) });
  } finally {
    kunci.releaseLock();
  }
}

// Dipanggil halaman Operator. Wajib membawa kunci rahasia.
function doPost(e) {
  let d;
  try { d = JSON.parse(e.postData.contents); } catch (x) { return json_({ ok: false, galat: 'format', pesan: 'Data tidak terbaca.' }); }
  if (KUNCI_RAHASIA.length < 12 || KUNCI_RAHASIA.indexOf('GANTI') === 0) {
    return json_({ ok: false, galat: 'setup', pesan: 'KUNCI_RAHASIA di Code.gs belum diganti (minimal 12 karakter).' });
  }
  if (!d || d.kunci !== KUNCI_RAHASIA) {
    Utilities.sleep(1500); // memperlambat tebak-tebakan kunci
    return json_({ ok: false, galat: 'kunci', pesan: 'Kunci rahasia salah.' });
  }
  const kunci = LockService.getScriptLock();
  try { kunci.waitLock(25000); } catch (x) { return json_({ ok: false, galat: 'sibuk', pesan: 'Server sedang sibuk. Coba lagi.' }); }
  try {
    siapkan_();
    if (d.aksi === 'ambil') return json_(ambil_());
    if (d.aksi === 'simpan') return json_(simpan_(d));
    return json_({ ok: false, galat: 'aksi', pesan: 'Perintah tidak dikenal.' });
  } catch (err) {
    return json_({ ok: false, galat: 'server', pesan: pesan_(err) });
  } finally {
    kunci.releaseLock();
  }
}

// Jika seseorang mengedit sheet langsung di Google Sheets, nomor revisi dinaikkan
// sehingga operator yang datanya sudah usang diminta mengambil data terbaru dulu.
function onEdit(e) {
  try {
    const nama = e.range.getSheet().getName();
    if (!KOLOM[nama]) return;
    const p = PropertiesService.getScriptProperties();
    p.setProperty('rev', String(Number(p.getProperty('rev') || 0) + 1));
  } catch (x) { /* abaikan */ }
}

// Jalankan SEKALI secara manual (tombol Run) untuk membuat tiga sheet dan memberi izin akses.
function siapkan() {
  siapkan_();
}

// ---------------------------------------------------------------------
// Logika inti
// ---------------------------------------------------------------------

function ambil_() {
  const p = PropertiesService.getScriptProperties();
  const penduduk = bacaSheet_('Penduduk');
  const mutasi = bacaSheet_('Mutasi').map(function (m) {
    const o = { id: m.id || Utilities.getUuid().slice(0, 12), tanggal: m.tanggal, jenis: m.jenis, nik: m.nik, nama: m.nama, dusun: m.dusun };
    if (m.statusLama) o.statusLama = m.statusLama;
    if (String(m.dibuat).toLowerCase() === 'ya') o.dibuat = true;
    return o;
  });
  const bantuan = bacaSheet_('Bantuan').map(function (b) {
    b.id = b.id || Utilities.getUuid().slice(0, 12);
    return b;
  });
  return {
    ok: true,
    rev: Number(p.getProperty('rev') || 0),
    diperbarui: p.getProperty('diperbarui') || '',
    kosong: !penduduk.length && !mutasi.length && !bantuan.length,
    penduduk: penduduk, mutasi: mutasi, bantuan: bantuan
  };
}

function simpan_(d) {
  const p = PropertiesService.getScriptProperties();
  const rev = Number(p.getProperty('rev') || 0);
  if (!d.paksa && Number(d.baseRev) !== rev) {
    return { ok: false, galat: 'konflik', rev: rev, pesan: 'Data di Google Sheets sudah berubah sejak terakhir diambil.' };
  }
  const daftar = ['penduduk', 'mutasi', 'bantuan'];
  for (let i = 0; i < daftar.length; i++) {
    const a = d[daftar[i]];
    if (!Array.isArray(a)) return { ok: false, galat: 'format', pesan: 'Data ' + daftar[i] + ' tidak valid.' };
    if (a.length > MAKS_BARIS) return { ok: false, galat: 'format', pesan: 'Data ' + daftar[i] + ' terlalu banyak.' };
    for (let j = 0; j < a.length; j++) {
      if (!a[j] || typeof a[j] !== 'object') return { ok: false, galat: 'format', pesan: 'Baris ' + daftar[i] + ' tidak valid.' };
    }
  }
  // Pengaman: jangan menimpa data yang ada dengan data kosong tanpa izin tegas.
  if (d.penduduk.length === 0 && !d.izinKosong && adaIsi_('Penduduk')) {
    return { ok: false, galat: 'kosong', rev: rev, pesan: 'Penyimpanan dibatalkan karena data penduduk di browser kosong.' };
  }
  tulisSheet_('Penduduk', d.penduduk);
  tulisSheet_('Mutasi', d.mutasi);
  tulisSheet_('Bantuan', d.bantuan);
  SpreadsheetApp.flush();
  const revBaru = rev + 1;
  p.setProperty('rev', String(revBaru));
  p.setProperty('diperbarui', hariIni_());
  return { ok: true, rev: revBaru, diperbarui: hariIni_() };
}

// Rekap anonim untuk website publik: tanpa NIK, nama, No. KK asli, tanggal lahir, RT/RW per orang.
function publik_() {
  const p = PropertiesService.getScriptProperties();
  const thn = Number(Utilities.formatDate(new Date(), zona_(), 'yyyy'));
  const aktif = bacaSheet_('Penduduk').filter(function (x) { return x.status === 'Tetap' || x.status === 'Pendatang'; });
  const kkPeta = {}, rt = {}, rw = {};
  let nKK = 0;
  const penduduk = aktif.map(function (x, i) {
    if (!Object.prototype.hasOwnProperty.call(kkPeta, x.kk)) kkPeta[x.kk] = 'K' + (++nKK);
    rt[x.rw + '/' + x.rt] = 1;
    rw[x.rw] = 1;
    const u = umur_(x.lahir);
    // Usia hanya dikirim sebagai kelompok (balita, anak, produktif, lansia).
    const wakil = u === null ? null : (u >= 65 ? 70 : (u >= 15 ? 40 : (u >= 5 ? 10 : 2)));
    return {
      nik: 'P' + (i + 1), kk: kkPeta[x.kk], nama: '', jk: x.jk, tempat: '',
      lahir: wakil === null ? '' : (thn - wakil) + '-01-01',
      dusun: x.dusun, rt: '', rw: '', pendidikan: x.pendidikan, pekerjaan: x.pekerjaan,
      kawin: '', shdk: '', status: x.status, bpjs: x.bpjs
    };
  });
  const mutasi = bacaSheet_('Mutasi').map(function (m) {
    return { id: '', tanggal: m.tanggal, jenis: m.jenis, nik: '', nama: '', dusun: m.dusun };
  });
  const nikPeta = {};
  let nB = 0;
  const bantuan = bacaSheet_('Bantuan').filter(function (b) {
    return b.status === 'Ditetapkan' || b.status === 'Disalurkan';
  }).map(function (b) {
    if (!Object.prototype.hasOwnProperty.call(nikPeta, b.nik)) nikPeta[b.nik] = 'B' + (++nB);
    return { id: '', nik: nikPeta[b.nik], nama: '', dusun: b.dusun, program: b.program, periode: '', nominal: 0, status: b.status, tglSalur: '', ket: '' };
  });
  return {
    ok: true,
    diperbarui: p.getProperty('diperbarui') || '',
    jumlahRT: Object.keys(rt).length,
    jumlahRW: Object.keys(rw).length,
    penduduk: penduduk, mutasi: mutasi, bantuan: bantuan
  };
}

// ---------------------------------------------------------------------
// Alat bantu
// ---------------------------------------------------------------------

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
function pesan_(err) { return String((err && err.message) || err); }
function zona_() { return Session.getScriptTimeZone() || 'Asia/Jakarta'; }
function hariIni_() { return Utilities.formatDate(new Date(), zona_(), 'yyyy-MM-dd'); }
function ss_() { return SpreadsheetApp.getActiveSpreadsheet(); }

function umur_(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
  if (!m) return null;
  const t = hariIni_().split('-').map(Number);
  let u = t[0] - Number(m[1]);
  if (t[1] < Number(m[2]) || (t[1] === Number(m[2]) && t[2] < Number(m[3]))) u--;
  return u;
}

function siapkan_() {
  Object.keys(KOLOM).forEach(function (nama) {
    if (!ss_().getSheetByName(nama)) tulisSheet_(nama, []);
  });
}

function adaIsi_(nama) {
  const sh = ss_().getSheetByName(nama);
  return !!sh && sh.getLastRow() > 1;
}

// Nilai dari sel -> nilai untuk aplikasi (semua teks, kecuali nominal)
function nilai_(v, k) {
  if (v instanceof Date) return Utilities.formatDate(v, zona_(), 'yyyy-MM-dd');
  if (k === 'nominal') {
    if (typeof v === 'number') return v;
    const n = Number(String(v).replace(/\D/g, ''));
    return isNaN(n) ? 0 : n;
  }
  let s = (v === null || v === undefined) ? '' : String(v).trim();
  if ((k === 'rt' || k === 'rw') && /^\d{1,3}$/.test(s)) s = ('000' + s).slice(-3);
  return s;
}

// Nilai dari aplikasi -> nilai untuk sel
function sel_(v, k) {
  if (k === 'nominal') { const n = Number(v); return isNaN(n) ? 0 : n; }
  if (k === 'dibuat') return v ? 'ya' : '';
  let s = (v === null || v === undefined) ? '' : String(v);
  if (s.length > 500) s = s.slice(0, 500);
  if (/^[=+\-@]/.test(s)) s = ' ' + s; // cegah teks dibaca sebagai rumus
  return s;
}

function bacaSheet_(nama) {
  const sh = ss_().getSheetByName(nama);
  const kol = KOLOM[nama];
  if (!sh || sh.getLastRow() < 2) return [];
  const v = sh.getRange(2, 1, sh.getLastRow() - 1, kol.length).getValues();
  const hasil = [];
  v.forEach(function (r) {
    if (r.every(function (c) { return String(c).trim() === ''; })) return;
    const o = {};
    kol.forEach(function (k, i) { o[k] = nilai_(r[i], k); });
    hasil.push(o);
  });
  return hasil;
}

function tulisSheet_(nama, baris) {
  const kol = KOLOM[nama];
  const ss = ss_();
  let sh = ss.getSheetByName(nama);
  if (!sh) sh = ss.insertSheet(nama);
  const perlu = baris.length + 1;
  if (sh.getMaxRows() < perlu) sh.insertRowsAfter(sh.getMaxRows(), perlu - sh.getMaxRows());
  if (sh.getMaxColumns() < kol.length) sh.insertColumnsAfter(sh.getMaxColumns(), kol.length - sh.getMaxColumns());
  sh.clearContents();
  const matriks = [JUDUL[nama]].concat(baris.map(function (b) {
    return kol.map(function (k) { return sel_(b[k], k); });
  }));
  const rg = sh.getRange(1, 1, perlu, kol.length);
  rg.setNumberFormat('@'); // teks: NIK dan No KK 16 digit tidak boleh berubah jadi angka
  const iNominal = kol.indexOf('nominal');
  if (iNominal >= 0) sh.getRange(2, iNominal + 1, Math.max(baris.length, 1), 1).setNumberFormat('#,##0');
  rg.setValues(matriks);
  sh.setFrozenRows(1);
  sh.getRange(1, 1, 1, kol.length).setFontWeight('bold').setBackground('#0E2F66').setFontColor('#FFFFFF');
}
