// ============================================================
// FPSTORE — Manajemen Keranjang Belanja & Checkout WhatsApp
// ============================================================

function saveCart() {
    try {
        localStorage.setItem("faryCart", JSON.stringify(AppState.cart));
    } catch (e) {
        console.warn("Gagal menyimpan keranjang:", e);
    }
}

function loadCartAndBuyerStorage() {
    try {
        const savedCart = localStorage.getItem("faryCart");
        if (savedCart) {
            const parsed = JSON.parse(savedCart);
            if (Array.isArray(parsed)) {
                // Normalisasi struktur keranjang (termasuk migrasi dari format objek penuh lama)
                AppState.cart = parsed
                    .filter(item => item && item.id)
                    .map(item => ({
                        cartId: String(item.cartId || item.id),
                        id: String(item.id),
                        variantId: item.variantId ? String(item.variantId) : "",
                        variantName: item.variantName ? String(item.variantName) : "",
                        nama: String(item.nama || "Produk"),
                        hAsli: parseNumberSafe(item.hAsli),
                        qty: Math.max(1, parseInt(item.qty, 10) || 1)
                    }));
            }
        }
    } catch (e) {
        AppState.cart = [];
    }

    try {
        const savedBuyer = localStorage.getItem("faryBuyer");
        if (savedBuyer) {
            const b = JSON.parse(savedBuyer);
            if (b && typeof b === "object") {
                const setVal = (id, v) => {
                    const el = document.getElementById(id);
                    if (el && v) el.value = v;
                };
                setVal("cart-in-nama", b.nama || "");
                setVal("cart-in-wa", b.wa || "");
                setVal("cart-in-instansi", b.instansi || "");
                setVal("cart-in-kota", b.kota || "");
            }
        }
    } catch (e) {
        // Abaikan buyer storage korup
    }
}

function saveBuyerStorage(buyerInfo) {
    try {
        localStorage.setItem("faryBuyer", JSON.stringify(buyerInfo));
    } catch (e) {
        // Abaikan
    }
}

// Sinkronkan harga keranjang dengan katalog terbaru agar tidak pernah basi
function syncCartPricesWithCatalog() {
    if (!AppState.cart.length || !AppState.dbProducts.length) return;
    let changed = false;

    AppState.cart = AppState.cart.map(item => {
        const prod = AppState.dbProducts.find(p => p.id === item.id);
        if (!prod) return item;

        const opsi = parseProductOptions(prod);
        if (opsi.length > 0) {
            let matched = null;
            if (item.variantId) {
                matched = opsi.find(o => o.id === item.variantId);
            }
            if (!matched && item.variantName) {
                matched = opsi.find(o => o.nama.toLowerCase() === item.variantName.toLowerCase());
            }
            if (matched) {
                const expectedName = `${prod.nama} (${matched.nama})`;
                if (item.hAsli !== matched.harga || item.nama !== expectedName) {
                    changed = true;
                    return Object.assign({}, item, {
                        variantId: matched.id,
                        variantName: matched.nama,
                        nama: expectedName,
                        hAsli: matched.harga
                    });
                }
            }
        } else {
            const latestPrice = parseNumberSafe(prod.hAsli);
            if (item.hAsli !== latestPrice || item.nama !== prod.nama) {
                changed = true;
                return Object.assign({}, item, {
                    nama: prod.nama,
                    hAsli: latestPrice
                });
            }
        }
        return item;
    });

    if (changed) {
        saveCart();
        renderCartUI();
    }
}

function addToCart(productId) {
    const prod = AppState.dbProducts.find(p => p.id === productId);
    if (!prod) return;

    const existing = AppState.cart.find(item => item.cartId === productId);
    if (existing) {
        existing.qty += 1;
    } else {
        AppState.cart.push({
            cartId: productId,
            id: prod.id,
            variantId: "",
            variantName: "",
            nama: prod.nama,
            hAsli: parseNumberSafe(prod.hAsli),
            qty: 1
        });
    }

    saveCart();
    updateCartBadge();
    Swal.fire({ title: "Sukses", text: "Produk masuk keranjang", icon: "success", timer: 1400, showConfirmButton: false });
}

function pilihSiswaPopup(productId) {
    const p = AppState.dbProducts.find(item => item.id === productId);
    if (!p) return;

    const opsiParsed = parseProductOptions(p);
    if (opsiParsed.length === 0) {
        addToCart(productId);
        return;
    }

    let optionsHtml = `<select id="swal-select-siswa" class="form-select border-primary shadow-sm mt-3" style="font-size: 0.95rem;"><option value="">Pilih Jumlah Siswa / Varian...</option>`;
    opsiParsed.forEach((opt, idx) => {
        optionsHtml += `<option value="${idx}">${escapeHtml(opt.nama)} (${formatRupiah(opt.harga)})</option>`;
    });
    optionsHtml += `</select>`;

    Swal.fire({
        title: "Pilih Varian",
        html: `<div class="text-start">Tentukan paket untuk <b>${escapeHtml(p.nama)}</b>:${optionsHtml}</div>`,
        showCancelButton: true,
        confirmButtonText: `<i class="fa-solid fa-cart-plus"></i> Tambahkan`,
        cancelButtonText: "Batal",
        confirmButtonColor: "#4f46e5",
        preConfirm: () => {
            const idxStr = document.getElementById("swal-select-siswa").value;
            if (idxStr === "") {
                Swal.showValidationMessage("Silakan pilih varian terlebih dahulu!");
                return false;
            }
            return opsiParsed[parseInt(idxStr, 10)];
        }
    }).then(result => {
        if (!result.isConfirmed || !result.value) return;
        const opt = result.value;
        const cartIdVariant = `${p.id}-${opt.id}`;

        const existing = AppState.cart.find(item => item.cartId === cartIdVariant);
        if (existing) {
            existing.qty += 1;
        } else {
            AppState.cart.push({
                cartId: cartIdVariant,
                id: p.id,
                variantId: opt.id,
                variantName: opt.nama,
                nama: `${p.nama} (${opt.nama})`,
                hAsli: parseNumberSafe(opt.harga),
                qty: 1
            });
        }

        saveCart();
        updateCartBadge();
        Swal.fire({ title: "Sukses", text: "Produk masuk keranjang", icon: "success", timer: 1400, showConfirmButton: false });
    });
}

function updateCartBadge() {
    const totalCount = AppState.cart.reduce((sum, item) => sum + (parseInt(item.qty, 10) || 0), 0);
    document.querySelectorAll(".cart-badge-count").forEach(badge => {
        badge.textContent = String(totalCount);
    });
}

function hitungSubtotalKeranjang() {
    return AppState.cart.reduce((sum, item) => {
        const harga = parseNumberSafe(item.hAsli);
        const qty = Math.max(1, parseInt(item.qty, 10) || 1);
        return sum + harga * qty;
    }, 0);
}

function recalculateAppliedVoucher() {
    if (!AppState.appliedVoucher) return;
    const subtotal = hitungSubtotalKeranjang();
    if (subtotal <= 0) {
        AppState.appliedVoucher = null;
        return;
    }
    const v = AppState.appliedVoucher;
    if (v.tipe === "persen") {
        v.discount = Math.floor((subtotal * Math.min(100, Math.max(1, parseNumberSafe(v.nilai)))) / 100);
    } else {
        v.discount = Math.min(subtotal, Math.max(0, parseNumberSafe(v.nilai)));
    }
    v.finalTotal = Math.max(0, subtotal - v.discount);
}

function terapkanVoucher() {
    const input = document.getElementById("cart-voucher-input");
    const kode = input ? input.value.trim().toUpperCase() : "";
    if (!kode) {
        Swal.fire("Kode Kosong", "Masukkan kode promo / voucher terlebih dahulu.", "info");
        return;
    }

    const subtotal = hitungSubtotalKeranjang();
    const loadBtn = mulaiLoadingBtn("btn-apply-voucher", "Pakai");

    gasAPI_POST({ action: "validateVoucher", kode: kode, subtotal: subtotal })
        .then(res => {
            stopLoadingBtn(loadBtn);
            if (res && res.status === "success" && res.voucher) {
                AppState.appliedVoucher = res.voucher;
                renderCartUI();
                Swal.fire({
                    icon: "success",
                    title: "Voucher Aktif!",
                    text: `Hemat ${formatRupiah(res.voucher.discount)} dengan kode ${res.voucher.kode}`,
                    timer: 1600,
                    showConfirmButton: false
                });
            } else {
                Swal.fire("Voucher Tidak Berlaku", (res && res.message) || "Kode promo tidak valid.", "warning");
            }
        })
        .catch(err => {
            stopLoadingBtn(loadBtn);
            Swal.fire("Error", err.message || "Gagal memeriksa voucher.", "error");
        });
}

function hapusVoucher() {
    AppState.appliedVoucher = null;
    const input = document.getElementById("cart-voucher-input");
    if (input) input.value = "";
    renderCartUI();
}

function renderCartUI() {
    const container = document.getElementById("cart-items-container");
    const btnCheckout = document.getElementById("btn-checkout");
    const btnPdf = document.getElementById("btn-cart-pdf");
    const boxVoucher = document.getElementById("cart-voucher-box");
    const txtTotal = document.getElementById("cart-total");
    const boxData = document.getElementById("cart-data-pemesan");
    if (!container) return;

    if (AppState.cart.length === 0) {
        AppState.appliedVoucher = null;
        container.innerHTML = `<div class="text-center mt-5"><i class="fa-solid fa-cart-arrow-down fs-1 text-muted mb-3"></i><p class="text-muted">Keranjang belanja masih kosong.</p></div>`;
        btnCheckout.classList.add("d-none");
        if (btnPdf) btnPdf.classList.add("d-none");
        if (boxVoucher) boxVoucher.classList.add("d-none");
        txtTotal.classList.add("d-none");
        boxData.classList.add("d-none");
        return;
    }

    recalculateAppliedVoucher();

    let htmlList = `<ul class="list-group mb-3 shadow-sm border-0">`;
    let subtotalValue = 0;

    AppState.cart.forEach((item, i) => {
        const harga = parseNumberSafe(item.hAsli);
        const qty = Math.max(1, parseInt(item.qty, 10) || 1);
        const subtotal = harga * qty;
        subtotalValue += subtotal;

        htmlList += `
            <li class="list-group-item d-flex justify-content-between gap-2 lh-sm align-items-center bg-light border-0 mb-2 rounded-3">
                <div class="flex-grow-1">
                    <h6 class="my-0 mb-1" style="font-size:0.9rem; color:#1e1b4b; font-weight:700;">${escapeHtml(item.nama)}</h6>
                    <small class="text-muted d-block mb-1">${formatRupiah(harga)} / item</small>
                    <div class="qty-stepper">
                        <button type="button" onclick="ubahQtyKeranjang(${i}, -1)" aria-label="Kurangi jumlah">&minus;</button>
                        <span>${qty}</span>
                        <button type="button" onclick="ubahQtyKeranjang(${i}, 1)" aria-label="Tambah jumlah">+</button>
                    </div>
                </div>
                <div class="text-end">
                    <span class="text-primary fw-bold d-block mb-2" style="font-size:0.9rem;">${formatRupiah(subtotal)}</span>
                    <button type="button" class="btn btn-sm btn-outline-danger" onclick="hapusDariKeranjang(${i})" title="Hapus item" aria-label="Hapus ${escapeHtml(item.nama)}">
                        <i class="fa-solid fa-trash"></i>
                    </button>
                </div>
            </li>`;
    });

    container.innerHTML = htmlList + "</ul>";

    const vStatusEl = document.getElementById("cart-voucher-status");
    const discountVal = AppState.appliedVoucher ? parseNumberSafe(AppState.appliedVoucher.discount) : 0;
    const finalTotal = Math.max(0, subtotalValue - discountVal);

    if (vStatusEl) {
        if (AppState.appliedVoucher) {
            vStatusEl.innerHTML = `
                <div class="d-flex justify-content-between align-items-center mt-1 text-success small fw-bold">
                    <span><i class="fa-solid fa-ticket"></i> ${escapeHtml(AppState.appliedVoucher.kode)} (-${formatRupiah(discountVal)})</span>
                    <button type="button" class="btn btn-sm btn-link text-danger p-0" onclick="hapusVoucher()">Hapus</button>
                </div>`;
        } else {
            vStatusEl.innerHTML = "";
        }
    }

    if (discountVal > 0) {
        txtTotal.innerHTML = `
            <div class="small text-muted fw-normal">Subtotal: ${formatRupiah(subtotalValue)}</div>
            <div class="small text-danger fw-semibold">Diskon: -${formatRupiah(discountVal)}</div>
            <div>Total: ${formatRupiah(finalTotal)}</div>`;
    } else {
        txtTotal.textContent = `Total: ${formatRupiah(finalTotal)}`;
    }

    txtTotal.classList.remove("d-none");
    btnCheckout.classList.remove("d-none");
    if (btnPdf) btnPdf.classList.remove("d-none");
    if (boxVoucher) boxVoucher.classList.remove("d-none");
    boxData.classList.remove("d-none");
}

function ubahQtyKeranjang(index, delta) {
    const item = AppState.cart[index];
    if (!item) return;
    const nextQty = (parseInt(item.qty, 10) || 1) + delta;
    if (nextQty <= 0) {
        hapusDariKeranjang(index);
        return;
    }
    item.qty = Math.min(999, nextQty);
    saveCart();
    updateCartBadge();
    renderCartUI();
}

function hapusDariKeranjang(index) {
    AppState.cart.splice(index, 1);
    saveCart();
    updateCartBadge();
    renderCartUI();
}

function bukaModalPemesan() {
    document.getElementById("co-nama").value = document.getElementById("cart-in-nama").value;
    document.getElementById("co-wa").value = document.getElementById("cart-in-wa").value;
    document.getElementById("co-instansi").value = document.getElementById("cart-in-instansi").value;
    document.getElementById("co-kota").value = document.getElementById("cart-in-kota").value;
    if (AppState.ui.checkoutModal) AppState.ui.checkoutModal.show();
}

function simpanDataPemesan(e) {
    e.preventDefault();
    const nama = document.getElementById("co-nama").value.trim();
    const wa = document.getElementById("co-wa").value.trim();
    const instansi = document.getElementById("co-instansi").value.trim();
    const kota = document.getElementById("co-kota").value.trim();

    if (normalizePhone(wa).length < 9) {
        Swal.fire("Nomor WA Tidak Valid", "Masukkan nomor WhatsApp aktif yang valid (minimal 9 digit).", "warning");
        return;
    }

    document.getElementById("cart-in-nama").value = nama;
    document.getElementById("cart-in-wa").value = wa;
    document.getElementById("cart-in-instansi").value = instansi;
    document.getElementById("cart-in-kota").value = kota;

    saveBuyerStorage({ nama, wa, instansi, kota });

    if (AppState.ui.checkoutModal) AppState.ui.checkoutModal.hide();
    Swal.fire({ icon: "success", title: "Data Disimpan", text: "Silakan klik Checkout & Kirim", timer: 1400, showConfirmButton: false });
}

function prosesKirimWA(e) {
    if (e) e.preventDefault();
    if (AppState.cart.length === 0) return;

    const namaUser = document.getElementById("cart-in-nama").value.trim();
    const waUser = document.getElementById("cart-in-wa").value.trim();
    const instansiUser = document.getElementById("cart-in-instansi").value.trim();
    const kotaUser = document.getElementById("cart-in-kota").value.trim();

    if (!namaUser || !kotaUser || !waUser || normalizePhone(waUser).length < 9) {
        bukaModalPemesan();
        setTimeout(() => {
            Swal.fire("Data Belum Lengkap", "Isi Nama, Nomor WA aktif, dan Kota domisili terlebih dahulu.", "warning");
        }, 250);
        return;
    }

    const buyerInfo = { nama: namaUser, wa: waUser, instansi: instansiUser, kota: kotaUser };
    saveBuyerStorage(buyerInfo);

    // Gunakan ID tombol langsung (menghindari bug e.target mengenai tag <i> di dalam tombol)
    const btn = document.getElementById("btn-checkout");
    const originalHtml = `<i class="fa-brands fa-whatsapp fs-5"></i> Checkout & Kirim`;
    btn.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i> Memproses Pesanan...`;
    btn.disabled = true;

    const cartSnapshot = AppState.cart.slice();
    const activeVoucherCode = AppState.appliedVoucher ? AppState.appliedVoucher.kode : "";

    gasAPI_POST({
        action: "saveOrderData",
        buyerInfo: buyerInfo,
        cartItems: cartSnapshot,
        voucherCode: activeVoucherCode
    })
        .then(res => {
            btn.innerHTML = originalHtml;
            btn.disabled = false;

            if (!res || res.status !== "success") {
                Swal.fire("Gagal Menyimpan", (res && res.message) || "Terjadi kesalahan saat menyimpan pesanan.", "error");
                return;
            }

            const waAdmin = normalizePhone(AppState.appSettings.wa);
            const orderId = res.orderId || "";
            const verifiedItems = Array.isArray(res.items) && res.items.length > 0 ? res.items : cartSnapshot;
            const subtotalOrder = typeof res.subtotalOrder === "number"
                ? res.subtotalOrder
                : verifiedItems.reduce((sum, it) => sum + parseNumberSafe(it.harga || it.hAsli) * (parseInt(it.qty, 10) || 1), 0);
            const discountAmount = parseNumberSafe(res.discountAmount);
            const appliedVoucher = res.voucherCode || "";
            const totalValue = typeof res.serverTotal === "number"
                ? res.serverTotal
                : Math.max(0, subtotalOrder - discountAmount);

            // Simpan ke riwayat lokal perangkat agar pembeli mudah melacak pesanan & cetak invoice
            const invoiceRecord = {
                id: orderId,
                tanggal: res.tanggal || new Date().toLocaleDateString("id-ID"),
                wa: waUser,
                nama: namaUser,
                instansi: instansiUser,
                kota: kotaUser,
                voucherCode: appliedVoucher,
                subtotalBeforeDiscount: subtotalOrder,
                discountAmount: discountAmount,
                grandTotal: totalValue,
                total: totalValue,
                overallStatus: "Pending",
                items: verifiedItems
            };
            AppState.lastTrackedOrder = invoiceRecord;
            if (typeof simpanRiwayatPesananLokal === "function") {
                simpanRiwayatPesananLokal(invoiceRecord);
            }

            const lines = [
                `Halo Admin ${AppState.appSettings.profNama || "Farypin Store"}, saya melakukan pemesanan via Web.`,
                orderId ? `*ID Pesanan*: ${orderId}` : "",
                "",
                "*DATA PEMESAN*",
                `Nama: ${namaUser}`,
                `WA: ${waUser}`,
                instansiUser ? `Instansi: ${instansiUser}` : "",
                `Kota: ${kotaUser}`,
                "",
                "*DETAIL PESANAN*"
            ].filter(Boolean);

            verifiedItems.forEach(item => {
                lines.push(`- ${item.nama} (${item.qty}x)`);
            });

            lines.push("");
            if (discountAmount > 0) {
                lines.push(`Subtotal: ${formatRupiah(subtotalOrder)}`);
                lines.push(`Diskon Voucher (${appliedVoucher}): -${formatRupiah(discountAmount)}`);
            }
            lines.push(`*Total Bayar: ${formatRupiah(totalValue)}*`);
            lines.push("");
            lines.push("Mohon panduannya untuk proses pembayaran.");

            const waUrl = waAdmin ? `https://wa.me/${waAdmin}?text=${encodeURIComponent(lines.join("\n"))}` : "";

            // Kosongkan keranjang & voucher
            AppState.cart = [];
            AppState.appliedVoucher = null;
            const vIn = document.getElementById("cart-voucher-input");
            if (vIn) vIn.value = "";
            saveCart();
            updateCartBadge();
            renderCartUI();
            if (AppState.ui.cartOffcanvas) AppState.ui.cartOffcanvas.hide();
            fetchBuyersTicker();

            if (waUrl) {
                window.open(waUrl, "_blank", "noopener,noreferrer");
            }

            // Modal fallback dengan opsi Unduh Invoice PDF & Buka WhatsApp
            Swal.fire({
                icon: "success",
                title: "Pesanan Tercatat!",
                html: `
                    <div class="text-start small">
                        ${orderId ? `<p class="mb-1">ID Pesanan Anda: <b class="text-primary">${escapeHtml(orderId)}</b></p>` : ""}
                        ${discountAmount > 0 ? `<p class="mb-1 text-danger">Diskon (${escapeHtml(appliedVoucher)}): -${formatRupiah(discountAmount)}</p>` : ""}
                        <p class="mb-2">Total Bayar: <b>${formatRupiah(totalValue)}</b></p>
                        <p class="text-muted mb-0">Anda dapat memantau progres di menu <b>Lacak Pesanan</b> atau mengunduh Invoice PDF di bawah ini.</p>
                    </div>`,
                confirmButtonText: `<i class="fa-brands fa-whatsapp"></i> Buka WhatsApp`,
                confirmButtonColor: "#25D366",
                showDenyButton: true,
                denyButtonText: `<i class="fa-solid fa-file-pdf"></i> Unduh Invoice PDF`,
                denyButtonColor: "#4f46e5",
                showCancelButton: true,
                cancelButtonText: "Tutup"
            }).then(modalRes => {
                if (modalRes.isConfirmed && waUrl) {
                    window.open(waUrl, "_blank", "noopener,noreferrer");
                } else if (modalRes.isDenied && typeof unduhInvoicePesanan === "function") {
                    unduhInvoicePesanan(invoiceRecord);
                }
            });
        })
        .catch(err => {
            btn.innerHTML = originalHtml;
            btn.disabled = false;
            Swal.fire("Koneksi Terputus", err.message || "Gagal tersambung ke server.", "error");
        });
}
