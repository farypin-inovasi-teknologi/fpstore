// ============================================================
// FPSTORE — Panel Admin (Auth, Dashboard, Orders, Products,
//           Master Opsi Harga, Moderasi Ulasan, Settings, Crop)
// ============================================================

// ------------------------------------------------------------
// 1. AUTENTIKASI ADMIN
// ------------------------------------------------------------
function togglePassword() {
    const passInput = document.getElementById("logPass");
    const passIcon = document.getElementById("toggleIcon");
    if (!passInput || !passIcon) return;

    const isPassword = passInput.type === "password";
    passInput.type = isPassword ? "text" : "password";
    passIcon.classList.toggle("fa-eye", !isPassword);
    passIcon.classList.toggle("fa-eye-slash", isPassword);
}

function setAdminUI(isAdmin) {
    const btnDesk = document.getElementById("nav-btn-login-desktop");
    const btnMob = document.getElementById("nav-btn-login-mobile");
    if (btnDesk) btnDesk.classList.toggle("d-none", isAdmin);
    if (btnMob) btnMob.classList.toggle("d-none", isAdmin);

    if (typeof document !== "undefined" && document.body) {
        document.body.classList.toggle("admin-logged-in", Boolean(isAdmin));
    }

    const sideName = document.getElementById("sidebar-admin-name");
    if (sideName) {
        sideName.textContent = (isAdmin && AppState.currentUser && AppState.currentUser.nama)
            ? AppState.currentUser.nama
            : "Administrator";
    }

    document.querySelectorAll(".admin-only").forEach(el => {
        el.classList.toggle("d-none", !isAdmin);
    });
}

function isAdminLoggedIn() {
    if (!AppState.currentUser || AppState.currentUser.role !== "admin" || !AppState.currentUser.token) {
        return false;
    }
    if (AppState.currentUser.expiresAt && Date.now() > AppState.currentUser.expiresAt) {
        AppState.currentUser = null;
        localStorage.removeItem("faryUser");
        setAdminUI(false);
        return false;
    }
    return true;
}

function handleLogin(e) {
    e.preventDefault();
    const loadData = mulaiLoadingBtn("btnLog", "Masuk");

    gasAPI_POST({
        action: "loginUser",
        email: document.getElementById("logEmail").value.trim(),
        password: document.getElementById("logPass").value
    })
        .then(res => {
            stopLoadingBtn(loadData);
            if (res && res.status === "success" && res.user) {
                AppState.currentUser = res.user;
                localStorage.setItem("faryUser", JSON.stringify(AppState.currentUser));
                setAdminUI(true);
                document.getElementById("logPass").value = "";
                Swal.fire({ icon: "success", title: "Berhasil", text: `Selamat datang, ${res.user.nama || "Admin"}`, timer: 1600, showConfirmButton: false });
                navTo("admin-dashboard");
            } else {
                Swal.fire("Gagal Login", (res && res.message) || "Email atau Password salah!", "error");
            }
        })
        .catch(err => {
            stopLoadingBtn(loadData);
            Swal.fire("Error", err.message || "Gagal tersambung ke server.", "error");
        });
}

function forceLogoutExpired(message) {
    AppState.currentUser = null;
    localStorage.removeItem("faryUser");
    setAdminUI(false);
    Swal.fire("Sesi Berakhir", message || "Silakan login kembali.", "warning");
    navTo("login");
}

function logout() {
    Swal.fire({
        title: "Yakin Ingin Keluar?",
        text: "Anda harus login kembali untuk masuk ke Dasbor Admin.",
        icon: "warning",
        showCancelButton: true,
        confirmButtonColor: "#d33",
        cancelButtonColor: "#3085d6",
        confirmButtonText: "Ya, Keluar!",
        cancelButtonText: "Batal"
    }).then(result => {
        if (!result.isConfirmed) return;

        const prevUser = AppState.currentUser;
        AppState.currentUser = null;
        localStorage.removeItem("faryUser");
        setAdminUI(false);

        if (prevUser && prevUser.token) {
            gasAPI_POST({ action: "logoutUser", auth: prevUser }).catch(() => {});
        }

        navTo("public");
        Swal.fire({ icon: "success", title: "Berhasil", text: "Anda telah keluar dari sistem.", timer: 1500, showConfirmButton: false });
    });
}

// ------------------------------------------------------------
// 2. DASHBOARD STATISTIK
// ------------------------------------------------------------
function loadDashboardStats() {
    if (!isAdminLoggedIn()) return;

    gasAPI_POST({ action: "getDashboardStats", auth: AppState.currentUser })
        .then(s => {
            if (!s || s.status === "error") return;
            const setText = (id, val) => {
                const el = document.getElementById(id);
                if (el) el.textContent = val;
            };
            setText("stat-prod", String(s.totalProducts || 0));
            setText("stat-user", String(s.totalUsers || 0));
            setText("stat-order", String(s.totalOrders || 0));
            setText("stat-pending", String(s.pendingOrders || 0));
            setText("stat-revenue", formatRupiah(s.totalRevenue || 0));
            setText("stat-reviews", String(s.totalReviews || 0));
            setText("stat-vouchers", String(s.totalVouchers || 0));

            renderDashboardCharts(s.monthlyStats || [], s.statusBreakdown || {});
            renderTopProductsList(s.topProducts || []);
        })
        .catch(err => {
            console.error("Gagal load statistik:", err);
        });
}

function renderDashboardCharts(monthlyStats, statusBreakdown) {
    if (typeof Chart === "undefined") return;

    const revCanvas = document.getElementById("chartRevenue");
    if (revCanvas) {
        if (AppState.charts.revenueChart) AppState.charts.revenueChart.destroy();
        AppState.charts.revenueChart = new Chart(revCanvas, {
            type: "bar",
            data: {
                labels: monthlyStats.map(m => m.label),
                datasets: [
                    {
                        label: "Omzet (Rp)",
                        data: monthlyStats.map(m => m.revenue || 0),
                        backgroundColor: "rgba(79, 70, 229, 0.78)",
                        borderRadius: 6
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { display: false }
                },
                scales: {
                    y: {
                        beginAtZero: true,
                        ticks: {
                            callback: val => "Rp " + Number(val).toLocaleString("id-ID")
                        }
                    }
                }
            }
        });
    }

    const stCanvas = document.getElementById("chartStatus");
    if (stCanvas) {
        if (AppState.charts.statusChart) AppState.charts.statusChart.destroy();
        const counts = [
            statusBreakdown.Pending || 0,
            statusBreakdown.Proses || 0,
            statusBreakdown.Selesai || 0,
            statusBreakdown.Batal || 0
        ];
        AppState.charts.statusChart = new Chart(stCanvas, {
            type: "doughnut",
            data: {
                labels: ["Pending", "Proses", "Selesai", "Batal"],
                datasets: [
                    {
                        data: counts,
                        backgroundColor: ["#64748b", "#f59e0b", "#10b981", "#ef4444"]
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { position: "bottom" }
                }
            }
        });
    }
}

function renderTopProductsList(topProducts) {
    const box = document.getElementById("dashboard-top-products");
    if (!box) return;

    if (!Array.isArray(topProducts) || topProducts.length === 0) {
        box.innerHTML = `<p class="text-muted small mb-0">Belum ada data penjualan produk.</p>`;
        return;
    }

    box.innerHTML = `
        <div class="table-responsive">
            <table class="table table-sm table-hover align-middle mb-0" style="font-size:0.88rem;">
                <thead class="table-light">
                    <tr>
                        <th style="width:45px;">#</th>
                        <th>Nama Aplikasi</th>
                        <th class="text-center">Terjual</th>
                        <th class="text-end">Omzet</th>
                    </tr>
                </thead>
                <tbody>
                    ${topProducts.map((tp, idx) => `
                        <tr>
                            <td><span class="badge ${idx === 0 ? "bg-warning text-dark" : "bg-secondary"}">${idx + 1}</span></td>
                            <td class="fw-semibold">${escapeHtml(tp.nama)}</td>
                            <td class="text-center fw-bold">${tp.qty}</td>
                            <td class="text-end text-success fw-semibold">${formatRupiah(tp.revenue)}</td>
                        </tr>`).join("")}
                </tbody>
            </table>
        </div>`;
}

// ------------------------------------------------------------
// 3. MANAJEMEN PESANAN (DIKELOMPOKKAN PER PEMESAN/ORDER + DETAIL MODAL + BUAT INV-KWT)
// ------------------------------------------------------------
function loadAdminOrders() {
    if (!isAdminLoggedIn()) return;
    const tbody = document.getElementById("table-orders-body");
    if (!tbody) return;

    tbody.innerHTML = `<tr><td colspan="9" class="text-center py-4"><i class="fa-solid fa-spinner fa-spin"></i> Mengambil data pemesanan...</td></tr>`;

    if ((!AppState.dbProducts || AppState.dbProducts.length === 0) && typeof fetchProductsFromSheet === "function") {
        fetchProductsFromSheet();
    }

    gasAPI_POST({ action: "getOrders", auth: AppState.currentUser })
        .then(orders => {
            if (!Array.isArray(orders)) {
                tbody.innerHTML = `<tr><td colspan="9" class="text-center text-danger">Gagal memuat data pesanan.</td></tr>`;
                return;
            }
            AppState.dbOrders = orders;
            renderAdminOrdersTable();
        })
        .catch(err => {
            tbody.innerHTML = `<tr><td colspan="9" class="text-center text-danger">${escapeHtml(err.message || "Koneksi gagal.")}</td></tr>`;
        });
}

function getGroupedAdminOrders() {
    const rawList = Array.isArray(AppState.dbOrders) ? AppState.dbOrders : [];
    const groupMap = new Map();

    rawList.forEach((o, idx) => {
        const cleanId = String(o.id || "").trim();
        const groupKey = cleanId ? cleanId : `ROW_${o.rowIdx || idx}`;

        if (!groupMap.has(groupKey)) {
            groupMap.set(groupKey, {
                groupKey: groupKey,
                id: cleanId,
                tanggal: o.tanggal || "",
                wa: o.wa || "",
                nama: o.nama || "",
                instansi: o.instansi || "",
                kota: o.kota || "",
                voucherCode: o.voucherCode || "",
                items: [],
                subtotalRp: 0,
                discountTotal: 0,
                totalRp: 0,
                status: o.status || "Pending"
            });
        }

        const g = groupMap.get(groupKey);
        if (!g.voucherCode && o.voucherCode) g.voucherCode = o.voucherCode;

        const qty = Math.max(1, parseNumberSafe(o.qty) || 1);
        const harga = parseNumberSafe(o.harga);
        const total = parseNumberSafe(o.total);
        const discount = parseNumberSafe(o.discount);

        g.items.push({
            rowIdx: o.rowIdx || 0,
            rowUid: o.rowUid || "",
            produk: o.produk || "-",
            qty: qty,
            harga: harga || Math.round(total / qty),
            subtotal: (harga ? harga * qty : total + discount),
            total: total,
            discount: discount,
            status: o.status || "Pending"
        });

        g.subtotalRp += (harga ? harga * qty : total + discount);
        g.discountTotal += discount;
        g.totalRp += total;
    });

    const groups = Array.from(groupMap.values());
    groups.forEach(g => {
        // Urutkan item sesuai urutan baris asli di Spreadsheet (item #1 di atas)
        g.items.sort((a, b) => (a.rowIdx || 0) - (b.rowIdx || 0));

        const statuses = g.items.map(it => it.status || "Pending");
        if (statuses.every(s => s === "Selesai")) g.status = "Selesai";
        else if (statuses.every(s => s === "Batal")) g.status = "Batal";
        else if (statuses.some(s => s === "Proses" || s === "Selesai")) g.status = "Proses";
        else g.status = "Pending";
    });

    return groups;
}

function getFilteredAdminOrders() {
    const statusFilter = (document.getElementById("filter-order-status") || {}).value || "Semua";
    const keyword = ((document.getElementById("search-order-input") || {}).value || "").trim().toLowerCase();

    return AppState.dbOrders.filter(o => {
        if (statusFilter !== "Semua" && o.status !== statusFilter) return false;
        if (!keyword) return true;
        return (
            String(o.id || "").toLowerCase().includes(keyword) ||
            String(o.nama || "").toLowerCase().includes(keyword) ||
            String(o.instansi || "").toLowerCase().includes(keyword) ||
            String(o.kota || "").toLowerCase().includes(keyword) ||
            String(o.produk || "").toLowerCase().includes(keyword) ||
            String(o.wa || "").toLowerCase().includes(keyword)
        );
    });
}

function getFilteredGroupedAdminOrders() {
    const statusFilter = (document.getElementById("filter-order-status") || {}).value || "Semua";
    const keyword = ((document.getElementById("search-order-input") || {}).value || "").trim().toLowerCase();

    return getGroupedAdminOrders().filter(g => {
        if (statusFilter !== "Semua" && g.status !== statusFilter) return false;
        if (!keyword) return true;
        const matchHeader = (
            String(g.id || "").toLowerCase().includes(keyword) ||
            String(g.nama || "").toLowerCase().includes(keyword) ||
            String(g.instansi || "").toLowerCase().includes(keyword) ||
            String(g.kota || "").toLowerCase().includes(keyword) ||
            String(g.wa || "").toLowerCase().includes(keyword)
        );
        if (matchHeader) return true;
        return g.items.some(it => String(it.produk || "").toLowerCase().includes(keyword));
    });
}

function renderAdminOrdersTable() {
    const tbody = document.getElementById("table-orders-body");
    if (!tbody) return;

    const groups = getFilteredGroupedAdminOrders();
    if (groups.length === 0) {
        tbody.innerHTML = `<tr><td colspan="9" class="text-center py-4 text-muted">Tidak ada data pesanan yang cocok.</td></tr>`;
        return;
    }

    let rowHtml = "";
    let sumRp = 0;

    groups.forEach(g => {
        const badgeColor =
            g.status === "Selesai" ? "bg-success" :
            g.status === "Proses" ? "bg-warning text-dark" :
            g.status === "Batal" ? "bg-danger" : "bg-secondary";

        const waClean = normalizePhone(g.wa);
        if (g.status !== "Batal") sumRp += parseNumberSafe(g.totalRp);

        const selectHtml = `
            <select class="form-select form-select-sm" data-order-status-group="${escapeHtml(g.groupKey)}">
                <option value="Pending" ${g.status === "Pending" ? "selected" : ""}>Pending</option>
                <option value="Proses" ${g.status === "Proses" ? "selected" : ""}>Proses</option>
                <option value="Selesai" ${g.status === "Selesai" ? "selected" : ""}>Selesai</option>
                <option value="Batal" ${g.status === "Batal" ? "selected" : ""}>Batal</option>
            </select>`;

        rowHtml += `
            <tr>
                <td>
                    <small class="d-block fw-semibold">${escapeHtml(g.tanggal)}</small>
                    <small class="text-muted" style="font-size:0.72rem;">${escapeHtml(g.id || "-")}</small>
                </td>
                <td>
                    ${waClean
                        ? `<a href="https://wa.me/${escapeHtml(waClean)}" target="_blank" rel="noopener noreferrer" class="text-decoration-none fw-bold text-success"><i class="fa-brands fa-whatsapp"></i> +${escapeHtml(waClean)}</a>`
                        : escapeHtml(g.wa)}
                </td>
                <td>
                    <b>${escapeHtml(g.nama)}</b>
                    ${g.instansi ? `<br><small class="text-muted">${escapeHtml(g.instansi)}</small>` : ""}
                </td>
                <td>${escapeHtml(g.kota)}</td>
                <td class="text-center">
                    <button type="button" class="btn btn-sm btn-outline-primary fw-bold text-nowrap" data-order-detail="${escapeHtml(g.groupKey)}">
                        <i class="fa-solid fa-eye me-1"></i> Detail (${g.items.length})
                    </button>
                </td>
                <td class="text-nowrap fw-semibold">
                    ${formatRupiah(g.totalRp)}
                    ${g.voucherCode ? `<br><span class="badge bg-info-subtle text-primary border" style="font-size:0.65rem;"><i class="fa-solid fa-ticket"></i> ${escapeHtml(g.voucherCode)}</span>` : ""}
                </td>
                <td><span class="badge ${badgeColor}">${escapeHtml(g.status)}</span></td>
                <td>${selectHtml}</td>
                <td class="text-center text-nowrap">
                    <button type="button" class="btn btn-sm btn-success fw-bold shadow-sm" data-order-invkwt="${escapeHtml(g.groupKey)}" title="Buat Invoice &amp; Kwitansi dari Pesanan Ini">
                        <i class="fa-solid fa-file-invoice-dollar me-1"></i> Buat Inv-Kwt
                    </button>
                </td>
            </tr>`;
    });

    rowHtml += `
        <tr class="table-warning text-dark fs-6">
            <td colspan="5" class="text-end fw-bold py-3">TOTAL AKTIF (NON-BATAL):</td>
            <td class="fw-bold text-danger text-nowrap py-3">${formatRupiah(sumRp)}</td>
            <td colspan="3"></td>
        </tr>`;

    tbody.innerHTML = rowHtml;
}

function lihatDetailProdukOrder(groupKey) {
    const group = getGroupedAdminOrders().find(g => g.groupKey === String(groupKey));
    if (!group) return;

    const bodyEl = document.getElementById("order-detail-modal-body");
    if (!bodyEl) return;

    const badgeColor =
        group.status === "Selesai" ? "bg-success" :
        group.status === "Proses" ? "bg-warning text-dark" :
        group.status === "Batal" ? "bg-danger" : "bg-secondary";

    const itemsRows = group.items
        .map((it, idx) => `
            <tr>
                <td class="text-center">${idx + 1}</td>
                <td class="fw-semibold">${escapeHtml(it.produk)}</td>
                <td class="text-center fw-bold">${it.qty}</td>
                <td class="text-end text-nowrap">${formatRupiah(it.harga)}</td>
                <td class="text-end text-nowrap fw-bold">${formatRupiah(it.subtotal)}</td>
            </tr>`)
        .join("");

    const discountFooterHtml = group.discountTotal > 0 ? `
        <tr>
            <td colspan="4" class="text-end text-muted fw-semibold">Subtotal:</td>
            <td class="text-end text-nowrap fw-semibold">${formatRupiah(group.subtotalRp)}</td>
        </tr>
        <tr>
            <td colspan="4" class="text-end text-success fw-semibold">Potongan Voucher ${group.voucherCode ? "(" + escapeHtml(group.voucherCode) + ")" : ""}:</td>
            <td class="text-end text-nowrap text-success fw-semibold">- ${formatRupiah(group.discountTotal)}</td>
        </tr>` : "";

    bodyEl.innerHTML = `
        <div class="bg-light rounded-3 p-3 border mb-3">
            <div class="row g-2 small">
                <div class="col-md-6">
                    <div class="text-muted">Pemesan / Instansi:</div>
                    <div class="fw-bold fs-6 text-dark">${escapeHtml(group.nama)}</div>
                    ${group.instansi ? `<div class="text-primary fw-semibold">${escapeHtml(group.instansi)}</div>` : ""}
                </div>
                <div class="col-md-6 text-md-end">
                    <div><span class="text-muted">ID Pesanan:</span> <b>${escapeHtml(group.id || "-")}</b></div>
                    <div><span class="text-muted">Tanggal:</span> <b>${escapeHtml(group.tanggal)}</b></div>
                    <div class="mt-1"><span class="badge ${badgeColor}">${escapeHtml(group.status)}</span></div>
                </div>
                <div class="col-12 border-top pt-2 mt-2 d-flex flex-wrap justify-content-between gap-2">
                    <span><i class="fa-solid fa-location-dot text-danger me-1"></i> ${escapeHtml(group.kota || "-")}</span>
                    <span><i class="fa-brands fa-whatsapp text-success me-1"></i> +${escapeHtml(normalizePhone(group.wa) || group.wa)}</span>
                </div>
            </div>
        </div>

        <div class="table-responsive">
            <table class="table table-bordered table-sm align-middle mb-0">
                <thead class="table-dark">
                    <tr>
                        <th style="width:45px;" class="text-center">No</th>
                        <th>Nama Barang / Aplikasi</th>
                        <th style="width:75px;" class="text-center">Jumlah</th>
                        <th style="width:130px;" class="text-end">Harga Satuan</th>
                        <th style="width:140px;" class="text-end">Harga Total</th>
                    </tr>
                </thead>
                <tbody>${itemsRows}</tbody>
                <tfoot class="table-light">
                    ${discountFooterHtml}
                    <tr class="table-warning">
                        <td colspan="4" class="text-end fw-bold fs-6">JUMLAH TOTAL:</td>
                        <td class="text-end fw-bold fs-6 text-danger text-nowrap">${formatRupiah(group.totalRp)}</td>
                    </tr>
                </tfoot>
            </table>
        </div>`;

    const btnBuatIk = document.getElementById("btn-order-detail-buat-invkwt");
    if (btnBuatIk) {
        btnBuatIk.onclick = function () {
            if (typeof buatInvKwtDariOrder === "function") {
                buatInvKwtDariOrder(group.groupKey);
            }
        };
    }

    if (AppState.ui.orderDetailModal) AppState.ui.orderDetailModal.show();
}

function ubahStatusOrderGrup(groupKey, selectEl) {
    const group = getGroupedAdminOrders().find(g => g.groupKey === String(groupKey));
    if (!group || !group.items.length) return;

    const prevStatus = group.status;
    const newVal = selectEl.value;
    const firstItem = group.items[0];
    const stopLoading = tampilSwalLoading("Memperbarui Status Pesanan");

    gasAPI_POST({
        action: "updateOrderStatus",
        auth: AppState.currentUser,
        rowIdx: firstItem.rowIdx,
        orderKey: {
            updateGroup: Boolean(group.id),
            id: group.id,
            rowUid: firstItem.rowUid || "",
            produk: firstItem.produk,
            tanggal: group.tanggal
        },
        newStatus: newVal
    })
        .then(res => {
            stopLoading();
            if (res && res.status === "success") {
                Swal.fire({ icon: "success", title: "Sukses", text: "Status pesanan diperbarui.", timer: 1400, showConfirmButton: false });
                loadAdminOrders();
                fetchBuyersTicker();
            } else {
                selectEl.value = prevStatus;
                Swal.fire("Gagal", (res && res.message) || "Status gagal diperbarui.", "error");
            }
        })
        .catch(err => {
            stopLoading();
            selectEl.value = prevStatus;
            Swal.fire("Error", err.message || "Gagal tersambung ke server.", "error");
        });
}

function ubahStatusOrder(orderIndex, selectEl) {
    const order = AppState.dbOrders[orderIndex];
    if (!order) return;
    ubahStatusOrderGrup(order.id ? String(order.id).trim() : `ROW_${order.rowIdx || orderIndex}`, selectEl);
}

function exportOrdersCSV() {
    const list = getFilteredAdminOrders();
    if (!list.length) {
        Swal.fire("Kosong", "Tidak ada data pesanan untuk diekspor.", "info");
        return;
    }

    const csvEscape = v => `"${String(v === null || v === undefined ? "" : v).replace(/"/g, '""')}"`;
    const headers = ["ID Order", "Tanggal", "Nomor WA", "Nama Pemesan", "Instansi", "Kota", "Produk", "Qty", "Harga Satuan", "Total Harga", "Status"];
    const rows = [headers.map(csvEscape).join(",")];

    list.forEach(o => {
        rows.push([
            o.id, o.tanggal, o.wa, o.nama, o.instansi, o.kota,
            o.produk, o.qty, o.harga, o.total, o.status
        ].map(csvEscape).join(","));
    });

    const blob = new Blob(["\uFEFF" + rows.join("\r\n")], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `pesanan-fpstore-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
}

// ------------------------------------------------------------
// 4. MANAJEMEN KATALOG PRODUK
// ------------------------------------------------------------
function loadAdminTable() {
    if (!isAdminLoggedIn()) return;
    const tbody = document.getElementById("table-produk-body");
    if (!tbody) return;

    tbody.innerHTML = `<tr><td colspan="6" class="text-center py-4"><i class="fa-solid fa-spinner fa-spin"></i> Memuat data produk...</td></tr>`;

    gasAPI_GET("getProducts")
        .then(products => {
            if (!Array.isArray(products) || products.length === 0) {
                tbody.innerHTML = `<tr><td colspan="6" class="text-center py-4 text-muted">Belum ada produk.</td></tr>`;
                return;
            }

            // Sinkronkan AppState.dbProducts agar editProduct() selalu memakai data terbaru
            AppState.dbProducts = products;

            let rowHtml = "";
            products.forEach(p => {
                const opsiList = parseProductOptions(p);
                const sysInfo = opsiList.length > 0
                    ? `<span class="badge bg-warning text-dark">${opsiList.length} Varian</span>`
                    : `<span class="badge bg-secondary">Harga Pas</span>`;

                const rawFoto = sanitizeUrl(p.fotoUrl);
                const thumbUrl = rawFoto ? rawFoto.replace("sz=w1000", "sz=w100") : APP_CONFIG.PLACEHOLDER_IMG;

                rowHtml += `
                    <tr>
                        <td><img src="${escapeHtml(thumbUrl)}" alt="${escapeHtml(p.nama)}" width="42" height="42" style="object-fit:cover; border-radius:6px;" onerror="this.onerror=null;this.src='${APP_CONFIG.PLACEHOLDER_IMG}';"></td>
                        <td class="fw-semibold">${escapeHtml(p.nama)}</td>
                        <td><span class="badge bg-light text-dark border">${escapeHtml(p.kategori || "Umum")}</span></td>
                        <td class="text-nowrap">${formatRupiah(getLowestProductPrice(p))}</td>
                        <td>${sysInfo}</td>
                        <td class="text-nowrap">
                            <button type="button" class="btn btn-sm btn-info text-white me-1" data-edit-prod="${escapeHtml(p.id)}" title="Edit"><i class="fa-solid fa-pen"></i></button>
                            <button type="button" class="btn btn-sm btn-danger" data-del-prod="${escapeHtml(p.id)}" title="Hapus"><i class="fa-solid fa-trash"></i></button>
                        </td>
                    </tr>`;
            });
            tbody.innerHTML = rowHtml;
        })
        .catch(err => {
            tbody.innerHTML = `<tr><td colspan="6" class="text-center text-danger">${escapeHtml(err.message || "Gagal memuat produk.")}</td></tr>`;
        });
}

function renderCheckboxOpsi(selectedRaw = "") {
    const container = document.getElementById("container-opsi-harga");
    if (!container) return;

    if (!AppState.dbOpsiHarga.length) {
        container.innerHTML = `<small class="text-danger">Master opsi kosong. Tambahkan dulu di menu Admin &gt; Opsi Harga.</small>`;
        return;
    }

    const selectedArr = parseProductOptions({ opsiSiswa: selectedRaw });
    const selectedIds = selectedArr.map(s => String(s.id));

    let html = "";
    AppState.dbOpsiHarga.forEach((opt, idx) => {
        const isChecked = selectedIds.includes(String(opt.id)) ? "checked" : "";
        html += `
            <div class="form-check form-check-inline border bg-white p-2 rounded" style="margin:0;">
                <input class="form-check-input check-opsi-produk" type="checkbox" data-opsi-index="${idx}" id="chk-${escapeHtml(opt.id)}" style="margin-left: 5px;" ${isChecked}>
                <label class="form-check-label ms-1" for="chk-${escapeHtml(opt.id)}">${escapeHtml(opt.nama)} (${formatRupiah(opt.harga)})</label>
            </div>`;
    });
    container.innerHTML = html;
}

function openModalProduct() {
    document.getElementById("formProduct").reset();
    document.getElementById("prod-id").value = "";
    document.getElementById("prod-fotoUrl").value = "";
    document.getElementById("prod-kategori").value = "Pendidikan";
    if (AppState.ui.quill) AppState.ui.quill.root.innerHTML = "";
    AppState.base64Images.prod = null;
    AppState.currentScreenshots = [];
    AppState.pendingSSCount = 0;

    const preview = document.getElementById("preview-prod");
    if (preview) preview.style.display = "none";
    document.getElementById("preview-ss-container").innerHTML = "";

    renderCheckboxOpsi("");
    if (AppState.ui.productModal) AppState.ui.productModal.show();
}

function editProduct(id) {
    const p = AppState.dbProducts.find(item => item.id === id);
    if (!p) return;

    document.getElementById("prod-id").value = p.id;
    document.getElementById("prod-nama").value = p.nama || "";
    document.getElementById("prod-detail").value = p.detail || "";
    document.getElementById("prod-kategori").value = p.kategori || "Umum";
    if (AppState.ui.quill) AppState.ui.quill.root.innerHTML = sanitizeRichHtml(p.spesifikasi || "");
    document.getElementById("prod-hCoret").value = p.hCoret || "";
    document.getElementById("prod-hAsli").value = p.hAsli || "";
    document.getElementById("prod-linkDemo").value = p.linkDemo || "";
    document.getElementById("prod-linkVid").value = p.linkVid || "";
    document.getElementById("prod-fotoUrl").value = p.fotoUrl || "";
    document.getElementById("prod-file").value = "";

    renderCheckboxOpsi(p.opsiSiswa);

    AppState.base64Images.prod = null;
    const preview = document.getElementById("preview-prod");
    if (p.fotoUrl && preview) {
        preview.src = sanitizeUrl(p.fotoUrl) || APP_CONFIG.PLACEHOLDER_IMG;
        preview.style.display = "block";
    } else if (preview) {
        preview.style.display = "none";
    }

    AppState.currentScreenshots = Array.isArray(p.screenshots) ? p.screenshots.filter(Boolean) : [];
    AppState.pendingSSCount = 0;
    renderPreviewSS();

    if (AppState.ui.productModal) AppState.ui.productModal.show();
}

function submitProduct(e) {
    if (e) e.preventDefault();

    const form = document.getElementById("formProduct");
    if (form && !form.reportValidity()) return;

    if (AppState.pendingSSCount > 0) {
        Swal.fire("Tunggu Sebentar", "Proses kompresi gambar screenshot masih berlangsung. Coba klik Simpan lagi dalam 1 detik.", "info");
        return;
    }

    const loadData = mulaiLoadingBtn("btnSaveProd", `<i class="fa-solid fa-save"></i> Simpan`);

    const checkedOpsi = [];
    document.querySelectorAll(".check-opsi-produk:checked").forEach(el => {
        const idx = parseInt(el.getAttribute("data-opsi-index"), 10);
        if (AppState.dbOpsiHarga[idx]) {
            checkedOpsi.push(AppState.dbOpsiHarga[idx]);
        }
    });

    const productData = {
        id: document.getElementById("prod-id").value,
        nama: document.getElementById("prod-nama").value.trim(),
        detail: document.getElementById("prod-detail").value.trim(),
        kategori: document.getElementById("prod-kategori").value.trim() || "Umum",
        spesifikasi: AppState.ui.quill ? sanitizeRichHtml(AppState.ui.quill.root.innerHTML) : "",
        hCoret: document.getElementById("prod-hCoret").value,
        hAsli: document.getElementById("prod-hAsli").value,
        hMidtrans: "",
        linkDemo: document.getElementById("prod-linkDemo").value.trim(),
        linkVid: document.getElementById("prod-linkVid").value.trim(),
        fotoUrl: document.getElementById("prod-fotoUrl").value,
        opsiSiswa: JSON.stringify(checkedOpsi),
        newScreenshots: AppState.currentScreenshots
    };

    gasAPI_POST({
        action: "saveProduct",
        auth: AppState.currentUser,
        productData: productData,
        base64Image: AppState.base64Images.prod
    })
        .then(res => {
            stopLoadingBtn(loadData);
            if (res && res.status === "success") {
                AppState.base64Images.prod = null;
                if (AppState.ui.productModal) AppState.ui.productModal.hide();
                Swal.fire({ icon: "success", title: "Berhasil", text: "Produk berhasil disimpan.", timer: 1600, showConfirmButton: false });
                fetchProductsFromSheet();
                loadAdminTable();
            } else {
                Swal.fire("Gagal", (res && res.message) || "Gagal menyimpan produk.", "error");
            }
        })
        .catch(err => {
            stopLoadingBtn(loadData);
            Swal.fire("Error", err.message || "Koneksi terputus saat menyimpan produk.", "error");
        });
}

function hapusProduct(id) {
    Swal.fire({
        title: "Yakin Menghapus?",
        text: "Produk dan gambarnya akan dihapus permanen!",
        icon: "warning",
        showCancelButton: true,
        confirmButtonColor: "#d33",
        confirmButtonText: "Ya, Hapus!",
        cancelButtonText: "Batal"
    }).then(result => {
        if (!result.isConfirmed) return;

        const stopLoading = tampilSwalLoading("Menghapus Produk");
        gasAPI_POST({ action: "deleteProduct", auth: AppState.currentUser, productId: id })
            .then(res => {
                stopLoading();
                if (res && res.status === "success") {
                    Swal.fire({ icon: "success", title: "Terhapus!", text: "Produk berhasil dihapus.", timer: 1500, showConfirmButton: false });
                    fetchProductsFromSheet();
                    loadAdminTable();
                } else {
                    Swal.fire("Gagal", (res && res.message) || "Gagal menghapus produk.", "error");
                }
            })
            .catch(err => {
                stopLoading();
                Swal.fire("Error", err.message || "Koneksi terputus.", "error");
            });
    });
}

// ------------------------------------------------------------
// 5. PENGATURAN BERANDA & PROFIL (BUFFER GAMBAR TERISOLASI)
// ------------------------------------------------------------
function saveSettings(e) {
    e.preventDefault();
    const loadData = mulaiLoadingBtn("btnSaveSet", `<i class="fa-solid fa-save"></i> Simpan Pengaturan`);

    const data = {
        namaTokoNav: document.getElementById("set-namaTokoNav").value.trim(),
        heroJudul: document.getElementById("set-heroJudul").value.trim(),
        heroDeskripsi: document.getElementById("set-heroDeskripsi").value.trim(),
        promoText: document.getElementById("set-promoText").value.trim(),
        heroImage: document.getElementById("set-heroImage").value,
        logoToko: document.getElementById("set-logoToko").value
    };

    // Kirim HANYA gambar milik halaman Pengaturan Beranda (hero & logo)
    const imagesPayload = {
        hero: AppState.base64Images.hero,
        logo: AppState.base64Images.logo
    };

    gasAPI_POST({
        action: "saveAppSettings",
        auth: AppState.currentUser,
        newSettings: data,
        base64Images: imagesPayload
    })
        .then(res => {
            stopLoadingBtn(loadData);
            if (res && res.status === "success") {
                AppState.base64Images.hero = null;
                AppState.base64Images.logo = null;
                document.getElementById("logo-file").value = "";
                document.getElementById("hero-file").value = "";
                Swal.fire({ icon: "success", title: "Sukses", text: "Pengaturan beranda diperbarui!", timer: 1600, showConfirmButton: false });
                memuatPengaturan();
            } else {
                Swal.fire("Gagal", (res && res.message) || "Gagal menyimpan pengaturan.", "error");
            }
        })
        .catch(err => {
            stopLoadingBtn(loadData);
            Swal.fire("Error", err.message || "Koneksi terputus.", "error");
        });
}

function saveProfile(e) {
    e.preventDefault();
    const loadData = mulaiLoadingBtn("btnSaveProf", `<i class="fa-solid fa-save"></i> Simpan Profil`);

    const data = {
        profNama: document.getElementById("prof-nama").value.trim(),
        profRole: document.getElementById("prof-role").value.trim(),
        domisili: document.getElementById("prof-domisili").value.trim(),
        spesialisasi: document.getElementById("prof-spesialisasi").value.trim(),
        profDesc: document.getElementById("prof-desc").value.trim(),
        wa: document.getElementById("prof-wa").value.trim(),
        waName1: document.getElementById("prof-waName1").value.trim(),
        wa2: document.getElementById("prof-wa2").value.trim(),
        waName2: document.getElementById("prof-waName2").value.trim(),
        wa3: document.getElementById("prof-wa3").value.trim(),
        waName3: document.getElementById("prof-waName3").value.trim(),
        email: document.getElementById("prof-email").value.trim(),
        ig: document.getElementById("prof-ig").value.trim(),
        fb: document.getElementById("prof-fb").value.trim(),
        yt: document.getElementById("prof-yt").value.trim(),
        tt: document.getElementById("prof-tt").value.trim(),
        profFoto: document.getElementById("prof-foto").value
    };

    // Kirim HANYA gambar profil (terisolasi dari hero/logo)
    const imagesPayload = {
        prof: AppState.base64Images.prof
    };

    gasAPI_POST({
        action: "saveAppSettings",
        auth: AppState.currentUser,
        newSettings: data,
        base64Images: imagesPayload
    })
        .then(res => {
            stopLoadingBtn(loadData);
            if (res && res.status === "success") {
                AppState.base64Images.prof = null;
                const profFile = document.getElementById("prof-file");
                if (profFile) profFile.value = "";
                Swal.fire({ icon: "success", title: "Sukses", text: "Profil & kontak diperbarui!", timer: 1600, showConfirmButton: false });
                memuatPengaturan();
            } else {
                Swal.fire("Gagal", (res && res.message) || "Gagal menyimpan profil.", "error");
            }
        })
        .catch(err => {
            stopLoadingBtn(loadData);
            Swal.fire("Error", err.message || "Koneksi terputus.", "error");
        });
}

// ------------------------------------------------------------
// 6. CROPPER GAMBAR (RASIO PRESISI) & SCREENSHOT 3:7 (COVER MATH BENAR)
// ------------------------------------------------------------
function isSignatureCropTarget(target) {
    return target === "ttdPemilik" || target === "ttdDeveloper" || target === "stempel";
}

function removeWhiteBackgroundFromCanvas(srcCanvas) {
    const ctx = srcCanvas.getContext("2d");
    const imgData = ctx.getImageData(0, 0, srcCanvas.width, srcCanvas.height);
    const d = imgData.data;

    for (let i = 0; i < d.length; i += 4) {
        const r = d[i];
        const g = d[i + 1];
        const b = d[i + 2];
        const a = d[i + 3];
        if (a === 0) continue;

        const brightness = (r + g + b) / 3;
        const maxDiff = Math.max(Math.abs(r - g), Math.abs(g - b), Math.abs(r - b));

        // Kertas putih/abu terang netral dibuat transparan murni, tepi tinta diperhalus
        if (brightness > 236 && maxDiff < 22) {
            d[i + 3] = 0;
        } else if (brightness > 205 && maxDiff < 28) {
            const ratio = (236 - brightness) / 31;
            d[i + 3] = Math.round(a * Math.max(0, Math.min(1, ratio)));
        }
    }

    ctx.putImageData(imgData, 0, 0);
    return srcCanvas;
}

function compressPngCanvasUnderLimit(sourceCanvas, maxChars = 44000) {
    let curCanvas = sourceCanvas;
    let base64 = curCanvas.toDataURL("image/png");
    let attempts = 0;

    while (base64.length > maxChars && attempts < 6) {
        attempts++;
        const nextW = Math.max(80, Math.round(curCanvas.width * 0.82));
        const nextH = Math.max(50, Math.round(curCanvas.height * 0.82));
        const scaled = document.createElement("canvas");
        scaled.width = nextW;
        scaled.height = nextH;
        const sCtx = scaled.getContext("2d");
        sCtx.imageSmoothingEnabled = true;
        sCtx.imageSmoothingQuality = "high";
        sCtx.drawImage(curCanvas, 0, 0, nextW, nextH);
        curCanvas = scaled;
        base64 = curCanvas.toDataURL("image/png");
    }

    return base64;
}

function triggerCrop(e, target) {
    AppState.currentCropTarget = target;
    const file = e.target.files && e.target.files[0];
    if (!file) return;

    const isSig = isSignatureCropTarget(target);
    const transWrap = document.getElementById("crop-transparent-wrap");
    if (transWrap) {
        transWrap.classList.toggle("d-none", !isSig);
    }

    const reader = new FileReader();
    reader.onload = function (event) {
        const cropImg = document.getElementById("crop-image-container");
        cropImg.src = event.target.result;

        const modalEl = document.getElementById("modalCrop");
        modalEl.addEventListener("shown.bs.modal", function () {
            if (AppState.cropper) {
                AppState.cropper.destroy();
                AppState.cropper = null;
            }
            // Untuk TTD & Stempel gunakan NaN (Crop Manual Bebas tarik semua sisi!)
            const aspect = isSig ? NaN : (target === "hero" ? 20 / 8 : 1);
            AppState.cropper = new Cropper(cropImg, {
                aspectRatio: aspect,
                viewMode: 1,
                autoCropArea: isSig ? 0.9 : 1
            });
        }, { once: true });

        if (AppState.ui.cropModal) AppState.ui.cropModal.show();
    };
    reader.readAsDataURL(file);
}

function applyCrop() {
    if (!AppState.cropper) return;

    const target = AppState.currentCropTarget;

    if (isSignatureCropTarget(target)) {
        let canvas = AppState.cropper.getCroppedCanvas({
            maxWidth: 320,
            maxHeight: 200,
            imageSmoothingEnabled: true,
            imageSmoothingQuality: "high"
        });

        const chkTrans = document.getElementById("chk-auto-transparent");
        if (!chkTrans || chkTrans.checked) {
            canvas = removeWhiteBackgroundFromCanvas(canvas);
        }

        // Pastikan hasil Base64 PNG transparan di bawah 45.000 karakter (< 50.000 batas Spreadsheet)
        const sigBase64 = compressPngCanvasUnderLimit(canvas, 44000);
        AppState.signatureAssets[target] = sigBase64;

        AppState.cropper.destroy();
        AppState.cropper = null;
        if (AppState.ui.cropModal) AppState.ui.cropModal.hide();

        if (typeof renderSignatureSettingsPreviews === "function") {
            renderSignatureSettingsPreviews();
        }
        return;
    }

    const isHero = target === "hero";
    // Dimensi output sama persis dengan rasio crop (20:8 = 1000x400, 1:1 = 500x500)
    const width = isHero ? 1000 : 500;
    const height = isHero ? 400 : 500;

    const canvas = AppState.cropper.getCroppedCanvas({
        width: width,
        height: height,
        imageSmoothingEnabled: true,
        imageSmoothingQuality: "high"
    });

    // Pakai WebP (lebih kecil & dukung transparansi); fallback JPEG/PNG bila browser lama
    let base64 = canvas.toDataURL("image/webp", 0.85);
    if (!base64.startsWith("data:image/webp")) {
        base64 = target === "logo"
            ? canvas.toDataURL("image/png")
            : canvas.toDataURL("image/jpeg", 0.85);
    }

    AppState.base64Images[target] = base64;

    const preview = document.getElementById("preview-" + target);
    if (preview) {
        preview.src = base64;
        preview.style.display = "block";
    }

    AppState.cropper.destroy();
    AppState.cropper = null;
    if (AppState.ui.cropModal) AppState.ui.cropModal.hide();
}

function cancelCrop() {
    const fileInput = document.getElementById(AppState.currentCropTarget + "-file");
    if (fileInput) fileInput.value = "";
    if (!isSignatureCropTarget(AppState.currentCropTarget)) {
        AppState.base64Images[AppState.currentCropTarget] = null;
    }

    if (AppState.cropper) {
        AppState.cropper.destroy();
        AppState.cropper = null;
    }
    if (AppState.ui.cropModal) AppState.ui.cropModal.hide();
}

function prosesUploadSS(e) {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const sisaSlot = 6 - AppState.currentScreenshots.length;
    if (sisaSlot <= 0) {
        Swal.fire("Batas Maksimal", "Anda hanya bisa mengunggah maksimal 6 gambar screenshot.", "warning");
        e.target.value = "";
        return;
    }

    const filesToProcess = Math.min(files.length, sisaSlot);
    AppState.pendingSSCount += filesToProcess;

    for (let i = 0; i < filesToProcess; i++) {
        const reader = new FileReader();
        reader.onload = function (event) {
            const img = new Image();
            img.onload = function () {
                const canvas = document.createElement("canvas");
                canvas.width = 360;
                canvas.height = 840; // Rasio tepat 3:7
                const ctx = canvas.getContext("2d");

                // Rumus Object-Fit Cover yang tepat (tanpa koordinat negatif atau distorsi)
                const scale = Math.max(canvas.width / img.width, canvas.height / img.height);
                const sw = canvas.width / scale;
                const sh = canvas.height / scale;
                const sx = (img.width - sw) / 2;
                const sy = (img.height - sh) / 2;

                ctx.fillStyle = "#ffffff";
                ctx.fillRect(0, 0, canvas.width, canvas.height);
                ctx.drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);

                AppState.currentScreenshots.push(canvas.toDataURL("image/jpeg", 0.8));
                AppState.pendingSSCount = Math.max(0, AppState.pendingSSCount - 1);
                renderPreviewSS();
            };
            img.onerror = function () {
                AppState.pendingSSCount = Math.max(0, AppState.pendingSSCount - 1);
            };
            img.src = event.target.result;
        };
        reader.onerror = function () {
            AppState.pendingSSCount = Math.max(0, AppState.pendingSSCount - 1);
        };
        reader.readAsDataURL(files[i]);
    }

    e.target.value = "";
}

function renderPreviewSS() {
    const container = document.getElementById("preview-ss-container");
    if (!container) return;

    container.innerHTML = AppState.currentScreenshots
        .map((src, idx) => `
            <div style="position:relative; width: 64px; height: 148px;">
                <img src="${escapeHtml(src)}" alt="Preview SS ${idx + 1}" style="width:100%; height:100%; object-fit:cover; border-radius:6px; border:1px solid #cbd5e1;">
                <button type="button" class="btn btn-danger btn-sm" style="position:absolute; top:-6px; right:-6px; padding: 1px 6px; font-size: 10px; border-radius:50%;" onclick="hapusPreviewSS(${idx})" aria-label="Hapus screenshot ${idx + 1}">
                    <i class="fa-solid fa-xmark"></i>
                </button>
            </div>`)
        .join("");
}

function hapusPreviewSS(index) {
    AppState.currentScreenshots.splice(index, 1);
    renderPreviewSS();
}

// ------------------------------------------------------------
// 7. MASTER OPSI HARGA
// ------------------------------------------------------------
function loadMasterOpsi() {
    return gasAPI_GET("getOpsiHarga")
        .then(opsi => {
            AppState.dbOpsiHarga = Array.isArray(opsi) ? opsi : [];
            renderTableOpsi();
        })
        .catch(err => {
            console.error("Gagal muat master opsi:", err);
            const tbody = document.getElementById("table-opsi-body");
            if (tbody) tbody.innerHTML = `<tr><td colspan="3" class="text-center text-danger">Gagal memuat opsi harga.</td></tr>`;
        });
}

function renderTableOpsi() {
    const tbody = document.getElementById("table-opsi-body");
    if (!tbody) return;

    if (!AppState.dbOpsiHarga.length) {
        tbody.innerHTML = `<tr><td colspan="3" class="text-center text-muted">Belum ada opsi harga.</td></tr>`;
        return;
    }

    tbody.innerHTML = AppState.dbOpsiHarga
        .map(opt => `
            <tr>
                <td class="fw-semibold">${escapeHtml(opt.nama)}</td>
                <td>${formatRupiah(opt.harga)}</td>
                <td class="text-nowrap">
                    <button type="button" class="btn btn-sm btn-info text-white me-1" data-edit-opsi="${escapeHtml(opt.id)}" title="Edit"><i class="fa-solid fa-pen"></i></button>
                    <button type="button" class="btn btn-sm btn-danger" data-del-opsi="${escapeHtml(opt.id)}" title="Hapus"><i class="fa-solid fa-trash"></i></button>
                </td>
            </tr>`)
        .join("");
}

function editOpsiById(id) {
    const opt = AppState.dbOpsiHarga.find(item => String(item.id) === String(id));
    if (!opt) return;

    document.getElementById("opt-id").value = opt.id;
    document.getElementById("opt-nama").value = opt.nama;
    document.getElementById("opt-harga").value = opt.harga;
    document.getElementById("form-opsi-title").textContent = "Edit Opsi";
    document.getElementById("btnBatalOpsi").classList.remove("d-none");
}

function resetFormOpsi() {
    document.getElementById("formOpsiHarga").reset();
    document.getElementById("opt-id").value = "";
    document.getElementById("form-opsi-title").textContent = "Tambah Opsi Baru";
    document.getElementById("btnBatalOpsi").classList.add("d-none");
}

function submitOpsiHarga(e) {
    e.preventDefault();
    const loadData = mulaiLoadingBtn("btnSaveOpsi", `<i class="fa-solid fa-save"></i> Simpan Opsi`);
    const data = {
        id: document.getElementById("opt-id").value,
        nama: document.getElementById("opt-nama").value.trim(),
        harga: document.getElementById("opt-harga").value
    };

    gasAPI_POST({ action: "saveOpsiHarga", auth: AppState.currentUser, opsiData: data })
        .then(res => {
            stopLoadingBtn(loadData);
            if (res && res.status === "success") {
                Swal.fire({ icon: "success", title: "Sukses", text: "Opsi harga disimpan & disinkronkan.", timer: 1500, showConfirmButton: false });
                resetFormOpsi();
                loadMasterOpsi();
                fetchProductsFromSheet();
            } else {
                Swal.fire("Gagal", (res && res.message) || "Gagal menyimpan opsi harga.", "error");
            }
        })
        .catch(err => {
            stopLoadingBtn(loadData);
            Swal.fire("Error", err.message || "Koneksi terputus.", "error");
        });
}

function hapusOpsi(id) {
    Swal.fire({
        title: "Hapus Opsi Harga?",
        text: "Opsi ini akan dihapus dari daftar Master Opsi Harga.",
        icon: "warning",
        showCancelButton: true,
        confirmButtonColor: "#d33",
        confirmButtonText: "Ya, Hapus",
        cancelButtonText: "Batal"
    }).then(res => {
        if (!res.isConfirmed) return;
        const stopLoading = tampilSwalLoading("Menghapus Opsi");
        gasAPI_POST({ action: "deleteOpsiHarga", auth: AppState.currentUser, opsiId: id })
            .then(r => {
                stopLoading();
                if (r && r.status === "success") {
                    Swal.fire({ icon: "success", title: "Terhapus", timer: 1300, showConfirmButton: false });
                    loadMasterOpsi();
                } else {
                    Swal.fire("Gagal", (r && r.message) || "Gagal menghapus opsi.", "error");
                }
            })
            .catch(err => {
                stopLoading();
                Swal.fire("Error", err.message || "Koneksi terputus.", "error");
            });
    });
}

// ------------------------------------------------------------
// 8. MODERASI ULASAN ADMIN
// ------------------------------------------------------------
function loadAdminReviews() {
    if (!isAdminLoggedIn()) return;
    const tbody = document.getElementById("table-reviews-body");
    if (!tbody) return;

    tbody.innerHTML = `<tr><td colspan="6" class="text-center py-4"><i class="fa-solid fa-spinner fa-spin"></i> Memuat ulasan...</td></tr>`;

    gasAPI_POST({ action: "getAllReviews", auth: AppState.currentUser })
        .then(reviews => {
            if (!Array.isArray(reviews)) {
                tbody.innerHTML = `<tr><td colspan="6" class="text-center text-danger">Gagal memuat ulasan.</td></tr>`;
                return;
            }
            AppState.dbAdminReviews = reviews;
            renderAdminReviewsTable();
        })
        .catch(err => {
            tbody.innerHTML = `<tr><td colspan="6" class="text-center text-danger">${escapeHtml(err.message || "Koneksi terputus.")}</td></tr>`;
        });
}

function renderAdminReviewsTable() {
    const tbody = document.getElementById("table-reviews-body");
    if (!tbody) return;

    const kw = ((document.getElementById("search-review-input") || {}).value || "").trim().toLowerCase();
    const list = AppState.dbAdminReviews.filter(r => {
        if (!kw) return true;
        return (
            String(r.prodNama || "").toLowerCase().includes(kw) ||
            String(r.nama || "").toLowerCase().includes(kw) ||
            String(r.komentar || "").toLowerCase().includes(kw)
        );
    });

    if (!list.length) {
        tbody.innerHTML = `<tr><td colspan="6" class="text-center py-4 text-muted">Belum ada ulasan.</td></tr>`;
        return;
    }

    tbody.innerHTML = list
        .map(r => {
            const masterIdx = AppState.dbAdminReviews.indexOf(r);
            return `
                <tr>
                    <td><small>${escapeHtml(r.tanggal)}</small></td>
                    <td class="fw-semibold">${escapeHtml(r.prodNama)}</td>
                    <td>
                        <b>${escapeHtml(r.nama)}</b><br>
                        <small class="text-muted">${escapeHtml(r.kota)} &bull; ${escapeHtml(r.wa)}</small>
                    </td>
                    <td class="text-warning text-nowrap">${"★".repeat(Math.max(0, Math.min(5, r.bintang)))}</td>
                    <td style="max-width:300px; white-space:pre-line;">${escapeHtml(r.komentar)}</td>
                    <td>
                        <button type="button" class="btn btn-sm btn-danger" onclick="hapusUlasanAdmin(${masterIdx})" title="Hapus Ulasan">
                            <i class="fa-solid fa-trash"></i>
                        </button>
                    </td>
                </tr>`;
        })
        .join("");
}

function hapusUlasanAdmin(index) {
    const rev = AppState.dbAdminReviews[index];
    if (!rev) return;

    Swal.fire({
        title: "Hapus Ulasan Ini?",
        text: `Ulasan dari ${rev.nama} akan dihapus permanen.`,
        icon: "warning",
        showCancelButton: true,
        confirmButtonColor: "#d33",
        confirmButtonText: "Ya, Hapus",
        cancelButtonText: "Batal"
    }).then(result => {
        if (!result.isConfirmed) return;
        const stopLoading = tampilSwalLoading("Menghapus Ulasan");

        gasAPI_POST({
            action: "deleteReview",
            auth: AppState.currentUser,
            reviewKey: {
                reviewId: rev.reviewId || "",
                prodId: rev.prodId,
                tanggal: rev.tanggal,
                nama: rev.nama
            }
        })
            .then(res => {
                stopLoading();
                if (res && res.status === "success") {
                    Swal.fire({ icon: "success", title: "Ulasan Dihapus", timer: 1400, showConfirmButton: false });
                    loadAdminReviews();
                    fetchProductsFromSheet();
                } else {
                    Swal.fire("Gagal", (res && res.message) || "Ulasan gagal dihapus.", "error");
                }
            })
            .catch(err => {
                stopLoading();
                Swal.fire("Error", err.message || "Koneksi terputus.", "error");
            });
    });
}

// ------------------------------------------------------------
// 9. MANAJEMEN KODE PROMO / VOUCHER DISKON
// ------------------------------------------------------------
function loadAdminVouchers() {
    if (!isAdminLoggedIn()) return;
    const tbody = document.getElementById("table-voucher-body");
    if (!tbody) return;

    tbody.innerHTML = `<tr><td colspan="6" class="text-center py-4"><i class="fa-solid fa-spinner fa-spin"></i> Memuat daftar voucher...</td></tr>`;

    gasAPI_POST({ action: "getVouchers", auth: AppState.currentUser })
        .then(list => {
            if (!Array.isArray(list)) {
                tbody.innerHTML = `<tr><td colspan="6" class="text-center text-danger">Gagal memuat voucher.</td></tr>`;
                return;
            }
            AppState.dbVouchers = list;
            renderTableVouchers();
        })
        .catch(err => {
            tbody.innerHTML = `<tr><td colspan="6" class="text-center text-danger">${escapeHtml(err.message || "Koneksi terputus.")}</td></tr>`;
        });
}

function renderTableVouchers() {
    const tbody = document.getElementById("table-voucher-body");
    if (!tbody) return;

    if (!AppState.dbVouchers.length) {
        tbody.innerHTML = `<tr><td colspan="6" class="text-center py-4 text-muted">Belum ada kode voucher promo.</td></tr>`;
        return;
    }

    tbody.innerHTML = AppState.dbVouchers
        .map(v => {
            const nilaiLabel = v.tipe === "persen" ? `${v.nilai}%` : formatRupiah(v.nilai);
            const kuotaLabel = v.kuota > 0 ? `${v.terpakai} / ${v.kuota}` : `${v.terpakai} / ∞`;
            const statusBadge = v.aktif
                ? `<span class="badge bg-success">Aktif</span>`
                : `<span class="badge bg-secondary">Nonaktif</span>`;

            return `
                <tr>
                    <td><span class="badge bg-dark fs-6 font-monospace">${escapeHtml(v.kode)}</span></td>
                    <td class="fw-bold text-primary">${nilaiLabel}</td>
                    <td>${v.minBelanja > 0 ? formatRupiah(v.minBelanja) : "<small class='text-muted'>Tanpa min</small>"}</td>
                    <td>${escapeHtml(kuotaLabel)}</td>
                    <td>
                        ${statusBadge}
                        ${v.expired ? `<br><small class="text-muted">s/d ${escapeHtml(v.expired)}</small>` : ""}
                    </td>
                    <td class="text-nowrap">
                        <button type="button" class="btn btn-sm btn-info text-white me-1" data-edit-vch="${escapeHtml(v.id)}" title="Edit"><i class="fa-solid fa-pen"></i></button>
                        <button type="button" class="btn btn-sm btn-danger" data-del-vch="${escapeHtml(v.id)}" title="Hapus"><i class="fa-solid fa-trash"></i></button>
                    </td>
                </tr>`;
        })
        .join("");
}

function editVoucherById(id) {
    const v = AppState.dbVouchers.find(item => String(item.id) === String(id));
    if (!v) return;

    document.getElementById("vch-id").value = v.id;
    document.getElementById("vch-kode").value = v.kode;
    document.getElementById("vch-tipe").value = v.tipe === "persen" ? "persen" : "nominal";
    document.getElementById("vch-nilai").value = v.nilai;
    document.getElementById("vch-min").value = v.minBelanja || 0;
    document.getElementById("vch-kuota").value = v.kuota || 0;
    document.getElementById("vch-expired").value = v.expired || "";
    document.getElementById("vch-aktif").checked = Boolean(v.aktif);

    document.getElementById("form-voucher-title").textContent = "Edit Voucher";
    document.getElementById("btnBatalVoucher").classList.remove("d-none");
}

function resetFormVoucher() {
    const form = document.getElementById("formVoucher");
    if (form) form.reset();
    document.getElementById("vch-id").value = "";
    document.getElementById("vch-aktif").checked = true;
    document.getElementById("form-voucher-title").textContent = "Buat Voucher Baru";
    document.getElementById("btnBatalVoucher").classList.add("d-none");
}

function submitVoucher(e) {
    e.preventDefault();
    const loadBtn = mulaiLoadingBtn("btnSaveVoucher", `<i class="fa-solid fa-save"></i> Simpan Voucher`);

    const voucherData = {
        id: document.getElementById("vch-id").value,
        kode: document.getElementById("vch-kode").value.trim().toUpperCase(),
        tipe: document.getElementById("vch-tipe").value,
        nilai: document.getElementById("vch-nilai").value,
        minBelanja: document.getElementById("vch-min").value || 0,
        kuota: document.getElementById("vch-kuota").value || 0,
        expired: document.getElementById("vch-expired").value,
        aktif: document.getElementById("vch-aktif").checked
    };

    gasAPI_POST({ action: "saveVoucher", auth: AppState.currentUser, voucherData: voucherData })
        .then(res => {
            stopLoadingBtn(loadBtn);
            if (res && res.status === "success") {
                Swal.fire({ icon: "success", title: "Tersimpan", text: "Data voucher berhasil disimpan.", timer: 1500, showConfirmButton: false });
                resetFormVoucher();
                loadAdminVouchers();
            } else {
                Swal.fire("Gagal", (res && res.message) || "Gagal menyimpan voucher.", "error");
            }
        })
        .catch(err => {
            stopLoadingBtn(loadBtn);
            Swal.fire("Error", err.message || "Koneksi terputus.", "error");
        });
}

function hapusVoucherAdmin(id) {
    Swal.fire({
        title: "Hapus Voucher?",
        text: "Kode promo ini tidak akan bisa digunakan lagi.",
        icon: "warning",
        showCancelButton: true,
        confirmButtonColor: "#d33",
        confirmButtonText: "Ya, Hapus",
        cancelButtonText: "Batal"
    }).then(res => {
        if (!res.isConfirmed) return;
        const stopLoading = tampilSwalLoading("Menghapus Voucher");
        gasAPI_POST({ action: "deleteVoucher", auth: AppState.currentUser, voucherId: id })
            .then(r => {
                stopLoading();
                if (r && r.status === "success") {
                    Swal.fire({ icon: "success", title: "Terhapus", timer: 1300, showConfirmButton: false });
                    loadAdminVouchers();
                } else {
                    Swal.fire("Gagal", (r && r.message) || "Gagal menghapus voucher.", "error");
                }
            })
            .catch(err => {
                stopLoading();
                Swal.fire("Error", err.message || "Koneksi terputus.", "error");
            });
    });
}

// ------------------------------------------------------------
// 10. MANAJEMEN AKUN ADMIN & GANTI PASSWORD VIA WEB
// ------------------------------------------------------------
function loadAdminUsers() {
    if (!isAdminLoggedIn()) return;
    const tbody = document.getElementById("table-users-body");
    if (!tbody) return;

    tbody.innerHTML = `<tr><td colspan="4" class="text-center py-4"><i class="fa-solid fa-spinner fa-spin"></i> Memuat akun admin...</td></tr>`;

    gasAPI_POST({ action: "getUsers", auth: AppState.currentUser })
        .then(users => {
            if (!Array.isArray(users)) {
                tbody.innerHTML = `<tr><td colspan="4" class="text-center text-danger">Gagal memuat daftar akun.</td></tr>`;
                return;
            }
            AppState.dbUsers = users;
            renderTableUsers();
        })
        .catch(err => {
            tbody.innerHTML = `<tr><td colspan="4" class="text-center text-danger">${escapeHtml(err.message || "Koneksi terputus.")}</td></tr>`;
        });
}

function renderTableUsers() {
    const tbody = document.getElementById("table-users-body");
    if (!tbody) return;

    const myEmail = AppState.currentUser ? String(AppState.currentUser.email || "").toLowerCase() : "";

    tbody.innerHTML = AppState.dbUsers
        .map(u => {
            const isSelf = String(u.email || "").toLowerCase() === myEmail;
            return `
                <tr>
                    <td class="fw-bold">
                        ${escapeHtml(u.nama)}
                        ${isSelf ? `<span class="badge bg-primary ms-1">Anda</span>` : ""}
                    </td>
                    <td>${escapeHtml(u.email)}</td>
                    <td><span class="badge bg-dark">${escapeHtml(u.role || "admin")}</span></td>
                    <td class="text-nowrap">
                        <button type="button" class="btn btn-sm btn-info text-white me-1" data-edit-user="${escapeHtml(u.id)}" title="Edit"><i class="fa-solid fa-pen"></i></button>
                        ${!isSelf ? `<button type="button" class="btn btn-sm btn-danger" data-del-user="${escapeHtml(u.id)}" title="Hapus"><i class="fa-solid fa-trash"></i></button>` : ""}
                    </td>
                </tr>`;
        })
        .join("");
}

function editUserById(id) {
    const u = AppState.dbUsers.find(item => String(item.id) === String(id));
    if (!u) return;

    document.getElementById("usr-id").value = u.id;
    document.getElementById("usr-nama").value = u.nama;
    document.getElementById("usr-email").value = u.email;
    document.getElementById("usr-pass").value = "";
    document.getElementById("usr-pass").required = false;
    document.getElementById("usr-pass-hint").textContent = "Kosongkan jika tidak ingin mengganti password akun ini.";
    document.getElementById("form-user-title").textContent = "Edit Akun Admin";
    document.getElementById("btnBatalUser").classList.remove("d-none");
}

function resetFormUser() {
    const form = document.getElementById("formAdminUser");
    if (form) form.reset();
    document.getElementById("usr-id").value = "";
    document.getElementById("usr-pass").required = true;
    document.getElementById("usr-pass-hint").textContent = "Minimal 6 karakter (otomatis di-hash dengan Salted SHA-256).";
    document.getElementById("form-user-title").textContent = "Tambah Admin Baru";
    document.getElementById("btnBatalUser").classList.add("d-none");
}

function submitAdminUser(e) {
    e.preventDefault();
    const loadBtn = mulaiLoadingBtn("btnSaveUser", `<i class="fa-solid fa-user-plus"></i> Simpan Akun`);

    const userData = {
        id: document.getElementById("usr-id").value,
        nama: document.getElementById("usr-nama").value.trim(),
        email: document.getElementById("usr-email").value.trim(),
        password: document.getElementById("usr-pass").value
    };

    gasAPI_POST({ action: "saveUser", auth: AppState.currentUser, userData: userData })
        .then(res => {
            stopLoadingBtn(loadBtn);
            if (res && res.status === "success") {
                Swal.fire({ icon: "success", title: "Berhasil", text: "Data akun admin disimpan.", timer: 1500, showConfirmButton: false });
                resetFormUser();
                loadAdminUsers();
            } else {
                Swal.fire("Gagal", (res && res.message) || "Gagal menyimpan akun admin.", "error");
            }
        })
        .catch(err => {
            stopLoadingBtn(loadBtn);
            Swal.fire("Error", err.message || "Koneksi terputus.", "error");
        });
}

function hapusUserAdmin(id) {
    Swal.fire({
        title: "Hapus Akun Admin?",
        text: "Akses login admin ini akan dicabut permanen.",
        icon: "warning",
        showCancelButton: true,
        confirmButtonColor: "#d33",
        confirmButtonText: "Ya, Hapus",
        cancelButtonText: "Batal"
    }).then(res => {
        if (!res.isConfirmed) return;
        const stopLoading = tampilSwalLoading("Menghapus Akun");
        gasAPI_POST({ action: "deleteUser", auth: AppState.currentUser, userId: id })
            .then(r => {
                stopLoading();
                if (r && r.status === "success") {
                    Swal.fire({ icon: "success", title: "Akun Dihapus", timer: 1400, showConfirmButton: false });
                    loadAdminUsers();
                } else {
                    Swal.fire("Gagal", (r && r.message) || "Tidak dapat menghapus akun.", "error");
                }
            })
            .catch(err => {
                stopLoading();
                Swal.fire("Error", err.message || "Koneksi terputus.", "error");
            });
    });
}

function submitGantiPassword(e) {
    e.preventDefault();
    const oldPass = document.getElementById("chg-old-pass").value;
    const newPass = document.getElementById("chg-new-pass").value;
    const confPass = document.getElementById("chg-conf-pass").value;

    if (newPass.length < 6) {
        Swal.fire("Password Terlalu Pendek", "Password baru minimal 6 karakter.", "warning");
        return;
    }
    if (newPass !== confPass) {
        Swal.fire("Konfirmasi Tidak Cocok", "Password baru dan konfirmasi password tidak sama.", "warning");
        return;
    }

    const loadBtn = mulaiLoadingBtn("btnChangePass", `<i class="fa-solid fa-key"></i> Perbarui Password`);
    gasAPI_POST({
        action: "changeMyPassword",
        auth: AppState.currentUser,
        oldPassword: oldPass,
        newPassword: newPass
    })
        .then(res => {
            stopLoadingBtn(loadBtn);
            if (res && res.status === "success") {
                document.getElementById("formChangePass").reset();
                Swal.fire("Berhasil!", "Password Anda berhasil diperbarui.", "success");
            } else {
                Swal.fire("Gagal", (res && res.message) || "Password lama salah.", "error");
            }
        })
        .catch(err => {
            stopLoadingBtn(loadBtn);
            Swal.fire("Error", err.message || "Koneksi terputus.", "error");
        });
}

// ------------------------------------------------------------
// 11. NOTIFIKASI OTOMATIS (TELEGRAM & EMAIL) & EDITOR FAQ
// ------------------------------------------------------------
function loadNotifSettings() {
    if (!isAdminLoggedIn()) return;

    gasAPI_POST({ action: "getNotificationSettings", auth: AppState.currentUser })
        .then(res => {
            if (!res || res.status !== "success" || !res.config) return;
            const c = res.config;
            document.getElementById("notif-enable-email").checked = Boolean(c.enableEmail);
            document.getElementById("notif-email").value = c.notifEmail || "";
            document.getElementById("notif-enable-tg").checked = Boolean(c.enableTelegram);
            document.getElementById("notif-tg-token").value = "";
            document.getElementById("notif-tg-token").placeholder = c.hasTgToken
                ? `Tersimpan (${c.tgBotTokenMasked}) — kosongkan jika tidak diubah`
                : "Contoh: 123456789:ABCdefGhIJKlmNoPQRsTUVwxyZ";
            document.getElementById("notif-tg-chatid").value = c.tgChatId || "";
        })
        .catch(err => console.error("Gagal memuat pengaturan notifikasi:", err));
}

function saveNotifSettings(e) {
    e.preventDefault();
    const loadBtn = mulaiLoadingBtn("btnSaveNotif", `<i class="fa-solid fa-bell"></i> Simpan Notifikasi`);

    const notifConfig = {
        enableEmail: document.getElementById("notif-enable-email").checked,
        notifEmail: document.getElementById("notif-email").value.trim(),
        enableTelegram: document.getElementById("notif-enable-tg").checked,
        tgBotToken: document.getElementById("notif-tg-token").value.trim(),
        tgChatId: document.getElementById("notif-tg-chatid").value.trim()
    };

    gasAPI_POST({ action: "saveNotificationSettings", auth: AppState.currentUser, notifConfig: notifConfig })
        .then(res => {
            stopLoadingBtn(loadBtn);
            if (res && res.status === "success") {
                Swal.fire({ icon: "success", title: "Tersimpan!", text: "Pengaturan notifikasi otomatis diperbarui.", timer: 1600, showConfirmButton: false });
                loadNotifSettings();
            } else {
                Swal.fire("Gagal", (res && res.message) || "Gagal menyimpan notifikasi.", "error");
            }
        })
        .catch(err => {
            stopLoadingBtn(loadBtn);
            Swal.fire("Error", err.message || "Koneksi terputus.", "error");
        });
}

function tesNotifAdmin() {
    const loadBtn = mulaiLoadingBtn("btnTestNotif", `<i class="fa-solid fa-paper-plane"></i> Tes Kirim`);
    gasAPI_POST({ action: "testNotification", auth: AppState.currentUser })
        .then(res => {
            stopLoadingBtn(loadBtn);
            if (res && res.status === "success") {
                Swal.fire("Tes Berhasil!", res.message || "Notifikasi tes terkirim.", "success");
            } else {
                Swal.fire("Perhatian", (res && res.message) || "Notifikasi belum aktif.", "warning");
            }
        })
        .catch(err => {
            stopLoadingBtn(loadBtn);
            Swal.fire("Error", err.message || "Gagal mengirim tes notifikasi.", "error");
        });
}

// Editor FAQ Dinamis di Halaman Pengaturan Admin
var adminFaqDraft = [];

function renderAdminFaqEditor() {
    const container = document.getElementById("admin-faq-list");
    if (!container) return;

    if (!adminFaqDraft.length) {
        adminFaqDraft = (typeof getActiveFaqList === "function" ? getActiveFaqList() : []).map(x => ({ q: x.q, a: x.a }));
    }

    container.innerHTML = adminFaqDraft
        .map((item, idx) => `
            <div class="border rounded-3 p-3 mb-2 bg-light position-relative">
                <button type="button" class="btn btn-sm btn-outline-danger position-absolute top-0 end-0 m-2" onclick="hapusBarisFaqAdmin(${idx})" title="Hapus Pertanyaan">
                    <i class="fa-solid fa-trash"></i>
                </button>
                <div class="mb-2 pe-5">
                    <label class="small fw-bold text-muted">Pertanyaan #${idx + 1}</label>
                    <input type="text" class="form-control form-control-sm faq-in-q" value="${escapeHtml(item.q)}" required>
                </div>
                <div>
                    <label class="small fw-bold text-muted">Jawaban</label>
                    <textarea class="form-control form-control-sm faq-in-a" rows="2" required>${escapeHtml(item.a)}</textarea>
                </div>
            </div>`)
        .join("");
}

function syncFaqDraftFromInputs() {
    const qs = document.querySelectorAll(".faq-in-q");
    const as = document.querySelectorAll(".faq-in-a");
    const next = [];
    qs.forEach((qEl, i) => {
        const q = qEl.value.trim();
        const a = as[i] ? as[i].value.trim() : "";
        if (q || a) next.push({ q, a });
    });
    adminFaqDraft = next;
}

function tambahBarisFaqAdmin() {
    syncFaqDraftFromInputs();
    adminFaqDraft.push({ q: "", a: "" });
    renderAdminFaqEditor();
}

function hapusBarisFaqAdmin(idx) {
    syncFaqDraftFromInputs();
    adminFaqDraft.splice(idx, 1);
    renderAdminFaqEditor();
}

function simpanFaqAdmin(e) {
    e.preventDefault();
    syncFaqDraftFromInputs();
    const validList = adminFaqDraft.filter(x => x.q && x.a);
    if (!validList.length) {
        Swal.fire("FAQ Kosong", "Tambahkan minimal 1 pertanyaan dan jawaban.", "warning");
        return;
    }

    const loadBtn = mulaiLoadingBtn("btnSaveFaq", `<i class="fa-solid fa-save"></i> Simpan FAQ`);
    gasAPI_POST({
        action: "saveAppSettings",
        auth: AppState.currentUser,
        newSettings: { faqJson: JSON.stringify(validList) },
        base64Images: {}
    })
        .then(res => {
            stopLoadingBtn(loadBtn);
            if (res && res.status === "success") {
                adminFaqDraft = validList;
                Swal.fire({ icon: "success", title: "FAQ Diperbarui!", timer: 1500, showConfirmButton: false });
                memuatPengaturan();
            } else {
                Swal.fire("Gagal", (res && res.message) || "Gagal menyimpan FAQ.", "error");
            }
        })
        .catch(err => {
            stopLoadingBtn(loadBtn);
            Swal.fire("Error", err.message || "Koneksi terputus.", "error");
        });
}
