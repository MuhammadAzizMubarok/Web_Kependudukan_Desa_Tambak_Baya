// =====================================================================
// AKSI OPERATOR
// =====================================================================
function switchMainView(v) {
    if (MODE === 'publik') v = 'publik';
    else if (v === 'publik') { location.href = 'index.html'; return; }
    if (v === 'admin' && !sesi()) v = 'login';
    $('view-publik').classList.toggle('d-none', v !== 'publik');
    $('view-login').classList.toggle('d-none', v !== 'login');
    $('view-admin').classList.toggle('d-none', v !== 'admin');
    if (v === 'admin') { isiFormInfo(); isiAkun(); }
    if (v === 'login') aturLogin();
    window.scrollTo({ top: 0, behavior: 'instant' });
}
function switchAdminTab(tab) {
    document.querySelectorAll('.admin-tab').forEach(el => el.classList.toggle('d-none', el.id !== 'admin-tab-' + tab));
    document.querySelectorAll('[data-tab]').forEach(a => a.classList.toggle('active', a.dataset.tab === tab));
}
function showToast(msg) {
    $('toast-msg').textContent = msg;
    bootstrap.Toast.getOrCreateInstance('#toast-box', { delay: 3500 }).show();
}
const modal = id => bootstrap.Modal.getOrCreateInstance(id);

function toggleNikMasking() {
    maskNIK = !maskNIK;
    $('btn-mask-toggle').innerHTML = maskNIK ? '<i class="bi bi-eye-slash me-1"></i>Privasi NIK: Disamarkan' : '<i class="bi bi-eye me-1"></i>Privasi NIK: Tampil Penuh';
    renderSemua();
}

function catatMutasi(jenis, p, tanggal, batal) {
    DB.mutasi.push({ id: idBaru(), tanggal: tanggal || hariIni(), jenis, nik: p.nik, nama: p.nama, dusun: p.dusun, ...batal });
}

// --- Penduduk ---
let nikDiubah = null;
function bukaFormPenduduk(nik, asal) {
    nikDiubah = nik || null;
    const p = DB.penduduk.find(x => x.nik === nik);
    $('form-penduduk').reset();
    $('lblTambah').textContent = p ? 'Ubah Data Penduduk' : 'Input Data Penduduk Baru';
    $('wrap-asal').classList.toggle('d-none', !!p);
    $('add-asal').value = asal || 'Data Awal';
    const v = p || { nik: '', kk: '', nama: '', jk: JK[0], tempat: 'Kuningan', lahir: '', dusun: DUSUN[0], rt: '001', rw: '001', pendidikan: PENDIDIKAN[0], pekerjaan: PEKERJAAN[0], kawin: KAWIN[0], shdk: SHDK[2], status: asal === 'Pindah Datang' ? 'Pendatang' : 'Tetap', bpjs: JENIS_BPJS[0], nobpjs: '' };
    $('anggota-baru').innerHTML = '';
    if (!v.bpjs) $('add-bpjs').value = JENIS_BPJS[0];
    Object.keys(v).forEach(k => { const el = $('add-' + k); if (el) el.value = k === 'pekerjaan' ? PEKERJAAN_LAMA[v[k]] || v[k] : v[k]; });
    modal('#modal-tambah-penduduk').show();
}

function handleSimpanPenduduk(e) {
    e.preventDefault();
    const d = {};
    ['nik', 'kk', 'nama', 'jk', 'tempat', 'lahir', 'dusun', 'rt', 'rw', 'pendidikan', 'pekerjaan', 'kawin', 'shdk', 'status', 'bpjs', 'nobpjs'].forEach(k => d[k] = $('add-' + k).value.trim());
    if (d.nobpjs && !/^\d{13}$/.test(d.nobpjs)) return showToast('Nomor BPJS harus 13 angka.');
    d.rt = d.rt.padStart(3, '0'); d.rw = d.rw.padStart(3, '0');
    if (!/^\d{16}$/.test(d.nik) || !/^\d{16}$/.test(d.kk)) return showToast('NIK dan No. KK harus tepat 16 angka.');
    if (d.lahir > hariIni()) return showToast('Tanggal lahir tidak boleh di masa depan.');
    if (DB.penduduk.some(p => p.nik === d.nik && p.nik !== nikDiubah)) return showToast('NIK tersebut sudah terdaftar.');
    const anggota = [...document.querySelectorAll('.baris-anggota')].map(el => {
        const x = { kk: d.kk, dusun: d.dusun, rt: d.rt, rw: d.rw, bpjs: JENIS_BPJS[0] };
        el.querySelectorAll('[data-k]').forEach(i => x[i.dataset.k] = i.value.trim());
        x.status = x.asal === 'Pindah Datang' ? 'Pendatang' : 'Tetap';
        return x;
    });
    const nikDipakai = new Set([d.nik, ...DB.penduduk.filter(p => p.nik !== nikDiubah).map(p => p.nik)]);
    for (const x of anggota) {
        if (!/^\d{16}$/.test(x.nik)) return showToast(`NIK ${x.nama || 'anggota'} harus 16 angka.`);
        if (nikDipakai.has(x.nik)) return showToast(`NIK ${x.nama} sudah terdaftar.`);
        if (x.lahir > hariIni()) return showToast('Tanggal lahir tidak boleh di masa depan.');
        if (x.nobpjs && !/^\d{13}$/.test(x.nobpjs)) return showToast('Nomor BPJS harus 13 angka.');
        nikDipakai.add(x.nik);
    }
    anggota.forEach(({ asal, ...x }) => {
        DB.penduduk.push(x);
        if (asal !== 'Data Awal') catatMutasi(asal, x, asal === 'Kelahiran' ? x.lahir : null, { dibuat: true });
    });
    if (nikDiubah) {
        const i = DB.penduduk.findIndex(p => p.nik === nikDiubah), lama = DB.penduduk[i];
        DB.penduduk[i] = d;
        if (lama.status !== d.status && (d.status === 'Pindah Keluar' || d.status === 'Meninggal'))
            catatMutasi(d.status === 'Meninggal' ? 'Kematian' : 'Pindah Keluar', d, null, { statusLama: lama.status });
        if (nikDiubah !== d.nik) {
            DB.bantuan.forEach(b => { if (b.nik === nikDiubah) b.nik = d.nik; });
            DB.mutasi.forEach(m => { if (m.nik === nikDiubah) m.nik = d.nik; });
        }
        DB.bantuan.forEach(b => { if (b.nik === d.nik) { b.nama = d.nama; b.dusun = d.dusun; } });
        if (d.status === 'Pindah Keluar') hapusWarga(d.nik);
        simpan(`Mengubah data penduduk ${d.nama}`);
    } else {
        const asal = $('add-asal').value;
        if (asal === 'Pindah Datang') d.status = 'Pendatang';
        DB.penduduk.unshift(d);
        if (asal !== 'Data Awal') catatMutasi(asal, d, asal === 'Kelahiran' ? d.lahir : null, { dibuat: true });
        simpan(`Menambah penduduk ${d.nama} (${asal})`);
    }
    modal('#modal-tambah-penduduk').hide();
    showToast(`Data ${d.nama} tersimpan.`);
}

// --- Mutasi ---
function aturFormMutasi() {
    const masuk = /Kelahiran|Datang/.test($('mutasi-jenis').value);
    $('mutasi-masuk').classList.toggle('d-none', !masuk);
    $('mutasi-keluar').classList.toggle('d-none', masuk);
    $('mutasi-nik').required = !masuk;
}
function cekMutasiNIK() {
    const p = DB.penduduk.find(x => x.nik === $('mutasi-nik').value.trim());
    $('mutasi-info').textContent = p ? `${p.nama} • ${p.dusun} • ${p.status}` : 'Ketik NIK penduduk yang sudah terdaftar.';
}
function tambahBarisAnggota() {
    const kol = (label, isi, w = 6) => `<div class="col-sm-${w}"><label class="form-label small mb-1 w-100">${label}${isi}</label></div>`;
    const teks = (k, attr = '') => `<input data-k="${k}" class="form-control form-control-sm mt-1" ${attr}>`;
    const pilih = (k, daftar, awal) => `<select data-k="${k}" class="form-select form-select-sm mt-1" required>${opsi(daftar, awal)}</select>`;
    const asal = nikDiubah ? 'Pindah Datang' : $('add-asal').value;
    $('anggota-baru').insertAdjacentHTML('beforeend', `<div class="baris-anggota border rounded-3 p-3 mb-3 bg-light">
        <div class="d-flex justify-content-between mb-2"><strong>Anggota keluarga</strong><button type="button" class="btn-close" aria-label="Hapus baris" onclick="this.closest('.baris-anggota').remove()"></button></div>
        <div class="row g-2">${kol('NIK', teks('nik', 'required maxlength="16" inputmode="numeric"'))}${kol('Nama Lengkap', teks('nama', 'required'))}
        ${kol('Jenis Kelamin', pilih('jk', JK))}${kol('Hubungan Keluarga', pilih('shdk', SHDK, SHDK[2]))}
        ${kol('Tempat Lahir', teks('tempat'))}${kol('Tanggal Lahir', teks('lahir', 'type="date" required'))}
        ${kol('Pendidikan', pilih('pendidikan', PENDIDIKAN))}${kol('Pekerjaan', pilih('pekerjaan', PEKERJAAN))}
        ${kol('Status Perkawinan', pilih('kawin', KAWIN))}${kol('Nomor BPJS', teks('nobpjs', 'maxlength="13" inputmode="numeric"'))}
        ${kol('Asal pencatatan', `<select data-k="asal" class="form-select form-select-sm mt-1">${[['Data Awal', 'Data awal'], ['Kelahiran', 'Lahir'], ['Pindah Datang', 'Datang']].map(([v, t]) => `<option value="${v}"${v === asal ? ' selected' : ''}>${t}</option>`).join('')}</select>`, 12)}</div></div>`);
}
function hapusWarga(nik) {
    DB.penduduk = DB.penduduk.filter(x => x.nik !== nik);
    DB.bantuan = DB.bantuan.filter(x => x.nik !== nik);
}
async function handleMutasiSubmit(e) {
    e.preventDefault();
    const jenis = $('mutasi-jenis').value;
    if (/Kelahiran|Datang/.test(jenis)) return bukaFormPenduduk(null, jenis);
    const p = DB.penduduk.find(x => x.nik === $('mutasi-nik').value.trim());
    if (!p) return showToast('NIK tidak ditemukan di data penduduk.');
    if (!aktif(p)) return showToast(`${p.nama} sudah berstatus ${p.status}.`);
    const tgl = $('mutasi-tanggal').value || hariIni();
    if (tgl > hariIni()) return showToast('Tanggal peristiwa tidak boleh di masa depan.');
    if (jenis === 'Pindah Keluar' && !await tanya(`${p.nama} pindah? Datanya akan dihapus permanen dari data penduduk.`)) return;
    const statusLama = p.status;
    p.status = jenis === 'Kematian' ? 'Meninggal' : 'Pindah Keluar';
    catatMutasi(jenis, p, tgl, { statusLama });
    if (jenis === 'Pindah Keluar') hapusWarga(p.nik);
    $('mutasi-nik').value = ''; aturFormMutasi(); cekMutasiNIK();
    simpan(`Mencatat ${jenis}: ${p.nama}`);
    showToast(`${LABEL_MUTASI[jenis]}: ${p.nama} tercatat.`);
}
async function batalMutasi(id) {
    const m = DB.mutasi.find(x => x.id === id);
    if (!m || !await tanya(`Batalkan catatan ${LABEL_MUTASI[m.jenis]} untuk ${m.nama}? Data penduduk akan dikembalikan seperti sebelumnya.`)) return;
    if (m.jenis === 'Pindah Keluar' && !DB.penduduk.some(p => p.nik === m.nik)) showToast('Data warga sudah terhapus. Input ulang jika salah catat.');
    if (m.dibuat) DB.penduduk = DB.penduduk.filter(p => p.nik !== m.nik);
    if (m.statusLama) { const p = DB.penduduk.find(x => x.nik === m.nik); if (p) p.status = m.statusLama; }
    DB.mutasi = DB.mutasi.filter(x => x.id !== id);
    simpan(`Membatalkan ${m.jenis}: ${m.nama}`);
}

// --- Bantuan ---
let bantuanDiubah = null;
const seGrup = b => DB.bantuan.filter(x => x.nik === b.nik && x.periode === b.periode && x.status === b.status);
function bukaFormBantuan(id) {
    bantuanDiubah = id || null;
    const b = DB.bantuan.find(x => x.id === id) || { nik: '', program: PROGRAM[0], periode: `Triwulan ${['I', 'II', 'III', 'IV'][Math.floor(new Date().getMonth() / 3)]} ${new Date().getFullYear()}`, nominal: '', status: STATUS_BANTUAN[0], tglSalur: '', ket: '' };
    $('form-bantuan').reset();
    $('lblBantuan').textContent = id ? 'Ubah Data Penerima' : 'Tambah Penerima Bantuan';
    ['nik', 'periode', 'status', 'tglSalur', 'ket'].forEach(k => $('bn-' + k).value = b[k] ?? '');
    document.querySelectorAll('.bn-prog').forEach(c => c.checked = !!id && seGrup(b).some(x => x.program === c.value));
    cekBantuanNIK();
    modal('#modal-bantuan').show();
}
function cekBantuanNIK() {
    const p = DB.penduduk.find(x => x.nik === $('bn-nik').value.trim());
    $('bn-info').textContent = p ? `✓ ${p.nama} • ${p.dusun}${aktif(p) ? '' : ' • ' + p.status}` : 'Ketik atau pilih NIK; nama dan dusun terisi otomatis.';
}
function handleSimpanBantuan(e) {
    e.preventDefault();
    const d = {};
    ['nik', 'periode', 'status', 'tglSalur', 'ket'].forEach(k => d[k] = $('bn-' + k).value.trim());
    const p = DB.penduduk.find(x => x.nik === d.nik);
    if (!p) return showToast('NIK belum ada di data penduduk. Tambahkan penduduknya dulu.');
    d.nama = p.nama; d.dusun = p.dusun; d.nominal = 0;
    const pilih = [...document.querySelectorAll('.bn-prog:checked')].map(c => c.value);
    if (!pilih.length) return showToast('Pilih minimal satu program bantuan.');
    if (d.status === 'Disalurkan' && !d.tglSalur) d.tglSalur = hariIni();
    if (d.status !== 'Disalurkan') d.tglSalur = '';
    const lama = bantuanDiubah ? seGrup(DB.bantuan.find(b => b.id === bantuanDiubah)) : [];
    const sudah = program => DB.bantuan.some(b => !lama.includes(b) && b.nik === d.nik && b.program === program && b.periode === d.periode);
    const baru = pilih.filter(x => !sudah(x));
    if (!baru.length) return showToast('Penerima ini sudah tercatat untuk program dan periode yang sama.');
    DB.bantuan = DB.bantuan.filter(b => !lama.includes(b));
    baru.forEach(program => DB.bantuan.unshift({ id: idBaru(), ...d, program }));
    modal('#modal-bantuan').hide();
    simpan(`${bantuanDiubah ? 'Mengubah' : 'Menambah'} penerima ${pilih.join(', ')}: ${d.nama}`);
    showToast('Data penerima tersimpan.');
}

// --- Detail & KK ---
function bukaDetail(nik) {
    const p = DB.penduduk.find(x => x.nik === nik);
    if (!p) return;
    const bantu = DB.bantuan.filter(b => b.nik === nik).map(b => `${b.program} (${b.periode}, ${b.status})`).join('; ') || '-';
    $('det-list').innerHTML = [['Nama Lengkap', p.nama], ['NIK', p.nik], ['Nomor KK', p.kk], ['Jenis Kelamin', p.jk], ['Tempat, Tanggal Lahir', `${p.tempat || '-'}, ${tglTampil(p.lahir)}`], ['Alamat Domisili', `${p.dusun} RT ${p.rt} / RW ${p.rw}`], ['Pendidikan Terakhir', p.pendidikan], ['Pekerjaan', p.pekerjaan], ['Status Perkawinan', p.kawin], ['Hubungan Dalam Keluarga', p.shdk], ['BPJS Kesehatan', p.bpjs || 'Belum Didata'], ['Nomor BPJS', p.nobpjs || '-'], ['Riwayat Bantuan', bantu]]
        .map(([k, v]) => `<li class="list-group-item d-flex justify-content-between gap-3 px-4"><span class="text-muted-2">${k}</span><strong class="text-end">${esc(v)}</strong></li>`).join('');
    modal('#modal-detail-penduduk').show();
}
function bukaKK(kk) {
    const ang = daftarKK().get(kk) || [];
    $('kk-modal-sub').textContent = `Nomor Kartu Keluarga: ${tampilNIK(kk)}`;
    const urut = p => SHDK.indexOf(p.shdk);
    $('kk-anggota').innerHTML = [...ang].sort((x, y) => urut(x) - urut(y)).map(p => `<div class="border rounded-3 overflow-hidden">
        <div class="d-flex justify-content-between align-items-center gap-2 bg-light border-bottom px-3 py-2"><div><div class="fw-bold">${esc(p.nama)}</div><div class="small-xs mono text-muted-2">${esc(tampilNIK(p.nik))}</div></div><span class="badge bg-sky-badge">${esc(p.shdk)}</span></div>
        <div class="row g-3 small p-3 pt-0">${[['Jenis Kelamin', p.jk], ['Tempat, Tgl Lahir', `${p.tempat || '-'}, ${tglTampil(p.lahir)}`], ['Perkawinan', p.kawin], ['Pendidikan', p.pendidikan], ['Pekerjaan', p.pekerjaan], ['Status Penduduk', p.status], ['BPJS', p.bpjs || 'Belum Didata'], ['No. BPJS', p.nobpjs || '-']].map(([l, v]) => `<div class="col-6 col-md-3"><div class="small-xs text-muted-2">${l}</div><div class="fw-semibold">${esc(v)}</div></div>`).join('')}</div></div>`).join('');
    modal('#modal-kk-detail').show();
}

document.addEventListener('click', async e => {
    const t = e.target.closest('[data-aksi]');
    if (!t) return;
    const { aksi, id } = t.dataset;
    if (aksi === 'detail') bukaDetail(id);
    if (aksi === 'edit') bukaFormPenduduk(id);
    if (aksi === 'kk') bukaKK(id);
    if (aksi === 'batal-mutasi') batalMutasi(id);
    if (aksi === 'edit-bantuan') bukaFormBantuan(id);
    if (aksi === 'hapus') {
        const p = DB.penduduk.find(x => x.nik === id);
        if (p && await tanya(`Hapus data ${p.nama}? Untuk warga yang pindah/meninggal, gunakan Pencatatan Mutasi. Hapus hanya untuk salah input. Riwayat mutasi dan bantuannya ikut terhapus.`)) {
            DB.penduduk = DB.penduduk.filter(x => x.nik !== id);
            DB.mutasi = DB.mutasi.filter(x => x.nik !== id);
            DB.bantuan = DB.bantuan.filter(x => x.nik !== id);
            simpan(`Menghapus data penduduk ${p.nama}`);
        }
    }
    const b = DB.bantuan.find(x => x.id === id);
    if (aksi === 'hapus-bantuan' && b && await tanya(`Hapus data bantuan ${b.nama}?`)) {
        const g = seGrup(b);
        DB.bantuan = DB.bantuan.filter(x => !g.includes(x));
        simpan(`Menghapus data bantuan ${b.nama}`);
    }
    if (aksi === 'salurkan' && b) {
        const g = seGrup(b);
        g.forEach(x => { x.status = 'Disalurkan'; x.tglSalur = hariIni(); });
        simpan(`Menyalurkan ${g.map(x => x.program).join(', ')} kepada ${b.nama}`);
    }
});

// --- Konten website ---
const KOLOM_INFO = [['namaKades', 'Nama Kepala Desa'], ['periodeKades', 'Periode jabatan'], ['visi', 'Visi desa', 'area'], ['pengumuman', 'Pengumuman berjalan', 'area'], ['telepon', 'Telepon'], ['email', 'Email'], ['jam', 'Jam pelayanan']];
function isiFormInfo() {
    $('form-info-isi').innerHTML = KOLOM_INFO.map(([k, l, t]) => `<div class="${t === 'area' ? 'col-12' : 'col-md-6'}"><label class="form-label fw-semibold small mb-1" for="info-${k}">${l}</label>` +
        (t === 'area' ? `<textarea id="info-${k}" class="form-control form-control-sm" rows="3">${esc(DB.info[k])}</textarea>` : `<input id="info-${k}" type="${t || 'text'}" class="form-control form-control-sm" value="${esc(DB.info[k])}">`) + '</div>').join('');
}
function handleSimpanInfo(e) {
    e.preventDefault();
    KOLOM_INFO.forEach(([k]) => DB.info[k] = $('info-' + k).value.trim());
    simpan('Memperbarui konten website');
    showToast('Konten website diperbarui.');
}

// --- Reset ---
async function kosongkanData() {
    if (!await tanya('Hapus SEMUA data penduduk, mutasi, dan bantuan' + (URL_SHEETS ? ' (termasuk isi Google Sheets)' : '') + '? Cadangkan ke Excel dulu jika masih diperlukan.')) return;
    DB.penduduk = []; DB.mutasi = []; DB.bantuan = []; DB.contoh = false;
    GS.izinKosong = true;
    simpan('Mengosongkan seluruh data');
}
