// ============================================================
// FPSTORE — Generator Surat Penawaran Harga & Invoice PDF Resmi
// ============================================================

function formatTanggalIndo(dateObj) {
    const bulan = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
    const d = dateObj instanceof Date ? dateObj : new Date();
    return `${d.getDate()} ${bulan[d.getMonth()]} ${d.getFullYear()}`;
}

function generateDocNumber(prefix) {
    const now = new Date();
    const ym = `${now.getFullYear()}/${String(now.getMonth() + 1).padStart(2, "0")}`;
    const rand = String(now.getTime()).slice(-4);
    return `${prefix}/FP/${ym}/${rand}`;
}

function renderFallbackPrintDocument(docConfig) {
    let printArea = document.getElementById("print-area");
    if (!printArea) {
        printArea = document.createElement("div");
        printArea.id = "print-area";
        document.body.appendChild(printArea);
    }

    const s = AppState.appSettings || {};
    const companyName = s.profNama || "PT FARYPIN INOVASI TEKNOLOGI";
    const companyRole = s.profRole || "Inovasi Teknologi & Aplikasi Digital Pendidikan";
    const companyAddr = s.domisili || "Indonesia";
    const companyWa = normalizePhone(s.wa) ? `+${normalizePhone(s.wa)}` : "-";
    const companyEmail = s.email || "farypintech2026@gmail.com";

    const rowsHtml = docConfig.items
        .map((it, idx) => `
            <tr>
                <td style="padding:8px;border:1px solid #cbd5e1;text-align:center;">${idx + 1}</td>
                <td style="padding:8px;border:1px solid #cbd5e1;">${escapeHtml(it.nama)}</td>
                <td style="padding:8px;border:1px solid #cbd5e1;text-align:center;">${it.qty}</td>
                <td style="padding:8px;border:1px solid #cbd5e1;text-align:right;">${formatRupiah(it.harga)}</td>
                <td style="padding:8px;border:1px solid #cbd5e1;text-align:right;">${formatRupiah(it.subtotal)}</td>
            </tr>`)
        .join("");

    printArea.innerHTML = `
        <div style="border-bottom:3px solid #1e1b4b;padding-bottom:12px;margin-bottom:20px;display:flex;justify-content:space-between;align-items:center;">
            <div>
                <h2 style="margin:0;color:#1e1b4b;font-size:20px;">${escapeHtml(companyName.toUpperCase())}</h2>
                <div style="font-size:12px;color:#475569;">${escapeHtml(companyRole)}</div>
                <div style="font-size:11px;color:#64748b;">Alamat: ${escapeHtml(companyAddr)} | WA: ${escapeHtml(companyWa)} | Email: ${escapeHtml(companyEmail)}</div>
            </div>
            <div style="text-align:right;">
                <h3 style="margin:0;color:#4f46e5;font-size:18px;">${escapeHtml(docConfig.title)}</h3>
                <div style="font-size:12px;">No: <b>${escapeHtml(docConfig.docNo)}</b></div>
                <div style="font-size:12px;">Tanggal: ${escapeHtml(docConfig.dateStr)}</div>
                ${docConfig.statusLabel ? `<div style="font-size:12px;">Status: <b>${escapeHtml(docConfig.statusLabel)}</b></div>` : ""}
            </div>
        </div>
        <div style="margin-bottom:18px;font-size:13px;">
            <div>Kepada Yth.:</div>
            <div><b>${escapeHtml(docConfig.recipientName || "Pimpinan / Kepala Sekolah / Bendahara")}</b></div>
            ${docConfig.recipientOrg ? `<div><b>${escapeHtml(docConfig.recipientOrg)}</b></div>` : ""}
            ${docConfig.recipientCity ? `<div>di ${escapeHtml(docConfig.recipientCity)}</div>` : ""}
        </div>
        ${docConfig.introText ? `<p style="font-size:13px;line-height:1.5;">${escapeHtml(docConfig.introText)}</p>` : ""}
        <table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:16px;">
            <thead>
                <tr style="background:#eef2ff;color:#1e1b4b;">
                    <th style="padding:8px;border:1px solid #cbd5e1;width:45px;">No</th>
                    <th style="padding:8px;border:1px solid #cbd5e1;text-align:left;">Nama Aplikasi / Paket Lisensi</th>
                    <th style="padding:8px;border:1px solid #cbd5e1;width:60px;">Qty</th>
                    <th style="padding:8px;border:1px solid #cbd5e1;text-align:right;width:130px;">Harga Satuan</th>
                    <th style="padding:8px;border:1px solid #cbd5e1;text-align:right;width:140px;">Jumlah</th>
                </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
        </table>
        <div style="text-align:right;font-size:14px;margin-bottom:24px;">
            <div>Subtotal: <b>${formatRupiah(docConfig.subtotal)}</b></div>
            ${docConfig.discount > 0 ? `<div style="color:#dc2626;">Diskon ${docConfig.voucherCode ? `(${escapeHtml(docConfig.voucherCode)})` : ""}: <b>-${formatRupiah(docConfig.discount)}</b></div>` : ""}
            <div style="font-size:17px;color:#1e1b4b;margin-top:4px;">TOTAL: <b>${formatRupiah(docConfig.grandTotal)}</b></div>
        </div>
        <div style="font-size:12px;color:#475569;margin-bottom:32px;">
            <b>Catatan &amp; Ketentuan:</b>
            <ul style="margin-top:4px;padding-left:18px;">
                ${docConfig.notes.map(n => `<li>${escapeHtml(n)}</li>`).join("")}
            </ul>
        </div>
        <div style="display:flex;justify-content:flex-end;">
            <div style="text-align:center;width:220px;font-size:13px;">
                <div>Hormat Kami,</div>
                <div style="margin:55px 0 4px;font-weight:bold;text-decoration:underline;">${escapeHtml(companyName)}</div>
                <div style="font-size:11px;color:#64748b;">Dokumen Resmi Digital — www.farypinstore.my.id</div>
            </div>
        </div>`;

    window.print();
}

function generatePdfDocument(docConfig) {
    if (!window.jspdf || !window.jspdf.jsPDF) {
        renderFallbackPrintDocument(docConfig);
        return;
    }

    try {
        const { jsPDF } = window.jspdf;
        const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
        const s = AppState.appSettings || {};
        const companyName = (s.profNama || "PT FARYPIN INOVASI TEKNOLOGI").toUpperCase();
        const companyRole = s.profRole || "Inovasi Teknologi & Aplikasi Digital Pendidikan";
        const companyAddr = s.domisili || "Indonesia";
        const companyWa = normalizePhone(s.wa) ? `+${normalizePhone(s.wa)}` : "-";
        const companyEmail = s.email || "farypintech2026@gmail.com";

        // Header Kop Surat
        doc.setFillColor(30, 27, 75);
        doc.rect(0, 0, 210, 8, "F");

        doc.setFont("helvetica", "bold");
        doc.setFontSize(14);
        doc.setTextColor(30, 27, 75);
        doc.text(companyName, 14, 18);

        doc.setFont("helvetica", "normal");
        doc.setFontSize(9);
        doc.setTextColor(71, 85, 105);
        doc.text(companyRole, 14, 23);
        doc.text(`Alamat: ${companyAddr}  |  WA: ${companyWa}  |  Email: ${companyEmail}`, 14, 28);
        doc.text("Website: https://www.farypinstore.my.id", 14, 32.5);

        // Judul Dokumen Kanan Atas
        doc.setFont("helvetica", "bold");
        doc.setFontSize(13);
        doc.setTextColor(79, 70, 229);
        doc.text(docConfig.title, 196, 18, { align: "right" });

        doc.setFont("helvetica", "normal");
        doc.setFontSize(9);
        doc.setTextColor(51, 65, 85);
        doc.text(`Nomor: ${docConfig.docNo}`, 196, 23.5, { align: "right" });
        doc.text(`Tanggal: ${docConfig.dateStr}`, 196, 28, { align: "right" });
        if (docConfig.statusLabel) {
            doc.setFont("helvetica", "bold");
            doc.text(`Status: ${docConfig.statusLabel.toUpperCase()}`, 196, 32.5, { align: "right" });
        }

        doc.setDrawColor(203, 213, 225);
        doc.setLineWidth(0.5);
        doc.line(14, 36, 196, 36);

        // Blok Tujuan / Penerima
        let cursorY = 44;
        doc.setFont("helvetica", "normal");
        doc.setFontSize(10);
        doc.setTextColor(30, 41, 59);
        doc.text("Kepada Yth.:", 14, cursorY);
        cursorY += 5;

        doc.setFont("helvetica", "bold");
        doc.text(docConfig.recipientName || "Kepala Sekolah / Pimpinan Instansi / Bendahara", 14, cursorY);
        cursorY += 5;

        if (docConfig.recipientOrg) {
            doc.text(docConfig.recipientOrg, 14, cursorY);
            cursorY += 5;
        }
        if (docConfig.recipientCity) {
            doc.setFont("helvetica", "normal");
            doc.text(`di ${docConfig.recipientCity}`, 14, cursorY);
            cursorY += 6;
        } else {
            cursorY += 2;
        }

        if (docConfig.introText) {
            doc.setFont("helvetica", "normal");
            doc.setFontSize(9.5);
            const splitIntro = doc.splitTextToSize(docConfig.introText, 182);
            doc.text(splitIntro, 14, cursorY);
            cursorY += splitIntro.length * 4.8 + 3;
        }

        // Tabel Rincian Item
        const tableBody = docConfig.items.map((it, idx) => [
            String(idx + 1),
            String(it.nama || "Aplikasi Digital"),
            String(it.qty || 1),
            formatRupiah(it.harga),
            formatRupiah(it.subtotal)
        ]);

        if (typeof doc.autoTable === "function") {
            doc.autoTable({
                startY: cursorY,
                head: [["No", "Nama Aplikasi / Paket Lisensi", "Qty", "Harga Satuan", "Jumlah"]],
                body: tableBody,
                theme: "grid",
                headStyles: { fillColor: [79, 70, 229], textColor: 255, fontStyle: "bold", halign: "center" },
                columnStyles: {
                    0: { halign: "center", cellWidth: 12 },
                    1: { cellWidth: 86 },
                    2: { halign: "center", cellWidth: 16 },
                    3: { halign: "right", cellWidth: 34 },
                    4: { halign: "right", cellWidth: 34 }
                },
                styles: { fontSize: 9.2, cellPadding: 3 }
            });
            cursorY = doc.lastAutoTable.finalY + 7;
        }

        // Ringkasan Total
        doc.setFont("helvetica", "normal");
        doc.setFontSize(10);
        doc.setTextColor(51, 65, 85);
        doc.text(`Subtotal: ${formatRupiah(docConfig.subtotal)}`, 196, cursorY, { align: "right" });
        cursorY += 5.5;

        if (docConfig.discount > 0) {
            doc.setTextColor(220, 38, 38);
            doc.text(
                `Diskon ${docConfig.voucherCode ? "(" + docConfig.voucherCode + ")" : ""}: -${formatRupiah(docConfig.discount)}`,
                196,
                cursorY,
                { align: "right" }
            );
            cursorY += 6;
        }

        doc.setFillColor(238, 242, 255);
        doc.roundedRect(118, cursorY - 4.5, 78, 10, 2, 2, "F");
        doc.setFont("helvetica", "bold");
        doc.setFontSize(11.5);
        doc.setTextColor(30, 27, 75);
        doc.text(`TOTAL: ${formatRupiah(docConfig.grandTotal)}`, 193, cursorY + 2, { align: "right" });
        cursorY += 14;

        // Catatan & Garansi
        doc.setFont("helvetica", "bold");
        doc.setFontSize(9.5);
        doc.setTextColor(30, 41, 59);
        doc.text("Keterangan & Ketentuan Layanan:", 14, cursorY);
        cursorY += 5;

        doc.setFont("helvetica", "normal");
        doc.setFontSize(8.8);
        doc.setTextColor(71, 85, 105);
        docConfig.notes.forEach(note => {
            const wrapped = doc.splitTextToSize(`• ${note}`, 180);
            doc.text(wrapped, 16, cursorY);
            cursorY += wrapped.length * 4.5;
        });

        // Blok Tanda Tangan
        cursorY = Math.min(248, cursorY + 10);
        doc.setFont("helvetica", "normal");
        doc.setFontSize(9.5);
        doc.setTextColor(30, 41, 59);
        doc.text("Hormat Kami,", 160, cursorY, { align: "center" });
        doc.setFont("helvetica", "bold");
        doc.setTextColor(79, 70, 229);
        doc.text("[ DOKUMEN RESMI DIGITAL ]", 160, cursorY + 12, { align: "center" });
        doc.setTextColor(30, 27, 75);
        doc.text(companyName, 160, cursorY + 22, { align: "center" });
        doc.setFont("helvetica", "normal");
        doc.setFontSize(8);
        doc.setTextColor(100, 116, 139);
        doc.text("Dicetak otomatis melalui portal resmi www.farypinstore.my.id", 105, 286, { align: "center" });

        doc.save(docConfig.fileName || "Dokumen-Farypin-Store.pdf");
    } catch (err) {
        console.error("jsPDF gagal, beralih ke print fallback:", err);
        renderFallbackPrintDocument(docConfig);
    }
}

function promptRecipientThenGenerateQuotation(items, subtotal, discount, voucherCode) {
    let savedBuyer = {};
    try {
        savedBuyer = JSON.parse(localStorage.getItem("faryBuyer") || "{}") || {};
    } catch (e) {
        savedBuyer = {};
    }

    Swal.fire({
        title: "Cetak Surat Penawaran PDF",
        html: `
            <div class="text-start small">
                <p class="text-muted mb-2">Isi tujuan surat penawaran (opsional, untuk keperluan pengajuan anggaran sekolah/instansi/desa):</p>
                <div class="mb-2">
                    <label class="fw-bold mb-1">Nama Penerima / Jabatan</label>
                    <input type="text" id="quo-nama" class="form-control form-control-sm" value="${escapeHtml(savedBuyer.nama || "Kepala Sekolah / Pimpinan Instansi")}">
                </div>
                <div class="mb-2">
                    <label class="fw-bold mb-1">Nama Sekolah / Instansi / Desa</label>
                    <input type="text" id="quo-instansi" class="form-control form-control-sm" placeholder="Cth: SMAN 1 Nusantara" value="${escapeHtml(savedBuyer.instansi || "")}">
                </div>
                <div class="mb-1">
                    <label class="fw-bold mb-1">Kota / Kabupaten</label>
                    <input type="text" id="quo-kota" class="form-control form-control-sm" placeholder="Cth: Bandung" value="${escapeHtml(savedBuyer.kota || "")}">
                </div>
            </div>`,
        showCancelButton: true,
        confirmButtonText: `<i class="fa-solid fa-file-pdf"></i> Unduh PDF Sekarang`,
        cancelButtonText: "Batal",
        confirmButtonColor: "#4f46e5",
        preConfirm: () => ({
            nama: document.getElementById("quo-nama").value.trim(),
            instansi: document.getElementById("quo-instansi").value.trim(),
            kota: document.getElementById("quo-kota").value.trim()
        })
    }).then(res => {
        if (!res.isConfirmed) return;
        const info = res.value || {};
        const docNo = generateDocNumber("SPH");
        const grandTotal = Math.max(0, subtotal - discount);

        generatePdfDocument({
            title: "SURAT PENAWARAN HARGA",
            docNo: docNo,
            dateStr: formatTanggalIndo(new Date()),
            recipientName: info.nama || "Kepala Sekolah / Pimpinan Instansi",
            recipientOrg: info.instansi || "",
            recipientCity: info.kota || "",
            introText: "Dengan hormat, bersama surat ini kami mengajukan penawaran pengadaan produk aplikasi digital beserta paket lisensinya dengan rincian sebagai berikut:",
            items: items,
            subtotal: subtotal,
            discount: discount,
            voucherCode: voucherCode || "",
            grandTotal: grandTotal,
            notes: [
                "Harga di atas merupakan biaya pembelian satu kali (sekali bayar), tanpa biaya sewa bulanan tersembunyi.",
                "Sudah termasuk panduan penggunaan / video tutorial serta garansi bantuan teknis sesuai ketentuan Farypin Store.",
                "Aplikasi berjalan di ekosistem cloud Google Workspace sehingga ringan dan tidak mewajibkan sewa VPS/hosting sendiri.",
                "Surat Penawaran Harga ini berlaku selama 30 (tiga puluh) hari kalender sejak tanggal diterbitkan."
            ],
            fileName: `Surat-Penawaran-${(info.instansi || "FPstore").replace(/[^a-zA-Z0-9_-]/g, "_")}.pdf`
        });
    });
}

function unduhPenawaranKeranjang() {
    if (!AppState.cart.length) {
        Swal.fire("Keranjang Kosong", "Tambahkan produk ke keranjang terlebih dahulu untuk membuat Surat Penawaran.", "info");
        return;
    }

    const items = AppState.cart.map(it => {
        const harga = parseNumberSafe(it.hAsli);
        const qty = Math.max(1, parseInt(it.qty, 10) || 1);
        return { nama: it.nama, qty: qty, harga: harga, subtotal: harga * qty };
    });
    const subtotal = items.reduce((s, i) => s + i.subtotal, 0);
    const discount = AppState.appliedVoucher ? parseNumberSafe(AppState.appliedVoucher.discount) : 0;
    const voucherCode = AppState.appliedVoucher ? AppState.appliedVoucher.kode : "";

    promptRecipientThenGenerateQuotation(items, subtotal, discount, voucherCode);
}

function unduhPenawaranDetailProduk() {
    const p = AppState.dbProducts.find(item => item.id === AppState.currentViewedProductId);
    if (!p) return;

    const opsiList = parseProductOptions(p);
    if (opsiList.length === 0) {
        const harga = parseNumberSafe(p.hAsli);
        promptRecipientThenGenerateQuotation(
            [{ nama: p.nama, qty: 1, harga: harga, subtotal: harga }],
            harga,
            0,
            ""
        );
        return;
    }

    let optionsHtml = `<select id="swal-quo-opsi" class="form-select border-primary mt-2">`;
    opsiList.forEach((opt, idx) => {
        optionsHtml += `<option value="${idx}">${escapeHtml(opt.nama)} (${formatRupiah(opt.harga)})</option>`;
    });
    optionsHtml += `</select>`;

    Swal.fire({
        title: "Pilih Paket untuk Penawaran",
        html: `<div class="text-start small">Pilih varian paket <b>${escapeHtml(p.nama)}</b> yang akan dicantumkan di Surat Penawaran:${optionsHtml}</div>`,
        showCancelButton: true,
        confirmButtonText: "Lanjut",
        cancelButtonText: "Batal",
        confirmButtonColor: "#4f46e5",
        preConfirm: () => opsiList[parseInt(document.getElementById("swal-quo-opsi").value, 10) || 0]
    }).then(res => {
        if (!res.isConfirmed || !res.value) return;
        const opt = res.value;
        const harga = parseNumberSafe(opt.harga);
        promptRecipientThenGenerateQuotation(
            [{ nama: `${p.nama} (${opt.nama})`, qty: 1, harga: harga, subtotal: harga }],
            harga,
            0,
            ""
        );
    });
}

function unduhInvoicePesanan(orderObj) {
    const ord = orderObj || AppState.lastTrackedOrder;
    if (!ord) return;

    const items = (ord.items || []).map(it => ({
        nama: it.nama,
        qty: parseNumberSafe(it.qty) || 1,
        harga: parseNumberSafe(it.harga),
        subtotal: parseNumberSafe(it.subtotal || (parseNumberSafe(it.harga) * (parseNumberSafe(it.qty) || 1)))
    }));

    const subtotal = ord.subtotalBeforeDiscount || items.reduce((s, i) => s + i.subtotal, 0);
    const discount = parseNumberSafe(ord.discountAmount);
    const grandTotal = typeof ord.grandTotal === "number" ? ord.grandTotal : Math.max(0, subtotal - discount);

    generatePdfDocument({
        title: "INVOICE PESANAN",
        docNo: ord.id || generateDocNumber("INV"),
        dateStr: ord.tanggal || formatTanggalIndo(new Date()),
        statusLabel: ord.overallStatus || "Pending",
        recipientName: ord.nama || "Pelanggan Farypin Store",
        recipientOrg: ord.instansi || "",
        recipientCity: ord.kota || "",
        introText: "Terima kasih telah melakukan pemesanan di Farypin Store. Berikut adalah rincian resmi pesanan Anda:",
        items: items,
        subtotal: subtotal,
        discount: discount,
        voucherCode: ord.voucherCode || "",
        grandTotal: grandTotal,
        notes: [
            "Simpan dokumen Invoice ini sebagai bukti pemesanan resmi untuk pencairan anggaran instansi/sekolah.",
            "Konfirmasi pembayaran dan pengiriman produk aplikasi dilakukan melalui WhatsApp Admin resmi Farypin Store.",
            "Anda dapat memantau status pesanan kapan saja melalui menu Lacak Pesanan di www.farypinstore.my.id."
        ],
        fileName: `Invoice-${(ord.id || "FPstore").replace(/[^a-zA-Z0-9_-]/g, "_")}.pdf`
    });
}
