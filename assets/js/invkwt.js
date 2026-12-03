// ============================================================
// FPSTORE — Fitur Buat Invoice & Kwitansi Manual (Off-Catalog)
//           Kop Resmi Farypin Inovasi Teknologi + Pilihan Penanda Tangan
//           (Muhammad Ripin / Pariyanto) + Scan TTD & Stempel Overlay
// ============================================================

const OFFICIAL_INVKWT_COMPANY = {
    nama: "FARYPIN INOVASI TEKNOLOGI",
    bidangUsaha: "Pengembangan Aplikasi Digital, Sistem Informasi Sekolah, Desa & Instansi",
    bidangUsahaLine1: "Pengembangan Aplikasi Digital, Sistem Informasi Sekolah,",
    bidangUsahaLine2: "Desa & Instansi",
    alamat: "Jl. Padang Lama, Bano Rejo, Kec. Sumay, Kab. Tebo, Jambi",
    hpWa: "085219901909",
    kotaTtd: "Tebo",
    website: "www.farypinstore.my.id"
};

const SIGNER_OPTIONS = {
    pemilik: {
        key: "pemilik",
        nama: "MUHAMMAD RIPIN",
        jabatan: "Pemilik",
        assetKey: "ttdPemilik"
    },
    developer: {
        key: "developer",
        nama: "PARIYANTO",
        jabatan: "Developer",
        assetKey: "ttdDeveloper"
    }
};

const JENIS_BARANG_OPTIONS = [
    "Aplikasi Custom (Web / Cloud)",
    "Aplikasi Pendidikan / Sekolah",
    "Aplikasi Pemerintahan / Desa",
    "Aplikasi Perusahaan / Kantor",
    "Source Code & Paket Lisensi",
    "Jasa Instalasi & Setup Sistem",
    "Jasa Maintenance / Upgrade Fitur",
    "Pelatihan & Pendampingan Teknis",
    "Perangkat / Produk Digital Lainnya"
];

var signatureAssetsLoaded = false;

const DEFAULT_SIGNATURE_LAYOUT = {
    sigScale: 118,
    stampScale: 112,
    sigOffsetX: 10,
    sigOffsetY: 12,
    stampOffsetX: -12,
    stampOffsetY: 4,
    overlapPx: 14,
    logoSize: 82
};

function clampIntSafe(val, min, max, fallback) {
    const n = parseInt(val, 10);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, n));
}

function getSignatureLayout() {
    const raw = (AppState && AppState.signatureLayout && typeof AppState.signatureLayout === "object")
        ? AppState.signatureLayout
        : {};
    return {
        sigScale: clampIntSafe(raw.sigScale, 70, 155, DEFAULT_SIGNATURE_LAYOUT.sigScale),
        stampScale: clampIntSafe(raw.stampScale, 70, 150, DEFAULT_SIGNATURE_LAYOUT.stampScale),
        sigOffsetX: clampIntSafe(raw.sigOffsetX, -70, 70, DEFAULT_SIGNATURE_LAYOUT.sigOffsetX),
        sigOffsetY: clampIntSafe(raw.sigOffsetY, -30, 35, DEFAULT_SIGNATURE_LAYOUT.sigOffsetY),
        stampOffsetX: clampIntSafe(raw.stampOffsetX, -80, 60, DEFAULT_SIGNATURE_LAYOUT.stampOffsetX),
        stampOffsetY: clampIntSafe(raw.stampOffsetY, -35, 35, DEFAULT_SIGNATURE_LAYOUT.stampOffsetY),
        overlapPx: clampIntSafe(raw.overlapPx, 0, 28, DEFAULT_SIGNATURE_LAYOUT.overlapPx),
        logoSize: clampIntSafe(raw.logoSize, 56, 115, DEFAULT_SIGNATURE_LAYOUT.logoSize)
    };
}

function populateSignatureLayoutControls() {
    if (typeof document === "undefined" || !document.getElementById) return;
    const layout = getSignatureLayout();
    const bindMap = [
        { key: "sigScale", suffix: "%" },
        { key: "stampScale", suffix: "%" },
        { key: "overlapPx", suffix: "px" },
        { key: "logoSize", suffix: "px" },
        { key: "sigOffsetX", suffix: "" },
        { key: "sigOffsetY", suffix: "" },
        { key: "stampOffsetX", suffix: "" },
        { key: "stampOffsetY", suffix: "" }
    ];

    bindMap.forEach(item => {
        const inputEl = document.getElementById("sig-cfg-" + item.key);
        const valEl = document.getElementById("sig-val-" + item.key);
        if (inputEl) inputEl.value = String(layout[item.key]);
        if (valEl) valEl.textContent = String(layout[item.key]) + item.suffix;
    });
}

function onChangeSignatureLayoutControl() {
    const readVal = (key, fallback) => {
        const el = document.getElementById("sig-cfg-" + key);
        return el ? el.value : fallback;
    };
    AppState.signatureLayout = {
        sigScale: readVal("sigScale", DEFAULT_SIGNATURE_LAYOUT.sigScale),
        stampScale: readVal("stampScale", DEFAULT_SIGNATURE_LAYOUT.stampScale),
        sigOffsetX: readVal("sigOffsetX", DEFAULT_SIGNATURE_LAYOUT.sigOffsetX),
        sigOffsetY: readVal("sigOffsetY", DEFAULT_SIGNATURE_LAYOUT.sigOffsetY),
        stampOffsetX: readVal("stampOffsetX", DEFAULT_SIGNATURE_LAYOUT.stampOffsetX),
        stampOffsetY: readVal("stampOffsetY", DEFAULT_SIGNATURE_LAYOUT.stampOffsetY),
        overlapPx: readVal("overlapPx", DEFAULT_SIGNATURE_LAYOUT.overlapPx),
        logoSize: readVal("logoSize", DEFAULT_SIGNATURE_LAYOUT.logoSize)
    };
    populateSignatureLayoutControls();
    renderSignatureSettingsPreviews();
}

function resetSignatureLayout() {
    AppState.signatureLayout = Object.assign({}, DEFAULT_SIGNATURE_LAYOUT);
    populateSignatureLayoutControls();
    renderSignatureSettingsPreviews();
}

// ------------------------------------------------------------
// 1. KONVERSI ANGKA KE TERBILANG BAHASA INDONESIA & TANGGAL
// ------------------------------------------------------------
function angkaKeKataDasar(n) {
    const satuan = ["", "Satu", "Dua", "Tiga", "Empat", "Lima", "Enam", "Tujuh", "Delapan", "Sembilan", "Sepuluh", "Sebelas"];
    const x = Math.floor(Math.abs(n));
    if (x < 12) return satuan[x];
    if (x < 20) return angkaKeKataDasar(x - 10) + " Belas";
    if (x < 100) return (angkaKeKataDasar(Math.floor(x / 10)) + " Puluh " + angkaKeKataDasar(x % 10)).trim();
    if (x < 200) return ("Seratus " + angkaKeKataDasar(x - 100)).trim();
    if (x < 1000) return (angkaKeKataDasar(Math.floor(x / 100)) + " Ratus " + angkaKeKataDasar(x % 100)).trim();
    if (x < 2000) return ("Seribu " + angkaKeKataDasar(x - 1000)).trim();
    if (x < 1000000) return (angkaKeKataDasar(Math.floor(x / 1000)) + " Ribu " + angkaKeKataDasar(x % 1000)).trim();
    if (x < 1000000000) return (angkaKeKataDasar(Math.floor(x / 1000000)) + " Juta " + angkaKeKataDasar(x % 1000000)).trim();
    if (x < 1000000000000) return (angkaKeKataDasar(Math.floor(x / 1000000000)) + " Miliar " + angkaKeKataDasar(x % 1000000000)).trim();
    if (x < 1000000000000000) return (angkaKeKataDasar(Math.floor(x / 1000000000000)) + " Triliun " + angkaKeKataDasar(x % 1000000000000)).trim();
    return String(x);
}

function formatTerbilangRupiah(nominal) {
    const num = parseNumberSafe(nominal);
    if (num <= 0) return "Nol Rupiah";
    return angkaKeKataDasar(num).replace(/\s+/g, " ").trim() + " Rupiah";
}

function formatTanggalIndoIso(isoDateStr) {
    const s = String(isoDateStr || "").trim();
    if (!s) return "-";
    const bulan = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
    const m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (m) {
        const idx = parseInt(m[2], 10) - 1;
        if (bulan[idx]) return `${parseInt(m[3], 10)} ${bulan[idx]} ${m[1]}`;
    }
    return s;
}

function formatTanggalStripDmy(isoDateStr) {
    const s = String(isoDateStr || "").trim();
    if (!s) return "......................";
    const m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (m) {
        return `${String(parseInt(m[3], 10)).padStart(2, "0")}-${String(parseInt(m[2], 10)).padStart(2, "0")}-${m[1]}`;
    }
    return s;
}

function getTodayIsoStr() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function getSignerInfo(signerKey) {
    return SIGNER_OPTIONS[signerKey] || SIGNER_OPTIONS.pemilik;
}

// ------------------------------------------------------------
// 2. LOADER LOGO RESMI & KOMPOSIT STEMPEL DI ATAS TANDA TANGAN
// ------------------------------------------------------------
function loadImageAsync(src) {
    return new Promise(resolve => {
        if (!src || typeof Image === "undefined") {
            resolve(null);
            return;
        }
        const img = new Image();
        if (!src.startsWith("data:")) {
            img.crossOrigin = "anonymous";
        }
        img.onload = () => resolve(img);
        img.onerror = () => resolve(null);
        img.src = src;
    });
}

async function ensureOfficialLogoBase64() {
    if (AppState.cachedLogoBase64) return AppState.cachedLogoBase64;
    if (typeof document === "undefined" || !document.createElement) return "";

    const img = await loadImageAsync("./logo-farypin.png");
    if (!img) return "";

    try {
        const canvas = document.createElement("canvas");
        canvas.width = 180;
        canvas.height = 180;
        const ctx = canvas.getContext("2d");
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(img, 0, 0, 180, 180);
        AppState.cachedLogoBase64 = canvas.toDataURL("image/png");
        return AppState.cachedLogoBase64;
    } catch (e) {
        return "";
    }
}

/**
 * Menggabungkan gambar Tanda Tangan (bawah) + Stempel (di atas tanda tangan, agak ke kiri-tengah)
 * menjadi 1 PNG transparan rapi agar tampil 100% presisi & tidak geser di Iframe, Print, PDF, maupun MS Word!
 */
async function buildCompositeSignatureDataUrl(signerKey, modeTtd) {
    if (modeTtd === "manual") return "";
    if (typeof document === "undefined" || !document.createElement) return "";

    const signer = getSignerInfo(signerKey);
    const ttdSrc = AppState.signatureAssets[signer.assetKey] || "";
    const stempelSrc = modeTtd === "ttd_stempel" ? (AppState.signatureAssets.stempel || "") : "";

    if (!ttdSrc && !stempelSrc) return "";

    const [ttdImg, stempelImg] = await Promise.all([
        ttdSrc ? loadImageAsync(ttdSrc) : Promise.resolve(null),
        stempelSrc ? loadImageAsync(stempelSrc) : Promise.resolve(null)
    ]);

    if (!ttdImg && !stempelImg) return "";

    const canvas = document.createElement("canvas");
    canvas.width = 420;
    canvas.height = 210;
    const ctx = canvas.getContext("2d");
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";

    const layout = getSignatureLayout();

    // LAYER 1 (BAWAH): Gambar Scan Tanda Tangan (ukuran wajar besar, posisi agak ke bawah mendekati nama)
    if (ttdImg) {
        const maxW = 260 * (layout.sigScale / 100);
        const maxH = 138 * (layout.sigScale / 100);
        const scale = Math.min(maxW / ttdImg.width, maxH / ttdImg.height);
        const w = Math.min(canvas.width - 8, ttdImg.width * scale);
        const h = Math.min(canvas.height - 8, ttdImg.height * scale);
        const baseX = (stempelImg ? canvas.width * 0.54 : canvas.width * 0.5) - w / 2 + layout.sigOffsetX;
        const x = Math.max(2, Math.min(canvas.width - w - 2, baseX));
        const baseY = (canvas.height - h) * 0.62 + layout.sigOffsetY;
        const y = Math.max(2, Math.min(canvas.height - h - 2, baseY));
        ctx.globalAlpha = 1.0;
        ctx.drawImage(ttdImg, x, y, w, h);
    }

    // LAYER 2 (DI ATAS TANDA TANGAN): Gambar Scan Stempel menimpa sisi kiri-atas TTD
    if (stempelImg) {
        const maxSW = 178 * (layout.stampScale / 100);
        const maxSH = 158 * (layout.stampScale / 100);
        const sScale = Math.min(maxSW / stempelImg.width, maxSH / stempelImg.height);
        const sw = Math.min(canvas.width - 8, stempelImg.width * sScale);
        const sh = Math.min(canvas.height - 8, stempelImg.height * sScale);
        const baseSX = (ttdImg ? canvas.width * 0.34 : canvas.width * 0.5) - sw / 2 + layout.stampOffsetX;
        const sx = Math.max(2, Math.min(canvas.width - sw - 2, baseSX));
        const baseSY = (canvas.height - sh) * 0.52 + layout.stampOffsetY;
        const sy = Math.max(2, Math.min(canvas.height - sh - 2, baseSY));

        ctx.save();
        ctx.globalAlpha = 0.88;
        ctx.drawImage(stempelImg, sx, sy, sw, sh);
        ctx.restore();
    }

    return canvas.toDataURL("image/png");
}

// ------------------------------------------------------------
// 3. PENGATURAN UPLOAD SCAN TTD & STEMPEL (CROP MANUAL < 50.000 CHAR)
// ------------------------------------------------------------
function loadSignatureSettingsFromServer(force = false) {
    if (!isAdminLoggedIn()) return Promise.resolve();
    if (signatureAssetsLoaded && !force) return Promise.resolve();

    return gasAPI_POST({ action: "getSignatureSettings", auth: AppState.currentUser })
        .then(res => {
            if (res && res.status === "success" && res.signatures) {
                AppState.signatureAssets.ttdPemilik = res.signatures.ttdPemilik || "";
                AppState.signatureAssets.ttdDeveloper = res.signatures.ttdDeveloper || "";
                AppState.signatureAssets.stempel = res.signatures.stempel || "";
                if (res.signatures.layout && typeof res.signatures.layout === "object") {
                    AppState.signatureLayout = res.signatures.layout;
                }
                signatureAssetsLoaded = true;
                populateSignatureLayoutControls();
                renderSignatureSettingsPreviews();
            }
        })
        .catch(err => console.error("Gagal memuat pengaturan TTD & Stempel:", err));
}

function openModalSignatureSettings() {
    loadSignatureSettingsFromServer().finally(() => {
        populateSignatureLayoutControls();
        renderSignatureSettingsPreviews();
        if (AppState.ui.sigSettingsModal) AppState.ui.sigSettingsModal.show();
    });
}

function formatCharSizeBadge(base64Str) {
    if (!base64Str) return `<span class="badge bg-secondary">Belum diupload</span>`;
    const len = base64Str.length;
    const color = len <= 49500 ? "bg-success" : "bg-danger";
    return `<span class="badge ${color}">${len.toLocaleString("id-ID")} / 50.000 karakter</span>`;
}

async function renderSignatureSettingsPreviews() {
    if (typeof document === "undefined" || !document.getElementById) return;
    const layout = getSignatureLayout();
    const map = [
        { key: "ttdPemilik", imgId: "sig-prev-pemilik", infoId: "sig-info-pemilik" },
        { key: "ttdDeveloper", imgId: "sig-prev-developer", infoId: "sig-info-developer" },
        { key: "stempel", imgId: "sig-prev-stempel", infoId: "sig-info-stempel" }
    ];

    map.forEach(m => {
        const val = AppState.signatureAssets[m.key] || "";
        const imgEl = document.getElementById(m.imgId);
        const infoEl = document.getElementById(m.infoId);
        if (imgEl) {
            if (val) {
                imgEl.src = val;
                imgEl.classList.remove("d-none");
            } else {
                imgEl.src = "";
                imgEl.classList.add("d-none");
            }
        }
        if (infoEl) infoEl.innerHTML = formatCharSizeBadge(val);
    });

    const kopPrev = document.getElementById("sig-preview-kop-logo");
    const kopPxEl = document.getElementById("sig-preview-kop-px");
    if (kopPrev) {
        const miniSize = Math.round(layout.logoSize * 0.52);
        kopPrev.style.width = `${miniSize}px`;
        kopPrev.style.height = `${miniSize}px`;
    }
    if (kopPxEl) kopPxEl.textContent = String(layout.logoSize);

    // Render pratinjau tumpukan nyata + jarak senggol terhadap nama penanda tangan
    const compPemilikEl = document.getElementById("sig-composite-pemilik");
    const compDevEl = document.getElementById("sig-composite-developer");
    const wrapPemilik = document.getElementById("sig-comp-wrap-pemilik");
    const wrapDev = document.getElementById("sig-comp-wrap-developer");

    if (wrapPemilik) wrapPemilik.style.marginBottom = `-${layout.overlapPx}px`;
    if (wrapDev) wrapDev.style.marginBottom = `-${layout.overlapPx}px`;

    if (compPemilikEl) {
        const urlP = await buildCompositeSignatureDataUrl("pemilik", "ttd_stempel");
        compPemilikEl.src = urlP || "";
        compPemilikEl.classList.toggle("d-none", !urlP);
    }
    if (compDevEl) {
        const urlD = await buildCompositeSignatureDataUrl("developer", "ttd_stempel");
        compDevEl.src = urlD || "";
        compDevEl.classList.toggle("d-none", !urlD);
    }
}

function hapusGambarTtdStempel(key) {
    if (!AppState.signatureAssets.hasOwnProperty(key)) return;
    AppState.signatureAssets[key] = "";
    const fileIn = document.getElementById(key + "-file");
    if (fileIn) fileIn.value = "";
    renderSignatureSettingsPreviews();
}

function submitSignatureSettings(e) {
    e.preventDefault();
    const loadBtn = mulaiLoadingBtn("btnSaveSigSettings", `<i class="fa-solid fa-save"></i> Simpan TTD &amp; Stempel`);
    const layout = getSignatureLayout();

    gasAPI_POST({
        action: "saveSignatureSettings",
        auth: AppState.currentUser,
        sigData: {
            ttdPemilik: AppState.signatureAssets.ttdPemilik || "",
            ttdDeveloper: AppState.signatureAssets.ttdDeveloper || "",
            stempel: AppState.signatureAssets.stempel || "",
            layout: layout
        }
    })
        .then(res => {
            stopLoadingBtn(loadBtn);
            if (res && res.status === "success") {
                signatureAssetsLoaded = true;
                if (AppState.ui.sigSettingsModal) AppState.ui.sigSettingsModal.hide();
                Swal.fire({ icon: "success", title: "Tersimpan!", text: "Scan TTD & Stempel berhasil disimpan ke Spreadsheet.", timer: 1600, showConfirmButton: false });
            } else {
                Swal.fire("Gagal", (res && res.message) || "Gagal menyimpan TTD & Stempel.", "error");
            }
        })
        .catch(err => {
            stopLoadingBtn(loadBtn);
            Swal.fire("Error", err.message || "Koneksi ke server terputus.", "error");
        });
}

// ------------------------------------------------------------
// 4. LOAD & RENDER TABEL UTAMA INVOICE & KWITANSI
// ------------------------------------------------------------
function parseInvKwtDateTimestamp(dateStr) {
    const s = String(dateStr || "").trim();
    if (!s) return 0;

    // Format ISO: YYYY-MM-DD (opsional jam HH:mm)
    const iso = s.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})(?:\s+(\d{1,2}):(\d{2}))?/);
    if (iso) {
        return Date.UTC(
            parseInt(iso[1], 10),
            parseInt(iso[2], 10) - 1,
            parseInt(iso[3], 10),
            parseInt(iso[4] || "0", 10),
            parseInt(iso[5] || "0", 10)
        );
    }

    // Format Indonesia: DD/MM/YYYY atau DD-MM-YYYY (opsional jam HH:mm)
    const dmy = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})(?:\s+(\d{1,2}):(\d{2}))?/);
    if (dmy) {
        return Date.UTC(
            parseInt(dmy[3], 10),
            parseInt(dmy[2], 10) - 1,
            parseInt(dmy[1], 10),
            parseInt(dmy[4] || "0", 10),
            parseInt(dmy[5] || "0", 10)
        );
    }

    const parsed = Date.parse(s);
    return Number.isFinite(parsed) ? parsed : 0;
}

function sortInvKwtByPaymentDesc(records) {
    return (Array.isArray(records) ? records.slice() : []).sort((a, b) => {
        const payA = parseInvKwtDateTimestamp(a && a.tglPelunasan) || parseInvKwtDateTimestamp(a && a.tglPemesanan);
        const payB = parseInvKwtDateTimestamp(b && b.tglPelunasan) || parseInvKwtDateTimestamp(b && b.tglPemesanan);
        if (payB !== payA) return payB - payA;

        const ordA = parseInvKwtDateTimestamp(a && a.tglPemesanan);
        const ordB = parseInvKwtDateTimestamp(b && b.tglPemesanan);
        if (ordB !== ordA) return ordB - ordA;

        const crA = parseInvKwtDateTimestamp(a && a.dibuatPada);
        const crB = parseInvKwtDateTimestamp(b && b.dibuatPada);
        if (crB !== crA) return crB - crA;

        return String((b && (b.noKwitansi || b.noInvoice || b.id)) || "")
            .localeCompare(String((a && (a.noKwitansi || a.noInvoice || a.id)) || ""), undefined, { numeric: true });
    });
}

function onFilterInvKwtChanged() {
    AppState.invKwtPage = 1;
    renderTableInvKwt();
}

function changeInvKwtPageSize(sizeVal) {
    const allowed = new Set(["10", "20", "50", "100", "all"]);
    const normalized = allowed.has(String(sizeVal)) ? String(sizeVal) : "10";
    AppState.invKwtPageSize = normalized;
    AppState.invKwtPage = 1;
    const sel = document.getElementById("invkwt-page-size");
    if (sel && sel.value !== normalized) sel.value = normalized;
    renderTableInvKwt();
}

function goToInvKwtPage(pageNum) {
    const num = parseInt(pageNum, 10);
    AppState.invKwtPage = Number.isFinite(num) && num >= 1 ? num : 1;
    renderTableInvKwt();
}

function buildInvKwtPaginationRange(currentPage, totalPages) {
    if (totalPages <= 7) {
        return Array.from({ length: totalPages }, (_, i) => i + 1);
    }
    const pages = [1];
    const start = Math.max(2, currentPage - 1);
    const end = Math.min(totalPages - 1, currentPage + 1);
    if (start > 2) pages.push("...");
    for (let p = start; p <= end; p++) pages.push(p);
    if (end < totalPages - 1) pages.push("...");
    pages.push(totalPages);
    return pages;
}

function renderInvKwtPaginationControls(totalCount, startIdx, endIdx, currentPage, totalPages, isShowAll) {
    const infoEl = document.getElementById("invkwt-pagination-info");
    const navEl = document.getElementById("invkwt-pagination-nav");

    if (infoEl) {
        if (totalCount === 0) {
            infoEl.textContent = "0 data ditampilkan.";
        } else if (isShowAll) {
            infoEl.textContent = `Menampilkan semua ${totalCount} data (Tanggal bayar terbaru di atas)`;
        } else {
            infoEl.textContent = `Menampilkan ${startIdx + 1}–${endIdx} dari ${totalCount} data (Hal ${currentPage}/${totalPages} • Terbaru di atas)`;
        }
    }

    if (!navEl) return;
    if (totalCount === 0 || isShowAll) {
        navEl.innerHTML = "";
        return;
    }

    const pages = buildInvKwtPaginationRange(currentPage, totalPages);
    let html = `
        <li class="page-item ${currentPage <= 1 ? "disabled" : ""}">
            <button type="button" class="page-link" ${currentPage <= 1 ? "disabled" : `onclick="goToInvKwtPage(${currentPage - 1})"`}>&laquo; Prev</button>
        </li>`;

    pages.forEach(p => {
        if (p === "...") {
            html += `<li class="page-item disabled"><span class="page-link">...</span></li>`;
        } else {
            html += `
                <li class="page-item ${p === currentPage ? "active" : ""}">
                    <button type="button" class="page-link" onclick="goToInvKwtPage(${p})">${p}</button>
                </li>`;
        }
    });

    html += `
        <li class="page-item ${currentPage >= totalPages ? "disabled" : ""}">
            <button type="button" class="page-link" ${currentPage >= totalPages ? "disabled" : `onclick="goToInvKwtPage(${currentPage + 1})"`}>Next &raquo;</button>
        </li>`;

    navEl.innerHTML = html;
}

function loadAdminInvKwt() {
    if (!isAdminLoggedIn()) return;
    const tbody = document.getElementById("table-invkwt-body");
    const tfoot = document.getElementById("table-invkwt-foot");
    if (!tbody) return;

    tbody.innerHTML = `<tr><td colspan="6" class="text-center py-4"><i class="fa-solid fa-spinner fa-spin"></i> Memuat data Invoice &amp; Kwitansi...</td></tr>`;
    if (tfoot) tfoot.innerHTML = "";
    renderInvKwtPaginationControls(0, 0, 0, 1, 1, false);

    ensureOfficialLogoBase64();
    loadSignatureSettingsFromServer();
    if ((!AppState.dbProducts || AppState.dbProducts.length === 0) && typeof fetchProductsFromSheet === "function") {
        fetchProductsFromSheet();
    }

    gasAPI_POST({ action: "getInvoiceKwitansi", auth: AppState.currentUser })
        .then(records => {
            if (!Array.isArray(records)) {
                tbody.innerHTML = `<tr><td colspan="6" class="text-center text-danger">Gagal memuat data.</td></tr>`;
                return;
            }
            AppState.dbInvKwt = records;
            renderTableInvKwt();
        })
        .catch(err => {
            tbody.innerHTML = `<tr><td colspan="6" class="text-center text-danger">${escapeHtml(err.message || "Koneksi terputus.")}</td></tr>`;
        });
}

function getFilteredInvKwt() {
    const kw = ((document.getElementById("search-invkwt-input") || {}).value || "").trim().toLowerCase();
    const statusFilter = ((document.getElementById("filter-invkwt-status") || {}).value) || "Semua";

    const filtered = (Array.isArray(AppState.dbInvKwt) ? AppState.dbInvKwt : []).filter(rec => {
        const isLunas = Boolean(rec.tglPelunasan);
        if (statusFilter === "Lunas" && !isLunas) return false;
        if (statusFilter === "Belum" && isLunas) return false;
        if (!kw) return true;

        return (
            String(rec.noInvoice || "").toLowerCase().includes(kw) ||
            String(rec.noKwitansi || "").toLowerCase().includes(kw) ||
            String(rec.namaPembeli || "").toLowerCase().includes(kw) ||
            String(rec.instansi || "").toLowerCase().includes(kw) ||
            String(rec.noHp || "").toLowerCase().includes(kw) ||
            String(rec.namaBarangRingkas || "").toLowerCase().includes(kw) ||
            String(rec.jenisBarangRingkas || "").toLowerCase().includes(kw) ||
            (Array.isArray(rec.items) && rec.items.some(it => String(it.detailBarang || "").toLowerCase().includes(kw)))
        );
    });

    return sortInvKwtByPaymentDesc(filtered);
}

function renderTableInvKwt() {
    const tbody = document.getElementById("table-invkwt-body");
    const tfoot = document.getElementById("table-invkwt-foot");
    if (!tbody) return;

    const list = getFilteredInvKwt();
    if (list.length === 0) {
        tbody.innerHTML = `<tr><td colspan="6" class="text-center py-4 text-muted">Belum ada data Invoice &amp; Kwitansi. Klik tombol <b>+ Tambah Invoice &amp; Kwt</b> untuk membuat baru.</td></tr>`;
        if (tfoot) tfoot.innerHTML = "";
        renderInvKwtPaginationControls(0, 0, 0, 1, 1, false);
        return;
    }

    const sizeSel = document.getElementById("invkwt-page-size");
    const rawPageSize = (sizeSel && sizeSel.value) ? String(sizeSel.value) : String(AppState.invKwtPageSize || "10");
    AppState.invKwtPageSize = rawPageSize;

    const isShowAll = rawPageSize === "all";
    const sizeNum = isShowAll ? list.length : Math.max(1, parseInt(rawPageSize, 10) || 10);
    const totalPages = isShowAll ? 1 : Math.max(1, Math.ceil(list.length / sizeNum));
    const currentPage = isShowAll ? 1 : Math.max(1, Math.min(totalPages, parseInt(AppState.invKwtPage, 10) || 1));
    AppState.invKwtPage = currentPage;

    const startIdx = isShowAll ? 0 : (currentPage - 1) * sizeNum;
    const endIdx = isShowAll ? list.length : Math.min(list.length, startIdx + sizeNum);
    const pageRows = list.slice(startIdx, endIdx);

    const sumAll = list.reduce((acc, rec) => acc + parseNumberSafe(rec.grandTotal), 0);
    let sumPage = 0;

    let rowsHtml = pageRows
        .map(rec => {
            const isLunas = Boolean(rec.tglPelunasan);
            const signer = getSignerInfo(rec.penandaTangan);
            sumPage += parseNumberSafe(rec.grandTotal);
            const itemsSummary = Array.isArray(rec.items) && rec.items.length
                ? rec.items.map(it => {
                    const parts = resolveInvKwtItemParts(it);
                    return `<b>${escapeHtml(parts.nama)}</b> <span class="text-muted">(${it.jumlah}x)</span>` +
                        (parts.detail ? `<div class="text-muted" style="font-size:0.74rem;line-height:1.2;">(${escapeHtml(parts.detail)})</div>` : "");
                }).join("<div class=\"mb-1\"></div>")
                : escapeHtml(rec.namaBarangRingkas || "-");

            const jenisSummary = Array.isArray(rec.items) && rec.items.length
                ? escapeHtml(rec.items[0].jenisBarang) + (rec.items.length > 1 ? ` +${rec.items.length - 1}` : "")
                : escapeHtml(rec.jenisBarangRingkas || "-");

            return `
                <tr>
                    <td>
                        <div class="fw-bold text-primary small">${escapeHtml(rec.noInvoice)}</div>
                        <div class="text-muted" style="font-size:0.75rem;">${escapeHtml(rec.noKwitansi)}</div>
                        <span class="badge bg-light text-secondary border mt-1" style="font-size:0.68rem;">
                            <i class="fa-solid fa-signature"></i> ${escapeHtml(signer.nama)}
                        </span>
                    </td>
                    <td>
                        <b>${escapeHtml(rec.namaPembeli)}</b>
                        ${rec.instansi ? `<br><small class="text-secondary fw-semibold">${escapeHtml(rec.instansi)}</small>` : ""}
                        <br><small class="text-muted"><i class="fa-solid fa-phone"></i> ${escapeHtml(rec.noHp)}</small>
                        ${rec.email ? `<br><small class="text-primary"><i class="fa-solid fa-envelope"></i> ${escapeHtml(rec.email)}</small>` : ""}
                    </td>
                    <td>
                        <div class="small"><b>Pesan:</b> ${escapeHtml(formatTanggalIndoIso(rec.tglPemesanan))}</div>
                        ${isLunas
                            ? `<span class="badge bg-success mt-1"><i class="fa-solid fa-check"></i> Lunas: ${escapeHtml(formatTanggalIndoIso(rec.tglPelunasan))}</span>`
                            : `<span class="badge bg-warning text-dark mt-1">Belum Pelunasan</span>`}
                    </td>
                    <td>
                        <span class="badge bg-light text-dark border mb-1">${jenisSummary}</span>
                        <div class="small">${itemsSummary}</div>
                    </td>
                    <td class="fw-bold text-nowrap text-dark">${formatRupiah(rec.grandTotal)}</td>
                    <td class="text-nowrap">
                        <button type="button" class="btn btn-sm btn-primary me-1" data-detail-ik="${escapeHtml(rec.id)}" title="Lihat Detail &amp; Cetak Dokumen">
                            <i class="fa-solid fa-eye"></i> Detail
                        </button>
                        <button type="button" class="btn btn-sm btn-success me-1" data-wa-ik="${escapeHtml(rec.id)}" title="Kirim via WhatsApp Pembeli">
                            <i class="fa-brands fa-whatsapp"></i>
                        </button>
                        <button type="button" class="btn btn-sm btn-warning text-dark me-1" data-email-ik="${escapeHtml(rec.id)}" title="Kirim ke Email Pembeli (PDF)">
                            <i class="fa-solid fa-envelope"></i>
                        </button>
                        <button type="button" class="btn btn-sm btn-info text-white me-1" data-edit-ik="${escapeHtml(rec.id)}" title="Edit Data">
                            <i class="fa-solid fa-pen"></i>
                        </button>
                        <button type="button" class="btn btn-sm btn-danger" data-del-ik="${escapeHtml(rec.id)}" title="Hapus Data">
                            <i class="fa-solid fa-trash"></i>
                        </button>
                    </td>
                </tr>`;
        })
        .join("");

    const subPageNote = (!isShowAll && totalPages > 1)
        ? `<div class="small fw-normal text-secondary">Subtotal halaman ${currentPage}: ${formatRupiah(sumPage)}</div>`
        : "";
    const totalFooterHtml = `
        <tr class="table-warning fw-bold">
            <td colspan="4" class="text-end py-2">
                TOTAL NILAI TRANSAKSI (${list.length} Data):
                ${subPageNote}
            </td>
            <td class="text-danger text-nowrap py-2 fs-6">${formatRupiah(sumAll)}</td>
            <td></td>
        </tr>`;

    if (tfoot) {
        tbody.innerHTML = rowsHtml;
        tfoot.innerHTML = totalFooterHtml;
    } else {
        tbody.innerHTML = rowsHtml + totalFooterHtml;
    }

    renderInvKwtPaginationControls(list.length, startIdx, endIdx, currentPage, totalPages, isShowAll);
}

// ------------------------------------------------------------
// 5. MODAL FORMULIR TAMBAH / EDIT + PILIH PRODUK KATALOG OTOMATIS
// ------------------------------------------------------------
var invKwtDraftItems = [];

function mapKategoriToJenisBarang(kategori) {
    const k = String(kategori || "").toLowerCase();
    if (k.includes("pendidikan") || k.includes("sekolah") || k.includes("madrasah")) {
        return "Aplikasi Pendidikan / Sekolah";
    }
    if (k.includes("desa") || k.includes("pemerintah") || k.includes("kelurahan")) {
        return "Aplikasi Pemerintahan / Desa";
    }
    if (k.includes("kantor") || k.includes("perusahaan") || k.includes("bisnis") || k.includes("toko")) {
        return "Aplikasi Perusahaan / Kantor";
    }
    return "Source Code & Paket Lisensi";
}

function formatProductDetailText(prod) {
    if (!prod) return "";
    return String(prod.detail || "").replace(/\s+/g, " ").trim();
}

function resolveInvKwtItemParts(it) {
    const rawName = String((it && it.namaBarang) || "").trim();
    const explicitDetail = String((it && it.detailBarang) || "").replace(/\s+/g, " ").trim();
    if (explicitDetail) {
        return { nama: rawName, detail: explicitDetail };
    }

    const prods = Array.isArray(AppState.dbProducts) ? AppState.dbProducts : [];
    const lowerRaw = rawName.toLowerCase();

    for (let i = 0; i < prods.length; i++) {
        const p = prods[i];
        if (!p || !p.nama) continue;
        const pNama = String(p.nama || "").trim();
        const pDetail = formatProductDetailText(p);
        if (!pDetail) continue;

        const lowerPNama = pNama.toLowerCase();
        if (lowerRaw === lowerPNama) {
            return { nama: pNama, detail: pDetail };
        }
        const combinedExact = `${pNama} (${pDetail})`.toLowerCase();
        if (lowerRaw === combinedExact) {
            return { nama: pNama, detail: pDetail };
        }
        if (lowerRaw.startsWith(combinedExact)) {
            const suffix = rawName.slice(`${pNama} (${pDetail})`.length).trim();
            return { nama: suffix ? `${pNama} ${suffix}` : pNama, detail: pDetail };
        }
        if (lowerRaw.startsWith(lowerPNama + " (") || lowerRaw.startsWith(lowerPNama + " -")) {
            return { nama: rawName, detail: pDetail };
        }
    }

    return { nama: rawName, detail: "" };
}

function getCatalogPickerEntries() {
    const prods = Array.isArray(AppState.dbProducts) ? AppState.dbProducts : [];
    const entries = [];

    prods.forEach(p => {
        if (!p || !p.nama) return;
        const pNama = String(p.nama || "").trim();
        const pDetail = formatProductDetailText(p);
        const jenis = mapKategoriToJenisBarang(p.kategori);
        const opsi = typeof parseProductOptions === "function" ? parseProductOptions(p) : [];
        const hDasar = parseNumberSafe(p.hAsli);
        const labelSuffix = pDetail && pDetail.length <= 70 ? ` (${pDetail})` : "";

        if (!opsi.length) {
            entries.push({
                key: `${p.id}::base`,
                label: `${pNama}${labelSuffix} — ${formatRupiah(hDasar)}`,
                namaBarang: pNama,
                detailBarang: pDetail,
                varian: "",
                hargaSatuan: hDasar,
                jenisBarang: jenis
            });
        } else {
            if (hDasar > 0) {
                entries.push({
                    key: `${p.id}::base`,
                    label: `${pNama}${labelSuffix} — ${formatRupiah(hDasar)}`,
                    namaBarang: pNama,
                    detailBarang: pDetail,
                    varian: "",
                    hargaSatuan: hDasar,
                    jenisBarang: jenis
                });
            }
            opsi.forEach((op, oi) => {
                const hVar = parseNumberSafe(op.harga);
                entries.push({
                    key: `${p.id}::opt${oi}`,
                    label: `${pNama} [${op.nama}] — ${formatRupiah(hVar)}`,
                    namaBarang: `${pNama} - ${op.nama}`,
                    detailBarang: pDetail,
                    varian: String(op.nama || ""),
                    hargaSatuan: hVar,
                    jenisBarang: jenis
                });
            });
        }
    });

    return entries;
}

function getTopCatalogSuggestions(query, limit = 3) {
    const entries = getCatalogPickerEntries();
    const rawQ = String(query || "").trim().toLowerCase();
    if (!rawQ) return entries.slice(0, limit);

    const tokens = rawQ.split(/\s+/).filter(Boolean);
    const digitsOnly = rawQ.replace(/\D/g, "");
    const scored = [];

    for (let i = 0; i < entries.length; i++) {
        const e = entries[i];
        const namaLow = String(e.namaBarang || "").toLowerCase();
        const detailLow = String(e.detailBarang || "").toLowerCase();
        const varianLow = String(e.varian || "").toLowerCase();
        const priceStr = String(e.hargaSatuan || "");
        const haystack = `${namaLow} ${detailLow} ${varianLow} ${priceStr}`;

        const matchesTokens = tokens.every(t => haystack.includes(t));
        const matchesDigits = digitsOnly && digitsOnly.length >= 2 && priceStr.includes(digitsOnly);
        if (!matchesTokens && !matchesDigits) continue;

        let score = 1;
        if (namaLow.startsWith(rawQ)) score = 100;
        else if (namaLow.includes(rawQ)) score = 60;
        else if (tokens.every(t => namaLow.includes(t))) score = 45;
        else if (detailLow.includes(rawQ)) score = 30;
        else if (varianLow.includes(rawQ)) score = 25;
        else if (digitsOnly && priceStr.includes(digitsOnly)) score = 20;

        scored.push({ entry: e, score: score, order: i });
    }

    scored.sort((a, b) => (b.score - a.score) || (a.order - b.order));
    return scored.slice(0, limit).map(x => x.entry);
}

function parseSignedDiscountInput(raw, isPersen) {
    if (typeof raw === "number") {
        return Number.isFinite(raw) ? raw : 0;
    }
    const str = String(raw || "").trim();
    if (!str) return 0;
    const hasMinus = str.includes("-");
    if (isPersen) {
        const cleaned = str.replace(/%/g, "").replace(/,/g, ".").replace(/[^\d.]/g, "");
        const parts = cleaned.split(".");
        const numStr = parts.length > 2 ? (parts[0] + "." + parts.slice(1).join("")) : cleaned;
        const val = parseFloat(numStr);
        const absVal = Number.isFinite(val) ? Number(val.toFixed(2)) : 0;
        return hasMinus ? (absVal > 0 ? -absVal : -1) : absVal;
    }
    const digits = str.replace(/[^\d]/g, "");
    const num = parseInt(digits, 10);
    const absRp = Number.isFinite(num) ? num : 0;
    return hasMinus ? (absRp > 0 ? -absRp : -1) : absRp;
}

function validateAndCalculateInvKwtItem(item, rowNumber = 1) {
    const src = item || {};
    const labelBaris = `baris ke-${rowNumber}`;
    const rawQty = parseSignedDiscountInput(src.jumlah !== undefined ? src.jumlah : 1, false);
    const rawHarga = parseSignedDiscountInput(src.hargaSatuan !== undefined ? src.hargaSatuan : 0, false);

    const jumlah = Math.max(1, Math.round(rawQty));
    const hargaSatuan = Math.max(0, Math.round(rawHarga));
    const subtotal = jumlah * hargaSatuan;

    const rawNilaiStr = String(src.diskonNilai !== undefined ? src.diskonNilai : "").trim();
    const rawTipe = String(src.diskonTipe || "rp").trim().toLowerCase();
    const isPersen = rawTipe === "persen" || rawTipe === "%" || rawNilaiStr.includes("%");
    const diskonTipe = isPersen ? "persen" : "rp";

    const signedDiskon = parseSignedDiscountInput(src.diskonNilai, isPersen);
    let validationError = "";
    let validationField = "diskon";

    if (rawQty < 1) {
        validationError = `Jumlah barang ${labelBaris} minimal 1 dan tidak boleh minus.`;
        validationField = "qty";
    } else if (rawHarga < 0) {
        validationError = `Harga satuan ${labelBaris} tidak boleh bernilai minus.`;
        validationField = "harga";
    } else if (signedDiskon < 0) {
        validationError = `Diskon ${labelBaris} tidak boleh bernilai minus (-).`;
    } else if (isPersen && signedDiskon > 100) {
        validationError = `Diskon persentase ${labelBaris} maksimal 100%.`;
    }

    const posDiskon = Math.max(0, isPersen ? Number(signedDiskon.toFixed(2)) : Math.round(signedDiskon));
    const rawNominal = isPersen ? Math.round(subtotal * (posDiskon / 100)) : posDiskon;
    if (!validationError && rawNominal > subtotal) {
        validationError = `Diskon ${labelBaris} (${formatRupiah(rawNominal)}) tidak boleh lebih besar dari total harga item (${formatRupiah(subtotal)}).`;
    }

    const diskonNilai = isPersen ? Math.min(100, posDiskon) : Math.min(subtotal, posDiskon);
    const diskonNominal = Math.min(subtotal, Math.max(0, rawNominal));
    const hargaTotal = Math.max(0, subtotal - diskonNominal);

    return {
        jumlah,
        hargaSatuan,
        subtotal,
        diskonTipe,
        diskonNilai,
        diskonNominal,
        hargaTotal,
        valid: !validationError,
        error: validationError,
        errorField: validationField
    };
}

function calculateInvKwtItemPricing(item) {
    return validateAndCalculateInvKwtItem(item, 1);
}

function formatInvKwtDiscountLabel(item) {
    const p = calculateInvKwtItemPricing(item);
    if (p.diskonNominal <= 0) return "-";
    if (p.diskonTipe === "persen" && p.diskonNilai > 0) {
        return `-${p.diskonNilai}% (-${formatRupiah(p.diskonNominal)})`;
    }
    return `-${formatRupiah(p.diskonNominal)}`;
}

function computeInvKwtSummary(items, fallbackGrandTotal = 0) {
    const list = Array.isArray(items) ? items : [];
    let subtotalAsli = 0;
    let totalDiskon = 0;
    let computedTotal = 0;

    const computedItems = list.map(it => {
        const p = calculateInvKwtItemPricing(it);
        subtotalAsli += p.subtotal;
        totalDiskon += p.diskonNominal;
        computedTotal += p.hargaTotal;
        return Object.assign({}, it, p);
    });

    const hasDiscount = totalDiskon > 0;
    const grandTotal = list.length ? computedTotal : parseNumberSafe(fallbackGrandTotal);
    return { hasDiscount, subtotalAsli, totalDiskon, grandTotal, computedItems };
}

function createDefaultInvKwtItem() {
    return {
        katalogKey: "",
        jenisBarang: JENIS_BARANG_OPTIONS[0],
        namaBarang: "",
        detailBarang: "",
        jumlah: 1,
        hargaSatuan: 0,
        diskonTipe: "rp",
        diskonNilai: 0,
        diskonNominal: 0,
        subtotal: 0,
        hargaTotal: 0
    };
}

function syncDraftItemsFromDOM() {
    const rows = document.querySelectorAll("#invkwt-items-container .ik-item-row");
    if (!rows.length) return;
    const updated = [];
    rows.forEach((row, idx) => {
        const prev = invKwtDraftItems[idx] || {};
        const jenisBarang = row.querySelector(".ik-in-jenis").value;
        const namaBarang = row.querySelector(".ik-in-nama").value;
        const detailIn = row.querySelector(".ik-in-detail");
        const detailBarang = detailIn ? detailIn.value : "";
        const qtyVal = row.querySelector(".ik-in-qty").value;
        const hargaVal = row.querySelector(".ik-in-harga").value;
        const diskonInEl = row.querySelector(".ik-in-diskon");
        const diskonTipeEl = row.querySelector(".ik-in-diskon-tipe");
        const p = calculateInvKwtItemPricing({
            jumlah: qtyVal,
            hargaSatuan: hargaVal,
            diskonTipe: diskonTipeEl ? diskonTipeEl.value : "rp",
            diskonNilai: diskonInEl ? diskonInEl.value : 0
        });
        updated.push({
            katalogKey: prev.katalogKey || "",
            jenisBarang: jenisBarang,
            namaBarang: namaBarang,
            detailBarang: detailBarang,
            jumlah: p.jumlah,
            hargaSatuan: p.hargaSatuan,
            diskonTipe: p.diskonTipe,
            diskonNilai: p.diskonNilai,
            diskonNominal: p.diskonNominal,
            subtotal: p.subtotal,
            hargaTotal: p.hargaTotal
        });
    });
    invKwtDraftItems = updated;
}

function tampilSaranKatalogInvKwt(idx, query) {
    const menu = document.getElementById(`ik-ac-menu-${idx}`);
    if (!menu) return;

    if ((!AppState.dbProducts || AppState.dbProducts.length === 0) && typeof fetchProductsFromSheet === "function") {
        menu.innerHTML = `<div class="ik-autocomplete-header"><i class="fa-solid fa-spinner fa-spin me-1"></i> Memuat daftar produk katalog...</div>`;
        menu.classList.remove("d-none");
        fetchProductsFromSheet().then(() => {
            const rows = document.querySelectorAll("#invkwt-items-container .ik-item-row");
            const namaEl = rows[idx] && rows[idx].querySelector(".ik-in-nama");
            if (namaEl && document.activeElement === namaEl) {
                tampilSaranKatalogInvKwt(idx, namaEl.value);
            }
        });
        return;
    }

    const top3 = getTopCatalogSuggestions(query, 3);
    if (!top3.length) {
        menu.innerHTML = "";
        menu.classList.add("d-none");
        return;
    }

    menu.innerHTML = `
        <div class="ik-autocomplete-header">
            <i class="fa-solid fa-bolt me-1"></i> ${top3.length} Pilihan Katalog Teratas (atau ketik manual bebas)
        </div>
        ${top3.map(e => `
            <button type="button" class="ik-autocomplete-item" onmousedown="event.preventDefault(); pilihSaranKatalogInvKwt(${idx}, '${escapeHtml(e.key)}')">
                <div class="me-2">
                    <div class="ik-ac-title">${escapeHtml(e.namaBarang)}</div>
                    ${e.detailBarang ? `<div class="ik-ac-detail">(${escapeHtml(e.detailBarang)})</div>` : ""}
                </div>
                <span class="ik-ac-price">${formatRupiah(e.hargaSatuan)}</span>
            </button>`).join("")}`;
    menu.classList.remove("d-none");
}

function tutupSaranKatalogInvKwt(idx) {
    const menu = document.getElementById(`ik-ac-menu-${idx}`);
    if (menu) menu.classList.add("d-none");
}

function onInputNamaBarangInvKwt(idx, val) {
    if (invKwtDraftItems[idx]) {
        invKwtDraftItems[idx].namaBarang = val;
        if (!String(val || "").trim()) {
            invKwtDraftItems[idx].katalogKey = "";
            invKwtDraftItems[idx].detailBarang = "";
            const rows = document.querySelectorAll("#invkwt-items-container .ik-item-row");
            const detailIn = rows[idx] && rows[idx].querySelector(".ik-in-detail");
            if (detailIn) detailIn.value = "";
        }
    }
    tampilSaranKatalogInvKwt(idx, val);
}

function pilihSaranKatalogInvKwt(idx, selectedKey) {
    syncDraftItemsFromDOM();
    if (!invKwtDraftItems[idx]) return;

    invKwtDraftItems[idx].katalogKey = selectedKey || "";
    tutupSaranKatalogInvKwt(idx);
    if (!selectedKey) {
        hitungUlangFormInvKwt();
        return;
    }

    const entry = getCatalogPickerEntries().find(e => e.key === selectedKey);
    if (!entry) return;

    invKwtDraftItems[idx].jenisBarang = entry.jenisBarang;
    invKwtDraftItems[idx].namaBarang = entry.namaBarang;
    invKwtDraftItems[idx].detailBarang = entry.detailBarang || "";
    invKwtDraftItems[idx].hargaSatuan = entry.hargaSatuan;
    const pickedPricing = calculateInvKwtItemPricing(invKwtDraftItems[idx]);
    invKwtDraftItems[idx].diskonTipe = pickedPricing.diskonTipe;
    invKwtDraftItems[idx].diskonNilai = pickedPricing.diskonNilai;
    invKwtDraftItems[idx].diskonNominal = pickedPricing.diskonNominal;
    invKwtDraftItems[idx].subtotal = pickedPricing.subtotal;
    invKwtDraftItems[idx].hargaTotal = pickedPricing.hargaTotal;
    renderInvKwtItemRows();
}

function renderInvKwtItemRows() {
    const container = document.getElementById("invkwt-items-container");
    if (!container) return;

    if (!invKwtDraftItems.length) {
        invKwtDraftItems = [createDefaultInvKwtItem()];
    }

    container.innerHTML = invKwtDraftItems
        .map((item, idx) => {
            const jenisOpts = JENIS_BARANG_OPTIONS
                .map(opt => `<option value="${escapeHtml(opt)}" ${opt === item.jenisBarang ? "selected" : ""}>${escapeHtml(opt)}</option>`)
                .join("");

            const p = calculateInvKwtItemPricing(item);
            const delBtnHtml = invKwtDraftItems.length > 1
                ? `<button type="button" class="btn btn-sm btn-outline-danger flex-shrink-0" onclick="hapusBarisBarangInvKwt(${idx})" title="Hapus Baris"><i class="fa-solid fa-trash"></i></button>`
                : `<span class="badge bg-light text-muted border py-2 px-2 flex-shrink-0">#1</span>`;

            return `
                <div class="ik-item-row border rounded-3 p-2 mb-2 bg-white shadow-sm">
                    <div class="row g-2 align-items-start">
                        <div class="col-lg-2 col-md-4">
                            <label class="small fw-bold text-muted">Jenis Barang *</label>
                            <select class="form-select form-select-sm ik-in-jenis" required>${jenisOpts}</select>
                        </div>
                        <div class="col-lg-3 col-md-8">
                            <label class="small fw-bold text-muted">Nama Barang / Aplikasi * <span class="fw-normal text-primary">(Ketik cari 3 katalog / manual)</span></label>
                            <div class="ik-autocomplete-wrap">
                                <input type="text" class="form-control form-control-sm ik-in-nama fw-semibold"
                                    placeholder="Ketik nama / harga, atau isi manual bebas..."
                                    value="${escapeHtml(item.namaBarang)}"
                                    autocomplete="off"
                                    onfocus="tampilSaranKatalogInvKwt(${idx}, this.value)"
                                    oninput="onInputNamaBarangInvKwt(${idx}, this.value)"
                                    onblur="tutupSaranKatalogInvKwt(${idx})"
                                    required>
                                <div id="ik-ac-menu-${idx}" class="ik-autocomplete-menu d-none"></div>
                            </div>
                            <input type="text" class="form-control form-control-sm ik-in-detail mt-1 text-secondary bg-light" style="font-size:0.75rem;" placeholder="Detail Singkat / Nama Lengkap (otomatis jika dari katalog, opsional)" value="${escapeHtml(item.detailBarang || "")}">
                        </div>
                        <div class="col-lg-1 col-md-2 col-4">
                            <label class="small fw-bold text-muted">Jumlah *</label>
                            <input type="number" min="1" class="form-control form-control-sm ik-in-qty" value="${p.jumlah}" onkeydown="if(event.key==='-'||event.key==='e'||event.key==='E')event.preventDefault();" oninput="hitungUlangFormInvKwt()" required>
                        </div>
                        <div class="col-lg-2 col-md-3 col-8">
                            <label class="small fw-bold text-muted">Harga Satuan (Rp) *</label>
                            <input type="number" min="0" class="form-control form-control-sm ik-in-harga" value="${p.hargaSatuan || ""}" placeholder="0" onkeydown="if(event.key==='-'||event.key==='e'||event.key==='E')event.preventDefault();" oninput="hitungUlangFormInvKwt()" required>
                        </div>
                        <div class="col-lg-2 col-md-3 col-7">
                            <label class="small fw-bold text-muted">Diskon <span class="fw-normal text-secondary">(Rp / %)</span></label>
                            <div class="input-group input-group-sm">
                                <input type="text" inputmode="decimal" class="form-control ik-in-diskon" value="${p.diskonNilai ? escapeHtml(String(p.diskonNilai)) : ""}" placeholder="0" onkeydown="if(event.key==='-'||event.key==='e'||event.key==='E')event.preventDefault();" oninput="onInputDiskonInvKwt(this)">
                                <select class="form-select ik-in-diskon-tipe" style="max-width:56px;padding-left:6px;padding-right:20px;" onchange="hitungUlangFormInvKwt()" title="Pilih nominal Rupiah atau Persen (%)">
                                    <option value="rp" ${p.diskonTipe !== "persen" ? "selected" : ""}>Rp</option>
                                    <option value="persen" ${p.diskonTipe === "persen" ? "selected" : ""}>%</option>
                                </select>
                            </div>
                            <small class="ik-out-diskon-info text-danger fw-semibold d-none" style="font-size:0.71rem;line-height:1.25;"></small>
                        </div>
                        <div class="col-lg-2 col-md-4 col-5">
                            <label class="small fw-bold text-muted">Jumlah Akhir</label>
                            <div class="d-flex gap-1 align-items-center">
                                <input type="text" class="form-control form-control-sm bg-light fw-bold text-primary ik-out-total" value="${formatRupiah(p.hargaTotal)}" readonly>
                                ${delBtnHtml}
                            </div>
                            <small class="ik-out-subtotal text-muted text-decoration-line-through d-none" style="font-size:0.71rem;"></small>
                        </div>
                    </div>
                </div>`;
        })
        .join("");

    hitungUlangFormInvKwt();
}

function onInputDiskonInvKwt(inputEl) {
    let minusBlocked = false;
    if (inputEl) {
        const rawStr = String(inputEl.value || "");
        if (rawStr.includes("-")) {
            minusBlocked = true;
            inputEl.value = rawStr.replace(/-/g, "");
        }
        if (String(inputEl.value || "").includes("%")) {
            const row = inputEl.closest ? inputEl.closest(".ik-item-row") : null;
            const tipeEl = row ? row.querySelector(".ik-in-diskon-tipe") : null;
            if (tipeEl) tipeEl.value = "persen";
            inputEl.value = String(inputEl.value).replace(/%/g, "");
        }
    }
    hitungUlangFormInvKwt();
    if (minusBlocked && inputEl) {
        const row = inputEl.closest ? inputEl.closest(".ik-item-row") : null;
        const discInfoEl = row ? row.querySelector(".ik-out-diskon-info") : null;
        if (discInfoEl) {
            discInfoEl.textContent = "Diskon tidak boleh minus (-).";
            discInfoEl.classList.remove("d-none");
            discInfoEl.classList.add("d-block");
        }
    }
}

function getInvKwtRowValidation(row, rowIdx) {
    return validateAndCalculateInvKwtItem({
        jumlah: row.querySelector(".ik-in-qty").value,
        hargaSatuan: row.querySelector(".ik-in-harga").value,
        diskonTipe: (row.querySelector(".ik-in-diskon-tipe") || {}).value || "rp",
        diskonNilai: (row.querySelector(".ik-in-diskon") || {}).value || 0
    }, rowIdx + 1);
}

function hitungUlangFormInvKwt() {
    const rows = document.querySelectorAll("#invkwt-items-container .ik-item-row");
    let subtotalAll = 0;
    let totalDiskonAll = 0;
    let grandTotal = 0;
    let hasInvalidRow = false;

    rows.forEach((row, idx) => {
        const p = getInvKwtRowValidation(row, idx);
        subtotalAll += p.subtotal;
        totalDiskonAll += p.diskonNominal;
        grandTotal += p.hargaTotal;
        if (!p.valid) hasInvalidRow = true;

        const qtyIn = row.querySelector(".ik-in-qty");
        const hargaIn = row.querySelector(".ik-in-harga");
        const discIn = row.querySelector(".ik-in-diskon");
        if (qtyIn && qtyIn.classList) qtyIn.classList.toggle("is-invalid", !p.valid && p.errorField === "qty");
        if (hargaIn && hargaIn.classList) hargaIn.classList.toggle("is-invalid", !p.valid && p.errorField === "harga");
        if (discIn && discIn.classList) discIn.classList.toggle("is-invalid", !p.valid && p.errorField === "diskon");

        const outEl = row.querySelector(".ik-out-total");
        if (outEl) outEl.value = p.valid ? formatRupiah(p.hargaTotal) : "Melebihi total!";

        const discInfoEl = row.querySelector(".ik-out-diskon-info");
        if (discInfoEl) {
            if (!p.valid) {
                discInfoEl.textContent = p.error;
                discInfoEl.classList.remove("d-none");
                discInfoEl.classList.add("d-block");
            } else if (p.diskonNominal > 0) {
                discInfoEl.textContent = p.diskonTipe === "persen"
                    ? `Potongan -${p.diskonNilai}% (${formatRupiah(p.diskonNominal)})`
                    : `Potongan -${formatRupiah(p.diskonNominal)}`;
                discInfoEl.classList.remove("d-none");
                discInfoEl.classList.add("d-block");
            } else {
                discInfoEl.textContent = "";
                discInfoEl.classList.add("d-none");
                discInfoEl.classList.remove("d-block");
            }
        }

        const subEl = row.querySelector(".ik-out-subtotal");
        if (subEl) {
            if (p.diskonNominal > 0 && p.valid) {
                subEl.textContent = `Asli: ${formatRupiah(p.subtotal)}`;
                subEl.classList.remove("d-none");
            } else {
                subEl.textContent = "";
                subEl.classList.add("d-none");
            }
        }
    });

    const discSumEl = document.getElementById("invkwt-discount-summary");
    if (discSumEl) {
        if (hasInvalidRow) {
            discSumEl.textContent = "Periksa diskon: tidak boleh minus atau melebihi total barang.";
            discSumEl.classList.remove("d-none");
            discSumEl.classList.add("d-block", "text-danger");
        } else if (totalDiskonAll > 0) {
            discSumEl.textContent = `Subtotal Asli: ${formatRupiah(subtotalAll)} • Total Diskon: -${formatRupiah(totalDiskonAll)}`;
            discSumEl.classList.remove("d-none", "text-danger");
            discSumEl.classList.add("d-block");
        } else {
            discSumEl.textContent = "";
            discSumEl.classList.add("d-none");
            discSumEl.classList.remove("d-block", "text-danger");
        }
    }

    const gtEl = document.getElementById("invkwt-grand-total-display");
    const tbEl = document.getElementById("invkwt-terbilang-display");
    if (gtEl) gtEl.textContent = formatRupiah(grandTotal);
    if (tbEl) tbEl.textContent = formatTerbilangRupiah(grandTotal);
}

function tambahBarisBarangInvKwt() {
    syncDraftItemsFromDOM();
    invKwtDraftItems.push(createDefaultInvKwtItem());
    renderInvKwtItemRows();
}

function hapusBarisBarangInvKwt(idx) {
    syncDraftItemsFromDOM();
    if (invKwtDraftItems.length <= 1) return;
    invKwtDraftItems.splice(idx, 1);
    renderInvKwtItemRows();
}

function openModalFormInvKwt() {
    const form = document.getElementById("formInvKwt");
    if (form) form.reset();

    document.getElementById("ik-id").value = "";
    document.getElementById("ik-no-inv").value = "";
    document.getElementById("ik-no-kwt").value = "";
    document.getElementById("ik-tgl-pesan").value = getTodayIsoStr();
    document.getElementById("ik-tgl-lunas").value = "";
    document.getElementById("ik-penanda-tangan").value = "pemilik";
    document.getElementById("ik-mode-ttd").value = "ttd_stempel";
    document.getElementById("modalInvKwtFormTitle").innerHTML = `<i class="fa-solid fa-file-invoice-dollar text-primary me-1"></i> Tambah Invoice &amp; Kwitansi Baru`;

    invKwtDraftItems = [createDefaultInvKwtItem()];
    renderInvKwtItemRows();

    if (AppState.ui.invKwtFormModal) AppState.ui.invKwtFormModal.show();
}

function editInvKwtById(id) {
    const rec = AppState.dbInvKwt.find(x => String(x.id) === String(id));
    if (!rec) return;

    document.getElementById("ik-id").value = rec.id;
    document.getElementById("ik-no-inv").value = rec.noInvoice || "";
    document.getElementById("ik-no-kwt").value = rec.noKwitansi || "";
    document.getElementById("ik-nama-pembeli").value = rec.namaPembeli || "";
    document.getElementById("ik-instansi").value = rec.instansi || "";
    document.getElementById("ik-no-hp").value = rec.noHp || "";
    document.getElementById("ik-email").value = rec.email || "";
    document.getElementById("ik-alamat").value = rec.alamat || "";
    document.getElementById("ik-tgl-pesan").value = rec.tglPemesanan || getTodayIsoStr();
    document.getElementById("ik-tgl-lunas").value = rec.tglPelunasan || "";
    document.getElementById("ik-penanda-tangan").value = rec.penandaTangan === "developer" ? "developer" : "pemilik";
    document.getElementById("ik-mode-ttd").value = rec.modeTtd || "ttd_stempel";
    document.getElementById("ik-catatan").value = rec.catatan || "";

    document.getElementById("modalInvKwtFormTitle").innerHTML = `<i class="fa-solid fa-pen-to-square text-info me-1"></i> Edit Data Invoice &amp; Kwitansi`;

    invKwtDraftItems = Array.isArray(rec.items) && rec.items.length
        ? rec.items.map(it => {
            const parts = resolveInvKwtItemParts(it);
            const p = calculateInvKwtItemPricing(it);
            return {
                katalogKey: it.katalogKey || "",
                jenisBarang: it.jenisBarang || JENIS_BARANG_OPTIONS[0],
                namaBarang: parts.nama,
                detailBarang: parts.detail,
                jumlah: p.jumlah,
                hargaSatuan: p.hargaSatuan,
                diskonTipe: p.diskonTipe,
                diskonNilai: p.diskonNilai,
                diskonNominal: p.diskonNominal,
                subtotal: p.subtotal,
                hargaTotal: p.hargaTotal
            };
        })
        : [createDefaultInvKwtItem()];

    renderInvKwtItemRows();
    if (AppState.ui.invKwtFormModal) AppState.ui.invKwtFormModal.show();
}

function parseOrderDateToIso(rawTanggal) {
    const s = String(rawTanggal || "").trim();
    const dmy = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
    if (dmy) {
        return `${dmy[3]}-${String(parseInt(dmy[2], 10)).padStart(2, "0")}-${String(parseInt(dmy[1], 10)).padStart(2, "0")}`;
    }
    const ymd = s.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
    if (ymd) {
        return `${ymd[1]}-${String(parseInt(ymd[2], 10)).padStart(2, "0")}-${String(parseInt(ymd[3], 10)).padStart(2, "0")}`;
    }
    return getTodayIsoStr();
}

function enrichOrderedProductForInvKwt(rawProdukName) {
    const raw = String(rawProdukName || "").trim();
    const prods = Array.isArray(AppState.dbProducts) ? AppState.dbProducts : [];

    // Cari kecocokan nama produk di katalog (termasuk bila ada imbuhan varian "(Unlimited Siswa)")
    const baseName = raw.replace(/\s*\([^()]+\)\s*$/, "").trim();
    const variantMatch = raw.match(/\(([^()]+)\)\s*$/);
    const matched = prods.find(p => {
        const pNama = String(p.nama || "").trim().toLowerCase();
        return pNama && (pNama === raw.toLowerCase() || pNama === baseName.toLowerCase());
    });

    if (!matched) {
        return {
            jenisBarang: JENIS_BARANG_OPTIONS[0],
            namaBarang: raw,
            detailBarang: ""
        };
    }

    const pNamaClean = String(matched.nama || "").trim();
    const finalName = (variantMatch && raw.toLowerCase() !== pNamaClean.toLowerCase())
        ? `${pNamaClean} - ${variantMatch[1]}`
        : pNamaClean;

    return {
        jenisBarang: mapKategoriToJenisBarang(matched.kategori),
        namaBarang: finalName,
        detailBarang: formatProductDetailText(matched)
    };
}

function buatInvKwtDariOrder(groupKey) {
    if (typeof getGroupedAdminOrders !== "function") return;
    const group = getGroupedAdminOrders().find(g => g.groupKey === String(groupKey));
    if (!group) return;

    if (AppState.ui.orderDetailModal) {
        AppState.ui.orderDetailModal.hide();
    }

    ensureOfficialLogoBase64();
    loadSignatureSettingsFromServer();

    const form = document.getElementById("formInvKwt");
    if (form) form.reset();

    const waRaw = String(group.wa || "").trim();
    const hpLocal = waRaw.startsWith("62") ? ("0" + waRaw.substring(2)) : waRaw;

    document.getElementById("ik-id").value = "";
    document.getElementById("ik-no-inv").value = "";
    document.getElementById("ik-no-kwt").value = "";
    document.getElementById("ik-nama-pembeli").value = group.nama || "";
    document.getElementById("ik-instansi").value = group.instansi || "";
    document.getElementById("ik-no-hp").value = hpLocal;
    document.getElementById("ik-email").value = "";
    document.getElementById("ik-alamat").value = group.kota || "";
    document.getElementById("ik-tgl-pesan").value = parseOrderDateToIso(group.tanggal);
    document.getElementById("ik-tgl-lunas").value = group.status === "Selesai" ? getTodayIsoStr() : "";
    document.getElementById("ik-penanda-tangan").value = "pemilik";
    document.getElementById("ik-mode-ttd").value = "ttd_stempel";
    document.getElementById("ik-catatan").value = group.voucherCode
        ? `Sesuai Pesanan #${group.id} (Kode Voucher: ${group.voucherCode})`
        : (group.id ? `Sesuai Pesanan #${group.id}` : "");

    document.getElementById("modalInvKwtFormTitle").innerHTML =
        `<i class="fa-solid fa-file-invoice-dollar text-success me-1"></i> Buat Invoice &amp; Kwitansi dari Pesanan (${escapeHtml(group.id || group.nama)})`;

    invKwtDraftItems = (group.items || []).map(it => {
        const enriched = enrichOrderedProductForInvKwt(it.produk);
        const qty = Math.max(1, parseNumberSafe(it.qty) || 1);
        const orderDiscount = Math.max(0, parseNumberSafe(it.discount));
        const unitPrice = parseNumberSafe(it.harga) || Math.round(parseNumberSafe(it.total) / qty);
        const p = calculateInvKwtItemPricing({
            jumlah: qty,
            hargaSatuan: unitPrice,
            diskonTipe: "rp",
            diskonNilai: orderDiscount
        });
        return {
            katalogKey: "",
            jenisBarang: enriched.jenisBarang,
            namaBarang: enriched.namaBarang,
            detailBarang: enriched.detailBarang || "",
            jumlah: p.jumlah,
            hargaSatuan: p.hargaSatuan,
            diskonTipe: p.diskonTipe,
            diskonNilai: p.diskonNilai,
            diskonNominal: p.diskonNominal,
            subtotal: p.subtotal,
            hargaTotal: p.hargaTotal
        };
    });

    if (!invKwtDraftItems.length) {
        invKwtDraftItems = [createDefaultInvKwtItem()];
    }

    renderInvKwtItemRows();
    if (AppState.ui.invKwtFormModal) AppState.ui.invKwtFormModal.show();
}

function submitFormInvKwt(e) {
    e.preventDefault();

    const domRows = document.querySelectorAll("#invkwt-items-container .ik-item-row");
    for (let i = 0; i < domRows.length; i++) {
        const check = getInvKwtRowValidation(domRows[i], i);
        if (!check.valid) {
            hitungUlangFormInvKwt();
            const targetIn = domRows[i].querySelector(
                check.errorField === "qty" ? ".ik-in-qty" : (check.errorField === "harga" ? ".ik-in-harga" : ".ik-in-diskon")
            );
            if (targetIn && typeof targetIn.focus === "function") targetIn.focus();
            Swal.fire({
                icon: "warning",
                title: "Diskon / Input Tidak Valid",
                text: check.error
            });
            return;
        }
    }

    syncDraftItemsFromDOM();

    const payload = {
        id: document.getElementById("ik-id").value,
        noInvoice: document.getElementById("ik-no-inv").value.trim(),
        noKwitansi: document.getElementById("ik-no-kwt").value.trim(),
        namaPembeli: document.getElementById("ik-nama-pembeli").value.trim(),
        instansi: document.getElementById("ik-instansi").value.trim(),
        noHp: document.getElementById("ik-no-hp").value.trim(),
        email: document.getElementById("ik-email").value.trim(),
        alamat: document.getElementById("ik-alamat").value.trim(),
        tglPemesanan: document.getElementById("ik-tgl-pesan").value,
        tglPelunasan: document.getElementById("ik-tgl-lunas").value,
        penandaTangan: document.getElementById("ik-penanda-tangan").value,
        modeTtd: document.getElementById("ik-mode-ttd").value,
        catatan: document.getElementById("ik-catatan").value.trim(),
        items: invKwtDraftItems
    };

    const loadBtn = mulaiLoadingBtn("btnSaveInvKwt", `<i class="fa-solid fa-save"></i> Simpan Data`);

    gasAPI_POST({ action: "saveInvoiceKwitansi", auth: AppState.currentUser, invData: payload })
        .then(res => {
            stopLoadingBtn(loadBtn);
            if (res && res.status === "success") {
                if (AppState.ui.invKwtFormModal) AppState.ui.invKwtFormModal.hide();
                Swal.fire({ icon: "success", title: "Tersimpan!", text: "Data Invoice & Kwitansi berhasil disimpan.", timer: 1500, showConfirmButton: false });
                const invView = document.getElementById("view-admin-invkwt");
                if (invView && !invView.classList.contains("active") && typeof navTo === "function") {
                    navTo("admin-invkwt");
                } else {
                    loadAdminInvKwt();
                }
            } else {
                Swal.fire("Gagal", (res && res.message) || "Gagal menyimpan data.", "error");
            }
        })
        .catch(err => {
            stopLoadingBtn(loadBtn);
            Swal.fire("Error", err.message || "Koneksi ke server terputus.", "error");
        });
}

function hapusInvKwtById(id) {
    const rec = AppState.dbInvKwt.find(x => String(x.id) === String(id));
    Swal.fire({
        title: "Hapus Data Ini?",
        text: `Data ${rec ? rec.noInvoice + " (" + rec.namaPembeli + ")" : ""} akan dihapus permanen.`,
        icon: "warning",
        showCancelButton: true,
        confirmButtonColor: "#d33",
        confirmButtonText: "Ya, Hapus",
        cancelButtonText: "Batal"
    }).then(result => {
        if (!result.isConfirmed) return;
        const stopLoading = tampilSwalLoading("Menghapus Data");
        gasAPI_POST({ action: "deleteInvoiceKwitansi", auth: AppState.currentUser, invId: id })
            .then(res => {
                stopLoading();
                if (res && res.status === "success") {
                    Swal.fire({ icon: "success", title: "Terhapus!", timer: 1300, showConfirmButton: false });
                    loadAdminInvKwt();
                } else {
                    Swal.fire("Gagal", (res && res.message) || "Gagal menghapus data.", "error");
                }
            })
            .catch(err => {
                stopLoading();
                Swal.fire("Error", err.message || "Koneksi terputus.", "error");
            });
    });
}

// ------------------------------------------------------------
// 6. MODAL LIHAT DETAIL + BUKA INVOICE / BUKA KWITANSI
// ------------------------------------------------------------
function lihatDetailInvKwt(id) {
    const rec = AppState.dbInvKwt.find(x => String(x.id) === String(id));
    if (!rec) return;

    AppState.currentInvKwtDetailId = rec.id;
    const isLunas = Boolean(rec.tglPelunasan);
    const signer = getSignerInfo(rec.penandaTangan);
    const summary = computeInvKwtSummary(rec.items, rec.grandTotal);
    const finalTotal = summary.hasDiscount ? summary.grandTotal : parseNumberSafe(rec.grandTotal);

    const itemRows = (rec.items || [])
        .map((it, idx) => {
            const parts = resolveInvKwtItemParts(it);
            const p = calculateInvKwtItemPricing(it);
            const discCell = summary.hasDiscount
                ? `<td class="text-end ${p.diskonNominal > 0 ? "text-danger fw-semibold" : "text-muted"}">${escapeHtml(formatInvKwtDiscountLabel(it))}</td>`
                : "";
            return `
            <tr>
                <td class="text-center">${idx + 1}</td>
                <td><span class="badge bg-light text-dark border">${escapeHtml(it.jenisBarang)}</span></td>
                <td>
                    <div class="fw-semibold text-dark">${escapeHtml(parts.nama)}</div>
                    ${parts.detail ? `<div class="text-muted fw-normal" style="font-size:0.78rem;">(${escapeHtml(parts.detail)})</div>` : ""}
                </td>
                <td class="text-center">${p.jumlah}</td>
                <td class="text-end">${formatRupiah(p.hargaSatuan)}</td>
                ${discCell}
                <td class="text-end fw-bold">${formatRupiah(p.hargaTotal)}</td>
            </tr>`;
        })
        .join("");

    const detailBody = document.getElementById("invkwt-detail-body");
    if (detailBody) {
        detailBody.innerHTML = `
            <div class="row g-3 mb-3">
                <div class="col-md-6">
                    <div class="p-3 rounded-3 bg-light border h-100">
                        <div class="small text-muted fw-bold mb-1">INFORMASI DOKUMEN &amp; TTD</div>
                        <div class="mb-1">No. Invoice: <b class="text-primary">${escapeHtml(rec.noInvoice)}</b></div>
                        <div class="mb-1">No. Kwitansi: <b class="text-success">${escapeHtml(rec.noKwitansi)}</b></div>
                        <div class="mb-1">Tgl Pemesanan (Invoice): <b>${escapeHtml(formatTanggalIndoIso(rec.tglPemesanan))}</b></div>
                        <div class="mb-1">Tgl Pelunasan (Kwitansi):
                            ${isLunas
                                ? `<span class="badge bg-success">${escapeHtml(formatTanggalIndoIso(rec.tglPelunasan))} (LUNAS)</span>`
                                : `<span class="badge bg-warning text-dark">Belum Diisi</span>`}
                        </div>
                        <div class="small mt-1">Penanda Tangan: <b>${escapeHtml(signer.nama)}</b> (${escapeHtml(signer.jabatan)})</div>
                    </div>
                </div>
                <div class="col-md-6">
                    <div class="p-3 rounded-3 bg-light border h-100">
                        <div class="small text-muted fw-bold mb-1">DATA PEMBELI</div>
                        <div class="fw-bold text-dark fs-6">${escapeHtml(rec.namaPembeli)}</div>
                        ${rec.instansi ? `<div class="fw-semibold text-primary">${escapeHtml(rec.instansi)}</div>` : ""}
                        <div class="small mt-1"><i class="fa-solid fa-phone text-muted me-1"></i> ${escapeHtml(rec.noHp)} ${rec.email ? ` &bull; <i class="fa-solid fa-envelope text-muted ms-1 me-1"></i> ${escapeHtml(rec.email)}` : ""}</div>
                        <div class="small text-secondary mt-1"><i class="fa-solid fa-location-dot text-muted me-1"></i> ${escapeHtml(rec.alamat)}</div>
                    </div>
                </div>
            </div>

            <div class="table-responsive mb-3">
                <table class="table table-sm table-bordered align-middle mb-0" style="font-size:0.88rem;">
                    <thead class="table-dark">
                        <tr>
                            <th style="width:45px;" class="text-center">No</th>
                            <th>Jenis Barang</th>
                            <th>Nama Barang</th>
                            <th class="text-center" style="width:65px;">Jumlah</th>
                            <th class="text-end">Harga Satuan</th>
                            ${summary.hasDiscount ? `<th class="text-end">Diskon</th>` : ""}
                            <th class="text-end">${summary.hasDiscount ? "Jumlah Akhir" : "Harga Total"}</th>
                        </tr>
                    </thead>
                    <tbody>${itemRows}</tbody>
                </table>
            </div>

            <div class="p-3 rounded-3 border bg-primary-subtle d-flex justify-content-between align-items-center flex-wrap gap-2">
                <div>
                    <small class="text-muted d-block fw-bold">TERBILANG:</small>
                    <em class="fw-semibold text-dark"># ${escapeHtml(formatTerbilangRupiah(finalTotal))} #</em>
                    ${rec.catatan ? `<div class="small text-secondary mt-1"><b>Catatan:</b> ${escapeHtml(rec.catatan)}</div>` : ""}
                </div>
                <div class="text-end">
                    ${summary.hasDiscount
                        ? `<div class="small text-secondary">Harga Asli: <span class="text-decoration-line-through">${formatRupiah(summary.subtotalAsli)}</span> &bull; Diskon: <b class="text-danger">-${formatRupiah(summary.totalDiskon)}</b></div>`
                        : ""}
                    <small class="text-muted d-block fw-bold">TOTAL PEMBAYARAN</small>
                    <h4 class="fw-bold text-primary mb-0">${formatRupiah(finalTotal)}</h4>
                </div>
            </div>`;
    }

    const btnInv = document.getElementById("btn-open-doc-invoice");
    const btnKwt = document.getElementById("btn-open-doc-kwitansi");
    const btnKwtV2 = document.getElementById("btn-open-doc-kwitansi-v2");
    const btnSendWa = document.getElementById("btn-send-doc-wa");
    const btnSendEmail = document.getElementById("btn-send-doc-email");
    if (btnInv) btnInv.onclick = () => bukaPratinjauDokumen(rec.id, "invoice");
    if (btnKwt) btnKwt.onclick = () => bukaPratinjauDokumen(rec.id, "kwitansi");
    if (btnKwtV2) btnKwtV2.onclick = () => bukaPratinjauDokumen(rec.id, "kwitansi_v2");
    if (btnSendWa) btnSendWa.onclick = () => openModalKirimInvKwt(rec.id, "wa");
    if (btnSendEmail) btnSendEmail.onclick = () => openModalKirimInvKwt(rec.id, "email");

    if (AppState.ui.invKwtDetailModal) AppState.ui.invKwtDetailModal.show();
}

// ------------------------------------------------------------
// 7. GENERATOR DOKUMEN RESMI (IFRAME, WORD .DOC, PDF, PRINT)
// ------------------------------------------------------------
function getInvKwtOfficialBranding(logoSrcOverride) {
    const origin = (typeof window !== "undefined" && window.location && window.location.origin)
        ? window.location.origin
        : "https://www.farypinstore.my.id";
    return {
        nama: OFFICIAL_INVKWT_COMPANY.nama,
        tagline: OFFICIAL_INVKWT_COMPANY.bidangUsaha,
        taglineLine1: OFFICIAL_INVKWT_COMPANY.bidangUsahaLine1,
        taglineLine2: OFFICIAL_INVKWT_COMPANY.bidangUsahaLine2,
        alamat: OFFICIAL_INVKWT_COMPANY.alamat,
        hpWa: OFFICIAL_INVKWT_COMPANY.hpWa,
        kotaTtd: OFFICIAL_INVKWT_COMPANY.kotaTtd,
        website: OFFICIAL_INVKWT_COMPANY.website,
        logoUrl: logoSrcOverride || AppState.cachedLogoBase64 || `${origin}/logo-farypin.png`
    };
}

function buildDocumentInnerHtml(rec, docType, includeToolbar, compositeSigDataUrl = "", logoBase64Override = "") {
    const brand = getInvKwtOfficialBranding(logoBase64Override);
    const signer = getSignerInfo(rec.penandaTangan);
    const layout = getSignatureLayout();
    const logoPx = layout.logoSize;
    const overlapPx = layout.overlapPx;
    const isKwitansiV2 = docType === "kwitansi_v2";
    const isKwitansi = docType === "kwitansi" || isKwitansiV2;
    const isLunas = Boolean(rec.tglPelunasan);
    const summary = computeInvKwtSummary(rec.items, rec.grandTotal);
    const finalTotal = summary.hasDiscount ? summary.grandTotal : parseNumberSafe(rec.grandTotal);
    const terbilang = formatTerbilangRupiah(finalTotal);
    const tglInvoiceTxt = formatTanggalIndoIso(rec.tglPemesanan);
    const tglKwitansiTxt = rec.tglPelunasan ? formatTanggalIndoIso(rec.tglPelunasan) : "Belum Pelunasan";
    const tglLunasStripTxt = formatTanggalStripDmy(rec.tglPelunasan);
    const tanggalTtdTxt = isKwitansi && rec.tglPelunasan ? tglKwitansiTxt : tglInvoiceTxt;

    const toolbarTitleText = isKwitansiV2
        ? "🧾 Pratinjau Kwitansi Pembayaran (Versi 2 — 3 Tanda Tangan)"
        : (isKwitansi ? "🧾 Pratinjau Kwitansi Pembayaran" : "📄 Pratinjau Invoice / Faktur");

    const toolbarHtml = includeToolbar ? `
        <div class="no-print toolbar-sticky">
            <div class="toolbar-title">
                <strong>${toolbarTitleText}</strong>
                <span>${escapeHtml(isKwitansi ? rec.noKwitansi : rec.noInvoice)} &bull; Penanda Tangan: ${escapeHtml(signer.nama)} (${escapeHtml(signer.jabatan)})</span>
            </div>
            <div class="toolbar-actions">
                <button type="button" class="btn-act btn-word" onclick="window.parent.unduhDokumenInvKwtWord()">
                    📘 Unduh Word (.doc)
                </button>
                <button type="button" class="btn-act btn-pdf" onclick="window.parent.unduhDokumenInvKwtPDF()">
                    📕 Unduh PDF (.pdf)
                </button>
                <button type="button" class="btn-act btn-print" onclick="window.focus(); window.print();">
                    🖨️ Print / Cetak
                </button>
            </div>
        </div>` : "";

    const itemRowsHtml = (rec.items || [])
        .map((it, idx) => {
            const parts = resolveInvKwtItemParts(it);
            const p = calculateInvKwtItemPricing(it);
            const discTd = summary.hasDiscount
                ? `<td style="text-align:right;vertical-align:top;${p.diskonNominal > 0 ? "color:#b91c1c;font-weight:bold;" : "color:#64748b;"}">${escapeHtml(formatInvKwtDiscountLabel(it))}</td>`
                : "";
            return `
            <tr>
                <td style="text-align:center;vertical-align:top;">${idx + 1}</td>
                <td style="vertical-align:top;">${escapeHtml(it.jenisBarang)}</td>
                <td style="vertical-align:top;">
                    <div style="font-weight:bold;color:#0f172a;">${escapeHtml(parts.nama)}</div>
                    ${parts.detail ? `<div style="font-size:10px;font-weight:300;color:#475569;margin-top:2px;line-height:1.3;">(${escapeHtml(parts.detail)})</div>` : ""}
                </td>
                <td style="text-align:center;vertical-align:top;">${p.jumlah}</td>
                <td style="text-align:right;vertical-align:top;">${formatRupiah(p.hargaSatuan)}</td>
                ${discTd}
                <td style="text-align:right;font-weight:bold;vertical-align:top;">${formatRupiah(p.hargaTotal)}</td>
            </tr>`;
        })
        .join("");

    const signatureVisualHtml = compositeSigDataUrl
        ? `<div style="margin:-10px auto -${overlapPx}px;height:110px;display:flex;align-items:flex-end;justify-content:center;position:relative;z-index:2;pointer-events:none;">
               <img src="${compositeSigDataUrl}" alt="Tanda Tangan & Stempel" width="244" height="122" style="max-height:118px;width:auto;object-fit:contain;">
           </div>`
        : `<div style="height:64px;line-height:16px;overflow:hidden;">&nbsp;<br>&nbsp;<br>&nbsp;<br>&nbsp;</div>`;

    const signatureBlockHtml = `
        <div style="position:relative;z-index:3;font-size:12px;">${escapeHtml(brand.kotaTtd)}, ${escapeHtml(tanggalTtdTxt)}</div>
        <div style="position:relative;z-index:3;font-size:12px;font-weight:bold;margin-top:2px;">${escapeHtml(brand.nama)}</div>
        ${signatureVisualHtml}
        <div style="position:relative;z-index:1;font-weight:bold;text-decoration:underline;font-size:13px;color:#0f172a;">${escapeHtml(signer.nama)}</div>
        <div style="position:relative;z-index:1;font-size:11.5px;color:#475569;font-weight:bold;">${escapeHtml(signer.jabatan)}</div>`;

    const kopHeaderHtml = `
        <table class="kop-table">
            <tr>
                <td style="width:${logoPx + 14}px;vertical-align:middle;">
                    <img src="${escapeHtml(brand.logoUrl)}" alt="Logo Farypin Inovasi Teknologi" width="${logoPx}" height="${logoPx}" style="width:${logoPx}px;height:${logoPx}px;border-radius:10px;object-fit:contain;">
                </td>
                <td style="vertical-align:middle;padding-left:6px;">
                    <div class="company-name">${escapeHtml(brand.nama)}</div>
                    <div class="company-sub">${escapeHtml(brand.taglineLine1)}<br>${escapeHtml(brand.taglineLine2)}</div>
                    <div class="company-meta">${escapeHtml(brand.alamat)}</div>
                    <div class="company-meta"><b>Hp/WA : ${escapeHtml(brand.hpWa)}</b> &nbsp;|&nbsp; Web: ${escapeHtml(brand.website)}</div>
                </td>
                <td style="width:225px;text-align:right;vertical-align:top;">
                    <div class="doc-badge" style="${isKwitansi ? "background:#059669;" : ""}">${isKwitansi ? "KWITANSI PEMBAYARAN" : "INVOICE / FAKTUR"}</div>
                    ${!isKwitansi ? `
                        <div class="doc-meta"><b>No. Invoice:</b> ${escapeHtml(rec.noInvoice)}</div>
                        <div class="doc-meta"><b>Tgl. Pemesanan:</b> ${escapeHtml(tglInvoiceTxt)}</div>
                        <div class="doc-meta"><b>Status:</b> <span style="color:${isLunas ? "#059669" : "#d97706"};font-weight:bold;">${isLunas ? "LUNAS" : "BELUM LUNAS"}</span></div>
                    ` : `
                        <div class="doc-meta"><b>No. Kwitansi:</b> ${escapeHtml(rec.noKwitansi)}</div>
                        <div class="doc-meta"><b>Ref. Invoice:</b> ${escapeHtml(rec.noInvoice)}</div>
                        <div class="doc-meta"><b>Tgl. Pelunasan:</b> ${escapeHtml(tglKwitansiTxt)}</div>
                    `}
                </td>
            </tr>
        </table>`;

    let bodyContent = "";

    if (!isKwitansi) {
        bodyContent = `
            ${kopHeaderHtml}
            <div class="divider-thick"></div>

            <table class="info-table" style="margin-bottom:16px;">
                <tr>
                    <td style="width:58%;vertical-align:top;background:#f8fafc;border:1px solid #cbd5e1;padding:10px 12px;">
                        <div style="font-size:11px;color:#64748b;font-weight:bold;margin-bottom:4px;">KEPADA YTH. / PEMBELI:</div>
                        <div style="font-size:14px;font-weight:bold;color:#0f172a;">${escapeHtml(rec.namaPembeli)}</div>
                        ${rec.instansi ? `<div style="font-size:13px;font-weight:bold;color:#4f46e5;">${escapeHtml(rec.instansi)}</div>` : ""}
                        <div style="font-size:12px;color:#334155;margin-top:4px;">${escapeHtml(rec.alamat)}</div>
                        <div style="font-size:12px;color:#475569;margin-top:3px;">HP/WA: ${escapeHtml(rec.noHp)}${rec.email ? ` | Email: ${escapeHtml(rec.email)}` : ""}</div>
                    </td>
                    <td style="width:4%;"></td>
                    <td style="width:38%;vertical-align:top;background:#eef2ff;border:1px solid #c7d2fe;padding:10px 12px;">
                        <div style="font-size:11px;color:#4338ca;font-weight:bold;margin-bottom:4px;">TOTAL TAGIHAN:</div>
                        ${summary.hasDiscount ? `<div style="font-size:11px;color:#64748b;">Harga Asli: <span style="text-decoration:line-through;">${formatRupiah(summary.subtotalAsli)}</span> &bull; Diskon: <b style="color:#b91c1c;">-${formatRupiah(summary.totalDiskon)}</b></div>` : ""}
                        <div style="font-size:20px;font-weight:bold;color:#1e1b4b;margin:4px 0;">${formatRupiah(finalTotal)}</div>
                        <div style="font-size:11px;color:#475569;">Tgl. Pelunasan: <b>${isLunas ? escapeHtml(tglKwitansiTxt) : "-"}</b></div>
                    </td>
                </tr>
            </table>

            <table class="items-table">
                <thead>
                    <tr>
                        <th style="width:36px;">No</th>
                        <th style="width:140px;">Jenis Barang</th>
                        <th>Nama Barang / Deskripsi</th>
                        <th style="width:48px;text-align:center;">Qty</th>
                        <th style="width:105px;text-align:right;">Harga Satuan</th>
                        ${summary.hasDiscount ? `<th style="width:105px;text-align:right;">Diskon</th>` : ""}
                        <th style="width:115px;text-align:right;">${summary.hasDiscount ? "Jumlah Akhir" : "Harga Total"}</th>
                    </tr>
                </thead>
                <tbody>${itemRowsHtml}</tbody>
                <tfoot>
                    ${summary.hasDiscount ? `
                    <tr>
                        <td colspan="6" style="text-align:right;background:#f8fafc;color:#475569;font-size:12px;">SUBTOTAL HARGA ASLI</td>
                        <td style="text-align:right;background:#f8fafc;color:#475569;font-size:12px;">${formatRupiah(summary.subtotalAsli)}</td>
                    </tr>
                    <tr>
                        <td colspan="6" style="text-align:right;background:#fef2f2;color:#b91c1c;font-weight:bold;font-size:12px;">TOTAL DISKON</td>
                        <td style="text-align:right;background:#fef2f2;color:#b91c1c;font-weight:bold;font-size:12px;">-${formatRupiah(summary.totalDiskon)}</td>
                    </tr>` : ""}
                    <tr>
                        <td colspan="${summary.hasDiscount ? 6 : 5}" style="text-align:right;font-weight:bold;background:#f1f5f9;font-size:13px;">${summary.hasDiscount ? "TOTAL AKHIR" : "TOTAL HARGA"}</td>
                        <td style="text-align:right;font-weight:bold;background:#eef2ff;color:#1e1b4b;font-size:14px;">${formatRupiah(finalTotal)}</td>
                    </tr>
                </tfoot>
            </table>

            <div class="terbilang-box">
                <b>Terbilang:</b> <i># ${escapeHtml(terbilang)} #</i>
            </div>

            ${rec.catatan ? `<div class="note-box"><b>Catatan / Keterangan:</b><br>${escapeHtml(rec.catatan)}</div>` : ""}

            <table class="sign-table">
                <tr>
                    <td style="width:54%;vertical-align:bottom;font-size:11px;color:#64748b;">
                        Terima kasih atas kepercayaan Anda menggunakan produk dan layanan <b>${escapeHtml(brand.nama)}</b>.<br>
                        Konfirmasi &amp; Layanan Pelanggan: <b>${escapeHtml(brand.hpWa)}</b>
                    </td>
                    <td style="width:46%;text-align:center;vertical-align:top;">
                        ${signatureBlockHtml}
                    </td>
                </tr>
            </table>`;
    } else {
        bodyContent = `
            ${kopHeaderHtml}
            <div class="divider-thick" style="border-color:#059669;"></div>

            <table class="kwitansi-box-table">
                <tr>
                    <td class="kwt-label">Telah Terima Dari</td>
                    <td class="kwt-sep">:</td>
                    <td class="kwt-val">
                        <b>${escapeHtml(rec.namaPembeli)}</b>
                        ${rec.instansi ? ` — <b>${escapeHtml(rec.instansi)}</b>` : ""}
                        <div style="font-size:11.5px;color:#475569;margin-top:2px;">${escapeHtml(rec.alamat)} (HP: ${escapeHtml(rec.noHp)})</div>
                    </td>
                </tr>
                <tr>
                    <td class="kwt-label">Uang Sejumlah</td>
                    <td class="kwt-sep">:</td>
                    <td class="kwt-val">
                        <div class="kwt-terbilang-parallelogram"># ${escapeHtml(terbilang)} #</div>
                    </td>
                </tr>
                <tr>
                    <td class="kwt-label">Untuk Pembayaran</td>
                    <td class="kwt-sep">:</td>
                    <td class="kwt-val">
                        Pelunasan pembelian produk/layanan sesuai Faktur Nomor <b>${escapeHtml(rec.noInvoice)}</b> (Tgl. Pemesanan: ${escapeHtml(tglInvoiceTxt)}) dengan rincian berikut:
                    </td>
                </tr>
            </table>

            <table class="items-table" style="margin-top:10px;">
                <thead>
                    <tr>
                        <th style="width:36px;background:#059669;">No</th>
                        <th style="width:140px;background:#059669;">Jenis Barang</th>
                        <th style="background:#059669;">Nama Barang</th>
                        <th style="width:48px;text-align:center;background:#059669;">Qty</th>
                        <th style="width:105px;text-align:right;background:#059669;">Harga Satuan</th>
                        ${summary.hasDiscount ? `<th style="width:105px;text-align:right;background:#059669;">Diskon</th>` : ""}
                        <th style="width:115px;text-align:right;background:#059669;">${summary.hasDiscount ? "Jumlah Akhir" : "Harga Total"}</th>
                    </tr>
                </thead>
                <tbody>${itemRowsHtml}</tbody>
                ${summary.hasDiscount ? `
                <tfoot>
                    <tr>
                        <td colspan="6" style="text-align:right;background:#f8fafc;color:#475569;font-size:12px;">SUBTOTAL HARGA ASLI</td>
                        <td style="text-align:right;background:#f8fafc;color:#475569;font-size:12px;">${formatRupiah(summary.subtotalAsli)}</td>
                    </tr>
                    <tr>
                        <td colspan="6" style="text-align:right;background:#fef2f2;color:#b91c1c;font-weight:bold;font-size:12px;">TOTAL DISKON</td>
                        <td style="text-align:right;background:#fef2f2;color:#b91c1c;font-weight:bold;font-size:12px;">-${formatRupiah(summary.totalDiskon)}</td>
                    </tr>
                    <tr>
                        <td colspan="6" style="text-align:right;font-weight:bold;background:#ecfdf5;color:#065f46;font-size:13px;">JUMLAH AKHIR</td>
                        <td style="text-align:right;font-weight:bold;background:#d1fae5;color:#064e3b;font-size:13.5px;">${formatRupiah(finalTotal)}</td>
                    </tr>
                </tfoot>` : ""}
            </table>

            ${rec.catatan ? `<div class="note-box"><b>Catatan Pembayaran:</b> ${escapeHtml(rec.catatan)}</div>` : ""}

            ${!isKwitansiV2 ? `
            <table class="sign-table" style="margin-top:20px;">
                <tr>
                    <td style="width:52%;vertical-align:middle;">
                        <div class="kwt-nominal-box">
                            <span style="font-size:12px;color:#065f46;font-weight:bold;display:block;">JUMLAH DITERIMA:</span>
                            <span style="font-size:22px;font-weight:800;color:#064e3b;">${formatRupiah(finalTotal)}</span>
                        </div>
                        <div style="margin-top:8px;">
                            <span style="display:inline-block;padding:4px 12px;border-radius:4px;font-size:11px;font-weight:bold;background:${isLunas ? "#dcfce7" : "#fef3c7"};color:${isLunas ? "#166534" : "#92400e"};border:1px solid ${isLunas ? "#86efac" : "#fde68a"};">
                                STATUS: ${isLunas ? "LUNAS / PAID (" + escapeHtml(tglKwitansiTxt) + ")" : "MENUNGGU TANGGAL PELUNASAN"}
                            </span>
                        </div>
                    </td>
                    <td style="width:48%;text-align:center;vertical-align:top;">
                        ${signatureBlockHtml}
                    </td>
                </tr>
            </table>
            ` : `
            <table style="margin-top:12px;border:1px solid #86efac;background:#f0fdf4;">
                <tr>
                    <td style="padding:8px 14px;vertical-align:middle;">
                        <span style="font-size:11.5px;color:#065f46;font-weight:bold;">JUMLAH DITERIMA: </span>
                        <span style="font-size:18px;font-weight:800;color:#064e3b;margin-left:6px;">${formatRupiah(finalTotal)}</span>
                    </td>
                    <td style="padding:8px 14px;text-align:right;vertical-align:middle;">
                        <span style="display:inline-block;padding:3px 10px;border-radius:4px;font-size:11px;font-weight:bold;background:${isLunas ? "#dcfce7" : "#fef3c7"};color:${isLunas ? "#166534" : "#92400e"};border:1px solid ${isLunas ? "#86efac" : "#fde68a"};">
                            STATUS: ${isLunas ? "LUNAS / PAID (" + escapeHtml(tglKwitansiTxt) + ")" : "MENUNGGU TANGGAL PELUNASAN"}
                        </span>
                    </td>
                </tr>
            </table>

            <table class="sign-table" style="margin-top:12px;">
                <tr>
                    <td style="width:50%;text-align:center;vertical-align:bottom;font-size:12px;color:#0f172a;">
                        <div style="font-weight:bold;">Lunas Dibayar</div>
                        <div style="margin-top:2px;color:#334155;">Tgl. ${escapeHtml(tglLunasStripTxt)}</div>
                        <div style="height:${compositeSigDataUrl ? "94px" : "64px"};line-height:20px;overflow:hidden;">&nbsp;</div>
                        <div style="font-size:12.5px;color:#0f172a;letter-spacing:0.5px;">............................................</div>
                        <div style="font-size:11.5px;color:#475569;">&nbsp;</div>
                    </td>
                    <td style="width:50%;text-align:center;vertical-align:bottom;font-size:12px;color:#0f172a;">
                        <div style="position:relative;z-index:3;">${escapeHtml(brand.kotaTtd)}, ${escapeHtml(tanggalTtdTxt)}</div>
                        <div style="position:relative;z-index:3;font-weight:bold;margin-top:2px;">${escapeHtml(brand.nama)}</div>
                        ${compositeSigDataUrl
                            ? `<div style="margin:-14px auto -${overlapPx}px;height:118px;display:flex;align-items:flex-end;justify-content:center;position:relative;z-index:2;pointer-events:none;">
                                   <img src="${compositeSigDataUrl}" alt="Tanda Tangan &amp; Stempel" width="272" height="136" style="height:134px;max-height:136px;width:auto;object-fit:contain;">
                               </div>`
                            : `<div style="height:64px;line-height:16px;overflow:hidden;">&nbsp;<br>&nbsp;<br>&nbsp;<br>&nbsp;</div>`}
                        <div style="position:relative;z-index:1;font-weight:bold;text-decoration:underline;font-size:13px;color:#0f172a;">${escapeHtml(signer.nama)}</div>
                        <div style="position:relative;z-index:1;font-size:11.5px;color:#475569;font-weight:bold;">${escapeHtml(signer.jabatan)}</div>
                    </td>
                </tr>
                <tr>
                    <td colspan="2" style="padding-top:14px;text-align:center;vertical-align:top;font-size:12px;color:#0f172a;">
                        <div style="font-weight:bold;">Disetujui .......................................</div>
                        <div style="height:52px;line-height:18px;overflow:hidden;">&nbsp;<br>&nbsp;<br>&nbsp;</div>
                        <div style="font-size:12.5px;letter-spacing:0.5px;">............................................</div>
                    </td>
                </tr>
            </table>
            `}`;
    }

    return `<!DOCTYPE html>
<html lang="id" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
<head>
    <meta charset="UTF-8">
    <title>${escapeHtml((isKwitansi ? "Kwitansi_" + rec.noKwitansi : "Invoice_" + rec.noInvoice))}</title>
    <style>
        @page { size: A4 portrait; margin: 14mm; }
        * { box-sizing: border-box; }
        body {
            font-family: Arial, Helvetica, sans-serif;
            color: #1e293b;
            background: ${includeToolbar ? "#e2e8f0" : "#ffffff"};
            margin: 0;
            padding: ${includeToolbar ? "68px 16px 28px" : "0"};
            font-size: 12.5px;
            line-height: 1.45;
        }
        .toolbar-sticky {
            position: fixed;
            top: 0;
            left: 0;
            right: 0;
            background: #0f172a;
            color: #ffffff;
            padding: 10px 18px;
            display: flex;
            justify-content: space-between;
            align-items: center;
            flex-wrap: wrap;
            gap: 10px;
            z-index: 999;
            box-shadow: 0 4px 14px rgba(0,0,0,0.2);
        }
        .toolbar-title { display: flex; flex-direction: column; }
        .toolbar-title strong { font-size: 14px; }
        .toolbar-title span { font-size: 11px; color: #94a3b8; }
        .toolbar-actions { display: flex; flex-wrap: wrap; gap: 8px; }
        .btn-act {
            border: none;
            border-radius: 8px;
            padding: 7px 14px;
            font-weight: bold;
            font-size: 12.5px;
            cursor: pointer;
            color: #ffffff;
        }
        .btn-act:hover { opacity: 0.9; }
        .btn-word { background: #2563eb; }
        .btn-pdf { background: #dc2626; }
        .btn-print { background: #059669; }

        .paper-sheet {
            max-width: 210mm;
            margin: 0 auto;
            background: #ffffff;
            padding: ${includeToolbar ? "15mm" : "4mm"};
            border-radius: ${includeToolbar ? "8px" : "0"};
            box-shadow: ${includeToolbar ? "0 8px 28px rgba(0,0,0,0.12)" : "none"};
        }
        table { width: 100%; border-collapse: collapse; }
        .kop-table td { padding: 2px 4px; }
        .company-name { font-size: 16.5px; font-weight: 800; color: #1e1b4b; letter-spacing: 0.3px; }
        .company-sub { font-size: 11.2px; color: #4338ca; font-weight: bold; margin-top: 1px; }
        .company-meta { font-size: 10.5px; color: #475569; margin-top: 2px; }
        .doc-badge {
            display: inline-block;
            background: #4f46e5;
            color: #ffffff;
            font-weight: 800;
            font-size: 12.5px;
            padding: 4px 12px;
            border-radius: 6px;
            margin-bottom: 5px;
        }
        .doc-meta { font-size: 11.2px; color: #334155; margin-bottom: 2px; }
        .divider-thick { border-bottom: 3px solid #1e1b4b; margin: 10px 0 15px; }

        .items-table th {
            background: #1e1b4b;
            color: #ffffff;
            padding: 8px;
            border: 1px solid #cbd5e1;
            text-align: left;
            font-size: 12px;
        }
        .items-table td {
            padding: 7px 8px;
            border: 1px solid #cbd5e1;
            font-size: 12px;
        }
        .terbilang-box {
            margin-top: 12px;
            padding: 9px 12px;
            background: #f8fafc;
            border-left: 4px solid #4f46e5;
            border-top: 1px solid #e2e8f0;
            border-right: 1px solid #e2e8f0;
            border-bottom: 1px solid #e2e8f0;
            font-size: 12px;
        }
        .note-box {
            margin-top: 10px;
            padding: 8px 12px;
            background: #fffbeb;
            border: 1px solid #fde68a;
            font-size: 11.5px;
            color: #78350f;
        }
        .sign-table { margin-top: 22px; }

        .kwitansi-box-table {
            border: 1px solid #cbd5e1;
            background: #f8fafc;
        }
        .kwitansi-box-table td {
            padding: 8px 10px;
            border-bottom: 1px dashed #cbd5e1;
            vertical-align: top;
        }
        .kwt-label { width: 150px; font-weight: bold; color: #334155; }
        .kwt-sep { width: 15px; font-weight: bold; }
        .kwt-terbilang-parallelogram {
            background: #ecfdf5;
            border: 1px solid #6ee7b7;
            padding: 6px 12px;
            font-weight: bold;
            font-style: italic;
            color: #065f46;
        }
        .kwt-nominal-box {
            display: inline-block;
            border: 2px solid #059669;
            background: #ecfdf5;
            padding: 8px 18px;
            border-radius: 8px;
        }

        @media print {
            body { background: #ffffff !important; padding: 0 !important; }
            .no-print { display: none !important; }
            .paper-sheet { box-shadow: none !important; padding: 0 !important; max-width: 100% !important; }
        }
    </style>
</head>
<body>
    ${toolbarHtml}
    <div class="paper-sheet">
        ${bodyContent}
    </div>
</body>
</html>`;
}

// ------------------------------------------------------------
// 8. PRATINJAU IFRAME + UNDUH WORD, UNDUH PDF, PRINT/CETAK
// ------------------------------------------------------------
async function bukaPratinjauDokumen(id, docType) {
    const rec = AppState.dbInvKwt.find(x => String(x.id) === String(id));
    if (!rec) return;

    await loadSignatureSettingsFromServer();
    const logoB64 = await ensureOfficialLogoBase64();
    const compositeSig = await buildCompositeSignatureDataUrl(rec.penandaTangan, rec.modeTtd || "ttd_stempel");

    const normalizedType = (docType === "kwitansi" || docType === "kwitansi_v2") ? docType : "invoice";

    AppState.currentDocPreview = {
        id: rec.id,
        type: normalizedType,
        compositeSig: compositeSig,
        logoB64: logoB64
    };

    const titleEl = document.getElementById("modalDocPreviewTitle");
    if (titleEl) {
        if (normalizedType === "kwitansi_v2") {
            titleEl.innerHTML = `<i class="fa-solid fa-file-signature text-success me-1"></i> Pratinjau Kwitansi v2 (3 TTD) — ${escapeHtml(rec.noKwitansi)}`;
        } else if (normalizedType === "kwitansi") {
            titleEl.innerHTML = `<i class="fa-solid fa-receipt text-success me-1"></i> Pratinjau Kwitansi — ${escapeHtml(rec.noKwitansi)}`;
        } else {
            titleEl.innerHTML = `<i class="fa-solid fa-file-invoice text-primary me-1"></i> Pratinjau Invoice / Faktur — ${escapeHtml(rec.noInvoice)}`;
        }
    }

    const iframe = document.getElementById("doc-preview-iframe");
    if (iframe) {
        iframe.srcdoc = buildDocumentInnerHtml(rec, AppState.currentDocPreview.type, true, compositeSig, logoB64);
    }

    if (AppState.ui.docPreviewModal) AppState.ui.docPreviewModal.show();
}

function gantiTipePratinjauDokumen(newType) {
    if (!AppState.currentDocPreview.id) return;
    bukaPratinjauDokumen(AppState.currentDocPreview.id, newType);
}

function cetakIframeDokumen() {
    const iframe = document.getElementById("doc-preview-iframe");
    if (iframe && iframe.contentWindow) {
        iframe.contentWindow.focus();
        iframe.contentWindow.print();
    }
}

async function unduhDokumenInvKwtWord() {
    const { id, type } = AppState.currentDocPreview;
    const rec = AppState.dbInvKwt.find(x => String(x.id) === String(id));
    if (!rec) return;

    const logoB64 = AppState.currentDocPreview.logoB64 || await ensureOfficialLogoBase64();
    const compositeSig = AppState.currentDocPreview.compositeSig || await buildCompositeSignatureDataUrl(rec.penandaTangan, rec.modeTtd || "ttd_stempel");

    const htmlDoc = buildDocumentInnerHtml(rec, type, false, compositeSig, logoB64);
    const blob = new Blob(["\ufeff", htmlDoc], { type: "application/msword;charset=utf-8" });
    const isKwt = type === "kwitansi" || type === "kwitansi_v2";
    const safeNo = (isKwt ? rec.noKwitansi : rec.noInvoice).replace(/[^a-zA-Z0-9_-]/g, "_");
    const prefix = type === "kwitansi_v2" ? "Kwitansi_V2" : (type === "kwitansi" ? "Kwitansi" : "Invoice");
    const fileName = `${prefix}_${safeNo}.doc`;

    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(link.href), 1500);
}

async function generateInvKwtPdfObject(rec, docType) {
    if (!rec) return null;
    if (typeof window === "undefined" || !window.jspdf || !window.jspdf.jsPDF) {
        return null;
    }

    await loadSignatureSettingsFromServer();
    const logoB64 = AppState.currentDocPreview.logoB64 || await ensureOfficialLogoBase64();
    const compositeSig = (AppState.currentDocPreview.id === rec.id && AppState.currentDocPreview.compositeSig)
        ? AppState.currentDocPreview.compositeSig
        : await buildCompositeSignatureDataUrl(rec.penandaTangan, rec.modeTtd || "ttd_stempel");

    const type = (docType === "kwitansi" || docType === "kwitansi_v2") ? docType : "invoice";
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
    const brand = getInvKwtOfficialBranding(logoB64);
    const signer = getSignerInfo(rec.penandaTangan);
    const layout = getSignatureLayout();
    const logoMm = Number((layout.logoSize * 0.285).toFixed(1));
    const isKwitansiV2 = type === "kwitansi_v2";
    const isKwitansi = type === "kwitansi" || isKwitansiV2;
    const isLunas = Boolean(rec.tglPelunasan);
    const accentRgb = isKwitansi ? [5, 150, 105] : [79, 70, 229];
    const tglInvoiceTxt = formatTanggalIndoIso(rec.tglPemesanan);
    const tglKwitansiTxt = rec.tglPelunasan ? formatTanggalIndoIso(rec.tglPelunasan) : "Belum Pelunasan";
    const tglLunasStripTxt = formatTanggalStripDmy(rec.tglPelunasan);
    const pdfSummary = computeInvKwtSummary(rec.items, rec.grandTotal);
    const pdfFinalTotal = pdfSummary.hasDiscount ? pdfSummary.grandTotal : parseNumberSafe(rec.grandTotal);
    const terbilang = formatTerbilangRupiah(pdfFinalTotal);

    // Bar atas & Kop Perusahaan dengan Logo PT Farypin Inovasi Teknologi
    doc.setFillColor(accentRgb[0], accentRgb[1], accentRgb[2]);
    doc.rect(0, 0, 210, 6, "F");

    let textLeftX = 14;
    if (logoB64 && logoB64.startsWith("data:image/png")) {
        try {
            doc.addImage(logoB64, "PNG", 14, 9.5, logoMm, logoMm);
            textLeftX = 14 + logoMm + 4;
        } catch (e) {
            textLeftX = 14;
        }
    }

    doc.setFont("helvetica", "bold");
    doc.setFontSize(13);
    doc.setTextColor(30, 27, 75);
    doc.text(brand.nama, textLeftX, 15.2);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.2);
    doc.setTextColor(67, 56, 202);
    doc.text(brand.taglineLine1, textLeftX, 19.8);
    doc.text(brand.taglineLine2, textLeftX, 23.6);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.2);
    doc.setTextColor(71, 85, 105);
    doc.text(brand.alamat, textLeftX, 27.8);
    doc.text(`Hp/WA : ${brand.hpWa}  |  Web: ${brand.website}`, textLeftX, 31.8);

    // Info Dokumen Kanan Atas
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11.5);
    doc.setTextColor(accentRgb[0], accentRgb[1], accentRgb[2]);
    doc.text(isKwitansi ? "KWITANSI PEMBAYARAN" : "INVOICE / FAKTUR", 196, 16, { align: "right" });

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(51, 65, 85);
    if (isKwitansi) {
        doc.text(`No. Kwitansi: ${rec.noKwitansi}`, 196, 21.5, { align: "right" });
        doc.text(`Ref. Invoice: ${rec.noInvoice}`, 196, 25.8, { align: "right" });
        doc.text(`Tgl. Pelunasan: ${tglKwitansiTxt}`, 196, 30, { align: "right" });
    } else {
        doc.text(`No. Invoice: ${rec.noInvoice}`, 196, 21.5, { align: "right" });
        doc.text(`Tgl. Pemesanan: ${tglInvoiceTxt}`, 196, 25.8, { align: "right" });
        doc.setFont("helvetica", "bold");
        doc.text(`Status: ${isLunas ? "LUNAS" : "BELUM LUNAS"}`, 196, 30, { align: "right" });
    }

    const headerLineY = Math.max(35.5, 9.5 + logoMm + 2.5);
    doc.setDrawColor(accentRgb[0], accentRgb[1], accentRgb[2]);
    doc.setLineWidth(0.7);
    doc.line(14, headerLineY, 196, headerLineY);

    let y = headerLineY + 7;

    if (!isKwitansi) {
        doc.setFont("helvetica", "bold");
        doc.setFontSize(9.2);
        doc.setTextColor(71, 85, 105);
        doc.text("KEPADA YTH. / PEMBELI:", 14, y);
        y += 5;

        doc.setFontSize(10.5);
        doc.setTextColor(15, 23, 42);
        doc.text(rec.namaPembeli, 14, y);
        y += 5;

        if (rec.instansi) {
            doc.setTextColor(79, 70, 229);
            doc.text(rec.instansi, 14, y);
            y += 5;
        }

        doc.setFont("helvetica", "normal");
        doc.setFontSize(9);
        doc.setTextColor(51, 65, 85);
        const addrLines = doc.splitTextToSize(`Alamat: ${rec.alamat}`, 180);
        doc.text(addrLines, 14, y);
        y += addrLines.length * 4.5;
        doc.text(`No. HP: ${rec.noHp}${rec.email ? "  |  Email: " + rec.email : ""}`, 14, y);
        y += 7;
    } else {
        doc.setFillColor(248, 250, 252);
        doc.setDrawColor(203, 213, 225);
        doc.roundedRect(14, y - 3, 182, 32, 2, 2, "FD");

        doc.setFont("helvetica", "bold");
        doc.setFontSize(9.2);
        doc.setTextColor(51, 65, 85);
        doc.text("Telah Terima Dari", 18, y + 3);
        doc.text(":", 54, y + 3);
        doc.setTextColor(15, 23, 42);
        doc.text(`${rec.namaPembeli}${rec.instansi ? " (" + rec.instansi + ")" : ""}`, 58, y + 3);

        doc.setFont("helvetica", "bold");
        doc.setTextColor(51, 65, 85);
        doc.text("Uang Sejumlah", 18, y + 12);
        doc.text(":", 54, y + 12);
        doc.setFont("helvetica", "bolditalic");
        doc.setTextColor(5, 150, 105);
        const tbLines = doc.splitTextToSize(`# ${terbilang} #`, 134);
        doc.text(tbLines, 58, y + 12);

        doc.setFont("helvetica", "bold");
        doc.setTextColor(51, 65, 85);
        doc.text("Untuk Pembayaran", 18, y + 22);
        doc.text(":", 54, y + 22);
        doc.setFont("helvetica", "normal");
        doc.text(`Pelunasan Faktur ${rec.noInvoice} (Tgl. Pesan: ${tglInvoiceTxt})`, 58, y + 22);

        y += 35;
    }

    // Tabel Barang (Baris atas nama produk tebal, baris bawahnya nama lengkap / detail singkat kecil tipis + Diskon bila ada)
    const pdfResolvedItems = (rec.items || []).map(it => {
        const p = calculateInvKwtItemPricing(it);
        return Object.assign({}, it, p, {
            _parts: resolveInvKwtItemParts(it),
            _diskonLabel: formatInvKwtDiscountLabel(it)
        });
    });

    const pdfHead = pdfSummary.hasDiscount
        ? [["No", "Jenis Barang", "Nama Barang", "Qty", "Harga Satuan", "Diskon", "Jumlah Akhir"]]
        : [["No", "Jenis Barang", "Nama Barang", "Qty", "Harga Satuan", "Harga Total"]];

    const bodyRows = pdfResolvedItems.map((it, idx) => {
        const row = [
            String(idx + 1),
            String(it.jenisBarang || "-"),
            it._parts.detail ? `${it._parts.nama}\n(${it._parts.detail})` : String(it._parts.nama || "-"),
            String(it.jumlah || 1),
            formatRupiah(it.hargaSatuan)
        ];
        if (pdfSummary.hasDiscount) row.push(it._diskonLabel);
        row.push(formatRupiah(it.hargaTotal));
        return row;
    });

    const pdfColStyles = pdfSummary.hasDiscount
        ? {
            0: { halign: "center", cellWidth: 10 },
            1: { cellWidth: 32 },
            2: { cellWidth: 46 },
            3: { halign: "center", cellWidth: 12 },
            4: { halign: "right", cellWidth: 28 },
            5: { halign: "right", cellWidth: 24, textColor: [185, 28, 28] },
            6: { halign: "right", cellWidth: 30, fontStyle: "bold" }
        }
        : {
            0: { halign: "center", cellWidth: 11 },
            1: { cellWidth: 42 },
            2: { cellWidth: 57 },
            3: { halign: "center", cellWidth: 14 },
            4: { halign: "right", cellWidth: 28 },
            5: { halign: "right", cellWidth: 30 }
        };

    if (typeof doc.autoTable === "function") {
        doc.autoTable({
            startY: y,
            head: pdfHead,
            body: bodyRows,
            theme: "grid",
            headStyles: { fillColor: accentRgb, textColor: 255, fontStyle: "bold" },
            columnStyles: pdfColStyles,
            styles: { fontSize: pdfSummary.hasDiscount ? 8.3 : 8.8, cellPadding: 2.6 },
            didParseCell: function (data) {
                if (data.section === "body" && data.column.index === 2) {
                    data.cell.styles.fontStyle = "bold";
                }
                if (pdfSummary.hasDiscount && data.section === "body" && data.column.index === 5) {
                    const rowItem = pdfResolvedItems[data.row.index];
                    if (!rowItem || rowItem.diskonNominal <= 0) {
                        data.cell.styles.textColor = [100, 116, 139];
                    } else {
                        data.cell.styles.fontStyle = "bold";
                    }
                }
            },
            willDrawCell: function (data) {
                if (data.section === "body" && data.column.index === 2) {
                    const rowItem = pdfResolvedItems[data.row.index];
                    if (rowItem && rowItem._parts && rowItem._parts.detail) {
                        data.cell.text = [];
                    }
                }
            },
            didDrawCell: function (data) {
                if (data.section === "body" && data.column.index === 2) {
                    const rowItem = pdfResolvedItems[data.row.index];
                    if (rowItem && rowItem._parts && rowItem._parts.detail) {
                        const padLeft = (data.cell.padding && typeof data.cell.padding === "function") ? data.cell.padding("left") : 2.6;
                        const padRight = (data.cell.padding && typeof data.cell.padding === "function") ? data.cell.padding("right") : 2.6;
                        const padTop = (data.cell.padding && typeof data.cell.padding === "function") ? data.cell.padding("top") : 2.6;
                        const maxW = Math.max(10, data.cell.width - padLeft - padRight);
                        const textX = data.cell.x + padLeft;
                        let cellCursorY = data.cell.y + padTop + 3.0;

                        doc.setFont("helvetica", "bold");
                        doc.setFontSize(pdfSummary.hasDiscount ? 8.3 : 8.8);
                        doc.setTextColor(15, 23, 42);
                        const nameLines = doc.splitTextToSize(rowItem._parts.nama, maxW);
                        doc.text(nameLines, textX, cellCursorY);
                        cellCursorY += nameLines.length * 3.8 + 0.5;

                        doc.setFont("helvetica", "normal");
                        doc.setFontSize(7.1);
                        doc.setTextColor(71, 85, 105);
                        const detailLines = doc.splitTextToSize(`(${rowItem._parts.detail})`, maxW);
                        doc.text(detailLines, textX, cellCursorY);
                    }
                }
            }
        });
        y = doc.lastAutoTable.finalY + 7;
    }

    // Total & Terbilang
    if (pdfSummary.hasDiscount) {
        doc.setFont("helvetica", "normal");
        doc.setFontSize(8.8);
        doc.setTextColor(71, 85, 105);
        doc.text(`Subtotal Harga Asli: ${formatRupiah(pdfSummary.subtotalAsli)}`, 193, y, { align: "right" });
        y += 4.5;
        doc.setFont("helvetica", "bold");
        doc.setTextColor(185, 28, 28);
        doc.text(`Total Diskon: -${formatRupiah(pdfSummary.totalDiskon)}`, 193, y, { align: "right" });
        y += 6.5;
    }
    doc.setFillColor(238, 242, 255);
    doc.roundedRect(120, y - 4, 76, 10, 2, 2, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setTextColor(30, 27, 75);
    doc.text(`TOTAL: ${formatRupiah(pdfFinalTotal)}`, 193, y + 2.5, { align: "right" });
    y += 12;

    if (!isKwitansi) {
        doc.setFont("helvetica", "bolditalic");
        doc.setFontSize(9);
        doc.setTextColor(51, 65, 85);
        const tbInv = doc.splitTextToSize(`Terbilang: # ${terbilang} #`, 180);
        doc.text(tbInv, 14, y);
        y += tbInv.length * 4.8 + 3;
    }

    if (rec.catatan) {
        doc.setFont("helvetica", "normal");
        doc.setFontSize(8.8);
        doc.setTextColor(100, 116, 139);
        const catLines = doc.splitTextToSize(`Catatan: ${rec.catatan}`, 180);
        doc.text(catLines, 14, y);
        y += catLines.length * 4.5 + 4;
    }

    // Blok Tanda Tangan + Gambar Komposit (Stempel di atas TTD, ukuran natural & menyenggol nama)
    const signDate = isKwitansi && rec.tglPelunasan ? tglKwitansiTxt : tglInvoiceTxt;
    const sigWmm = 70;
    const sigHmm = 35;
    const overlapMm = Number((layout.overlapPx * 0.22).toFixed(1));

    if (!isKwitansiV2) {
        y = Math.min(234, y + 4);
        const signCenterX = 158;
        const nameY = y + 30;

        if (compositeSig && compositeSig.startsWith("data:image/png")) {
            try {
                const sigY = (nameY - 3.0 + overlapMm) - sigHmm;
                doc.addImage(compositeSig, "PNG", signCenterX - sigWmm / 2, sigY, sigWmm, sigHmm);
            } catch (e) {
                // Fallback jika gagal render gambar
            }
        }

        doc.setFont("helvetica", "normal");
        doc.setFontSize(9.2);
        doc.setTextColor(30, 41, 59);
        doc.text(`${brand.kotaTtd}, ${signDate}`, signCenterX, y, { align: "center" });
        doc.setFont("helvetica", "bold");
        doc.setFontSize(9);
        doc.text(brand.nama, signCenterX, y + 4.5, { align: "center" });

        doc.setFont("helvetica", "bold");
        doc.setFontSize(10);
        doc.setTextColor(15, 23, 42);
        doc.text(signer.nama, signCenterX, nameY, { align: "center" });
        doc.setDrawColor(15, 23, 42);
        doc.setLineWidth(0.3);
        doc.line(signCenterX - 24, nameY + 1, signCenterX + 24, nameY + 1);

        doc.setFont("helvetica", "bold");
        doc.setFontSize(8.8);
        doc.setTextColor(71, 85, 105);
        doc.text(signer.jabatan, signCenterX, nameY + 5.2, { align: "center" });
    } else {
        // KWITANSI VERSI 2: 3 Blok Tanda Tangan (Kiri: Lunas Dibayar, Kanan: Pemilik/Developer ukuran penuh, Tengah Bawah: Disetujui)
        if (y + 72 > 285) {
            doc.addPage();
            y = 20;
        } else {
            y += 4;
        }

        const leftX = 54;
        const rightX = 156;
        const centerX = 105;
        const nameY = y + 32;
        const sigWmmV2 = 82;
        const sigHmmV2 = 41;

        if (compositeSig && compositeSig.startsWith("data:image/png")) {
            try {
                const sigY = (nameY - 2.5 + overlapMm) - sigHmmV2;
                doc.addImage(compositeSig, "PNG", rightX - sigWmmV2 / 2, sigY, sigWmmV2, sigHmmV2);
            } catch (e) {
                // Fallback jika gagal render gambar
            }
        }

        // 1. TTD Kiri Atas: Lunas Dibayar + Tgl DD-MM-YYYY + garis titik-titik sejajar nama
        doc.setFont("helvetica", "bold");
        doc.setFontSize(9.2);
        doc.setTextColor(15, 23, 42);
        doc.text("Lunas Dibayar", leftX, y, { align: "center" });
        doc.setFont("helvetica", "normal");
        doc.setFontSize(9);
        doc.setTextColor(51, 65, 85);
        doc.text(`Tgl. ${tglLunasStripTxt}`, leftX, y + 4.5, { align: "center" });

        // 2. TTD Kanan Atas: Kota + Tanggal, Perusahaan, Scan TTD + Stempel, Nama + Jabatan
        doc.setFont("helvetica", "normal");
        doc.setFontSize(9.2);
        doc.setTextColor(15, 23, 42);
        doc.text(`${brand.kotaTtd}, ${signDate}`, rightX, y, { align: "center" });
        doc.setFont("helvetica", "bold");
        doc.setFontSize(9);
        doc.text(brand.nama, rightX, y + 4.5, { align: "center" });

        // Garis titik-titik Kiri sejajar persis pada koordinat Y yang sama dengan Nama Kanan
        doc.setFont("helvetica", "normal");
        doc.setFontSize(9.5);
        doc.setTextColor(15, 23, 42);
        doc.text("............................................", leftX, nameY, { align: "center" });

        doc.setFont("helvetica", "bold");
        doc.setFontSize(10);
        doc.text(signer.nama, rightX, nameY, { align: "center" });
        doc.setDrawColor(15, 23, 42);
        doc.setLineWidth(0.3);
        doc.line(rightX - 24, nameY + 1, rightX + 24, nameY + 1);

        doc.setFont("helvetica", "bold");
        doc.setFontSize(8.8);
        doc.setTextColor(71, 85, 105);
        doc.text(signer.jabatan, rightX, nameY + 5.2, { align: "center" });

        // 3. TTD Ketiga di Tengah Bawah: Disetujui .................................
        const y3 = nameY + 12;
        doc.setFont("helvetica", "bold");
        doc.setFontSize(9.2);
        doc.setTextColor(15, 23, 42);
        doc.text("Disetujui .......................................", centerX, y3, { align: "center" });

        doc.setFont("helvetica", "normal");
        doc.setFontSize(9.5);
        doc.text("............................................", centerX, y3 + 19, { align: "center" });
    }

    const safeNo = (isKwitansi ? rec.noKwitansi : rec.noInvoice).replace(/[^a-zA-Z0-9_-]/g, "_");
    const pdfPrefix = isKwitansiV2 ? "Kwitansi_V2" : (isKwitansi ? "Kwitansi" : "Invoice");
    return { doc, fileName: `${pdfPrefix}_${safeNo}.pdf` };
}

async function unduhDokumenInvKwtPDF() {
    const { id, type } = AppState.currentDocPreview;
    const rec = AppState.dbInvKwt.find(x => String(x.id) === String(id));
    if (!rec) return;

    try {
        const pdfRes = await generateInvKwtPdfObject(rec, type);
        if (!pdfRes) {
            cetakIframeDokumen();
            return;
        }
        pdfRes.doc.save(pdfRes.fileName);
    } catch (err) {
        console.error("Gagal export PDF via jsPDF, beralih ke dialog cetak:", err);
        cetakIframeDokumen();
    }
}

// ------------------------------------------------------------
// 9. KIRIM DOKUMEN VIA WHATSAPP (LINK PDF / FILE PDF) & EMAIL (PDF LAMPIRAN)
// ------------------------------------------------------------
const ALL_INVKWT_DOC_SPECS = [
    { type: "invoice", label: "Invoice / Faktur" },
    { type: "kwitansi", label: "Kwitansi Pembayaran" },
    { type: "kwitansi_v2", label: "Kwitansi v2 (3 TTD)" }
];

function resolveSendDocSpecsInvKwt(docType) {
    if (docType === "all_3") return ALL_INVKWT_DOC_SPECS.slice();
    const matched = ALL_INVKWT_DOC_SPECS.find(s => s.type === docType);
    return matched ? [matched] : [ALL_INVKWT_DOC_SPECS[0]];
}

function getDocTypeMetaInvKwt(rec, docType) {
    if (docType === "all_3") {
        const tglPesan = formatTanggalIndoIso(rec.tglPemesanan);
        const tglLunas = rec.tglPelunasan ? formatTanggalIndoIso(rec.tglPelunasan) : "";
        return {
            isKwt: Boolean(tglLunas),
            isV2: false,
            isAll3: true,
            docLabel: "Paket Lengkap (Invoice, Kwitansi & Kwitansi v2)",
            docNo: `${rec.noInvoice} & ${rec.noKwitansi}`,
            tanggalTxt: tglLunas ? `${tglPesan} / Lunas ${tglLunas}` : tglPesan,
            statusTxt: tglLunas ? `LUNAS (${tglLunas})` : "Belum Pelunasan"
        };
    }
    const isKwt = docType === "kwitansi" || docType === "kwitansi_v2";
    const isV2 = docType === "kwitansi_v2";
    const docLabel = isV2 ? "Kwitansi Pembayaran (Resmi)" : (isKwt ? "Kwitansi Pembayaran" : "Invoice / Faktur");
    const docNo = isKwt ? rec.noKwitansi : rec.noInvoice;
    const tanggalTxt = (isKwt && rec.tglPelunasan)
        ? formatTanggalIndoIso(rec.tglPelunasan)
        : formatTanggalIndoIso(rec.tglPemesanan);
    const statusTxt = rec.tglPelunasan
        ? `LUNAS (${formatTanggalIndoIso(rec.tglPelunasan)})`
        : "Belum Pelunasan";
    return { isKwt, isV2, isAll3: false, docLabel, docNo, tanggalTxt, statusTxt };
}

function formatPdfLinksBlockWa(pdfLinkOrList) {
    if (Array.isArray(pdfLinkOrList) && pdfLinkOrList.length > 0) {
        const rows = ["", `📄 *Lampiran Dokumen PDF Resmi (${pdfLinkOrList.length} File Terpisah):*`];
        pdfLinkOrList.forEach((f, idx) => {
            rows.push(`${idx + 1}. *${f.label || f.fileName || "Dokumen"}:*`, f.viewUrl);
        });
        return rows;
    }
    if (typeof pdfLinkOrList === "string" && pdfLinkOrList.trim()) {
        return ["", "📄 *Download / Lihat Dokumen PDF Resmi:*", pdfLinkOrList.trim()];
    }
    return [];
}

function buildInvKwtWhatsAppMessage(rec, docType, pdfLinkOrList = "") {
    const meta = getDocTypeMetaInvKwt(rec, docType);
    const signer = getSignerInfo(rec.penandaTangan);
    const summary = computeInvKwtSummary(rec.items, rec.grandTotal);
    const finalTotal = summary.hasDiscount ? summary.grandTotal : parseNumberSafe(rec.grandTotal);
    const terbilang = formatTerbilangRupiah(finalTotal);

    const lines = [
        `Yth. Bpk/Ibu *${rec.namaPembeli}*${rec.instansi ? ` (${rec.instansi})` : ""},`,
        "",
        meta.isAll3
            ? `Berikut kami kirimkan sekaligus *3 Dokumen Resmi (Invoice/Faktur, Kwitansi v1 & Kwitansi v2)* dari *${OFFICIAL_INVKWT_COMPANY.nama}*:`
            : `Berikut kami kirimkan *${meta.docLabel}* dari *${OFFICIAL_INVKWT_COMPANY.nama}*:`,
        ...(meta.isAll3
            ? [`• No. Invoice: *${rec.noInvoice}*`, `• No. Kwitansi: *${rec.noKwitansi}*`]
            : [`• No. Dokumen: *${meta.docNo}*`]),
        `• Tanggal: ${meta.tanggalTxt}`,
        `• Status: *${meta.statusTxt}*`,
        "",
        "*Rincian Pesanan:*"
    ];

    (rec.items || []).forEach((it, idx) => {
        const parts = resolveInvKwtItemParts(it);
        const p = calculateInvKwtItemPricing(it);
        const detailPart = parts.detail ? ` (${parts.detail})` : "";
        if (p.diskonNominal > 0) {
            lines.push(`${idx + 1}. *${parts.nama}*${detailPart} — ${p.jumlah}x @ ${formatRupiah(p.hargaSatuan)} | Diskon: ${formatInvKwtDiscountLabel(it)} -> *${formatRupiah(p.hargaTotal)}*`);
        } else {
            lines.push(`${idx + 1}. *${parts.nama}*${detailPart} — ${p.jumlah}x (${formatRupiah(p.hargaTotal)})`);
        }
    });

    lines.push("");
    if (summary.hasDiscount) {
        lines.push(
            `• Subtotal Asli: ${formatRupiah(summary.subtotalAsli)}`,
            `• Total Diskon: -${formatRupiah(summary.totalDiskon)}`
        );
    }
    lines.push(
        `*TOTAL: ${formatRupiah(finalTotal)}*`,
        `_Terbilang: # ${terbilang} #_`
    );

    const linkLines = formatPdfLinksBlockWa(pdfLinkOrList);
    if (linkLines.length) {
        lines.push(...linkLines);
    }

    lines.push(
        "",
        "Terima kasih atas kepercayaan Anda.",
        `Hormat kami, *${signer.nama}* (${signer.jabatan} — ${OFFICIAL_INVKWT_COMPANY.nama})`
    );

    return lines.join("\n");
}

function switchSendInvKwtChannel(channel) {
    const isEmail = channel === "email";
    const panelWa = document.getElementById("send-ik-panel-wa");
    const panelEmail = document.getElementById("send-ik-panel-email");
    const tabWa = document.getElementById("tab-send-wa");
    const tabEmail = document.getElementById("tab-send-email");

    if (panelWa) panelWa.classList.toggle("d-none", isEmail);
    if (panelEmail) panelEmail.classList.toggle("d-none", !isEmail);
    if (tabWa) {
        tabWa.classList.toggle("btn-success", !isEmail);
        tabWa.classList.toggle("btn-outline-success", isEmail);
    }
    if (tabEmail) {
        tabEmail.classList.toggle("btn-primary", isEmail);
        tabEmail.classList.toggle("btn-outline-primary", !isEmail);
    }
}

function refreshSendInvKwtContent() {
    const id = (document.getElementById("send-ik-id") || {}).value;
    const rec = AppState.dbInvKwt.find(x => String(x.id) === String(id));
    if (!rec) return;

    const docType = ((document.getElementById("send-ik-doctype") || {}).value) || "all_3";
    const meta = getDocTypeMetaInvKwt(rec, docType);

    const waTextEl = document.getElementById("send-ik-wa-text");
    if (waTextEl) waTextEl.value = buildInvKwtWhatsAppMessage(rec, docType);

    const subjEl = document.getElementById("send-ik-subject");
    if (subjEl) {
        subjEl.value = docType === "all_3"
            ? `Dokumen Lengkap Invoice (${rec.noInvoice}) & Kwitansi (${rec.noKwitansi}) — ${OFFICIAL_INVKWT_COMPANY.nama}`
            : `${meta.docLabel} ${meta.docNo} — ${OFFICIAL_INVKWT_COMPANY.nama}`;
    }

    const noteEl = document.getElementById("send-ik-email-note");
    if (noteEl) {
        noteEl.value = docType === "all_3"
            ? `Bersama email ini kami kirimkan sekaligus 3 dokumen resmi terpisah (Invoice/Faktur ${rec.noInvoice}, Kwitansi Pembayaran ${rec.noKwitansi}, dan Kwitansi v2 dengan 3 Tanda Tangan) atas transaksi Anda bersama ${OFFICIAL_INVKWT_COMPANY.nama}. Ketiga dokumen terlampir dalam format PDF.`
            : `Bersama email ini kami kirimkan ${meta.docLabel} nomor ${meta.docNo} atas transaksi Anda bersama ${OFFICIAL_INVKWT_COMPANY.nama}. Dokumen resmi terlampir dalam format PDF.`;
    }
}

function openModalKirimInvKwt(id, defaultChannel = "email", defaultDocType = "") {
    const rec = AppState.dbInvKwt.find(x => String(x.id) === String(id));
    if (!rec) return;

    const idEl = document.getElementById("send-ik-id");
    if (idEl) idEl.value = rec.id;

    const resolvedDocType = (defaultDocType === "all_3" || defaultDocType === "invoice" || defaultDocType === "kwitansi" || defaultDocType === "kwitansi_v2")
        ? defaultDocType
        : "all_3";

    const dtSel = document.getElementById("send-ik-doctype");
    if (dtSel) dtSel.value = resolvedDocType;

    const waPhoneEl = document.getElementById("send-ik-wa-phone");
    if (waPhoneEl) waPhoneEl.value = rec.noHp || "";

    const mailEl = document.getElementById("send-ik-email");
    if (mailEl) mailEl.value = rec.email || "";

    const infoBox = document.getElementById("send-ik-buyer-info");
    if (infoBox) {
        const sendSummary = computeInvKwtSummary(rec.items, rec.grandTotal);
        infoBox.innerHTML = `
            <div class="d-flex justify-content-between align-items-center flex-wrap gap-2">
                <div>
                    <b>${escapeHtml(rec.namaPembeli)}</b>${rec.instansi ? ` <span class="text-primary fw-semibold">(${escapeHtml(rec.instansi)})</span>` : ""}
                    <div class="text-muted">HP/WA: <b>${escapeHtml(rec.noHp || "-")}</b> &bull; Email: <b>${escapeHtml(rec.email || "Belum diisi (isi di bawah)")}</b></div>
                </div>
                <div class="text-end">
                    <div class="fw-bold text-primary">${formatRupiah(sendSummary.hasDiscount ? sendSummary.grandTotal : rec.grandTotal)}</div>
                    ${sendSummary.hasDiscount ? `<small class="text-danger">Hemat -${formatRupiah(sendSummary.totalDiskon)}</small>` : ""}
                </div>
            </div>`;
    }

    switchSendInvKwtChannel(defaultChannel === "wa" ? "wa" : "email");
    refreshSendInvKwtContent();

    if (AppState.ui.sendDocModal) AppState.ui.sendDocModal.show();
}

function kirimPratinjauDokumenKe(channel) {
    if (!AppState.currentDocPreview || !AppState.currentDocPreview.id) return;
    openModalKirimInvKwt(AppState.currentDocPreview.id, channel, "all_3");
}

function openWaUrlWithPopupFallback(preOpenedWin, waUrl, labelTitle) {
    if (preOpenedWin && !preOpenedWin.closed) {
        try {
            preOpenedWin.location.href = waUrl;
            return;
        } catch (e) {
            // Fall through to SweetAlert link
        }
    }
    const opened = typeof window !== "undefined" && typeof window.open === "function"
        ? window.open(waUrl, "_blank", "noopener,noreferrer")
        : null;
    if (!opened && typeof Swal !== "undefined") {
        Swal.fire({
            icon: "success",
            title: labelTitle || "Siap Dikirim ke WhatsApp",
            html: `<p class="small mb-3">Klik tombol di bawah untuk langsung membuka chat WhatsApp pembeli:</p>
                   <a href="${escapeHtml(waUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-success fw-bold px-4">
                       <i class="fa-brands fa-whatsapp me-1"></i> Buka WhatsApp Pembeli
                   </a>`,
            showConfirmButton: false,
            showCloseButton: true
        });
    }
}

async function generateInvKwtPdfBatch(rec, docType) {
    const specs = resolveSendDocSpecsInvKwt(docType);
    const results = [];
    for (let i = 0; i < specs.length; i++) {
        const sp = specs[i];
        const pdfRes = await generateInvKwtPdfObject(rec, sp.type);
        if (!pdfRes) {
            throw new Error("Library pembuat PDF (jsPDF) belum termuat. Silakan muat ulang halaman.");
        }
        results.push({
            docType: sp.type,
            label: sp.label,
            doc: pdfRes.doc,
            fileName: pdfRes.fileName
        });
    }
    return results;
}

async function submitKirimInvKwtWA() {
    const id = (document.getElementById("send-ik-id") || {}).value;
    const rec = AppState.dbInvKwt.find(x => String(x.id) === String(id));
    if (!rec) return;

    const rawPhone = ((document.getElementById("send-ik-wa-phone") || {}).value || "").trim();
    const waPhone = normalizePhone(rawPhone);
    if (!waPhone || waPhone.length < 9) {
        Swal.fire("Nomor WA Invalid", "Masukkan nomor WhatsApp pembeli yang valid (minimal 9 digit).", "warning");
        return;
    }

    const docType = ((document.getElementById("send-ik-doctype") || {}).value) || "all_3";
    const mode = ((document.getElementById("send-ik-wa-mode") || {}).value) || "link_drive";
    const customMsg = ((document.getElementById("send-ik-wa-text") || {}).value || "").trim() || buildInvKwtWhatsAppMessage(rec, docType);

    if (mode === "text_only") {
        const waUrl = `https://wa.me/${waPhone}?text=${encodeURIComponent(customMsg)}`;
        window.open(waUrl, "_blank", "noopener,noreferrer");
        return;
    }

    // Buka tab WA lebih dulu saat klik sinkron agar tidak diblokir popup blocker browser HP/Desktop
    let pendingWin = null;
    if (mode === "link_drive" && typeof window !== "undefined" && typeof window.open === "function") {
        pendingWin = window.open("", "_blank");
        if (pendingWin && pendingWin.document) {
            try {
                pendingWin.document.write("<p style='font-family:Arial,sans-serif;padding:24px;'>Sedang menyiapkan file PDF &amp; link unduhan resmi, harap tunggu sebentar...</p>");
            } catch (e) {
                // Abaikan cross-origin issue bila ada
            }
        }
    }

    const loadBtn = mulaiLoadingBtn("btnSendInvKwtWA", `<i class="fa-brands fa-whatsapp me-1"></i> Buka WhatsApp &amp; Kirim ke Pembeli`);
    try {
        const pdfBatch = await generateInvKwtPdfBatch(rec, docType);

        if (mode === "link_drive") {
            let linkLines = [];
            if (pdfBatch.length === 1) {
                const upRes = await gasAPI_POST({
                    action: "uploadInvKwtPdfToDrive",
                    auth: AppState.currentUser,
                    pdfData: {
                        pdfBase64: pdfBatch[0].doc.output("datauristring"),
                        fileName: pdfBatch[0].fileName
                    }
                });
                stopLoadingBtn(loadBtn);

                if (!upRes || upRes.status !== "success" || !upRes.viewUrl) {
                    if (pendingWin && !pendingWin.closed) pendingWin.close();
                    Swal.fire("Gagal Upload PDF", (upRes && upRes.message) || "Gagal membuat link PDF di Google Drive.", "error");
                    return;
                }
                linkLines = formatPdfLinksBlockWa(upRes.viewUrl);
            } else {
                const upBatch = await gasAPI_POST({
                    action: "uploadInvKwtPdfBatchToDrive",
                    auth: AppState.currentUser,
                    batchData: {
                        files: pdfBatch.map(p => ({
                            docType: p.docType,
                            label: p.label,
                            pdfBase64: p.doc.output("datauristring"),
                            fileName: p.fileName
                        }))
                    }
                });
                stopLoadingBtn(loadBtn);

                if (!upBatch || upBatch.status !== "success" || !Array.isArray(upBatch.files) || upBatch.files.length === 0) {
                    if (pendingWin && !pendingWin.closed) pendingWin.close();
                    Swal.fire("Gagal Upload PDF", (upBatch && upBatch.message) || "Gagal membuat link 3 file PDF di Google Drive.", "error");
                    return;
                }
                linkLines = formatPdfLinksBlockWa(upBatch.files);
            }

            const finalMsg = `${customMsg}\n${linkLines.join("\n")}`;
            const waUrl = `https://wa.me/${waPhone}?text=${encodeURIComponent(finalMsg)}`;
            openWaUrlWithPopupFallback(
                pendingWin,
                waUrl,
                pdfBatch.length > 1 ? `${pdfBatch.length} Link PDF Berhasil Dibuat!` : "Link PDF Berhasil Dibuat!"
            );
            return;
        }

        // Mode file_direct: Bagikan semua file PDF via Web Share API (HP), atau unduh semua file + buka 1 chat WA
        const pdfFiles = [];
        if (typeof File !== "undefined") {
            pdfBatch.forEach(p => {
                const buf = p.doc.output("arraybuffer");
                const blob = new Blob([buf], { type: "application/pdf" });
                pdfFiles.push(new File([blob], p.fileName, { type: "application/pdf" }));
            });
        }

        if (pdfFiles.length > 0 && typeof navigator !== "undefined" && navigator.canShare && navigator.canShare({ files: pdfFiles })) {
            stopLoadingBtn(loadBtn);
            try {
                await navigator.share({
                    files: pdfFiles,
                    title: pdfBatch.length > 1 ? `3 Dokumen Resmi ${rec.noKwitansi}` : pdfFiles[0].name,
                    text: customMsg
                });
                return;
            } catch (shareErr) {
                if (shareErr && shareErr.name === "AbortError") return;
                // Fallback ke unduh PDF + buka chat wa.me
            }
        }

        for (let i = 0; i < pdfBatch.length; i++) {
            pdfBatch[i].doc.save(pdfBatch[i].fileName);
            if (i < pdfBatch.length - 1) {
                await new Promise(resolve => setTimeout(resolve, 220));
            }
        }
        stopLoadingBtn(loadBtn);

        const downloadedNames = pdfBatch.map(p => `<b>${escapeHtml(p.fileName)}</b>`).join(", ");
        const waUrl = `https://wa.me/${waPhone}?text=${encodeURIComponent(customMsg)}`;
        const opened = typeof window.open === "function" ? window.open(waUrl, "_blank", "noopener,noreferrer") : null;
        Swal.fire({
            icon: "info",
            title: `${pdfBatch.length} File PDF Diunduh & Chat WA Dibuka`,
            html: `<p class="small mb-2">File ${downloadedNames} sudah terunduh ke perangkat Anda. Tinggal tarik/lampirkan sekaligus ke chat WhatsApp pembeli yang terbuka.</p>` +
                  (!opened ? `<a href="${escapeHtml(waUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-success btn-sm fw-bold"><i class="fa-brands fa-whatsapp me-1"></i> Buka Chat WA Pembeli</a>` : ""),
            confirmButtonText: "OK"
        });
    } catch (err) {
        stopLoadingBtn(loadBtn);
        if (pendingWin && !pendingWin.closed) pendingWin.close();
        Swal.fire("Gagal", err.message || "Terjadi kesalahan saat menyiapkan dokumen WhatsApp.", "error");
    }
}

async function submitKirimInvKwtEmail() {
    const id = (document.getElementById("send-ik-id") || {}).value;
    const rec = AppState.dbInvKwt.find(x => String(x.id) === String(id));
    if (!rec) return;

    const toEmail = ((document.getElementById("send-ik-email") || {}).value || "").trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(toEmail)) {
        Swal.fire("Email Tidak Valid", "Masukkan alamat email pembeli yang benar (mis. nama@domain.com).", "warning");
        return;
    }

    const docType = ((document.getElementById("send-ik-doctype") || {}).value) || "all_3";
    const subject = ((document.getElementById("send-ik-subject") || {}).value || "").trim();
    const messageNote = ((document.getElementById("send-ik-email-note") || {}).value || "").trim();
    const attachPdf = Boolean((document.getElementById("send-ik-attach-pdf") || { checked: true }).checked);

    const meta = getDocTypeMetaInvKwt(rec, docType);
    const signer = getSignerInfo(rec.penandaTangan);
    const loadBtn = mulaiLoadingBtn("btnSendInvKwtEmail", `<i class="fa-solid fa-paper-plane me-1"></i> Kirim Email ke Pembeli Sekarang`);

    try {
        let attachmentsList = [];
        let primaryPdfBase64 = "";
        let primaryFileName = "";
        if (attachPdf) {
            const pdfBatch = await generateInvKwtPdfBatch(rec, docType);
            attachmentsList = pdfBatch.map(p => ({
                pdfBase64: p.doc.output("datauristring"),
                fileName: p.fileName
            }));
            if (attachmentsList.length > 0) {
                primaryPdfBase64 = attachmentsList[0].pdfBase64;
                primaryFileName = attachmentsList[0].fileName;
            }
        }

        const mailSummary = computeInvKwtSummary(rec.items, rec.grandTotal);
        const mailFinalTotal = mailSummary.hasDiscount ? mailSummary.grandTotal : parseNumberSafe(rec.grandTotal);

        const docInfo = {
            docType: docType,
            docNo: meta.docNo,
            tanggalTxt: meta.tanggalTxt,
            statusTxt: meta.statusTxt,
            namaPembeli: rec.namaPembeli,
            instansi: rec.instansi || "",
            subtotalAsli: mailSummary.subtotalAsli,
            totalDiskon: mailSummary.totalDiskon,
            grandTotal: mailFinalTotal,
            terbilang: formatTerbilangRupiah(mailFinalTotal),
            signerName: signer.nama,
            signerRole: signer.jabatan,
            items: (rec.items || []).map(it => {
                const parts = resolveInvKwtItemParts(it);
                const p = calculateInvKwtItemPricing(it);
                return {
                    nama: parts.nama,
                    detail: parts.detail || "",
                    qty: p.jumlah,
                    hargaSatuan: p.hargaSatuan,
                    diskonTipe: p.diskonTipe,
                    diskonNilai: p.diskonNilai,
                    diskonNominal: p.diskonNominal,
                    subtotal: p.subtotal,
                    hargaTotal: p.hargaTotal
                };
            })
        };

        const res = await gasAPI_POST({
            action: "sendInvoiceKwitansiEmail",
            auth: AppState.currentUser,
            mailData: {
                invId: rec.id,
                toEmail: toEmail,
                subject: subject || `${meta.docLabel} ${meta.docNo}`,
                messageNote: messageNote,
                pdfBase64: primaryPdfBase64,
                fileName: primaryFileName,
                attachmentsList: attachmentsList,
                docInfo: docInfo
            }
        });

        stopLoadingBtn(loadBtn);
        if (res && res.status === "success") {
            if (AppState.ui.sendDocModal) AppState.ui.sendDocModal.hide();
            const countTxt = res.attachedCount > 1
                ? `(dengan ${res.attachedCount} lampiran PDF terpisah)`
                : (res.attachedPdf ? "(dengan lampiran PDF)" : "");
            Swal.fire({
                icon: "success",
                title: "Email Terkirim!",
                text: `${meta.docLabel} ${countTxt} berhasil dikirim ke ${res.toEmail}.`,
                timer: 2600,
                showConfirmButton: false
            });
        } else {
            Swal.fire("Gagal Kirim Email", (res && res.message) || "Email gagal dikirim.", "error");
        }
    } catch (err) {
        stopLoadingBtn(loadBtn);
        Swal.fire("Error", err.message || "Gagal terhubung ke server email.", "error");
    }
}
