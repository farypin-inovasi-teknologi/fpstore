// ============================================================
// FPSTORE — Halaman Publik, Katalog, Detail, Ulasan & Share
// ============================================================

// ------------------------------------------------------------
// 1. TICKER PEMBELI TERBARU (AMAN DARI XSS)
// ------------------------------------------------------------
function fetchBuyersTicker() {
    const el = document.getElementById("buyer-ticker");
    if (!el) return;

    gasAPI_GET("getRecentBuyers")
        .then(buyers => {
            if (Array.isArray(buyers) && buyers.length > 0) {
                let tickerHtml = "";
                for (let i = 0; i < buyers.length; i++) {
                    const b = buyers[i];
                    tickerHtml += `Terima kasih Bpk/Ibu <b>${escapeHtml(b.nama)}</b>`;
                    if (b.instansi) tickerHtml += ` (${escapeHtml(b.instansi)})`;
                    if (b.kota) tickerHtml += `, ${escapeHtml(b.kota)}`;
                    tickerHtml += ` telah menggunakan produk kami. &nbsp; &bull; &nbsp; `;
                }
                el.innerHTML = tickerHtml;
            } else {
                el.textContent = "Selamat datang di Farypin Store — Solusi teknologi & aplikasi digital terpercaya.";
            }
        })
        .catch(() => {
            el.textContent = "Selamat datang di Farypin Store — Solusi teknologi & aplikasi digital terpercaya.";
        });
}

// ------------------------------------------------------------
// 2. PENGATURAN TOKO, PROFIL & FOOTER
// ------------------------------------------------------------
function renderPengaturan(settings) {
    try {
        const s = settings || {};
        AppState.appSettings = s;

        const navText = document.getElementById("view-navText");
        if (navText) navText.textContent = s.namaTokoNav || s.profNama || "Farypin Store";

        const navLogo = document.getElementById("view-navLogo");
        if (navLogo) {
            const safeLogo = sanitizeUrl(s.logoToko);
            if (safeLogo) {
                navLogo.src = safeLogo;
                navLogo.style.display = "block";
            } else {
                navLogo.src = "./logo.png";
            }
        }

        const heroJudul = document.getElementById("heroJudul");
        const heroDesk = document.getElementById("heroDeskripsi");
        const heroImgArea = document.getElementById("heroImageArea");
        const promoArea = document.getElementById("promoArea");

        if (heroJudul) heroJudul.textContent = s.heroJudul || "Selamat Datang di Farypin Store";
        if (heroDesk) heroDesk.textContent = s.heroDeskripsi || "Menghadirkan aplikasi digital inovatif untuk pendidikan, sekolah, dan instansi.";

        if (heroImgArea) {
            const safeHero = sanitizeUrl(s.heroImage);
            heroImgArea.innerHTML = safeHero
                ? `<img src="${escapeHtml(safeHero)}" alt="Banner Farypin Store" class="hero-img" loading="eager">`
                : "";
        }

        if (promoArea) {
            promoArea.innerHTML = s.promoText
                ? `<div class="promo-badge">${sanitizeInlineHtml(s.promoText)}</div>`
                : "";
        }

        // Modal Profil Perusahaan
        const setText = (id, val) => {
            const node = document.getElementById(id);
            if (node) node.textContent = val;
        };

        setText("view-profNama", s.profNama || "PT Farypin Inovasi Teknologi");
        setText("view-profRole", s.profRole || "Solusi Aplikasi Digital & Pendidikan");
        setText("view-profDesc", s.profDesc || "Kami mengembangkan berbagai aplikasi digital berbasis cloud untuk pendidikan, sekolah, kantor, dan pemerintahan desa.");
        setText("view-profDomisili", s.domisili || "Indonesia");
        setText("view-profSpesial", s.spesialisasi || "Pengembangan Aplikasi Web & Google Workspace");

        const waMain = normalizePhone(s.wa);
        const profWaEl = document.getElementById("view-profWaText");
        if (profWaEl) {
            profWaEl.innerHTML = waMain
                ? `<a href="https://wa.me/${escapeHtml(waMain)}" target="_blank" rel="noopener noreferrer" class="text-decoration-none fw-bold text-success">+${escapeHtml(waMain)}</a>`
                : "-";
        }

        const profEmailEl = document.getElementById("view-profEmailText");
        if (profEmailEl) {
            profEmailEl.innerHTML = s.email
                ? `<a href="mailto:${escapeHtml(s.email)}" class="text-decoration-none fw-bold">${escapeHtml(s.email)}</a>`
                : "-";
        }

        const profFotoEl = document.getElementById("view-profFoto");
        if (profFotoEl) {
            profFotoEl.src = sanitizeUrl(s.profFoto) || "./logo.png";
        }

        // Footer
        setText("footer-namaToko", s.profNama || "PT Farypin Inovasi Teknologi");
        setText("footer-copyright", s.profNama || "PT Farypin Inovasi Teknologi");
        setText("footer-role", s.profRole || "Menghadirkan inovasi teknologi untuk pendidikan masa depan.");
        setText("footer-domisili", s.domisili || "Indonesia");

        const footerLogo = document.getElementById("footer-logo");
        if (footerLogo) {
            const safeLogo = sanitizeUrl(s.logoToko) || "./logo.png";
            footerLogo.src = safeLogo;
            footerLogo.style.display = "block";
        }

        // Daftar Multi-CS WhatsApp
        let htmlWA = "";
        const csList = [
            { num: normalizePhone(s.wa), label: s.waName1 || "CS 1" },
            { num: normalizePhone(s.wa2), label: s.waName2 || "CS 2" },
            { num: normalizePhone(s.wa3), label: s.waName3 || "CS 3" }
        ];
        csList.forEach(cs => {
            if (cs.num) {
                htmlWA += `<div class="mb-1"><a href="https://wa.me/${escapeHtml(cs.num)}" target="_blank" rel="noopener noreferrer" class="text-decoration-none text-light fw-bold fs-6">+${escapeHtml(cs.num)}</a> <span class="text-info small">(${escapeHtml(cs.label)})</span></div>`;
            }
        });
        const footerWaEl = document.getElementById("footer-wa");
        if (footerWaEl) footerWaEl.innerHTML = htmlWA || "-";

        const footerEmailEl = document.getElementById("footer-email");
        if (footerEmailEl) {
            footerEmailEl.innerHTML = s.email
                ? `<a href="mailto:${escapeHtml(s.email)}" class="text-decoration-none text-light fw-bold fs-6">${escapeHtml(s.email)}</a>`
                : "-";
        }

        // Sosial Media
        let htmlSosmed = "";
        if (s.fb && String(s.fb).trim()) {
            const fbVal = String(s.fb).trim();
            const fbHref = /^https?:\/\//i.test(fbVal) ? fbVal : "https://facebook.com/" + encodeURIComponent(fbVal);
            htmlSosmed += `<a href="${escapeHtml(fbHref)}" class="social-btn" target="_blank" rel="noopener noreferrer"><i class="fa-brands fa-facebook-f"></i> ${escapeHtml(fbVal)}</a>`;
        }
        if (s.ig && String(s.ig).trim()) {
            const igVal = String(s.ig).trim().replace(/^@/, "");
            htmlSosmed += `<a href="https://instagram.com/${encodeURIComponent(igVal)}" class="social-btn" target="_blank" rel="noopener noreferrer"><i class="fa-brands fa-instagram"></i> ${escapeHtml(igVal)}</a>`;
        }
        if (s.yt && String(s.yt).trim()) {
            const ytRaw = String(s.yt).trim();
            const ytName = ytRaw.replace(/^https?:\/\/(www\.)?youtube\.com\/?/i, "") || "YouTube";
            const ytLink = /^https?:\/\//i.test(ytRaw) ? sanitizeUrl(ytRaw) : "https://youtube.com/" + ytRaw;
            if (ytLink) {
                htmlSosmed += `<a href="${escapeHtml(ytLink)}" class="social-btn" target="_blank" rel="noopener noreferrer"><i class="fa-brands fa-youtube text-danger"></i> ${escapeHtml(ytName)}</a>`;
            }
        }
        if (s.tt && String(s.tt).trim()) {
            const ttVal = String(s.tt).trim().replace(/^@/, "");
            htmlSosmed += `<a href="https://tiktok.com/@${encodeURIComponent(ttVal)}" class="social-btn" target="_blank" rel="noopener noreferrer"><i class="fa-brands fa-tiktok"></i> ${escapeHtml(ttVal)}</a>`;
        }

        const boxSosmed = document.getElementById("footer-social");
        if (boxSosmed) boxSosmed.innerHTML = htmlSosmed;

        // Tombol Floating WA
        const btnFloatingWa = document.getElementById("btnWA_floating");
        if (btnFloatingWa) {
            if (waMain) {
                btnFloatingWa.href = `https://wa.me/${waMain}?text=${encodeURIComponent("Halo Admin, saya butuh bantuan mengenai aplikasi di Farypin Store.")}`;
                btnFloatingWa.style.display = "flex";
            } else {
                btnFloatingWa.style.display = "none";
            }
        }

        if (typeof renderFAQSection === "function") {
            renderFAQSection();
        }
    } catch (e) {
        console.error("Error renderPengaturan:", e);
    }
}

function memuatPengaturan() {
    const cachedSettings = localStorage.getItem("farySettings");
    if (cachedSettings) {
        try {
            renderPengaturan(JSON.parse(cachedSettings));
        } catch (e) {
            localStorage.removeItem("farySettings");
        }
    }

    gasAPI_GET("getAppSettings")
        .then(settings => {
            if (settings && !settings.status) {
                localStorage.setItem("farySettings", JSON.stringify(settings));
                renderPengaturan(settings);
            }
        })
        .catch(err => console.error("Gagal muat pengaturan:", err));
}

function bukaProfil() {
    if (AppState.ui.profileModal) {
        AppState.ui.profileModal.show();
    } else {
        window.open(APP_CONFIG.COMPANY_WEBSITE, "_blank", "noopener,noreferrer");
    }
}

// ------------------------------------------------------------
// 3. KATALOG PRODUK, KATEGORI, PENCARIAN & SORTIR
// ------------------------------------------------------------
function fetchProductsFromSheet() {
    const cachedData = localStorage.getItem("faryProducts");
    if (cachedData && AppState.dbProducts.length === 0) {
        try {
            const parsed = JSON.parse(cachedData);
            if (Array.isArray(parsed) && parsed.length > 0) {
                AppState.dbProducts = parsed;
                renderCategoryPills();
                applyCatalogFilters();
                if (typeof syncCartPricesWithCatalog === "function") syncCartPricesWithCatalog();

                if (AppState.initialProductId) {
                    const found = AppState.dbProducts.find(x => x.id === AppState.initialProductId);
                    if (found) {
                        bukaDetail(AppState.initialProductId, false);
                    }
                }
            }
        } catch (e) {
            localStorage.removeItem("faryProducts");
        }
    }

    return gasAPI_GET("getProducts")
        .then(products => {
            if (!Array.isArray(products)) {
                if (AppState.dbProducts.length === 0) {
                    const box = document.getElementById("daftarProduk");
                    if (box) {
                        box.innerHTML = `<div class="alert alert-danger mx-auto text-center w-75" style="grid-column:1/-1;">Gagal mengambil data katalog dari server. Silakan muat ulang halaman.</div>`;
                    }
                }
                return;
            }

            AppState.dbProducts = products;
            try {
                localStorage.setItem("faryProducts", JSON.stringify(products));
            } catch (e) {
                // Abaikan jika kuota localStorage penuh
            }

            renderCategoryPills();
            applyCatalogFilters();
            if (typeof syncCartPricesWithCatalog === "function") syncCartPricesWithCatalog();
            if (typeof renderTableInvKwt === "function") {
                const ikView = document.getElementById("view-admin-invkwt");
                if (ikView && ikView.classList.contains("active")) renderTableInvKwt();
            }

            // Jika sedang membuka produk via link langsung (?produk=ID), pastikan data terbaru tampil
            if (AppState.initialProductId) {
                const cekAda = AppState.dbProducts.find(x => x.id === AppState.initialProductId);
                if (cekAda) {
                    bukaDetail(AppState.initialProductId, false);
                } else {
                    Swal.fire("Produk Tidak Ditemukan", "Produk yang Anda cari sudah tidak tersedia.", "info");
                    navTo("public", { replaceHistory: true });
                }
                AppState.initialProductId = null;
            } else if (AppState.currentViewedProductId && document.getElementById("view-detail").classList.contains("active")) {
                bukaDetail(AppState.currentViewedProductId, false);
            }
        })
        .catch(() => {
            if (AppState.dbProducts.length === 0) {
                const box = document.getElementById("daftarProduk");
                if (box) {
                    box.innerHTML = `<div class="alert alert-danger mx-auto text-center w-75" style="grid-column:1/-1;">Koneksi ke server terputus. Periksa internet Anda lalu muat ulang.</div>`;
                }
            }
        });
}

function renderCategoryPills() {
    const container = document.getElementById("catalog-categories");
    if (!container) return;

    const categories = ["Semua"];
    AppState.dbProducts.forEach(p => {
        const cat = String(p.kategori || "Umum").trim() || "Umum";
        if (categories.indexOf(cat) === -1) categories.push(cat);
    });

    if (categories.indexOf(AppState.selectedCategory) === -1) {
        AppState.selectedCategory = "Semua";
    }

    container.innerHTML = categories
        .map(cat => {
            const activeClass = cat === AppState.selectedCategory ? "active" : "";
            return `<button type="button" class="cat-pill ${activeClass}" data-category="${escapeHtml(cat)}">${escapeHtml(cat)}</button>`;
        })
        .join("");
}

function getFilteredSortedProducts() {
    const keyword = String(AppState.searchQuery || "").trim().toLowerCase();
    const category = AppState.selectedCategory || "Semua";

    const filtered = AppState.dbProducts.filter(p => {
        if (AppState.onlyWishlistFilter && typeof isWishlisted === "function" && !isWishlisted(p.id)) {
            return false;
        }
        const pCat = String(p.kategori || "Umum").trim() || "Umum";
        if (category !== "Semua" && pCat !== category) return false;
        if (!keyword) return true;
        const nama = String(p.nama || "").toLowerCase();
        const detail = String(p.detail || "").toLowerCase();
        return nama.includes(keyword) || detail.includes(keyword) || pCat.toLowerCase().includes(keyword);
    });

    const sorted = filtered.slice();
    if (AppState.sortBy === "price-asc") {
        sorted.sort((a, b) => getLowestProductPrice(a) - getLowestProductPrice(b));
    } else if (AppState.sortBy === "price-desc") {
        sorted.sort((a, b) => getLowestProductPrice(b) - getLowestProductPrice(a));
    } else if (AppState.sortBy === "rating-desc") {
        sorted.sort((a, b) => (parseFloat(b.rating) || 0) - (parseFloat(a.rating) || 0));
    }
    return sorted;
}

function applyCatalogFilters() {
    renderProduk(getFilteredSortedProducts());
}

function renderProduk(produkArray) {
    const container = document.getElementById("daftarProduk");
    if (!container) return;

    if (!Array.isArray(produkArray) || produkArray.length === 0) {
        container.innerHTML = `
            <div style="grid-column: 1/-1; text-align:center;" class="py-5 text-muted">
                <i class="fa-solid fa-box-open fa-2x mb-2"></i>
                <p class="mb-0">Tidak ada produk yang sesuai pencarian atau kategori ini.</p>
            </div>`;
        return;
    }

    let htmlTemplate = "";
    for (let i = 0; i < produkArray.length; i++) {
        const p = produkArray[i];
        const opsiParsed = parseProductOptions(p);
        const hasOpsi = opsiParsed.length > 0;
        const hargaMulai = getLowestProductPrice(p);
        const coretVal = parseNumberSafe(p.hCoret);

        let ribbonHtml = "";
        if (coretVal > hargaMulai && hargaMulai > 0) {
            const persenDisc = Math.floor(((coretVal - hargaMulai) / coretVal) * 100);
            if (persenDisc > 0 && persenDisc < 100) {
                ribbonHtml = `<div class="promo-ribbon">Disc ${persenDisc}%</div>`;
            }
        }

        const kategoriText = String(p.kategori || "").trim();
        const catBadgeHtml = kategoriText && kategoriText !== "Umum"
            ? `<div class="category-badge-card">${escapeHtml(kategoriText)}</div>`
            : "";

        const hargaCoretHtml = coretVal > hargaMulai
            ? `<span class="text-decoration-line-through text-muted" style="font-size:0.75rem;">${formatRupiah(coretVal)}</span>`
            : "";

        const labelMulaiHtml = hasOpsi ? `<small>Mulai</small>` : "";
        const hargaTampilHtml = `<span class="text-primary main-price">${labelMulaiHtml} ${formatRupiah(hargaMulai)}</span>`;

        const rawFoto = sanitizeUrl(p.fotoUrl);
        const foto = rawFoto ? rawFoto.replace("sz=w1000", "sz=w400") : APP_CONFIG.PLACEHOLDER_IMG;

        // Rating jujur: jika ulasan 0 tampilkan badge "Produk Baru", bukan bintang palsu 4.0
        const countVal = parseInt(p.ulasanCount, 10) || 0;
        const ratingVal = parseFloat(p.rating) || 0;
        let starHtml = "";
        if (countVal > 0) {
            starHtml = `<div class="text-warning mb-1" style="font-size: 0.72rem;">`;
            for (let s = 1; s <= 5; s++) {
                if (s <= ratingVal) starHtml += `<i class="fa-solid fa-star"></i>`;
                else if (s - 0.5 <= ratingVal) starHtml += `<i class="fa-solid fa-star-half-stroke"></i>`;
                else starHtml += `<i class="fa-regular fa-star"></i>`;
            }
            starHtml += ` <span class="text-muted ms-1" style="font-size: 0.66rem;">(${ratingVal.toFixed(1)} &bull; ${countVal})</span></div>`;
        } else {
            starHtml = `<div class="mb-1"><span class="badge bg-light text-secondary border" style="font-size:0.64rem; font-weight:600;"><i class="fa-solid fa-sparkles text-warning"></i> Belum ada ulasan</span></div>`;
        }

        const wishActive = typeof isWishlisted === "function" && isWishlisted(p.id);
        const compActive = typeof isCompared === "function" && isCompared(p.id);

        htmlTemplate += `
            <article class="card-custom" data-product-id="${escapeHtml(p.id)}" role="button" tabindex="0" aria-label="Lihat detail ${escapeHtml(p.nama)}">
                <div class="card-img-wrapper">
                    ${ribbonHtml}
                    ${catBadgeHtml}
                    <div class="card-quick-actions">
                        <button type="button" class="btn-card-action ${wishActive ? "wish-active" : ""}" data-wish-id="${escapeHtml(p.id)}" title="${wishActive ? "Hapus dari Favorit" : "Simpan ke Favorit"}" aria-label="Favorit ${escapeHtml(p.nama)}">
                            <i class="${wishActive ? "fa-solid" : "fa-regular"} fa-heart"></i>
                        </button>
                        <button type="button" class="btn-card-action ${compActive ? "compare-active" : ""}" data-compare-id="${escapeHtml(p.id)}" title="Bandingkan Produk" aria-label="Bandingkan ${escapeHtml(p.nama)}">
                            <i class="fa-solid fa-scale-balanced"></i>
                        </button>
                    </div>
                    <img src="${escapeHtml(foto)}" alt="${escapeHtml(p.nama)}" class="card-img-custom" loading="lazy" onerror="this.onerror=null;this.src='${APP_CONFIG.PLACEHOLDER_IMG}';">
                </div>
                <div class="card-body-custom">
                    ${starHtml}
                    <h3 class="card-title-custom">${escapeHtml(p.nama)}</h3>
                    <div class="price-wrapper">
                        ${hargaCoretHtml}
                        ${hargaTampilHtml}
                    </div>
                </div>
                <button type="button" class="btn-add-cart-circle" data-cart-action="${hasOpsi ? "variant" : "direct"}" data-product-id="${escapeHtml(p.id)}" title="Tambah ke Keranjang" aria-label="Tambah ${escapeHtml(p.nama)} ke keranjang">
                    <i class="fa-solid fa-cart-plus"></i>
                </button>
            </article>`;
    }
    container.innerHTML = htmlTemplate;
}

const handleSearchDebounced = debounce(function (val) {
    AppState.searchQuery = String(val || "");
    const publicView = document.getElementById("view-public");
    if (publicView && !publicView.classList.contains("active")) {
        navTo("public");
    }
    applyCatalogFilters();
}, 250);

function cariProduk(val) {
    const clearBtn = document.getElementById("btnClearSearch");
    if (clearBtn) clearBtn.style.display = val ? "block" : "none";
    handleSearchDebounced(val);
}

function clearSearch() {
    const input = document.getElementById("searchInput");
    if (input) input.value = "";
    const clearBtn = document.getElementById("btnClearSearch");
    if (clearBtn) clearBtn.style.display = "none";
    AppState.searchQuery = "";
    applyCatalogFilters();
}

// ------------------------------------------------------------
// 4. DETAIL PRODUK & LIGHTBOX SCREENSHOT
// ------------------------------------------------------------
function bukaDetail(id, pushHistory = true) {
    const p = AppState.dbProducts.find(item => item.id === id);
    if (!p) return;

    AppState.currentViewedProductId = id;

    const detImg = document.getElementById("det-img");
    if (detImg) {
        detImg.src = sanitizeUrl(p.fotoUrl) || APP_CONFIG.PLACEHOLDER_IMG;
        detImg.alt = p.nama || "Foto Produk";
        detImg.onerror = function () {
            this.onerror = null;
            this.src = APP_CONFIG.PLACEHOLDER_IMG;
        };
    }

    document.getElementById("det-nama").textContent = p.nama || "Produk";

    const detCatBadge = document.getElementById("det-kategori");
    if (detCatBadge) {
        const cat = String(p.kategori || "Umum").trim();
        detCatBadge.textContent = cat;
        detCatBadge.classList.toggle("d-none", !cat);
    }

    const coretVal = parseNumberSafe(p.hCoret);
    const hargaMulai = getLowestProductPrice(p);
    document.getElementById("det-harga-coret").textContent = coretVal > hargaMulai ? formatRupiah(coretVal) : "";
    document.getElementById("det-desc-singkat").textContent = p.detail || "";

    // Sanitasi output Quill dengan DOMPurify agar aman dari XSS
    const specEl = document.getElementById("det-desc-lengkap");
    if (specEl) {
        specEl.innerHTML = p.spesifikasi
            ? sanitizeRichHtml(p.spesifikasi)
            : `<p>${escapeHtml(p.detail || "Belum ada spesifikasi lengkap.")}</p>`;
    }

    // Galeri Screenshot (dengan Lightbox in-app)
    const ssGrid = document.getElementById("det-ss-grid");
    const ssContainer = document.getElementById("det-ss-container");
    const validSS = Array.isArray(p.screenshots)
        ? p.screenshots.map(sanitizeUrl).filter(Boolean)
        : [];
    AppState.lightboxImages = validSS.map(url => url.replace("sz=w1000", "sz=w1200"));

    if (validSS.length > 0 && ssGrid && ssContainer) {
        ssGrid.innerHTML = validSS
            .map((url, idx) => `<img src="${escapeHtml(url)}" alt="Tampilan aplikasi ${idx + 1}" class="ss-img" data-ss-index="${idx}" loading="lazy">`)
            .join("");
        ssContainer.classList.remove("d-none");
    } else if (ssContainer) {
        ssContainer.classList.add("d-none");
    }

    // Harga & Tombol Keranjang
    const opsiParsed = parseProductOptions(p);
    const hasOpsi = opsiParsed.length > 0;
    const btnBeli = document.getElementById("det-btn-beli");
    const detHargaAsli = document.getElementById("det-harga-asli");

    if (hasOpsi) {
        detHargaAsli.innerHTML = `<small class="text-muted fs-6">Mulai</small> ${formatRupiah(hargaMulai)}`;
        btnBeli.onclick = () => pilihSiswaPopup(p.id);
    } else {
        detHargaAsli.textContent = formatRupiah(hargaMulai);
        btnBeli.onclick = () => addToCart(p.id);
    }

    // Link Video & Demo (tervalidasi URL-nya)
    const btnVid = document.getElementById("det-btn-vid");
    const safeVid = sanitizeUrl(p.linkVid);
    if (safeVid) {
        btnVid.href = safeVid;
        btnVid.classList.remove("d-none");
    } else {
        btnVid.classList.add("d-none");
    }

    const btnDemo = document.getElementById("det-btn-demo");
    const safeDemo = sanitizeUrl(p.linkDemo);
    if (safeDemo) {
        btnDemo.href = safeDemo;
        btnDemo.classList.remove("d-none");
    } else {
        btnDemo.classList.add("d-none");
    }

    document.getElementById("ulas-prod-id").value = p.id;
    document.getElementById("formUlasan").reset();
    resetBintang();
    loadUlasan(p.id);

    if (typeof syncDetailWishlistButton === "function") syncDetailWishlistButton();
    if (typeof updateProductMetaAndSchema === "function") updateProductMetaAndSchema(p);

    navTo("detail", { pushHistory: pushHistory, productId: p.id });
}

function bukaLightbox(index) {
    if (!AppState.lightboxImages.length || !AppState.ui.lightboxModal) return;
    AppState.lightboxIndex = Math.max(0, Math.min(index, AppState.lightboxImages.length - 1));
    updateLightboxUI();
    AppState.ui.lightboxModal.show();
}

function geserLightbox(delta) {
    if (!AppState.lightboxImages.length) return;
    const len = AppState.lightboxImages.length;
    AppState.lightboxIndex = (AppState.lightboxIndex + delta + len) % len;
    updateLightboxUI();
}

function updateLightboxUI() {
    const img = document.getElementById("lightbox-img");
    const counter = document.getElementById("lightbox-counter");
    if (img) img.src = AppState.lightboxImages[AppState.lightboxIndex] || "";
    if (counter) counter.textContent = `${AppState.lightboxIndex + 1} / ${AppState.lightboxImages.length}`;
}

// ------------------------------------------------------------
// 5. ULASAN & RATING BINTANG
// ------------------------------------------------------------
function initStarRating() {
    const stars = document.querySelectorAll("#star-container i");
    stars.forEach(star => {
        star.addEventListener("click", function () {
            AppState.starVal = parseInt(this.getAttribute("data-val"), 10) || 0;
            const hiddenInput = document.getElementById("ulas-bintang");
            if (hiddenInput) hiddenInput.value = String(AppState.starVal);

            stars.forEach((s, index) => {
                s.classList.toggle("fa-solid", index < AppState.starVal);
                s.classList.toggle("fa-regular", index >= AppState.starVal);
            });
        });
    });
}

function resetBintang() {
    AppState.starVal = 0;
    const hiddenInput = document.getElementById("ulas-bintang");
    if (hiddenInput) hiddenInput.value = "";
    document.querySelectorAll("#star-container i").forEach(s => {
        s.classList.remove("fa-solid");
        s.classList.add("fa-regular");
    });
}

function kirimUlasan(e) {
    e.preventDefault();
    if (AppState.starVal < 1 || AppState.starVal > 5) {
        Swal.fire("Perhatian", "Tolong berikan penilaian bintang terlebih dahulu!", "warning");
        return;
    }

    const btn = document.getElementById("btn-kirim-ulasan");
    const originalHtml = `<i class="fa-solid fa-paper-plane"></i> Kirim Ulasan`;
    btn.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Menyimpan...`;
    btn.disabled = true;

    const dataUlasan = {
        prodId: document.getElementById("ulas-prod-id").value,
        nama: document.getElementById("ulas-nama").value.trim(),
        wa: document.getElementById("ulas-wa").value.trim(),
        kota: document.getElementById("ulas-kota").value.trim(),
        bintang: AppState.starVal,
        komentar: document.getElementById("ulas-teks").value.trim()
    };

    gasAPI_POST({ action: "saveReview", reviewData: dataUlasan })
        .then(res => {
            btn.innerHTML = originalHtml;
            btn.disabled = false;
            if (res && res.status === "success") {
                Swal.fire("Terima Kasih!", "Ulasan Anda berhasil dikirim.", "success");
                document.getElementById("formUlasan").reset();
                resetBintang();
                loadUlasan(dataUlasan.prodId);
                // Segarkan rating rata-rata katalog
                fetchProductsFromSheet();
            } else {
                Swal.fire("Gagal", (res && res.message) || "Ulasan gagal dikirim.", "error");
            }
        })
        .catch(err => {
            btn.innerHTML = originalHtml;
            btn.disabled = false;
            Swal.fire("Error", err.message || "Koneksi ke server gagal.", "error");
        });
}

function loadUlasan(prodId) {
    const container = document.getElementById("list-ulasan");
    if (!container) return;

    container.innerHTML = `<div class="text-center text-muted mt-4"><i class="fa-solid fa-spinner fa-spin fs-3"></i><br>Memuat ulasan...</div>`;

    gasAPI_GET("getReviews", `&prodId=${encodeURIComponent(prodId)}`)
        .then(ulasanArray => {
            if (!Array.isArray(ulasanArray) || ulasanArray.length === 0) {
                container.innerHTML = `<div class="alert alert-secondary text-center border mt-2">Belum ada ulasan untuk produk ini. Jadilah yang pertama memberi ulasan!</div>`;
                return;
            }

            let html = "";
            for (let i = 0; i < ulasanArray.length; i++) {
                const u = ulasanArray[i];
                const bintang = Math.max(0, Math.min(5, parseInt(u.bintang, 10) || 0));
                let starsHtml = "";
                for (let s = 1; s <= 5; s++) {
                    starsHtml += s <= bintang
                        ? `<i class="fa-solid fa-star text-warning"></i>`
                        : `<i class="fa-regular fa-star text-warning"></i>`;
                }

                // Nomor WA sudah disensor dari server; tetap beri fallback aman bila backend lama
                let waTampil = String(u.wa || "");
                if (waTampil && !waTampil.includes("*")) {
                    waTampil = waTampil.length > 6
                        ? waTampil.substring(0, 4) + "****" + waTampil.substring(waTampil.length - 2)
                        : "No WA Disembunyikan";
                }

                html += `
                    <div class="card border mb-3 rounded-4 shadow-sm">
                        <div class="card-body">
                            <div class="d-flex justify-content-between gap-2 mb-2">
                                <div>
                                    <h6 class="fw-bold mb-0 text-dark">
                                        ${escapeHtml(u.nama)}
                                        <span class="badge bg-light border text-dark ms-1 fw-normal">
                                            <i class="fa-solid fa-location-dot"></i> ${escapeHtml(u.kota)}
                                        </span>
                                    </h6>
                                    <small class="text-muted" style="font-size:0.75rem;">${escapeHtml(waTampil)} &bull; ${escapeHtml(u.tanggal)}</small>
                                </div>
                                <div class="fs-6 text-nowrap">${starsHtml}</div>
                            </div>
                            <p class="mb-0 text-secondary" style="font-size:0.9rem; line-height: 1.5; white-space: pre-line;">${escapeHtml(u.komentar)}</p>
                        </div>
                    </div>`;
            }
            container.innerHTML = html;
        })
        .catch(() => {
            container.innerHTML = `<div class="alert alert-danger">Gagal memuat ulasan. Silakan coba lagi.</div>`;
        });
}

// ------------------------------------------------------------
// 6. SHARE PRODUK & PESAN APLIKASI CUSTOM
// ------------------------------------------------------------
function bukaModalShare() {
    if (AppState.ui.shareModal) AppState.ui.shareModal.show();
}

function shareKe(platform) {
    const urlLink = `${window.location.origin}${window.location.pathname}?produk=${encodeURIComponent(AppState.currentViewedProductId)}`;
    const prodTitle = document.getElementById("det-nama") ? document.getElementById("det-nama").textContent : "Produk Farypin Store";
    const teksJudul = `Cek produk keren ini: ${prodTitle}`;

    if (platform === "wa") {
        window.open(`https://wa.me/?text=${encodeURIComponent(teksJudul + " - " + urlLink)}`, "_blank", "noopener,noreferrer");
    } else if (platform === "fb") {
        window.open(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(urlLink)}`, "_blank", "noopener,noreferrer");
    } else if (platform === "x") {
        window.open(`https://twitter.com/intent/tweet?text=${encodeURIComponent(teksJudul)}&url=${encodeURIComponent(urlLink)}`, "_blank", "noopener,noreferrer");
    } else if (platform === "tg") {
        window.open(`https://t.me/share/url?url=${encodeURIComponent(urlLink)}&text=${encodeURIComponent(teksJudul)}`, "_blank", "noopener,noreferrer");
    } else if (platform === "copy") {
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(urlLink)
                .then(() => Swal.fire({ icon: "success", title: "Link Disalin!", text: "Silakan paste di Instagram, TikTok, atau Threads.", timer: 2000, showConfirmButton: false }))
                .catch(() => fallbackCopyText(urlLink));
        } else {
            fallbackCopyText(urlLink);
        }
    }

    if (AppState.ui.shareModal) AppState.ui.shareModal.hide();
}

function fallbackCopyText(text) {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try {
        document.execCommand("copy");
        Swal.fire({ icon: "success", title: "Link Disalin!", timer: 1800, showConfirmButton: false });
    } catch (e) {
        Swal.fire("Salin Manual", text, "info");
    }
    document.body.removeChild(ta);
}

function bukaModalCustom() {
    const htmlForm = `
        <div class="text-start" style="font-size: 0.9rem;">
            <div class="mb-3">
                <label class="fw-bold small text-muted" for="cust-namaApp">Model / Nama Aplikasi *</label>
                <input type="text" id="cust-namaApp" class="form-control" placeholder="Cth: Sistem Manajemen Desa / Kasir">
            </div>
            <div class="mb-3">
                <label class="fw-bold small text-muted" for="cust-descApp">Deskripsikan Aplikasi yang Dipesan *</label>
                <textarea id="cust-descApp" class="form-control" rows="3" placeholder="Jelaskan fitur-fitur yang Anda butuhkan..."></textarea>
            </div>
            <div class="mb-3">
                <label class="fw-bold small text-muted" for="cust-namaPemesan">Nama Pemesan *</label>
                <input type="text" id="cust-namaPemesan" class="form-control" placeholder="Nama Lengkap / Instansi">
            </div>
            <div class="mb-3">
                <label class="fw-bold small text-muted" for="cust-alamat">Alamat Pemesan *</label>
                <input type="text" id="cust-alamat" class="form-control" placeholder="Kota / Alamat Lengkap">
            </div>
            <div class="alert alert-info py-2 mb-0 mt-3 border-info" style="font-size: 0.8rem; background: #eff6ff;">
                <i class="fa-solid fa-circle-info text-info"></i> <b>Keterangan:</b> Tindak lanjut akan diteruskan melalui komunikasi WhatsApp dengan tim developer kami.
            </div>
        </div>`;

    Swal.fire({
        title: "Form Aplikasi Custom",
        html: htmlForm,
        showCancelButton: true,
        confirmButtonText: `<i class="fa-brands fa-whatsapp fs-5"></i> Kirim Pesan`,
        cancelButtonText: "Batal",
        confirmButtonColor: "#25D366",
        cancelButtonColor: "#6c757d",
        width: "500px",
        preConfirm: () => {
            const appName = document.getElementById("cust-namaApp").value.trim();
            const appDesc = document.getElementById("cust-descApp").value.trim();
            const buyerName = document.getElementById("cust-namaPemesan").value.trim();
            const buyerAddress = document.getElementById("cust-alamat").value.trim();

            if (!appName || !appDesc || !buyerName || !buyerAddress) {
                Swal.showValidationMessage("Mohon lengkapi semua kolom formulir!");
                return false;
            }
            return { appName, appDesc, buyerName, buyerAddress };
        }
    }).then(result => {
        if (!result.isConfirmed) return;
        const data = result.value;
        const waAdmin = normalizePhone(AppState.appSettings.wa);
        if (!waAdmin) {
            Swal.fire("Kontak Belum Diatur", "Nomor WhatsApp Admin belum tersedia saat ini.", "warning");
            return;
        }

        const teksPesan = [
            `Halo Admin ${AppState.appSettings.profNama || "Developer"}, saya ingin memesan aplikasi custom.`,
            "",
            `*Model/Nama Aplikasi*: ${data.appName}`,
            `*Deskripsi Aplikasi*: ${data.appDesc}`,
            `*Nama Pemesan*: ${data.buyerName}`,
            `*Alamat Pemesan*: ${data.buyerAddress}`,
            "",
            "Mohon tindak lanjutnya. Terima kasih."
        ].join("\n");

        window.open(`https://wa.me/${waAdmin}?text=${encodeURIComponent(teksPesan)}`, "_blank", "noopener,noreferrer");
    });
}

// ------------------------------------------------------------
// 7. BANNER PROMO GOOGLE PLAY STORE (TIDAK MUNCUL DI APK/PWA)
// ------------------------------------------------------------
function isRunningStandalone() {
    return (
        window.matchMedia("(display-mode: standalone)").matches ||
        window.navigator.standalone === true ||
        document.referrer.includes("android-app://")
    );
}

function cekPromoPlayStore() {
    if (isRunningStandalone()) return;

    const isMobileScreen = window.innerWidth <= 768;
    const sudahDitutup = localStorage.getItem("tutupPromoPlayStore");

    if (isMobileScreen && !sudahDitutup) {
        const banner = document.getElementById("playStorePromo");
        if (!banner) return;
        banner.classList.remove("d-none");

        setTimeout(() => {
            banner.classList.add("show-banner");
            document.body.classList.add("has-promo");
        }, 2000);
    }
}

function tutupPromoPlayStore() {
    const banner = document.getElementById("playStorePromo");
    if (!banner) return;

    banner.classList.remove("show-banner");
    document.body.classList.remove("has-promo");
    localStorage.setItem("tutupPromoPlayStore", "true");

    setTimeout(() => {
        banner.classList.add("d-none");
    }, 500);
}

function goToPlayStore() {
    window.open(APP_CONFIG.LINK_PLAYSTORE, "_blank", "noopener,noreferrer");
}
