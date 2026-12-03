// ============================================================
// FPSTORE — Fitur Pembeli: Wishlist, Bandingkan Paket,
//           Lacak Pesanan, FAQ Dinamis & SEO / Open Graph
// ============================================================

// ------------------------------------------------------------
// 1. WISHLIST (FAVORIT) & BANDINGKAN PAKET (MAKS 3 PRODUK)
// ------------------------------------------------------------
function loadWishlistStorage() {
    try {
        const raw = localStorage.getItem("faryWishlist");
        if (raw) {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) {
                AppState.wishlist = parsed.map(String);
            }
        }
    } catch (e) {
        AppState.wishlist = [];
    }
    updateWishlistCounters();
}

function saveWishlistStorage() {
    try {
        localStorage.setItem("faryWishlist", JSON.stringify(AppState.wishlist));
    } catch (e) {
        // Abaikan
    }
    updateWishlistCounters();
}

function isWishlisted(prodId) {
    return AppState.wishlist.indexOf(String(prodId)) > -1;
}

function toggleWishlist(prodId) {
    const id = String(prodId || "");
    if (!id) return;

    const idx = AppState.wishlist.indexOf(id);
    if (idx > -1) {
        AppState.wishlist.splice(idx, 1);
    } else {
        AppState.wishlist.push(id);
    }
    saveWishlistStorage();

    // Jika filter wishlist sedang aktif dan daftar menjadi kosong, kembalikan ke semua produk
    if (AppState.onlyWishlistFilter && AppState.wishlist.length === 0) {
        AppState.onlyWishlistFilter = false;
    }

    applyCatalogFilters();
    syncDetailWishlistButton();
}

function updateWishlistCounters() {
    const count = AppState.wishlist.length;
    document.querySelectorAll(".wishlist-badge-count").forEach(el => {
        el.textContent = String(count);
    });
    const btnFilter = document.getElementById("btn-filter-wishlist");
    if (btnFilter) {
        btnFilter.classList.toggle("active", AppState.onlyWishlistFilter);
    }
}

function toggleWishlistFilter() {
    if (!AppState.onlyWishlistFilter && AppState.wishlist.length === 0) {
        Swal.fire("Favorit Masih Kosong", "Klik ikon hati pada kartu produk untuk menyimpan aplikasi ke daftar Favorit Anda.", "info");
        return;
    }
    AppState.onlyWishlistFilter = !AppState.onlyWishlistFilter;
    updateWishlistCounters();
    applyCatalogFilters();
}

function syncDetailWishlistButton() {
    const btn = document.getElementById("det-btn-wish");
    if (!btn || !AppState.currentViewedProductId) return;
    const active = isWishlisted(AppState.currentViewedProductId);
    btn.classList.toggle("btn-danger", active);
    btn.classList.toggle("text-white", active);
    btn.classList.toggle("btn-outline-danger", !active);
    btn.innerHTML = active
        ? `<i class="fa-solid fa-heart"></i> Tersimpan`
        : `<i class="fa-regular fa-heart"></i> Favorit`;
}

// Bandingkan Paket
function isCompared(prodId) {
    return AppState.compareList.indexOf(String(prodId)) > -1;
}

function toggleCompare(prodId) {
    const id = String(prodId || "");
    if (!id) return;

    const idx = AppState.compareList.indexOf(id);
    if (idx > -1) {
        AppState.compareList.splice(idx, 1);
    } else {
        if (AppState.compareList.length >= 3) {
            Swal.fire("Maksimal 3 Produk", "Anda dapat membandingkan maksimal 3 aplikasi sekaligus.", "info");
            return;
        }
        AppState.compareList.push(id);
    }

    updateCompareBar();
    applyCatalogFilters();
}

function clearCompare() {
    AppState.compareList = [];
    updateCompareBar();
    applyCatalogFilters();
}

function updateCompareBar() {
    const bar = document.getElementById("compareFloatingBar");
    const countEl = document.getElementById("compare-count-text");
    if (!bar || !countEl) return;

    const len = AppState.compareList.length;
    if (len > 0) {
        countEl.textContent = `${len} produk dipilih`;
        bar.classList.remove("d-none");
    } else {
        bar.classList.add("d-none");
    }
}

function bukaModalCompare() {
    if (AppState.compareList.length < 2) {
        Swal.fire("Pilih Minimal 2 Produk", "Tambahkan minimal 2 aplikasi menggunakan ikon timbangan pada kartu produk untuk membandingkan.", "info");
        return;
    }

    const container = document.getElementById("compare-table-container");
    if (!container) return;

    const items = AppState.compareList
        .map(id => AppState.dbProducts.find(p => p.id === id))
        .filter(Boolean);

    if (items.length < 2) return;

    const renderCells = fn => items.map(p => `<td>${fn(p)}</td>`).join("");

    container.innerHTML = `
        <table class="table table-bordered compare-table align-middle mb-0" style="font-size:0.88rem;">
            <tbody>
                <tr>
                    <th>Produk</th>
                    ${renderCells(p => {
                        const foto = sanitizeUrl(p.fotoUrl) || APP_CONFIG.PLACEHOLDER_IMG;
                        return `
                            <div class="text-center">
                                <img src="${escapeHtml(foto)}" alt="${escapeHtml(p.nama)}" style="height:90px;object-fit:contain;" class="mb-2">
                                <h6 class="fw-bold text-dark mb-1">${escapeHtml(p.nama)}</h6>
                                <button type="button" class="btn btn-sm btn-link text-danger p-0" onclick="toggleCompare('${escapeHtml(p.id)}'); bukaModalCompare();">Hapus</button>
                            </div>`;
                    })}
                </tr>
                <tr>
                    <th>Kategori</th>
                    ${renderCells(p => `<span class="badge bg-primary-subtle text-primary">${escapeHtml(p.kategori || "Umum")}</span>`)}
                </tr>
                <tr>
                    <th>Harga Mulai</th>
                    ${renderCells(p => `<span class="fw-bold text-primary fs-6">${formatRupiah(getLowestProductPrice(p))}</span>`)}
                </tr>
                <tr>
                    <th>Pilihan Varian</th>
                    ${renderCells(p => {
                        const opts = parseProductOptions(p);
                        if (!opts.length) return `<span class="text-muted">Harga Tunggal (Tanpa Varian Siswa)</span>`;
                        return `<ul class="mb-0 ps-3 small">${opts.map(o => `<li>${escapeHtml(o.nama)}: <b>${formatRupiah(o.harga)}</b></li>`).join("")}</ul>`;
                    })}
                </tr>
                <tr>
                    <th>Rating Pembeli</th>
                    ${renderCells(p => (p.ulasanCount > 0 ? `<span class="text-warning fw-bold">★ ${Number(p.rating).toFixed(1)}</span> <small class="text-muted">(${p.ulasanCount} ulasan)</small>` : `<span class="text-muted small">Belum ada ulasan</span>`))}
                </tr>
                <tr>
                    <th>Ringkasan Fitur</th>
                    ${renderCells(p => `<div class="small text-secondary">${escapeHtml(p.detail || "-")}</div>`)}
                </tr>
                <tr>
                    <th>Uji Coba (Demo)</th>
                    ${renderCells(p => {
                        const demo = sanitizeUrl(p.linkDemo);
                        return demo
                            ? `<a href="${escapeHtml(demo)}" target="_blank" rel="noopener noreferrer" class="btn btn-sm btn-warning fw-bold"><i class="fa-solid fa-laptop-code"></i> Buka Demo</a>`
                            : `<span class="text-muted small">Tidak tersedia</span>`;
                    })}
                </tr>
                <tr>
                    <th>Aksi</th>
                    ${renderCells(p => `
                        <div class="d-grid gap-1">
                            <button type="button" class="btn btn-sm btn-primary fw-bold" onclick="AppState.ui.compareModal.hide(); bukaDetail('${escapeHtml(p.id)}');">Lihat Detail</button>
                        </div>`)}
                </tr>
            </tbody>
        </table>`;

    if (AppState.ui.compareModal) AppState.ui.compareModal.show();
}

// ------------------------------------------------------------
// 2. LACAK STATUS PESANAN & RIWAYAT PESANAN LOKAL
// ------------------------------------------------------------
function loadOrderHistoryStorage() {
    try {
        const raw = localStorage.getItem("faryOrderHistory");
        if (raw) {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) AppState.orderHistory = parsed.slice(0, 10);
        }
    } catch (e) {
        AppState.orderHistory = [];
    }
}

function simpanRiwayatPesananLokal(entry) {
    if (!entry || !entry.id) return;
    AppState.orderHistory = [entry].concat(
        AppState.orderHistory.filter(x => x.id !== entry.id)
    ).slice(0, 10);
    try {
        localStorage.setItem("faryOrderHistory", JSON.stringify(AppState.orderHistory));
    } catch (e) {
        // Abaikan
    }
}

function renderRiwayatPesananLokal() {
    const box = document.getElementById("local-order-history");
    if (!box) return;

    if (!AppState.orderHistory.length) {
        box.innerHTML = `<p class="text-muted small mb-0">Belum ada riwayat pesanan yang tersimpan di perangkat ini.</p>`;
        return;
    }

    box.innerHTML = AppState.orderHistory
        .map((h, idx) => `
            <div class="d-flex justify-content-between align-items-center border rounded-3 p-2 mb-2 bg-white">
                <div>
                    <div class="fw-bold text-primary small">${escapeHtml(h.id)}</div>
                    <div class="text-muted" style="font-size:0.75rem;">${escapeHtml(h.tanggal || "")} &bull; ${formatRupiah(h.total || 0)}</div>
                </div>
                <button type="button" class="btn btn-sm btn-outline-primary fw-bold" data-track-hist="${idx}">
                    Cek Status
                </button>
            </div>`)
        .join("");
}

function isiLacakDariRiwayat(idx) {
    const item = AppState.orderHistory[idx];
    if (!item) return;
    document.getElementById("track-order-id").value = item.id || "";
    document.getElementById("track-order-wa").value = item.wa || "";
    cekStatusPesanan();
}

function cekStatusPesanan(e) {
    if (e) e.preventDefault();

    const orderId = document.getElementById("track-order-id").value.trim();
    const wa = document.getElementById("track-order-wa").value.trim();
    const resultBox = document.getElementById("track-result-box");

    if (!orderId || !wa) {
        Swal.fire("Data Belum Lengkap", "Masukkan ID Pesanan (contoh: ORD-...) dan Nomor WhatsApp saat memesan.", "warning");
        return;
    }

    const loadBtn = mulaiLoadingBtn("btn-cek-pesanan", `<i class="fa-solid fa-magnifying-glass"></i> Lacak Pesanan`);
    resultBox.innerHTML = `<div class="text-center py-4"><i class="fa-solid fa-spinner fa-spin fa-2x text-primary"></i><p class="text-muted mt-2 mb-0">Mencari data pesanan...</p></div>`;

    gasAPI_POST({ action: "trackOrder", orderId: orderId, wa: wa })
        .then(res => {
            stopLoadingBtn(loadBtn);
            if (!res || res.status !== "success" || !res.order) {
                resultBox.innerHTML = `<div class="alert alert-warning border mb-0"><i class="fa-solid fa-circle-exclamation me-1"></i> ${escapeHtml((res && res.message) || "Pesanan tidak ditemukan.")}</div>`;
                return;
            }

            const ord = res.order;
            AppState.lastTrackedOrder = ord;

            const st = ord.overallStatus || "Pending";
            let stepperHtml = "";
            if (st === "Batal") {
                stepperHtml = `
                    <div class="alert alert-danger text-center fw-bold my-3">
                        <i class="fa-solid fa-ban me-1"></i> Pesanan ini berstatus DIBATALKAN
                    </div>`;
            } else {
                const step1Class = st === "Pending" ? "active" : "done";
                const step2Class = st === "Proses" ? "active" : (st === "Selesai" ? "done" : "");
                const step3Class = st === "Selesai" ? "done" : "";

                stepperHtml = `
                    <div class="track-stepper">
                        <div class="track-step ${step1Class}">
                            <div class="track-step-circle"><i class="fa-solid fa-receipt"></i></div>
                            <div class="track-step-label">Pending / Tercatat</div>
                        </div>
                        <div class="track-step ${step2Class}">
                            <div class="track-step-circle"><i class="fa-solid fa-gears"></i></div>
                            <div class="track-step-label">Sedang Diproses</div>
                        </div>
                        <div class="track-step ${step3Class}">
                            <div class="track-step-circle"><i class="fa-solid fa-circle-check"></i></div>
                            <div class="track-step-label">Selesai / Terkirim</div>
                        </div>
                    </div>`;
            }

            const itemsHtml = (ord.items || [])
                .map(it => `
                    <tr>
                        <td>${escapeHtml(it.nama)}</td>
                        <td class="text-center">${it.qty}</td>
                        <td class="text-end">${formatRupiah(it.harga)}</td>
                        <td class="text-end fw-semibold">${formatRupiah(it.subtotal)}</td>
                    </tr>`)
                .join("");

            const waAdmin = normalizePhone(AppState.appSettings.wa);
            const followUpUrl = waAdmin
                ? `https://wa.me/${waAdmin}?text=${encodeURIComponent(`Halo Admin, saya ingin menanyakan status pesanan dengan ID: ${ord.id} atas nama ${ord.nama}.`)}`
                : "";

            resultBox.innerHTML = `
                <div class="card border rounded-4 shadow-sm p-3 p-md-4 bg-white">
                    <div class="d-flex justify-content-between align-items-start flex-wrap gap-2 border-bottom pb-3">
                        <div>
                            <span class="text-muted small d-block">ID Pesanan</span>
                            <h5 class="fw-bold text-primary mb-0">${escapeHtml(ord.id)}</h5>
                            <small class="text-muted">${escapeHtml(ord.tanggal)}</small>
                        </div>
                        <div class="text-md-end">
                            <div class="fw-bold text-dark">${escapeHtml(ord.nama)}</div>
                            ${ord.instansi ? `<div class="small text-secondary">${escapeHtml(ord.instansi)}</div>` : ""}
                            <div class="small text-muted">${escapeHtml(ord.kota)} &bull; ${escapeHtml(ord.waMasked)}</div>
                        </div>
                    </div>

                    ${stepperHtml}

                    <div class="table-responsive mb-3">
                        <table class="table table-sm table-bordered align-middle mb-0" style="font-size:0.88rem;">
                            <thead class="table-light">
                                <tr>
                                    <th>Produk / Paket</th>
                                    <th class="text-center" style="width:60px;">Qty</th>
                                    <th class="text-end">Harga</th>
                                    <th class="text-end">Subtotal</th>
                                </tr>
                            </thead>
                            <tbody>${itemsHtml}</tbody>
                        </table>
                    </div>

                    <div class="text-end mb-3">
                        <div class="small text-muted">Subtotal: <b>${formatRupiah(ord.subtotalBeforeDiscount)}</b></div>
                        ${ord.discountAmount > 0 ? `<div class="small text-danger">Diskon ${ord.voucherCode ? `(${escapeHtml(ord.voucherCode)})` : ""}: <b>-${formatRupiah(ord.discountAmount)}</b></div>` : ""}
                        <h5 class="fw-bold text-dark mt-1 mb-0">Total Bayar: <span class="text-primary">${formatRupiah(ord.grandTotal)}</span></h5>
                    </div>

                    <div class="d-flex flex-wrap gap-2 justify-content-end border-top pt-3">
                        <button type="button" class="btn btn-outline-primary fw-bold btn-sm px-3" onclick="unduhInvoicePesanan()">
                            <i class="fa-solid fa-file-pdf me-1"></i> Unduh Invoice PDF
                        </button>
                        ${followUpUrl ? `<a href="${escapeHtml(followUpUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-success fw-bold btn-sm px-3"><i class="fa-brands fa-whatsapp me-1"></i> Konfirmasi ke Admin</a>` : ""}
                    </div>
                </div>`;
        })
        .catch(err => {
            stopLoadingBtn(loadBtn);
            resultBox.innerHTML = `<div class="alert alert-danger">${escapeHtml(err.message || "Gagal menghubungi server.")}</div>`;
        });
}

// ------------------------------------------------------------
// 3. FAQ & PANDUAN LAYANAN PURNA JUAL
// ------------------------------------------------------------
const DEFAULT_FAQ_ITEMS = [
    {
        q: "Apakah saya harus menyewa hosting atau server VPS bulanan lagi?",
        a: "Tidak perlu. Sebagian besar aplikasi di Farypin Store berbasis ekosistem cloud Google Workspace (Google Apps Script & Google Sheets/Drive), sehingga dapat berjalan stabil 24 jam tanpa biaya sewa hosting atau VPS bulanan."
    },
    {
        q: "Bagaimana sistem pembelian & masa aktif lisensinya?",
        a: "Pembelian bersifat sekali bayar (one-time payment) sesuai kapasitas paket siswa/pengguna yang dipilih, tanpa biaya langganan bulanan tersembunyi."
    },
    {
        q: "Apakah sekolah/instansi bisa mencetak Surat Penawaran Harga (PDF) untuk pengajuan anggaran BOS/Desa?",
        a: "Sangat bisa! Anda dapat langsung menekan tombol 'Buat Penawaran PDF' pada halaman detail produk atau di dalam Keranjang Belanja untuk mengunduh Surat Penawaran Harga resmi ber-kop PT Farypin Inovasi Teknologi."
    },
    {
        q: "Apakah dibantu proses instalasi jika kami belum paham teknis?",
        a: "Ya, setiap pembelian dilengkapi video tutorial langkah-demi-langkah yang sangat mudah diikuti, serta dukungan teknis langsung dari tim CS kami melalui WhatsApp hingga aplikasi siap digunakan."
    },
    {
        q: "Bagaimana garansi purna jual jika ditemukan kendala atau bug?",
        a: "Kami memberikan garansi perbaikan penuh apabila terdapat kendala fungsi bawaan aplikasi. Anda juga dapat memesan penyesuaian fitur (aplikasi custom) sesuai kebutuhan instansi Anda."
    }
];

function getActiveFaqList() {
    const raw = AppState.appSettings && AppState.appSettings.faqJson;
    if (raw) {
        try {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed) && parsed.length > 0) {
                return parsed.filter(item => item && item.q && item.a);
            }
        } catch (e) {
            // Fallback ke default
        }
    }
    return DEFAULT_FAQ_ITEMS;
}

function renderFAQSection() {
    const container = document.getElementById("faqAccordion");
    if (!container) return;

    const list = getActiveFaqList();
    container.innerHTML = list
        .map((item, idx) => `
            <div class="accordion-item">
                <h3 class="accordion-header" id="faq-head-${idx}">
                    <button class="accordion-button ${idx === 0 ? "" : "collapsed"}" type="button" data-bs-toggle="collapse"
                        data-bs-target="#faq-col-${idx}" aria-expanded="${idx === 0 ? "true" : "false"}" aria-controls="faq-col-${idx}">
                        ${escapeHtml(item.q)}
                    </button>
                </h3>
                <div id="faq-col-${idx}" class="accordion-collapse collapse ${idx === 0 ? "show" : ""}"
                    aria-labelledby="faq-head-${idx}" data-bs-parent="#faqAccordion">
                    <div class="accordion-body text-secondary" style="font-size:0.94rem;line-height:1.65;">
                        ${escapeHtml(item.a)}
                    </div>
                </div>
            </div>`)
        .join("");
}

// ------------------------------------------------------------
// 4. DYNAMIC SEO META TAGS, OPEN GRAPH & SCHEMA.ORG JSON-LD
// ------------------------------------------------------------
function setMetaTag(selector, attrName, value) {
    const el = document.querySelector(selector);
    if (el && value) el.setAttribute(attrName, value);
}

function updateProductMetaAndSchema(product) {
    if (!product) return;
    const storeName = AppState.appSettings.namaTokoNav || "Farypin Store";
    const price = getLowestProductPrice(product);
    const title = `${product.nama} — ${formatRupiah(price)} | ${storeName}`;
    const desc = product.detail || `Dapatkan aplikasi ${product.nama} resmi di ${storeName}.`;
    const imgUrl = sanitizeUrl(product.fotoUrl) || `${window.location.origin}/logo.png`;
    const pageUrl = `${window.location.origin}${window.location.pathname}?produk=${encodeURIComponent(product.id)}`;

    document.title = title;
    setMetaTag('meta[name="description"]', "content", desc);
    setMetaTag('meta[property="og:title"]', "content", title);
    setMetaTag('meta[property="og:description"]', "content", desc);
    setMetaTag('meta[property="og:image"]', "content", imgUrl);
    setMetaTag('meta[property="og:url"]', "content", pageUrl);
    setMetaTag('link[rel="canonical"]', "href", pageUrl);

    // Inject Schema.org Product JSON-LD untuk Google Rich Results
    let ldScript = document.getElementById("jsonld-product");
    if (!ldScript) {
        ldScript = document.createElement("script");
        ldScript.type = "application/ld+json";
        ldScript.id = "jsonld-product";
        document.head.appendChild(ldScript);
    }

    const schemaObj = {
        "@context": "https://schema.org",
        "@type": "Product",
        name: product.nama,
        description: desc,
        image: [imgUrl],
        category: product.kategori || "Software",
        brand: {
            "@type": "Brand",
            name: AppState.appSettings.profNama || "PT Farypin Inovasi Teknologi"
        },
        offers: {
            "@type": "Offer",
            url: pageUrl,
            priceCurrency: "IDR",
            price: String(price),
            availability: "https://schema.org/InStock"
        }
    };

    if (product.ulasanCount > 0 && product.rating > 0) {
        schemaObj.aggregateRating = {
            "@type": "AggregateRating",
            ratingValue: String(product.rating),
            reviewCount: String(product.ulasanCount)
        };
    }

    ldScript.textContent = JSON.stringify(schemaObj);
}

function resetStoreMetaAndSchema() {
    const storeName = AppState.appSettings.namaTokoNav || "Farypin Store";
    const defaultTitle = `${storeName} — Inovasi Teknologi & Aplikasi Digital`;
    const defaultDesc = AppState.appSettings.heroDeskripsi || "Farypin Store menyediakan berbagai aplikasi pendidikan, instansi, desa, dan sistem informasi sekolah terbaik.";
    const defaultImg = `${window.location.origin}/logo.png`;

    document.title = defaultTitle;
    setMetaTag('meta[name="description"]', "content", defaultDesc);
    setMetaTag('meta[property="og:title"]', "content", defaultTitle);
    setMetaTag('meta[property="og:description"]', "content", defaultDesc);
    setMetaTag('meta[property="og:image"]', "content", defaultImg);
    setMetaTag('meta[property="og:url"]', "content", window.location.origin + window.location.pathname);
    setMetaTag('link[rel="canonical"]', "href", window.location.origin + window.location.pathname);

    const ldScript = document.getElementById("jsonld-product");
    if (ldScript) ldScript.remove();
}
