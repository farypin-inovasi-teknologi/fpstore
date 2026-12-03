// ============================================================
// FPSTORE — Konfigurasi Global, State & Utilitas Aman
// ============================================================

const APP_CONFIG = {
    GAS_API_URL: "https://script.google.com/macros/s/AKfycby3tGMlBZVHrkcA4JtHOQv8F0kOoqYebvcq93dN9jJMviCeeF9SOORHGdd1SNJaM5Xr/exec",
    LINK_PLAYSTORE: "https://play.google.com/store/apps/details?id=farypin.store",
    COMPANY_WEBSITE: "https://www.farypin-inovasiteknologi.com",
    PLACEHOLDER_IMG: "./assets/img/placeholder.svg",
    GET_TIMEOUT_MS: 30000,
    POST_TIMEOUT_MS: 45000
};

const AppState = {
    currentUser: null,
    dbProducts: [],
    dbOpsiHarga: [],
    dbOrders: [],
    dbAdminReviews: [],
    dbVouchers: [],
    dbUsers: [],
    dbInvKwt: [],
    invKwtPage: 1,
    invKwtPageSize: "10",
    currentInvKwtDetailId: "",
    currentDocPreview: { id: "", type: "invoice" },
    signatureAssets: { ttdPemilik: "", ttdDeveloper: "", stempel: "" },
    signatureLayout: null,
    cachedLogoBase64: "",
    cart: [],
    wishlist: [],
    compareList: [],
    orderHistory: [],
    appliedVoucher: null,
    lastTrackedOrder: null,
    onlyWishlistFilter: false,
    appSettings: {},
    selectedCategory: "Semua",
    searchQuery: "",
    sortBy: "default",
    currentViewedProductId: "",
    initialProductId: null,
    starVal: 0,
    cropper: null,
    currentCropTarget: "",
    base64Images: { hero: null, prof: null, logo: null, prod: null },
    currentScreenshots: [],
    pendingSSCount: 0,
    lightboxImages: [],
    lightboxIndex: 0,
    charts: {
        revenueChart: null,
        statusChart: null
    },
    ui: {
        cartOffcanvas: null,
        checkoutModal: null,
        cropModal: null,
        productModal: null,
        shareModal: null,
        profileModal: null,
        lightboxModal: null,
        compareModal: null,
        invKwtFormModal: null,
        invKwtDetailModal: null,
        docPreviewModal: null,
        sigSettingsModal: null,
        orderDetailModal: null,
        sendDocModal: null,
        quill: null
    }
};

// ============================================================
// HELPER KEAMANAN (ANTI-XSS & VALIDASI URL)
// ============================================================

function escapeHtml(value) {
    return String(value === null || value === undefined ? "" : value)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

function sanitizeRichHtml(html) {
    const raw = String(html || "");
    if (!raw.trim()) return "";

    if (typeof DOMPurify !== "undefined" && typeof DOMPurify.sanitize === "function") {
        return DOMPurify.sanitize(raw, {
            USE_PROFILES: { html: true },
            FORBID_TAGS: ["style", "script", "iframe", "object", "embed", "form"],
            FORBID_ATTR: ["onerror", "onload", "onclick", "onmouseover"]
        });
    }

    // Fallback aman bila CDN DOMPurify gagal dimuat
    const template = document.createElement("template");
    template.innerHTML = raw;
    template.content.querySelectorAll("script, iframe, object, embed, style, form").forEach(el => el.remove());
    template.content.querySelectorAll("*").forEach(el => {
        Array.from(el.attributes).forEach(attr => {
            const name = attr.name.toLowerCase();
            const val = attr.value.trim().toLowerCase();
            if (name.startsWith("on") || ((name === "href" || name === "src") && val.startsWith("javascript:"))) {
                el.removeAttribute(attr.name);
            }
        });
    });
    return template.innerHTML;
}

function sanitizeInlineHtml(html) {
    const raw = String(html || "");
    if (!raw.trim()) return "";

    const allowedTags = new Set(["I", "B", "STRONG", "EM", "SPAN", "U", "SMALL"]);
    if (typeof DOMPurify !== "undefined" && typeof DOMPurify.sanitize === "function") {
        return DOMPurify.sanitize(raw, {
            ALLOWED_TAGS: ["i", "b", "strong", "em", "span", "u", "small"],
            ALLOWED_ATTR: ["class", "aria-hidden"]
        });
    }

    if (typeof document !== "undefined" && document.createElement) {
        const template = document.createElement("template");
        template.innerHTML = raw;
        template.content.querySelectorAll("*").forEach(el => {
            if (!allowedTags.has(el.tagName)) {
                el.replaceWith(document.createTextNode(el.textContent || ""));
                return;
            }
            Array.from(el.attributes).forEach(attr => {
                const name = attr.name.toLowerCase();
                if (name !== "class" && name !== "aria-hidden") {
                    el.removeAttribute(attr.name);
                }
            });
        });
        return template.innerHTML;
    }

    return escapeHtml(raw);
}

function sanitizeUrl(url) {
    const raw = String(url || "").trim();
    if (!raw) return "";
    if (/^(https?:\/\/|mailto:|tel:|\.\/|\/)/i.test(raw)) {
        return raw;
    }
    return "";
}

// ============================================================
// HELPER FORMAT & LOGIKA PRODUK
// ============================================================

function parseNumberSafe(val) {
    if (typeof val === "number" && Number.isFinite(val)) return Math.round(val);
    const cleaned = String(val || "").replace(/[^\d-]/g, "");
    const num = parseInt(cleaned, 10);
    return Number.isFinite(num) ? num : 0;
}

function formatRupiah(val) {
    return "Rp " + parseNumberSafe(val).toLocaleString("id-ID");
}

function normalizePhone(wa) {
    let digits = String(wa || "").replace(/\D/g, "");
    if (!digits) return "";
    if (digits.startsWith("0")) {
        digits = "62" + digits.substring(1);
    } else if (digits.startsWith("8")) {
        digits = "62" + digits;
    }
    return digits;
}

function parseProductOptions(product) {
    if (!product) return [];

    if (Array.isArray(product.opsiList) && product.opsiList.length > 0) {
        return product.opsiList
            .filter(o => o && o.nama)
            .map(o => ({
                id: String(o.id || o.nama),
                nama: String(o.nama),
                harga: parseNumberSafe(o.harga)
            }));
    }

    const raw = product.opsiSiswa;
    if (raw === true || raw === "true") {
        return [
            { id: "LEGACY-350", nama: "350 Siswa", harga: 300000 },
            { id: "LEGACY-650", nama: "650 Siswa", harga: 550000 },
            { id: "LEGACY-950", nama: "950 Siswa", harga: 800000 },
            { id: "LEGACY-UNL", nama: "Unlimited Siswa", harga: 1000000 }
        ];
    }

    try {
        const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
        if (Array.isArray(parsed) && parsed.length > 0) {
            return parsed
                .filter(o => o && o.nama)
                .map(o => ({
                    id: String(o.id || o.nama),
                    nama: String(o.nama),
                    harga: parseNumberSafe(o.harga)
                }));
        }
    } catch (e) {
        // Bukan JSON array
    }
    return [];
}

function getLowestProductPrice(product) {
    const opsi = parseProductOptions(product);
    if (opsi.length > 0) {
        const validPrices = opsi.map(o => o.harga).filter(h => h > 0);
        if (validPrices.length > 0) return Math.min(...validPrices);
    }
    return parseNumberSafe(product && product.hAsli);
}

function debounce(fn, delay) {
    let timer = null;
    return function (...args) {
        clearTimeout(timer);
        timer = setTimeout(() => fn.apply(this, args), delay);
    };
}

// ============================================================
// HELPER LOADING BUTTON & SWEETALERT
// ============================================================

function mulaiLoadingBtn(btnId, originalHtml) {
    const btn = document.getElementById(btnId);
    if (!btn) return null;
    btn.disabled = true;
    let counter = 5;
    btn.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Proses (${counter}s)`;
    const intervalId = setInterval(() => {
        counter--;
        if (counter > 0) {
            btn.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Proses (${counter}s)`;
        } else {
            btn.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Memproses...`;
            clearInterval(intervalId);
        }
    }, 1000);
    return { id: intervalId, btn: btn, html: originalHtml };
}

function stopLoadingBtn(obj) {
    if (obj) {
        clearInterval(obj.id);
        if (obj.btn) {
            obj.btn.disabled = false;
            obj.btn.innerHTML = obj.html;
        }
    }
}

function tampilSwalLoading(judul) {
    let intervalId = null;
    Swal.fire({
        title: judul,
        html: "Memproses ke server... <b>5</b> detik",
        allowOutsideClick: false,
        didOpen: () => {
            Swal.showLoading();
            const b = Swal.getHtmlContainer() ? Swal.getHtmlContainer().querySelector("b") : null;
            let counter = 5;
            intervalId = setInterval(() => {
                counter--;
                if (b && counter >= 0) b.textContent = String(counter);
                if (counter <= 0) clearInterval(intervalId);
            }, 1000);
        },
        willClose: () => {
            if (intervalId) clearInterval(intervalId);
        }
    });
    return () => {
        if (intervalId) clearInterval(intervalId);
    };
}
