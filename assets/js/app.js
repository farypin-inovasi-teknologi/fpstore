// ============================================================
// FPSTORE — Router SPA (History API), Inisialisasi & Service Worker
// ============================================================

// Penangkap error global non-destruktif (tidak menghapus katalog produk)
window.addEventListener("error", function (event) {
    console.error("[Global Error]", event.message, event.filename, event.lineno);
});

window.addEventListener("unhandledrejection", function (event) {
    console.error("[Unhandled Promise]", event.reason);
});

// Scroll to top button
window.addEventListener("scroll", function () {
    const btnTop = document.getElementById("btnTop");
    if (!btnTop) return;
    const scrolled = document.body.scrollTop > 300 || document.documentElement.scrollTop > 300;
    btnTop.style.display = scrolled ? "flex" : "none";
});

function scrollToTop() {
    window.scrollTo({ top: 0, behavior: "smooth" });
}

// ------------------------------------------------------------
// NAVIGASI SPA & HISTORY API (MENDUKUNG TOMBOL BACK ANDROID)
// ------------------------------------------------------------
function setActiveNavMobile(viewId) {
    document.querySelectorAll(".bottom-nav-item").forEach(el => el.classList.remove("active"));
    if (viewId === "public" || viewId === "detail") {
        const home = document.getElementById("bnav-home");
        if (home) home.classList.add("active");
    } else if (viewId === "track") {
        const trk = document.getElementById("bnav-track");
        if (trk) trk.classList.add("active");
    } else if (viewId === "cart") {
        const cartEl = document.getElementById("bnav-cart");
        if (cartEl) cartEl.classList.add("active");
    } else if (viewId === "login" || viewId.indexOf("admin") === 0) {
        const prof = document.getElementById("bnav-prof");
        if (prof) prof.classList.add("active");
    }

    document.querySelectorAll("[data-admin-nav]").forEach(el => {
        el.classList.toggle("active", el.getAttribute("data-admin-nav") === viewId);
    });
}

function populateAdminFormsFromSettings() {
    const s = AppState.appSettings || {};

    const setVal = (id, val) => {
        const el = document.getElementById(id);
        if (el) el.value = val || "";
    };

    // Form Pengaturan Beranda
    setVal("set-namaTokoNav", s.namaTokoNav);
    setVal("set-heroJudul", s.heroJudul);
    setVal("set-heroDeskripsi", s.heroDeskripsi);
    setVal("set-promoText", s.promoText);
    setVal("set-heroImage", s.heroImage);
    setVal("set-logoToko", s.logoToko);

    const prevHero = document.getElementById("preview-hero");
    if (prevHero) {
        if (s.heroImage) {
            prevHero.src = sanitizeUrl(s.heroImage) || APP_CONFIG.PLACEHOLDER_IMG;
            prevHero.style.display = "block";
        } else {
            prevHero.style.display = "none";
        }
    }

    const prevLogo = document.getElementById("preview-logo");
    if (prevLogo) {
        if (s.logoToko) {
            prevLogo.src = sanitizeUrl(s.logoToko) || "./logo.png";
            prevLogo.style.display = "block";
        } else {
            prevLogo.style.display = "none";
        }
    }

    // Form Profil & Kontak
    setVal("prof-nama", s.profNama);
    setVal("prof-role", s.profRole);
    setVal("prof-domisili", s.domisili);
    setVal("prof-spesialisasi", s.spesialisasi);
    setVal("prof-desc", s.profDesc);
    setVal("prof-wa", s.wa);
    setVal("prof-waName1", s.waName1);
    setVal("prof-wa2", s.wa2);
    setVal("prof-waName2", s.waName2);
    setVal("prof-wa3", s.wa3);
    setVal("prof-waName3", s.waName3);
    setVal("prof-email", s.email);
    setVal("prof-ig", s.ig);
    setVal("prof-fb", s.fb);
    setVal("prof-yt", s.yt);
    setVal("prof-tt", s.tt);
    setVal("prof-foto", s.profFoto);

    const prevProf = document.getElementById("preview-prof");
    if (prevProf) {
        if (s.profFoto) {
            prevProf.src = sanitizeUrl(s.profFoto) || "./logo.png";
            prevProf.style.display = "block";
        } else {
            prevProf.style.display = "none";
        }
    }
}

function navTo(viewId, options = {}) {
    if (viewId === "cart") {
        renderCartUI();
        if (AppState.ui.cartOffcanvas) AppState.ui.cartOffcanvas.show();
        return;
    }

    // Proteksi halaman Admin jika belum login
    if (viewId.indexOf("admin-") === 0 && !isAdminLoggedIn()) {
        viewId = "login";
    }

    setActiveNavMobile(viewId);

    document.querySelectorAll(".spa-view").forEach(v => v.classList.remove("active"));
    const targetView = document.getElementById("view-" + viewId);
    if (targetView) targetView.classList.add("active");

    if (!options.skipScroll) {
        window.scrollTo({ top: 0, behavior: "smooth" });
    }

    // Perbarui History API agar tombol Back HP/Browser bekerja alami
    if (options.pushHistory !== false) {
        const stateObj = { viewId: viewId, productId: options.productId || "" };
        let nextUrl = window.location.pathname;
        if (viewId === "detail" && options.productId) {
            nextUrl += `?produk=${encodeURIComponent(options.productId)}`;
        } else if (viewId !== "public") {
            nextUrl += `#${viewId}`;
        }

        if (options.replaceHistory) {
            window.history.replaceState(stateObj, "", nextUrl);
        } else if (window.location.pathname + window.location.search + window.location.hash !== nextUrl) {
            window.history.pushState(stateObj, "", nextUrl);
        }
    }

    // Pemuatan data sesuai halaman
    if (viewId === "public" && typeof resetStoreMetaAndSchema === "function") {
        resetStoreMetaAndSchema();
    } else if (viewId === "track" && typeof renderRiwayatPesananLokal === "function") {
        renderRiwayatPesananLokal();
    } else if (viewId === "admin-dashboard") {
        loadDashboardStats();
    } else if (viewId === "admin-products") {
        loadAdminTable();
    } else if (viewId === "admin-orders") {
        loadAdminOrders();
    } else if (viewId === "admin-invkwt") {
        loadAdminInvKwt();
    } else if (viewId === "admin-opsi") {
        loadMasterOpsi();
    } else if (viewId === "admin-vouchers") {
        loadAdminVouchers();
    } else if (viewId === "admin-users") {
        loadAdminUsers();
    } else if (viewId === "admin-reviews") {
        loadAdminReviews();
    } else if (viewId === "admin-settings") {
        populateAdminFormsFromSettings();
        loadNotifSettings();
        adminFaqDraft = [];
        renderAdminFaqEditor();
    } else if (viewId === "admin-profile") {
        populateAdminFormsFromSettings();
    }
}

window.addEventListener("popstate", function (event) {
    const state = event.state;
    const params = new URLSearchParams(window.location.search);
    const prodFromUrl = params.get("produk");

    if (prodFromUrl) {
        bukaDetail(prodFromUrl, false);
    } else if (state && state.viewId) {
        navTo(state.viewId, { pushHistory: false, productId: state.productId || "" });
    } else {
        const hashView = window.location.hash ? window.location.hash.substring(1) : "public";
        navTo(document.getElementById("view-" + hashView) ? hashView : "public", { pushHistory: false });
    }
});

// ------------------------------------------------------------
// EVENT DELEGATION & BOOTSTRAP INISIALISASI
// ------------------------------------------------------------
function bindEventDelegation() {
    // Klik kartu produk, favorit, bandingkan, & tombol tambah keranjang
    const prodGrid = document.getElementById("daftarProduk");
    if (prodGrid) {
        prodGrid.addEventListener("click", function (e) {
            const wishBtn = e.target.closest("[data-wish-id]");
            if (wishBtn) {
                e.stopPropagation();
                toggleWishlist(wishBtn.getAttribute("data-wish-id"));
                return;
            }
            const compBtn = e.target.closest("[data-compare-id]");
            if (compBtn) {
                e.stopPropagation();
                toggleCompare(compBtn.getAttribute("data-compare-id"));
                return;
            }
            const cartBtn = e.target.closest("[data-cart-action]");
            if (cartBtn) {
                e.stopPropagation();
                const pid = cartBtn.getAttribute("data-product-id");
                if (cartBtn.getAttribute("data-cart-action") === "variant") {
                    pilihSiswaPopup(pid);
                } else {
                    addToCart(pid);
                }
                return;
            }
            const card = e.target.closest("[data-product-id]");
            if (card) {
                bukaDetail(card.getAttribute("data-product-id"));
            }
        });

        prodGrid.addEventListener("keydown", function (e) {
            if (e.key === "Enter" || e.key === " ") {
                const card = e.target.closest("article[data-product-id]");
                if (card && e.target === card) {
                    e.preventDefault();
                    bukaDetail(card.getAttribute("data-product-id"));
                }
            }
        });
    }

    // Filter kategori katalog
    const catContainer = document.getElementById("catalog-categories");
    if (catContainer) {
        catContainer.addEventListener("click", function (e) {
            const pill = e.target.closest("[data-category]");
            if (!pill) return;
            AppState.selectedCategory = pill.getAttribute("data-category");
            renderCategoryPills();
            applyCatalogFilters();
        });
    }

    // Sortir katalog
    const sortSelect = document.getElementById("catalog-sort");
    if (sortSelect) {
        sortSelect.addEventListener("change", function () {
            AppState.sortBy = this.value;
            applyCatalogFilters();
        });
    }

    // Klik screenshot detail -> buka Lightbox
    const ssGrid = document.getElementById("det-ss-grid");
    if (ssGrid) {
        ssGrid.addEventListener("click", function (e) {
            const img = e.target.closest("[data-ss-index]");
            if (!img) return;
            bukaLightbox(parseInt(img.getAttribute("data-ss-index"), 10) || 0);
        });
    }

    // Navigasi keyboard pada Lightbox
    document.addEventListener("keydown", function (e) {
        const lb = document.getElementById("modalLightbox");
        if (!lb || !lb.classList.contains("show")) return;
        if (e.key === "ArrowLeft") geserLightbox(-1);
        else if (e.key === "ArrowRight") geserLightbox(1);
    });

    // Delegasi tombol Edit / Hapus pada Tabel Produk Admin
    const prodTbody = document.getElementById("table-produk-body");
    if (prodTbody) {
        prodTbody.addEventListener("click", function (e) {
            const editBtn = e.target.closest("[data-edit-prod]");
            if (editBtn) {
                editProduct(editBtn.getAttribute("data-edit-prod"));
                return;
            }
            const delBtn = e.target.closest("[data-del-prod]");
            if (delBtn) {
                hapusProduct(delBtn.getAttribute("data-del-prod"));
            }
        });
    }

    // Delegasi tombol Edit / Hapus pada Tabel Master Opsi Harga
    const opsiTbody = document.getElementById("table-opsi-body");
    if (opsiTbody) {
        opsiTbody.addEventListener("click", function (e) {
            const editBtn = e.target.closest("[data-edit-opsi]");
            if (editBtn) {
                editOpsiById(editBtn.getAttribute("data-edit-opsi"));
                return;
            }
            const delBtn = e.target.closest("[data-del-opsi]");
            if (delBtn) {
                hapusOpsi(delBtn.getAttribute("data-del-opsi"));
            }
        });
    }

    // Delegasi tombol Riwayat Lacak Pesanan Lokal
    const histBox = document.getElementById("local-order-history");
    if (histBox) {
        histBox.addEventListener("click", function (e) {
            const btn = e.target.closest("[data-track-hist]");
            if (btn) {
                isiLacakDariRiwayat(parseInt(btn.getAttribute("data-track-hist"), 10));
            }
        });
    }

    // Delegasi tombol Tabel Voucher Admin
    const vchTbody = document.getElementById("table-voucher-body");
    if (vchTbody) {
        vchTbody.addEventListener("click", function (e) {
            const editBtn = e.target.closest("[data-edit-vch]");
            if (editBtn) {
                editVoucherById(editBtn.getAttribute("data-edit-vch"));
                return;
            }
            const delBtn = e.target.closest("[data-del-vch]");
            if (delBtn) {
                hapusVoucherAdmin(delBtn.getAttribute("data-del-vch"));
            }
        });
    }

    // Delegasi tombol Tabel Akun Admin
    const usrTbody = document.getElementById("table-users-body");
    if (usrTbody) {
        usrTbody.addEventListener("click", function (e) {
            const editBtn = e.target.closest("[data-edit-user]");
            if (editBtn) {
                editUserById(editBtn.getAttribute("data-edit-user"));
                return;
            }
            const delBtn = e.target.closest("[data-del-user]");
            if (delBtn) {
                hapusUserAdmin(delBtn.getAttribute("data-del-user"));
            }
        });
    }

    // Delegasi tombol & ubah status Tabel Pesanan Admin (Grouped)
    const ordTbody = document.getElementById("table-orders-body");
    if (ordTbody) {
        ordTbody.addEventListener("click", function (e) {
            const detBtn = e.target.closest("[data-order-detail]");
            if (detBtn) {
                lihatDetailProdukOrder(detBtn.getAttribute("data-order-detail"));
                return;
            }
            const ikBtn = e.target.closest("[data-order-invkwt]");
            if (ikBtn) {
                buatInvKwtDariOrder(ikBtn.getAttribute("data-order-invkwt"));
            }
        });
        ordTbody.addEventListener("change", function (e) {
            const sel = e.target.closest("[data-order-status-group]");
            if (sel) {
                ubahStatusOrderGrup(sel.getAttribute("data-order-status-group"), sel);
            }
        });
    }

    // Delegasi tombol Tabel Invoice & Kwitansi Manual
    const ikTbody = document.getElementById("table-invkwt-body");
    if (ikTbody) {
        ikTbody.addEventListener("click", function (e) {
            const detBtn = e.target.closest("[data-detail-ik]");
            if (detBtn) {
                lihatDetailInvKwt(detBtn.getAttribute("data-detail-ik"));
                return;
            }
            const editBtn = e.target.closest("[data-edit-ik]");
            if (editBtn) {
                editInvKwtById(editBtn.getAttribute("data-edit-ik"));
                return;
            }
            const waBtn = e.target.closest("[data-wa-ik]");
            if (waBtn) {
                openModalKirimInvKwt(waBtn.getAttribute("data-wa-ik"), "wa");
                return;
            }
            const mailBtn = e.target.closest("[data-email-ik]");
            if (mailBtn) {
                openModalKirimInvKwt(mailBtn.getAttribute("data-email-ik"), "email");
                return;
            }
            const delBtn = e.target.closest("[data-del-ik]");
            if (delBtn) {
                hapusInvKwtById(delBtn.getAttribute("data-del-ik"));
            }
        });
    }
}

function initApp() {
    // Inisialisasi Bootstrap Offcanvas & Modal
    AppState.ui.cartOffcanvas = new bootstrap.Offcanvas(document.getElementById("cartOffcanvas"));
    AppState.ui.checkoutModal = new bootstrap.Modal(document.getElementById("modalCheckoutForm"));
    AppState.ui.cropModal = new bootstrap.Modal(document.getElementById("modalCrop"));
    document.getElementById("modalCrop").addEventListener("hidden.bs.modal", function () {
        if (document.querySelector(".modal.show")) {
            document.body.classList.add("modal-open");
        }
    });
    AppState.ui.productModal = new bootstrap.Modal(document.getElementById("modalProduct"));
    AppState.ui.shareModal = new bootstrap.Modal(document.getElementById("modalShare"));
    AppState.ui.profileModal = new bootstrap.Modal(document.getElementById("modalProfil"));
    AppState.ui.lightboxModal = new bootstrap.Modal(document.getElementById("modalLightbox"));
    if (document.getElementById("modalCompare")) {
        AppState.ui.compareModal = new bootstrap.Modal(document.getElementById("modalCompare"));
    }
    if (document.getElementById("modalInvKwtForm")) {
        AppState.ui.invKwtFormModal = new bootstrap.Modal(document.getElementById("modalInvKwtForm"));
    }
    if (document.getElementById("modalInvKwtDetail")) {
        AppState.ui.invKwtDetailModal = new bootstrap.Modal(document.getElementById("modalInvKwtDetail"));
    }
    if (document.getElementById("modalDocPreview")) {
        AppState.ui.docPreviewModal = new bootstrap.Modal(document.getElementById("modalDocPreview"));
    }
    if (document.getElementById("modalSignatureSettings")) {
        AppState.ui.sigSettingsModal = new bootstrap.Modal(document.getElementById("modalSignatureSettings"));
    }
    if (document.getElementById("modalOrderItemsDetail")) {
        AppState.ui.orderDetailModal = new bootstrap.Modal(document.getElementById("modalOrderItemsDetail"));
    }
    if (document.getElementById("modalSendInvKwt")) {
        AppState.ui.sendDocModal = new bootstrap.Modal(document.getElementById("modalSendInvKwt"));
    }

    // Inisialisasi Quill Rich Text Editor
    if (typeof Quill !== "undefined" && document.getElementById("editor-container")) {
        AppState.ui.quill = new Quill("#editor-container", {
            theme: "snow",
            placeholder: "Tulis spesifikasi lengkap di sini...",
            modules: {
                toolbar: [
                    [{ header: [1, 2, 3, false] }],
                    ["bold", "italic", "underline", "strike"],
                    [{ list: "ordered" }, { list: "bullet" }],
                    [{ color: [] }, { background: [] }],
                    [{ align: [] }],
                    ["link", "clean"]
                ]
            }
        });
    }

    // Muat sesi admin & keranjang dari localStorage
    try {
        const savedUser = localStorage.getItem("faryUser");
        if (savedUser) AppState.currentUser = JSON.parse(savedUser);
    } catch (e) {
        localStorage.removeItem("faryUser");
    }

    loadCartAndBuyerStorage();
    loadWishlistStorage();
    loadOrderHistoryStorage();
    updateCartBadge();
    setAdminUI(isAdminLoggedIn());
    initStarRating();
    renderFAQSection();
    bindEventDelegation();

    // Tangkap deep-link ?produk=ID tanpa menghapus URL agar aman saat refresh
    const params = new URLSearchParams(window.location.search);
    const prodParam = params.get("produk");
    if (prodParam) {
        AppState.initialProductId = prodParam;
        navTo("detail", { pushHistory: false, skipScroll: true });
        document.getElementById("det-nama").innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Memuat produk...`;
    } else {
        window.history.replaceState({ viewId: "public", productId: "" }, "", window.location.pathname);
    }

    // Muat data dari cache & server
    memuatPengaturan();
    fetchProductsFromSheet();
    fetchBuyersTicker();
    loadMasterOpsi();
    cekPromoPlayStore();
}

window.addEventListener("DOMContentLoaded", initApp);

// Registrasi Service Worker PWA
if ("serviceWorker" in navigator) {
    window.addEventListener("load", function () {
        navigator.serviceWorker.register("./service-worker.js")
            .then(reg => console.log("Service Worker aktif:", reg.scope))
            .catch(err => console.warn("Registrasi Service Worker gagal:", err));
    });
}
