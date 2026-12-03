// ============================================================
// FPSTORE BACKEND API — Google Apps Script (v2.27 Hardened)
// ============================================================

const UPLOAD_FOLDER_PROP_KEY = "UPLOAD_FOLDER_ID";
const NOTIF_CONFIG_PROP_KEY = "ADMIN_NOTIF_CONFIG";
const LEGACY_FOLDER_ID_KEY = "1PdcE0sBWoinEFfAcTu4ZyYPIaFDng6Xk"; 
const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 jam
const CACHE_TTL_SEC = 300; // 5 menit
const MAX_LOGIN_ATTEMPTS = 5;
const LOGIN_LOCKOUT_SEC = 600; // 10 menit
const PUBLIC_SUBMIT_COOLDOWN_SEC = 30; // Anti-spam jeda 30 detik per nomor WA
const MAX_CART_ITEMS_PER_ORDER = 30;
const ALLOWED_IMAGE_MIME_TYPES = ["image/png", "image/jpeg", "image/jpg", "image/webp"];
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB

const CACHE_KEYS = {
  PRODUCTS: "fpstore_products_v2",
  SETTINGS: "fpstore_settings_v2",
  OPSI: "fpstore_opsi_v2",
  BUYERS: "fpstore_buyers_v2"
};

// Whitelist key pengaturan yang aman dikembalikan ke publik
const PUBLIC_SETTING_KEYS = [
  "namaTokoNav", "heroJudul", "heroDeskripsi", "promoText", "heroImage", "logoToko",
  "profNama", "profRole", "domisili", "spesialisasi", "profDesc", "profFoto",
  "wa", "waName1", "wa2", "waName2", "wa3", "waName3",
  "email", "ig", "fb", "yt", "tt", "faqJson"
];

const ALLOWED_ORDER_STATUSES = ["Pending", "Proses", "Selesai", "Batal"];

const PRODUCT_HEADERS = [
  "ID", "Nama", "Detail", "Harga Coret", "Harga Asli", "Harga Midtrans",
  "Link Demo", "Link Video", "Foto URL", "Opsi Siswa", "Spesifikasi",
  "SS1", "SS2", "SS3", "SS4", "SS5", "SS6", "Kategori"
];

const ORDER_HEADERS = [
  "ID Order", "Tanggal", "Nomor WA", "Nama Pemesan", "Instansi", "Kota",
  "Nama Produk", "Qty", "Harga Satuan", "Total Harga", "Status", "Row UID",
  "Kode Voucher", "Potongan Diskon"
];

const REVIEW_HEADERS = [
  "ID Produk", "Tanggal", "Nama", "Nomor WA", "Kota", "Bintang", "Komentar", "Review ID"
];

const VOUCHER_HEADERS = [
  "ID", "Kode", "Tipe", "Nilai", "Min Belanja", "Kuota", "Terpakai", "Expired", "Aktif"
];

const INVKWT_HEADERS = [
  "ID", "No Invoice", "No Kwitansi", "Nama Pembeli", "Instansi",
  "No HP", "Email", "Alamat", "Tanggal Pemesanan", "Tanggal Pelunasan",
  "Items JSON", "Jenis Barang", "Nama Barang", "Grand Total", "Catatan", "Dibuat Pada",
  "Penanda Tangan", "Mode TTD",
  "Subtotal Harga Asli", "Total Diskon", "Rincian Diskon"
];

// Key tanda tangan & stempel disimpan khusus Admin (TIDAK masuk PUBLIC_SETTING_KEYS agar tidak bisa dicuri publik)
const ADMIN_SIGNATURE_KEYS = ["sigTtdPemilik", "sigTtdDeveloper", "sigStempel", "sigLayout"];
const MAX_CELL_BASE64_CHARS = 49500; // Aman di bawah batas 50.000 karakter sel Google Sheets

// ============================================================
// UTILITAS KEAMANAN, HASH, SANITASI & CACHE
// ============================================================

function getSha256(str) {
  const rawHash = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    String(str),
    Utilities.Charset.UTF_8
  );
  let txtHash = "";
  for (let i = 0; i < rawHash.length; i++) {
    let hashVal = rawHash[i];
    if (hashVal < 0) hashVal += 256;
    const hex = hashVal.toString(16);
    txtHash += (hex.length === 1 ? "0" : "") + hex;
  }
  return txtHash;
}

function generateSalt() {
  return Utilities.getUuid().replace(/-/g, "").substring(0, 24);
}

function isSaltedHash(val) {
  return typeof val === "string" && /^[a-f0-9]{16,32}\$[a-f0-9]{64}$/i.test(val.trim());
}

function isLegacySha256(val) {
  return typeof val === "string" && /^[a-f0-9]{64}$/i.test(val.trim());
}

function hashPasswordSalted(plainPassword) {
  const salt = generateSalt();
  const hash = getSha256(salt + ":" + String(plainPassword));
  return salt + "$" + hash;
}

function verifyPassword(plainPassword, storedHash) {
  const stored = String(storedHash || "").trim();
  if (isSaltedHash(stored)) {
    const parts = stored.split("$");
    const computed = getSha256(parts[0] + ":" + String(plainPassword));
    return { valid: computed === parts[1].toLowerCase(), needsUpgrade: false };
  }
  if (isLegacySha256(stored)) {
    const computed = getSha256(String(plainPassword));
    return { valid: computed === stored.toLowerCase(), needsUpgrade: true };
  }
  return { valid: false, needsUpgrade: false };
}

// Mencegah Spreadsheet Formula Injection (=, +, -, @, tab, CR)
function sanitizeCell(val, maxLen) {
  let s = String(val === null || val === undefined ? "" : val).trim();
  if (maxLen && s.length > maxLen) {
    s = s.substring(0, maxLen);
  }
  if (/^[=+\-@\t\r]/.test(s)) {
    s = "'" + s;
  }
  return s;
}

function sanitizeUrlServer(url) {
  const raw = String(url || "").trim();
  if (!raw) return "";
  if (/^https?:\/\//i.test(raw)) return raw;
  return "";
}

function sanitizeRichHtmlServer(html) {
  let s = String(html || "");
  s = s.replace(/<\s*(script|iframe|object|embed|style|form)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, "");
  s = s.replace(/\son[a-z]+\s*=\s*(['"]).*?\1/gi, "");
  s = s.replace(/\son[a-z]+\s*=\s*[^\s>]+/gi, "");
  s = s.replace(/javascript\s*:/gi, "");
  return s;
}

function checkPublicRateLimit(prefix, keySeed, cooldownSec) {
  const cache = CacheService.getScriptCache();
  const key = prefix + "_" + getSha256(String(keySeed || "")).substring(0, 16);
  if (cache.get(key)) {
    return false;
  }
  cache.put(key, "1", cooldownSec);
  return true;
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

function maskPhoneNumber(wa) {
  const clean = String(wa || "").replace(/^'/, "").replace(/\D/g, "");
  if (clean.length > 6) {
    return clean.substring(0, 4) + "****" + clean.substring(clean.length - 2);
  }
  return "No WA Disembunyikan";
}

function parseNumberSafe(val) {
  if (typeof val === "number" && !isNaN(val)) return Math.round(val);
  const digits = String(val || "").replace(/[^\d-]/g, "");
  const parsed = parseInt(digits, 10);
  return isNaN(parsed) ? 0 : parsed;
}

function withLock(fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    return fn();
  } finally {
    lock.releaseLock();
  }
}

function getCached(cacheKey, fetcher) {
  const cache = CacheService.getScriptCache();
  try {
    const raw = cache.get(cacheKey);
    if (raw) return JSON.parse(raw);
  } catch (e) {
    // Abaikan cache korup
  }
  const fresh = fetcher();
  try {
    const serialized = JSON.stringify(fresh);
    if (serialized && serialized.length < 95000) {
      cache.put(cacheKey, serialized, CACHE_TTL_SEC);
    }
  } catch (e) {
    // Abaikan jika melebihi batas CacheService (100KB)
  }
  return fresh;
}

function invalidateCaches(keys) {
  try {
    CacheService.getScriptCache().removeAll(keys);
  } catch (e) {
    // Abaikan error cache
  }
}

function extractDriveFileId(url) {
  if (!url || typeof url !== "string") return null;
  const idMatch = url.match(/[?&]id=([a-zA-Z0-9_-]+)/) || url.match(/\/d\/([a-zA-Z0-9_-]+)/);
  return idMatch ? idMatch[1] : null;
}

function deleteDriveFileByUrl(url) {
  try {
    const fileId = extractDriveFileId(url);
    if (fileId) {
      DriveApp.getFileById(fileId).setTrashed(true);
    }
  } catch (e) {
    // Abaikan jika file sudah terhapus atau bukan milik Drive ini
  }
}

// ============================================================
// SETUP DATABASE & SKEMA OTOMATIS
// ============================================================

function setupDatabase() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  setupSheet(ss, "Users", ["ID", "Nama", "Email", "Password", "Role", "Foto Profil URL"]);
  setupSheet(ss, "Products", PRODUCT_HEADERS);
  setupSheet(ss, "Pemesanan", ORDER_HEADERS);
  setupSheet(ss, "Settings", ["Key", "Value"]);
  setupSheet(ss, "Ulasan", REVIEW_HEADERS);
  setupSheet(ss, "OpsiHarga", ["ID", "Nama Varian", "Harga"]);
  setupSheet(ss, "Voucher", VOUCHER_HEADERS);
  setupSheet(ss, "InvoiceKwitansi", INVKWT_HEADERS);

  // Pastikan folder upload tersimpan di ScriptProperties (bukan sheet Settings publik)
  getOrCreateUploadFolder();

  const userSheet = ss.getSheetByName("Users");
  if (userSheet.getLastRow() === 1) {
    // Generate password acak yang kuat agar tidak ada kredensial lemah statis di kode
    const tempPass = "FP-" + Utilities.getUuid().substring(0, 10);
    userSheet.appendRow([
      "U-1",
      "Administrator",
      "admin@farypinstore.my.id",
      hashPasswordSalted(tempPass),
      "admin",
      ""
    ]);
    Logger.log("Akun Admin awal dibuat -> Email: admin@farypinstore.my.id | Password Sementara: " + tempPass);
  }
}

function setupSheet(ss, name, headers) {
  let sheet = ss.getSheetByName(name) || ss.insertSheet(name);
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(headers);
    sheet.getRange(1, 1, 1, headers.length).setFontWeight("bold").setBackground("#e2e8f0");
    sheet.setFrozenRows(1);
  } else {
    ensureColumns(sheet, headers);
  }
  return sheet;
}

function ensureColumns(sheet, headers) {
  if (!sheet) return;
  const maxCols = sheet.getMaxColumns();
  if (maxCols < headers.length) {
    sheet.insertColumnsAfter(maxCols, headers.length - maxCols);
  }
  const existingHeaders = sheet.getRange(1, 1, 1, headers.length).getValues()[0];
  let updated = false;
  for (let i = 0; i < headers.length; i++) {
    if (!existingHeaders[i]) {
      existingHeaders[i] = headers[i];
      updated = true;
    }
  }
  if (updated) {
    sheet.getRange(1, 1, 1, headers.length).setValues([existingHeaders]).setFontWeight("bold");
  }
}

function getOrCreateUploadFolder() {
  const props = PropertiesService.getScriptProperties();
  let folderId = props.getProperty(UPLOAD_FOLDER_PROP_KEY);

  // Migrasi otomatis dari sheet Settings versi lama bila belum ada di ScriptProperties
  if (!folderId) {
    const ss = SpreadsheetApp.getActive();
    const settingSheet = ss ? ss.getSheetByName("Settings") : null;
    if (settingSheet && settingSheet.getLastRow() > 1) {
      const data = settingSheet.getDataRange().getValues();
      for (let i = 1; i < data.length; i++) {
        if (data[i][0] === LEGACY_FOLDER_ID_KEY || data[i][0] === UPLOAD_FOLDER_PROP_KEY) {
          folderId = String(data[i][1] || "").trim();
          break;
        }
      }
    }
  }

  let folder = null;
  if (folderId) {
    try {
      folder = DriveApp.getFolderById(folderId);
    } catch (e) {
      folder = null;
    }
  }

  if (!folder) {
    const folders = DriveApp.getFoldersByName("App_Penjualan_Uploads");
    if (folders.hasNext()) {
      folder = folders.next();
    } else {
      folder = DriveApp.createFolder("App_Penjualan_Uploads");
      folder.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    }
  }

  props.setProperty(UPLOAD_FOLDER_PROP_KEY, folder.getId());
  return folder;
}

// ============================================================
// ROUTER REST API (GET & POST)
// ============================================================

function createJsonOutput(payload) {
  return ContentService.createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet(e) {
  let result = { status: "error", message: "Endpoint tidak ditemukan atau parameter kosong" };

  try {
    if (e && e.parameter && e.parameter.action) {
      const action = String(e.parameter.action);

      if (action === "getProducts") {
        result = getProducts();
      } else if (action === "getOpsiHarga") {
        result = getOpsiHarga();
      } else if (action === "getAppSettings") {
        result = getAppSettings();
      } else if (action === "getRecentBuyers") {
        result = getRecentBuyers();
      } else if (action === "getReviews") {
        result = getReviews(e.parameter.prodId);
      } else {
        result = { status: "error", message: "Action GET tidak valid" };
      }
    }
  } catch (error) {
    result = { status: "error", message: error.message };
  }

  return createJsonOutput(result);
}

function doPost(e) {
  let result = { status: "error", message: "Invalid request" };

  try {
    if (!e || !e.postData || !e.postData.contents) {
      return createJsonOutput({ status: "error", message: "Payload kosong" });
    }

    const data = JSON.parse(e.postData.contents);
    const action = data.action;

    if (action === "loginUser") {
      result = loginUser(data.email, data.password);
    } else if (action === "logoutUser") {
      result = logoutUser(data.auth);
    } else if (action === "saveOrderData") {
      result = saveOrderData(data.buyerInfo, data.cartItems, data.voucherCode);
    } else if (action === "trackOrder") {
      result = trackOrder(data.orderId, data.wa);
    } else if (action === "validateVoucher") {
      result = validateVoucher(data.kode, data.subtotal);
    } else if (action === "saveReview") {
      result = saveReview(data.reviewData);
    } else if (action === "getDashboardStats") {
      result = getDashboardStats(data.auth);
    } else if (action === "getOrders") {
      result = getOrders(data.auth);
    } else if (action === "updateOrderStatus") {
      result = updateOrderStatus(data.auth, data.orderKey, data.newStatus);
    } else if (action === "saveProduct") {
      result = saveProduct(data.auth, data.productData, data.base64Image);
    } else if (action === "deleteProduct") {
      result = deleteProduct(data.auth, data.productId);
    } else if (action === "saveAppSettings") {
      result = saveAppSettings(data.auth, data.newSettings, data.base64Images);
    } else if (action === "saveOpsiHarga") {
      result = saveOpsiHarga(data.auth, data.opsiData);
    } else if (action === "deleteOpsiHarga") {
      result = deleteOpsiHarga(data.auth, data.opsiId);
    } else if (action === "getAllReviews") {
      result = getAllReviews(data.auth);
    } else if (action === "deleteReview") {
      result = deleteReview(data.auth, data.reviewKey);
    } else if (action === "getVouchers") {
      result = getVouchers(data.auth);
    } else if (action === "saveVoucher") {
      result = saveVoucher(data.auth, data.voucherData);
    } else if (action === "deleteVoucher") {
      result = deleteVoucher(data.auth, data.voucherId);
    } else if (action === "getUsers") {
      result = getUsers(data.auth);
    } else if (action === "saveUser") {
      result = saveUser(data.auth, data.userData);
    } else if (action === "deleteUser") {
      result = deleteUser(data.auth, data.userId);
    } else if (action === "changeMyPassword") {
      result = changeMyPassword(data.auth, data.oldPassword, data.newPassword);
    } else if (action === "getNotificationSettings") {
      result = getNotificationSettings(data.auth);
    } else if (action === "saveNotificationSettings") {
      result = saveNotificationSettings(data.auth, data.notifConfig);
    } else if (action === "testNotification") {
      result = testNotification(data.auth);
    } else if (action === "getInvoiceKwitansi") {
      result = getInvoiceKwitansi(data.auth);
    } else if (action === "saveInvoiceKwitansi") {
      result = saveInvoiceKwitansi(data.auth, data.invData);
    } else if (action === "deleteInvoiceKwitansi") {
      result = deleteInvoiceKwitansi(data.auth, data.invId);
    } else if (action === "getSignatureSettings") {
      result = getSignatureSettings(data.auth);
    } else if (action === "saveSignatureSettings") {
      result = saveSignatureSettings(data.auth, data.sigData);
    } else if (action === "uploadInvKwtPdfToDrive") {
      result = uploadInvKwtPdfToDrive(data.auth, data.pdfData);
    } else if (action === "sendInvoiceKwitansiEmail") {
      result = sendInvoiceKwitansiEmail(data.auth, data.mailData);
    } else {
      result = { status: "error", message: "Action POST tidak valid" };
    }
  } catch (error) {
    if (error && error.message === "AUTH_EXPIRED") {
      result = { status: "error", code: "AUTH_EXPIRED", message: "Sesi admin tidak valid atau sudah berakhir. Silakan login kembali." };
    } else {
      result = { status: "error", message: error.message || "Terjadi kesalahan server." };
    }
  }

  return createJsonOutput(result);
}

// ============================================================
// AUTENTIKASI, SESSION TOKEN & RATE LIMITING
// ============================================================

function createSessionToken(userObj) {
  const props = PropertiesService.getScriptProperties();
  const now = Date.now();

  // Bersihkan sesi yang sudah kedaluwarsa
  const allProps = props.getProperties();
  for (let key in allProps) {
    if (key.indexOf("SESS_") === 0) {
      try {
        const sess = JSON.parse(allProps[key]);
        if (!sess.exp || sess.exp < now) {
          props.deleteProperty(key);
        }
      } catch (e) {
        props.deleteProperty(key);
      }
    }
  }

  const token = Utilities.getUuid().replace(/-/g, "") + Utilities.getUuid().replace(/-/g, "");
  const payload = {
    id: userObj.id,
    email: userObj.email,
    nama: userObj.nama,
    role: userObj.role,
    exp: now + SESSION_TTL_MS
  };
  props.setProperty("SESS_" + token, JSON.stringify(payload));
  return { token: token, expiresAt: payload.exp };
}

function verifyAuth(auth) {
  if (!auth || !auth.email || !auth.token) return false;
  const props = PropertiesService.getScriptProperties();
  const raw = props.getProperty("SESS_" + String(auth.token));
  if (!raw) return false;

  try {
    const sess = JSON.parse(raw);
    if (!sess.exp || sess.exp < Date.now()) {
      props.deleteProperty("SESS_" + String(auth.token));
      return false;
    }
    return (
      String(sess.email).toLowerCase() === String(auth.email).toLowerCase() &&
      sess.role === "admin"
    );
  } catch (e) {
    return false;
  }
}

function requireAdmin(auth) {
  if (!verifyAuth(auth)) {
    throw new Error("AUTH_EXPIRED");
  }
}

function loginUser(email, password) {
  const cleanEmail = String(email || "").trim().toLowerCase();
  const cleanPass = String(password || "");

  if (!cleanEmail || !cleanPass) {
    return { status: "error", message: "Email dan Password wajib diisi!" };
  }

  // Rate limiting percobaan login gagal per email
  const cache = CacheService.getScriptCache();
  const rateKey = "login_fail_" + getSha256(cleanEmail).substring(0, 16);
  const attempts = parseInt(cache.get(rateKey) || "0", 10);
  if (attempts >= MAX_LOGIN_ATTEMPTS) {
    return { status: "error", message: "Terlalu banyak percobaan login gagal. Coba lagi dalam 10 menit." };
  }

  const sheet = SpreadsheetApp.getActive().getSheetByName("Users");
  if (!sheet) return { status: "error", message: "Database pengguna belum disetup." };

  const data = sheet.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    const rowEmail = String(data[i][2] || "").trim().toLowerCase();
    if (rowEmail === cleanEmail) {
      const check = verifyPassword(cleanPass, data[i][3]);
      if (check.valid) {
        // Upgrade otomatis hash SHA-256 lama menjadi salted hash yang lebih aman
        if (check.needsUpgrade) {
          try {
            sheet.getRange(i + 1, 4).setValue(hashPasswordSalted(cleanPass));
          } catch (e) {
            // Abaikan jika gagal upgrade
          }
        }

        cache.remove(rateKey);
        const userObj = {
          id: data[i][0],
          nama: data[i][1],
          role: data[i][4],
          foto: data[i][5] || "",
          email: rowEmail
        };
        const session = createSessionToken(userObj);
        return {
          status: "success",
          user: {
            id: userObj.id,
            nama: userObj.nama,
            role: userObj.role,
            foto: userObj.foto,
            email: userObj.email,
            token: session.token,
            expiresAt: session.expiresAt
          }
        };
      }
      break;
    }
  }

  cache.put(rateKey, String(attempts + 1), LOGIN_LOCKOUT_SEC);
  return { status: "error", message: "Email atau Password salah!" };
}

function logoutUser(auth) {
  if (auth && auth.token) {
    try {
      PropertiesService.getScriptProperties().deleteProperty("SESS_" + String(auth.token));
    } catch (e) {
      // Abaikan
    }
  }
  return { status: "success" };
}

// ============================================================
// HELPER RESOLUSI MASTER OPSI HARGA (AUTO-SYNC)
// ============================================================

function getMasterOpsiMap() {
  const opsiList = getOpsiHarga();
  const map = {};
  for (let i = 0; i < opsiList.length; i++) {
    map[String(opsiList[i].id)] = opsiList[i];
  }
  return map;
}

function resolveProductOptions(rawOpsi, masterMap) {
  if (!rawOpsi && rawOpsi !== true) return [];

  if (rawOpsi === true || rawOpsi === "true") {
    return [
      { id: "LEGACY-350", nama: "350 Siswa", harga: 300000 },
      { id: "LEGACY-650", nama: "650 Siswa", harga: 550000 },
      { id: "LEGACY-950", nama: "950 Siswa", harga: 800000 },
      { id: "LEGACY-UNL", nama: "Unlimited Siswa", harga: 1000000 }
    ];
  }

  try {
    const parsed = typeof rawOpsi === "string" ? JSON.parse(rawOpsi) : rawOpsi;
    if (!Array.isArray(parsed)) return [];

    return parsed
      .filter(function (opt) { return opt && opt.nama; })
      .map(function (opt) {
        const master = opt.id && masterMap ? masterMap[String(opt.id)] : null;
        if (master) {
          return { id: String(master.id), nama: String(master.nama), harga: parseNumberSafe(master.harga) };
        }
        return {
          id: String(opt.id || opt.nama),
          nama: String(opt.nama),
          harga: parseNumberSafe(opt.harga)
        };
      });
  } catch (e) {
    return [];
  }
}

// ============================================================
// ENDPOINT PUBLIK (READ & SUBMIT PUBLIK)
// ============================================================

function getProducts() {
  return getCached(CACHE_KEYS.PRODUCTS, function () {
    const ss = SpreadsheetApp.getActive();
    const sheet = ss.getSheetByName("Products");
    const ulasanSheet = ss.getSheetByName("Ulasan");
    if (!sheet) return [];

    const lastRow = sheet.getLastRow();
    if (lastRow < 2) return [];

    ensureColumns(sheet, PRODUCT_HEADERS);

    // Hitung rating dari sheet Ulasan
    const ratingMap = {};
    if (ulasanSheet && ulasanSheet.getLastRow() > 1) {
      const ulasanData = ulasanSheet.getDataRange().getValues();
      for (let r = 1; r < ulasanData.length; r++) {
        const pId = String(ulasanData[r][0] || "");
        const btg = parseInt(ulasanData[r][5], 10) || 0;
        if (!pId || btg < 1 || btg > 5) continue;
        if (!ratingMap[pId]) ratingMap[pId] = { sum: 0, count: 0 };
        ratingMap[pId].sum += btg;
        ratingMap[pId].count += 1;
      }
    }

    const masterMap = getMasterOpsiMap();
    const data = sheet.getRange(2, 1, lastRow - 1, PRODUCT_HEADERS.length).getValues();
    const products = [];

    for (let i = 0; i < data.length; i++) {
      const pId = String(data[i][0] || "").trim();
      if (!pId) continue;

      const avgRating = ratingMap[pId] ? Number((ratingMap[pId].sum / ratingMap[pId].count).toFixed(1)) : 0;
      const revCount = ratingMap[pId] ? ratingMap[pId].count : 0;
      const resolvedOpsi = resolveProductOptions(data[i][9], masterMap);

      products.push({
        id: pId,
        nama: String(data[i][1] || ""),
        detail: String(data[i][2] || ""),
        hCoret: parseNumberSafe(data[i][3]),
        hAsli: parseNumberSafe(data[i][4]),
        hMidtrans: parseNumberSafe(data[i][5]),
        linkDemo: String(data[i][6] || ""),
        linkVid: String(data[i][7] || ""),
        fotoUrl: String(data[i][8] || ""),
        opsiSiswa: JSON.stringify(resolvedOpsi),
        opsiList: resolvedOpsi,
        spesifikasi: String(data[i][10] || ""),
        screenshots: [
          String(data[i][11] || ""), String(data[i][12] || ""), String(data[i][13] || ""),
          String(data[i][14] || ""), String(data[i][15] || ""), String(data[i][16] || "")
        ],
        kategori: String(data[i][17] || "Umum").trim() || "Umum",
        rating: avgRating,
        ulasanCount: revCount
      });
    }
    return products;
  });
}

function getAppSettings() {
  return getCached(CACHE_KEYS.SETTINGS, function () {
    const sheet = SpreadsheetApp.getActive().getSheetByName("Settings");
    if (!sheet || sheet.getLastRow() < 2) return {};

    const data = sheet.getDataRange().getValues();
    const settings = {};
    for (let i = 1; i < data.length; i++) {
      const key = String(data[i][0] || "").trim();
      // Hanya kembalikan key yang ada di whitelist publik (mencegah bocornya ID folder Drive)
      if (PUBLIC_SETTING_KEYS.indexOf(key) > -1) {
        settings[key] = String(data[i][1] || "");
      }
    }
    return settings;
  });
}

function getRecentBuyers() {
  return getCached(CACHE_KEYS.BUYERS, function () {
    const sheet = SpreadsheetApp.getActive().getSheetByName("Pemesanan");
    if (!sheet || sheet.getLastRow() < 2) return [];

    const data = sheet.getDataRange().getDisplayValues();
    const buyersMap = new Map();

    for (let i = 1; i < data.length; i++) {
      const nama = data[i][3] ? data[i][3].trim() : "";
      const instansi = data[i][4] ? data[i][4].trim() : "";
      const kota = data[i][5] ? data[i][5].trim() : "";
      const status = data[i][10] ? data[i][10].trim() : "";

      if (nama && (status === "Proses" || status === "Selesai")) {
        const key = (nama + "_" + instansi + "_" + kota).toLowerCase();
        if (!buyersMap.has(key)) {
          buyersMap.set(key, { nama: nama, instansi: instansi, kota: kota });
        }
      }
    }
    return Array.from(buyersMap.values()).reverse().slice(0, 10);
  });
}

function saveReview(reviewData) {
  return withLock(function () {
    const sheet = SpreadsheetApp.getActive().getSheetByName("Ulasan");
    if (!sheet) return { status: "error", message: "Database ulasan belum disetup." };

    ensureColumns(sheet, REVIEW_HEADERS);

    const prodId = String((reviewData && reviewData.prodId) || "").trim();
    const nama = sanitizeCell(reviewData && reviewData.nama, 100);
    const waNorm = normalizePhone(reviewData && reviewData.wa);
    const kota = sanitizeCell(reviewData && reviewData.kota, 80);
    const bintang = parseInt(reviewData && reviewData.bintang, 10);
    const komentar = sanitizeCell(reviewData && reviewData.komentar, 1000);

    if (!prodId || !nama || !waNorm || waNorm.length < 9 || !kota || !komentar) {
      return { status: "error", message: "Semua kolom ulasan wajib diisi dengan benar." };
    }
    if (isNaN(bintang) || bintang < 1 || bintang > 5) {
      return { status: "error", message: "Rating bintang harus antara 1 sampai 5." };
    }
    if (!checkPublicRateLimit("rev_rl", waNorm + "_" + prodId, PUBLIC_SUBMIT_COOLDOWN_SEC)) {
      return { status: "error", message: "Mohon tunggu 30 detik sebelum mengirim ulasan lagi." };
    }

    const dateStr = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "dd/MM/yyyy HH:mm");
    const reviewId = "REV-" + Date.now() + "-" + Math.floor(Math.random() * 1000);

    sheet.appendRow([prodId, dateStr, nama, "'" + waNorm, kota, bintang, komentar, reviewId]);
    invalidateCaches([CACHE_KEYS.PRODUCTS]);

    return { status: "success", reviewId: reviewId };
  });
}

function getReviews(prodId) {
  const targetId = String(prodId || "").trim();
  if (!targetId) return [];

  const sheet = SpreadsheetApp.getActive().getSheetByName("Ulasan");
  if (!sheet || sheet.getLastRow() < 2) return [];

  const data = sheet.getDataRange().getDisplayValues();
  const reviews = [];
  for (let i = data.length - 1; i >= 1; i--) {
    if (String(data[i][0]).trim() === targetId) {
      reviews.push({
        tanggal: data[i][1],
        nama: data[i][2],
        // Privasi dijaga di sisi server: jangan pernah kirim nomor WA mentah ke publik!
        wa: maskPhoneNumber(data[i][3]),
        kota: data[i][4],
        bintang: parseInt(data[i][5], 10) || 0,
        komentar: data[i][6]
      });
    }
  }
  return reviews;
}

// ============================================================
// CHECKOUT, VOUCHER, LACAK PESANAN & NOTIFIKASI OTOMATIS
// ============================================================

function saveOrderData(buyerInfo, cartItems, voucherCode) {
  return withLock(function () {
    if (!buyerInfo || !Array.isArray(cartItems) || cartItems.length === 0) {
      throw new Error("Data pemesan atau keranjang tidak valid.");
    }
    if (cartItems.length > MAX_CART_ITEMS_PER_ORDER) {
      throw new Error("Maksimal " + MAX_CART_ITEMS_PER_ORDER + " item dalam satu kali pesanan.");
    }

    const nama = sanitizeCell(buyerInfo.nama, 120);
    const waNorm = normalizePhone(buyerInfo.wa);
    const instansi = sanitizeCell(buyerInfo.instansi || "", 120);
    const kota = sanitizeCell(buyerInfo.kota, 80);

    if (!nama || !waNorm || waNorm.length < 9 || !kota) {
      throw new Error("Nama, Nomor WhatsApp valid, dan Kota wajib diisi.");
    }
    if (!checkPublicRateLimit("ord_rl", waNorm, PUBLIC_SUBMIT_COOLDOWN_SEC)) {
      throw new Error("Pesanan sebelumnya baru saja diproses. Tunggu 30 detik sebelum membuat pesanan baru.");
    }

    const ss = SpreadsheetApp.getActive();
    const sheet = ss.getSheetByName("Pemesanan");
    const prodSheet = ss.getSheetByName("Products");
    if (!sheet || !prodSheet) throw new Error("Database belum siap.");

    ensureColumns(sheet, ORDER_HEADERS);

    const prods = prodSheet.getDataRange().getValues();
    const masterMap = getMasterOpsiMap();
    const prodMap = {};
    for (let i = 1; i < prods.length; i++) {
      const pid = String(prods[i][0] || "").trim();
      if (!pid) continue;
      prodMap[pid] = {
        nama: String(prods[i][1] || ""),
        hAsli: parseNumberSafe(prods[i][4]),
        opsiList: resolveProductOptions(prods[i][9], masterMap)
      };
    }

    const dateStr = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "dd/MM/yyyy HH:mm");
    const orderId = "ORD-" + Date.now();
    const verifiedItems = [];
    let subtotalOrder = 0;

    for (let c = 0; c < cartItems.length; c++) {
      const item = cartItems[c];
      const dbProd = prodMap[String(item.id || "").trim()];
      if (!dbProd) throw new Error("Salah satu produk di keranjang sudah tidak tersedia.");

      const qty = parseInt(item.qty, 10);
      if (isNaN(qty) || qty < 1 || qty > 999) {
        throw new Error("Jumlah pesanan tidak valid untuk produk " + dbProd.nama);
      }

      let realPrice = dbProd.hAsli;
      let displayName = dbProd.nama;

      if (dbProd.opsiList.length > 0) {
        let matchedOpt = null;
        if (item.variantId) {
          matchedOpt = dbProd.opsiList.find(function (o) {
            return String(o.id) === String(item.variantId);
          });
        }
        if (!matchedOpt && item.variantName) {
          matchedOpt = dbProd.opsiList.find(function (o) {
            return String(o.nama).toLowerCase() === String(item.variantName).toLowerCase();
          });
        }
        if (!matchedOpt && item.nama) {
          const matchParen = String(item.nama).match(/\(([^()]+)\)\s*$/);
          if (matchParen) {
            const extracted = matchParen[1].trim().toLowerCase();
            matchedOpt = dbProd.opsiList.find(function (o) {
              return String(o.nama).toLowerCase() === extracted;
            });
          }
        }
        if (!matchedOpt) {
          throw new Error("Varian harga untuk produk " + dbProd.nama + " tidak valid. Silakan pilih ulang.");
        }
        realPrice = matchedOpt.harga;
        displayName = dbProd.nama + " (" + matchedOpt.nama + ")";
      }

      const lineSubtotal = realPrice * qty;
      subtotalOrder += lineSubtotal;

      verifiedItems.push({
        nama: displayName,
        qty: qty,
        harga: realPrice,
        subtotal: lineSubtotal
      });
    }

    // Validasi & terapkan Kode Voucher secara atomik bila dikirim
    let appliedKode = "";
    let totalDiscount = 0;
    const cleanKode = String(voucherCode || "").trim().toUpperCase();
    if (cleanKode) {
      const vSheet = setupSheet(ss, "Voucher", VOUCHER_HEADERS);
      const evalRes = evaluateVoucherInternal(vSheet, cleanKode, subtotalOrder);
      if (!evalRes.valid) {
        throw new Error(evalRes.message);
      }
      appliedKode = evalRes.kode;
      totalDiscount = evalRes.discount;
      // Tambah pemakaian kuota voucher
      vSheet.getRange(evalRes.rowIdx, 7).setValue(evalRes.terpakai + 1);
    }

    const finalGrandTotal = Math.max(0, subtotalOrder - totalDiscount);
    const rowsToInsert = [];
    let remainingDiscount = totalDiscount;

    for (let idx = 0; idx < verifiedItems.length; idx++) {
      const vItem = verifiedItems[idx];
      let rowDiscount = 0;
      if (totalDiscount > 0 && subtotalOrder > 0) {
        if (idx === verifiedItems.length - 1) {
          rowDiscount = remainingDiscount;
        } else {
          rowDiscount = Math.floor((vItem.subtotal / subtotalOrder) * totalDiscount);
          remainingDiscount -= rowDiscount;
        }
      }
      const netLineTotal = Math.max(0, vItem.subtotal - rowDiscount);
      const rowUid = "ROW-" + Date.now() + "-" + idx + "-" + Math.floor(Math.random() * 1000);

      rowsToInsert.push([
        orderId,
        dateStr,
        "'" + waNorm,
        nama,
        instansi,
        kota,
        sanitizeCell(vItem.nama, 200),
        vItem.qty,
        vItem.harga,
        netLineTotal,
        "Pending",
        rowUid,
        appliedKode,
        rowDiscount
      ]);
    }

    const startRow = sheet.getLastRow() + 1;
    sheet.getRange(startRow, 1, rowsToInsert.length, ORDER_HEADERS.length).setValues(rowsToInsert);

    // Kirim notifikasi otomatis ke Telegram & Email Admin (non-blocking terhadap checkout)
    sendNewOrderNotifications({
      orderId: orderId,
      tanggal: dateStr,
      nama: String(buyerInfo.nama || "").trim(),
      wa: waNorm,
      instansi: String(buyerInfo.instansi || "").trim(),
      kota: String(buyerInfo.kota || "").trim(),
      items: verifiedItems,
      subtotalOrder: subtotalOrder,
      voucherCode: appliedKode,
      discountAmount: totalDiscount,
      grandTotal: finalGrandTotal
    });

    return {
      status: "success",
      orderId: orderId,
      tanggal: dateStr,
      subtotalOrder: subtotalOrder,
      voucherCode: appliedKode,
      discountAmount: totalDiscount,
      serverTotal: finalGrandTotal,
      items: verifiedItems
    };
  });
}

function trackOrder(orderId, wa) {
  const cleanId = String(orderId || "").trim().toUpperCase();
  const waNorm = normalizePhone(wa);

  if (!cleanId || !waNorm || waNorm.length < 9) {
    return { status: "error", message: "Masukkan ID Pesanan (ORD-...) dan Nomor WhatsApp yang valid." };
  }
  if (!checkPublicRateLimit("trk_rl", cleanId + "_" + waNorm, 2)) {
    return { status: "error", message: "Terlalu cepat. Coba lagi dalam beberapa detik." };
  }

  const sheet = SpreadsheetApp.getActive().getSheetByName("Pemesanan");
  if (!sheet || sheet.getLastRow() < 2) {
    return { status: "error", message: "Pesanan tidak ditemukan." };
  }

  ensureColumns(sheet, ORDER_HEADERS);
  const lastRow = sheet.getLastRow();
  const displayData = sheet.getRange(2, 1, lastRow - 1, ORDER_HEADERS.length).getDisplayValues();
  const rawData = sheet.getRange(2, 1, lastRow - 1, ORDER_HEADERS.length).getValues();

  const items = [];
  let meta = null;
  let subtotalBeforeDiscount = 0;
  let totalDiscount = 0;
  let grandTotal = 0;
  const statuses = [];

  for (let i = 0; i < displayData.length; i++) {
    const rowId = String(displayData[i][0] || "").trim().toUpperCase();
    const rowWa = normalizePhone(displayData[i][2]);
    if (rowId === cleanId && rowWa === waNorm) {
      if (!meta) {
        meta = {
          id: String(displayData[i][0]).trim(),
          tanggal: String(displayData[i][1]).trim(),
          waMasked: maskPhoneNumber(waNorm),
          nama: String(displayData[i][3]).replace(/^'/, "").trim(),
          instansi: String(displayData[i][4]).replace(/^'/, "").trim(),
          kota: String(displayData[i][5]).replace(/^'/, "").trim(),
          voucherCode: String(displayData[i][12] || "").trim()
        };
      }
      const qty = parseNumberSafe(rawData[i][7]);
      const harga = parseNumberSafe(rawData[i][8]);
      const netTotal = parseNumberSafe(rawData[i][9]);
      const rowDisc = parseNumberSafe(rawData[i][13]);
      const st = String(displayData[i][10] || "Pending").trim() || "Pending";

      subtotalBeforeDiscount += harga * qty;
      totalDiscount += rowDisc;
      grandTotal += netTotal;
      statuses.push(st);

      items.push({
        nama: String(displayData[i][6]).replace(/^'/, "").trim(),
        qty: qty,
        harga: harga,
        subtotal: harga * qty,
        netTotal: netTotal,
        status: st
      });
    }
  }

  if (!meta || items.length === 0) {
    return { status: "error", message: "Pesanan tidak ditemukan. Pastikan ID Pesanan dan Nomor WhatsApp sesuai saat memesan." };
  }

  let overallStatus = "Pending";
  if (statuses.every(function (s) { return s === "Selesai"; })) overallStatus = "Selesai";
  else if (statuses.every(function (s) { return s === "Batal"; })) overallStatus = "Batal";
  else if (statuses.some(function (s) { return s === "Proses" || s === "Selesai"; })) overallStatus = "Proses";

  return {
    status: "success",
    order: {
      id: meta.id,
      tanggal: meta.tanggal,
      waMasked: meta.waMasked,
      nama: meta.nama,
      instansi: meta.instansi,
      kota: meta.kota,
      voucherCode: meta.voucherCode,
      subtotalBeforeDiscount: subtotalBeforeDiscount,
      discountAmount: totalDiscount,
      grandTotal: grandTotal,
      overallStatus: overallStatus,
      items: items
    }
  };
}

// ============================================================
// FUNGSI ADMIN (TERLINDUNGI SESSION TOKEN)
// ============================================================

function parseOrderMonthKey(rawDate) {
  if (rawDate instanceof Date && !isNaN(rawDate.getTime())) {
    const y = rawDate.getFullYear();
    const m = String(rawDate.getMonth() + 1).padStart(2, "0");
    return y + "-" + m;
  }
  const s = String(rawDate || "").trim();
  const dmy = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
  if (dmy) {
    return dmy[3] + "-" + String(parseInt(dmy[2], 10)).padStart(2, "0");
  }
  const ymd = s.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
  if (ymd) {
    return ymd[1] + "-" + String(parseInt(ymd[2], 10)).padStart(2, "0");
  }
  return "";
}

function getDashboardStats(auth) {
  requireAdmin(auth);
  const ss = SpreadsheetApp.getActive();
  const prodSheet = ss.getSheetByName("Products");
  const userSheet = ss.getSheetByName("Users");
  const orderSheet = ss.getSheetByName("Pemesanan");
  const reviewSheet = ss.getSheetByName("Ulasan");
  const voucherSheet = ss.getSheetByName("Voucher");

  let totalOrders = 0;
  let pendingOrders = 0;
  let completedOrders = 0;
  let totalRevenue = 0;
  let pendingRevenue = 0;

  const statusBreakdown = { Pending: 0, Proses: 0, Selesai: 0, Batal: 0 };

  // Siapkan bucket 6 bulan terakhir
  const monthNames = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
  const monthlyStats = [];
  const monthMap = {};
  const now = new Date();
  for (let m = 5; m >= 0; m--) {
    const d = new Date(now.getFullYear(), now.getMonth() - m, 1);
    const key = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
    const bucket = {
      key: key,
      label: monthNames[d.getMonth()] + " " + d.getFullYear(),
      revenue: 0,
      orders: 0
    };
    monthlyStats.push(bucket);
    monthMap[key] = bucket;
  }

  const productSalesMap = {};

  if (orderSheet && orderSheet.getLastRow() > 1) {
    const lastR = orderSheet.getLastRow();
    const rows = orderSheet.getRange(2, 1, lastR - 1, 11).getValues();
    const dispRows = orderSheet.getRange(2, 1, lastR - 1, 11).getDisplayValues();

    for (let i = 0; i < rows.length; i++) {
      if (!rows[i][0]) continue;
      totalOrders++;

      const qty = parseNumberSafe(rows[i][7]) || 1;
      const total = parseNumberSafe(rows[i][9]);
      const status = String(rows[i][10] || "Pending").trim() || "Pending";

      if (statusBreakdown[status] !== undefined) {
        statusBreakdown[status]++;
      } else {
        statusBreakdown.Pending++;
      }

      if (status === "Selesai" || status === "Proses") {
        totalRevenue += total;
        if (status === "Selesai") completedOrders++;
      } else if (status === "Pending") {
        pendingOrders++;
        pendingRevenue += total;
      }

      const mKey = parseOrderMonthKey(rows[i][1]) || parseOrderMonthKey(dispRows[i][1]);
      if (mKey && monthMap[mKey] && status !== "Batal") {
        monthMap[mKey].orders += 1;
        if (status === "Selesai" || status === "Proses") {
          monthMap[mKey].revenue += total;
        }
      }

      if (status !== "Batal") {
        const rawProdName = String(dispRows[i][6] || "").replace(/^'/, "").trim();
        const baseName = rawProdName.replace(/\s*\([^()]+\)\s*$/, "").trim() || rawProdName;
        if (baseName) {
          if (!productSalesMap[baseName]) {
            productSalesMap[baseName] = { nama: baseName, qty: 0, revenue: 0 };
          }
          productSalesMap[baseName].qty += qty;
          if (status === "Selesai" || status === "Proses") {
            productSalesMap[baseName].revenue += total;
          }
        }
      }
    }
  }

  const topProducts = Object.keys(productSalesMap)
    .map(function (k) { return productSalesMap[k]; })
    .sort(function (a, b) {
      if (b.qty !== a.qty) return b.qty - a.qty;
      return b.revenue - a.revenue;
    })
    .slice(0, 5);

  return {
    status: "success",
    totalProducts: prodSheet ? Math.max(0, prodSheet.getLastRow() - 1) : 0,
    totalUsers: userSheet ? Math.max(0, userSheet.getLastRow() - 1) : 0,
    totalOrders: totalOrders,
    pendingOrders: pendingOrders,
    completedOrders: completedOrders,
    totalRevenue: totalRevenue,
    pendingRevenue: pendingRevenue,
    totalReviews: reviewSheet ? Math.max(0, reviewSheet.getLastRow() - 1) : 0,
    totalVouchers: voucherSheet ? Math.max(0, voucherSheet.getLastRow() - 1) : 0,
    statusBreakdown: statusBreakdown,
    monthlyStats: monthlyStats,
    topProducts: topProducts
  };
}

function getOrders(auth) {
  requireAdmin(auth);
  const sheet = SpreadsheetApp.getActive().getSheetByName("Pemesanan");
  if (!sheet) return [];

  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];

  ensureColumns(sheet, ORDER_HEADERS);

  const displayData = sheet.getRange(2, 1, lastRow - 1, ORDER_HEADERS.length).getDisplayValues();
  const rawData = sheet.getRange(2, 1, lastRow - 1, ORDER_HEADERS.length).getValues();
  const orders = [];

  for (let i = displayData.length - 1; i >= 0; i--) {
    if (!displayData[i][0]) continue;
    orders.push({
      rowIdx: i + 2,
      rowUid: String(displayData[i][11] || "").trim(),
      id: String(displayData[i][0]).trim(),
      tanggal: String(displayData[i][1]).trim(),
      wa: normalizePhone(displayData[i][2]) || String(displayData[i][2]).replace(/^'/, "").trim(),
      nama: String(displayData[i][3]).trim(),
      instansi: String(displayData[i][4]).trim(),
      kota: String(displayData[i][5]).trim(),
      produk: String(displayData[i][6]).trim(),
      qty: parseNumberSafe(rawData[i][7]),
      harga: parseNumberSafe(rawData[i][8]),
      total: parseNumberSafe(rawData[i][9]),
      status: String(displayData[i][10]).trim() || "Pending",
      voucherCode: String(displayData[i][12] || "").trim(),
      discount: parseNumberSafe(rawData[i][13])
    });
  }
  return orders;
}

function updateOrderStatus(auth, orderKey, newStatus) {
  requireAdmin(auth);
  if (ALLOWED_ORDER_STATUSES.indexOf(newStatus) === -1) {
    throw new Error("Status pesanan tidak valid.");
  }

  return withLock(function () {
    const sheet = SpreadsheetApp.getActive().getSheetByName("Pemesanan");
    if (!sheet || sheet.getLastRow() < 2) throw new Error("Data pesanan kosong.");

    ensureColumns(sheet, ORDER_HEADERS);

    const lastRow = sheet.getLastRow();
    const data = sheet.getRange(2, 1, lastRow - 1, ORDER_HEADERS.length).getDisplayValues();

    const reqUid = orderKey && orderKey.rowUid ? String(orderKey.rowUid).trim() : "";
    const reqId = orderKey && orderKey.id ? String(orderKey.id).trim() : "";
    const reqProduk = orderKey && orderKey.produk ? String(orderKey.produk).trim() : "";
    const reqTanggal = orderKey && orderKey.tanggal ? String(orderKey.tanggal).trim() : "";
    const updateGroup = Boolean(orderKey && orderKey.updateGroup && reqId);

    const targetRows = [];

    for (let i = 0; i < data.length; i++) {
      if (updateGroup) {
        if (String(data[i][0]).trim() === reqId) {
          targetRows.push(i + 2);
        }
        continue;
      }
      if (reqUid && String(data[i][11]).trim() === reqUid) {
        targetRows.push(i + 2);
        break;
      }
      if (!reqUid && reqId && String(data[i][0]).trim() === reqId &&
          String(data[i][6]).trim() === reqProduk &&
          String(data[i][1]).trim() === reqTanggal) {
        targetRows.push(i + 2);
        break;
      }
    }

    if (targetRows.length === 0) {
      return { status: "error", message: "Baris pesanan tidak ditemukan. Silakan muat ulang tabel." };
    }

    for (let r = 0; r < targetRows.length; r++) {
      sheet.getRange(targetRows[r], 11).setValue(newStatus);
    }
    invalidateCaches([CACHE_KEYS.BUYERS]);
    return { status: "success", updatedCount: targetRows.length };
  });
}

function saveProduct(auth, productData, base64Image) {
  requireAdmin(auth);
  return withLock(function () {
    const sheet = SpreadsheetApp.getActive().getSheetByName("Products");
    if (!sheet) throw new Error("Sheet Products tidak ditemukan.");

    ensureColumns(sheet, PRODUCT_HEADERS);

    const nama = sanitizeCell(productData && productData.nama, 200);
    const detail = sanitizeCell(productData && productData.detail, 500);
    const hCoret = parseNumberSafe(productData && productData.hCoret);
    const hAsli = parseNumberSafe(productData && productData.hAsli);
    const hMidtrans = parseNumberSafe(productData && productData.hMidtrans);
    const linkDemo = sanitizeUrlServer(productData && productData.linkDemo);
    const linkVid = sanitizeUrlServer(productData && productData.linkVid);
    const spesifikasi = sanitizeRichHtmlServer(productData && productData.spesifikasi);
    const opsiSiswa = String((productData && productData.opsiSiswa) || "[]");
    const kategori = sanitizeCell((productData && productData.kategori) || "Umum", 60) || "Umum";

    if (!nama || !detail) {
      return { status: "error", message: "Nama Produk dan Detail Singkat wajib diisi." };
    }

    let existingRowIdx = -1;
    let oldFotoUrl = "";
    let oldScreenshots = [];

    if (productData.id) {
      const data = sheet.getDataRange().getValues();
      for (let i = 1; i < data.length; i++) {
        if (String(data[i][0]) === String(productData.id)) {
          existingRowIdx = i + 1;
          oldFotoUrl = String(data[i][8] || "");
          oldScreenshots = [
            String(data[i][11] || ""), String(data[i][12] || ""), String(data[i][13] || ""),
            String(data[i][14] || ""), String(data[i][15] || ""), String(data[i][16] || "")
          ];
          break;
        }
      }
      if (existingRowIdx === -1) {
        return { status: "error", message: "Produk dengan ID tersebut tidak ditemukan." };
      }
    }

    let imageUrl = String(productData.fotoUrl || "");
    if (base64Image && String(base64Image).indexOf("data:image") === 0) {
      imageUrl = uploadImageToDrive(base64Image, "PROD");
      if (oldFotoUrl && oldFotoUrl !== imageUrl) {
        deleteDriveFileByUrl(oldFotoUrl);
      }
    }

    const ssUrls = ["", "", "", "", "", ""];
    const incomingSS = Array.isArray(productData.newScreenshots) ? productData.newScreenshots : [];
    for (let j = 0; j < 6; j++) {
      const entry = incomingSS[j] || "";
      if (entry && String(entry).indexOf("data:image") === 0) {
        ssUrls[j] = uploadImageToDrive(entry, "SS" + (j + 1));
      } else if (entry) {
        ssUrls[j] = String(entry);
      } else {
        ssUrls[j] = "";
      }
    }

    // Hapus screenshot lama yang sudah tidak dipakai agar Drive tidak penuh
    for (let k = 0; k < oldScreenshots.length; k++) {
      if (oldScreenshots[k] && ssUrls.indexOf(oldScreenshots[k]) === -1) {
        deleteDriveFileByUrl(oldScreenshots[k]);
      }
    }

    const rowPayload = [
      nama, detail, hCoret, hAsli, hMidtrans, linkDemo, linkVid,
      imageUrl, opsiSiswa, spesifikasi,
      ssUrls[0], ssUrls[1], ssUrls[2], ssUrls[3], ssUrls[4], ssUrls[5],
      kategori
    ];

    if (existingRowIdx > -1) {
      sheet.getRange(existingRowIdx, 2, 1, rowPayload.length).setValues([rowPayload]);
    } else {
      const newId = "P-" + Date.now();
      sheet.appendRow([newId].concat(rowPayload));
    }

    invalidateCaches([CACHE_KEYS.PRODUCTS]);
    return { status: "success" };
  });
}

function deleteProduct(auth, productId) {
  requireAdmin(auth);
  return withLock(function () {
    const sheet = SpreadsheetApp.getActive().getSheetByName("Products");
    if (!sheet) return { status: "error", message: "Sheet Products tidak ditemukan." };

    const data = sheet.getDataRange().getValues();
    for (let i = 1; i < data.length; i++) {
      if (String(data[i][0]) === String(productId)) {
        // Bersihkan gambar produk & screenshot dari Google Drive
        deleteDriveFileByUrl(data[i][8]);
        for (let s = 11; s <= 16; s++) {
          deleteDriveFileByUrl(data[i][s]);
        }
        sheet.deleteRow(i + 1);
        invalidateCaches([CACHE_KEYS.PRODUCTS]);
        return { status: "success" };
      }
    }
    return { status: "error", message: "Produk tidak ditemukan." };
  });
}

function saveAppSettings(auth, newSettings, base64Images) {
  requireAdmin(auth);
  return withLock(function () {
    const sheet = SpreadsheetApp.getActive().getSheetByName("Settings");
    if (!sheet) throw new Error("Sheet Settings tidak ditemukan.");

    const data = sheet.getDataRange().getValues();
    const existingMap = {};
    for (let i = 1; i < data.length; i++) {
      existingMap[String(data[i][0])] = { row: i + 1, value: String(data[i][1] || "") };
    }

    const payload = {};
    for (let key in newSettings) {
      if (PUBLIC_SETTING_KEYS.indexOf(key) > -1) {
        const maxLen = key === "faqJson" ? 15000 : 1000;
        payload[key] = sanitizeCell(newSettings[key], maxLen);
      }
    }

    // Upload hanya gambar yang benar-benar dikirim & hapus file lama di Drive
    if (base64Images && base64Images.hero && String(base64Images.hero).indexOf("data:image") === 0) {
      const newUrl = uploadImageToDrive(base64Images.hero, "HERO");
      if (existingMap.heroImage && existingMap.heroImage.value) deleteDriveFileByUrl(existingMap.heroImage.value);
      payload.heroImage = newUrl;
    }
    if (base64Images && base64Images.prof && String(base64Images.prof).indexOf("data:image") === 0) {
      const newUrl = uploadImageToDrive(base64Images.prof, "PROF");
      if (existingMap.profFoto && existingMap.profFoto.value) deleteDriveFileByUrl(existingMap.profFoto.value);
      payload.profFoto = newUrl;
    }
    if (base64Images && base64Images.logo && String(base64Images.logo).indexOf("data:image") === 0) {
      const newUrl = uploadImageToDrive(base64Images.logo, "LOGO");
      if (existingMap.logoToko && existingMap.logoToko.value) deleteDriveFileByUrl(existingMap.logoToko.value);
      payload.logoToko = newUrl;
    }

    // Normalkan nomor WA admin
    if (payload.wa) payload.wa = normalizePhone(payload.wa);
    if (payload.wa2) payload.wa2 = normalizePhone(payload.wa2);
    if (payload.wa3) payload.wa3 = normalizePhone(payload.wa3);

    for (let key in payload) {
      if (existingMap[key]) {
        sheet.getRange(existingMap[key].row, 2).setValue(payload[key]);
      } else {
        sheet.appendRow([key, payload[key]]);
      }
    }

    invalidateCaches([CACHE_KEYS.SETTINGS]);
    return { status: "success" };
  });
}

function uploadImageToDrive(base64Data, prefix) {
  if (!base64Data) return "";
  const folder = getOrCreateUploadFolder();

  const splitBase = String(base64Data).split(",");
  if (splitBase.length < 2) throw new Error("Format gambar base64 tidak valid.");

  const mimeMatch = splitBase[0].match(/:(.*?);/);
  const mimeType = mimeMatch ? mimeMatch[1].toLowerCase() : "";
  if (ALLOWED_IMAGE_MIME_TYPES.indexOf(mimeType) === -1) {
    throw new Error("Tipe file gambar tidak diizinkan. Gunakan PNG, JPG, atau WebP.");
  }

  const decodedBytes = Utilities.base64Decode(splitBase[1]);
  if (decodedBytes.length > MAX_UPLOAD_BYTES) {
    throw new Error("Ukuran gambar melebihi batas maksimal 5 MB.");
  }

  const ext = (mimeType.split("/")[1] || "jpg").replace("jpeg", "jpg");
  const blob = Utilities.newBlob(
    decodedBytes,
    mimeType,
    prefix + "_" + Date.now() + "." + ext
  );
  const file = folder.createFile(blob);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return "https://drive.google.com/thumbnail?id=" + file.getId() + "&sz=w1000";
}

// ============================================================
// MODERASI ULASAN ADMIN
// ============================================================

function getAllReviews(auth) {
  requireAdmin(auth);
  const ss = SpreadsheetApp.getActive();
  const sheet = ss.getSheetByName("Ulasan");
  if (!sheet || sheet.getLastRow() < 2) return [];

  ensureColumns(sheet, REVIEW_HEADERS);

  // Peta nama produk agar mudah dibaca di tabel moderasi
  const prodNames = {};
  const prodSheet = ss.getSheetByName("Products");
  if (prodSheet && prodSheet.getLastRow() > 1) {
    const pData = prodSheet.getRange(2, 1, prodSheet.getLastRow() - 1, 2).getValues();
    for (let p = 0; p < pData.length; p++) {
      prodNames[String(pData[p][0])] = String(pData[p][1] || pData[p][0]);
    }
  }

  const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, REVIEW_HEADERS.length).getDisplayValues();
  const reviews = [];
  for (let i = data.length - 1; i >= 0; i--) {
    if (!data[i][0] && !data[i][2]) continue;
    reviews.push({
      reviewId: String(data[i][7] || "").trim(),
      prodId: String(data[i][0]).trim(),
      prodNama: prodNames[String(data[i][0]).trim()] || String(data[i][0]).trim(),
      tanggal: String(data[i][1]).trim(),
      nama: String(data[i][2]).trim(),
      wa: String(data[i][3]).replace(/^'/, "").trim(),
      kota: String(data[i][4]).trim(),
      bintang: parseInt(data[i][5], 10) || 0,
      komentar: String(data[i][6]).trim()
    });
  }
  return reviews;
}

function deleteReview(auth, reviewKey) {
  requireAdmin(auth);
  return withLock(function () {
    const sheet = SpreadsheetApp.getActive().getSheetByName("Ulasan");
    if (!sheet || sheet.getLastRow() < 2) return { status: "error", message: "Data ulasan kosong." };

    ensureColumns(sheet, REVIEW_HEADERS);
    const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, REVIEW_HEADERS.length).getDisplayValues();

    const reqId = reviewKey && reviewKey.reviewId ? String(reviewKey.reviewId).trim() : "";
    for (let i = 0; i < data.length; i++) {
      const matchById = reqId && String(data[i][7]).trim() === reqId;
      const matchLegacy = !reqId && reviewKey &&
        String(data[i][0]).trim() === String(reviewKey.prodId || "").trim() &&
        String(data[i][1]).trim() === String(reviewKey.tanggal || "").trim() &&
        String(data[i][2]).trim() === String(reviewKey.nama || "").trim();

      if (matchById || matchLegacy) {
        sheet.deleteRow(i + 2);
        invalidateCaches([CACHE_KEYS.PRODUCTS]);
        return { status: "success" };
      }
    }
    return { status: "error", message: "Ulasan tidak ditemukan." };
  });
}

// ============================================================
// MASTER OPSI HARGA
// ============================================================

function getOpsiHarga() {
  return getCached(CACHE_KEYS.OPSI, function () {
    const sheet = SpreadsheetApp.getActive().getSheetByName("OpsiHarga");
    if (!sheet || sheet.getLastRow() < 2) return [];

    // Gunakan getValues() agar angka tidak rusak oleh format ribuan/mata uang
    const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, 3).getValues();
    const opsi = [];
    for (let i = 0; i < data.length; i++) {
      const id = String(data[i][0] || "").trim();
      if (id) {
        opsi.push({
          id: id,
          nama: String(data[i][1] || "").trim(),
          harga: parseNumberSafe(data[i][2])
        });
      }
    }
    return opsi;
  });
}

function saveOpsiHarga(auth, dataOpsi) {
  requireAdmin(auth);
  return withLock(function () {
    const sheet = SpreadsheetApp.getActive().getSheetByName("OpsiHarga");
    if (!sheet) throw new Error("Sheet OpsiHarga tidak ditemukan.");

    const nama = sanitizeCell(dataOpsi && dataOpsi.nama, 100);
    const harga = parseNumberSafe(dataOpsi && dataOpsi.harga);
    if (!nama || harga <= 0) {
      return { status: "error", message: "Nama varian dan harga valid (> 0) wajib diisi." };
    }

    if (dataOpsi && dataOpsi.id) {
      const data = sheet.getDataRange().getValues();
      for (let i = 1; i < data.length; i++) {
        if (String(data[i][0]) === String(dataOpsi.id)) {
          sheet.getRange(i + 1, 2, 1, 2).setValues([[nama, harga]]);
          invalidateCaches([CACHE_KEYS.OPSI, CACHE_KEYS.PRODUCTS]);
          return { status: "success" };
        }
      }
      return { status: "error", message: "Opsi harga tidak ditemukan." };
    } else {
      const newId = "OPT-" + Date.now();
      sheet.appendRow([newId, nama, harga]);
      invalidateCaches([CACHE_KEYS.OPSI, CACHE_KEYS.PRODUCTS]);
      return { status: "success", id: newId };
    }
  });
}

function deleteOpsiHarga(auth, idOpsi) {
  requireAdmin(auth);
  return withLock(function () {
    const sheet = SpreadsheetApp.getActive().getSheetByName("OpsiHarga");
    if (!sheet) return { status: "error", message: "Sheet OpsiHarga tidak ditemukan." };

    const data = sheet.getDataRange().getValues();
    for (let i = 1; i < data.length; i++) {
      if (String(data[i][0]) === String(idOpsi)) {
        sheet.deleteRow(i + 1);
        invalidateCaches([CACHE_KEYS.OPSI, CACHE_KEYS.PRODUCTS]);
        return { status: "success" };
      }
    }
    return { status: "error", message: "Opsi harga tidak ditemukan." };
  });
}

// ============================================================
// TRIGGER OTOMATIS HASH PASSWORD DI SPREADSHEET (SALTED SHA-256)
// ============================================================

function onEdit(e) {
  if (!e || !e.range) return;
  const sheet = e.range.getSheet();
  if (sheet.getName() !== "Users") return;

  const startRow = e.range.getRow();
  const startCol = e.range.getColumn();
  const numRows = e.range.getNumRows();
  const numCols = e.range.getNumColumns();

  // Pastikan rentang mencakup kolom D (Password = kolom 4)
  if (startCol > 4 || startCol + numCols - 1 < 4) return;

  const colOffset = 4 - startCol;
  const values = e.range.getValues();

  for (let r = 0; r < numRows; r++) {
    const currentRow = startRow + r;
    if (currentRow <= 1) continue; // Abaikan header

    const val = String(values[r][colOffset] || "").trim();
    if (!val) continue;

    if (!isSaltedHash(val) && !isLegacySha256(val)) {
      sheet.getRange(currentRow, 4).setValue(hashPasswordSalted(val));
    }
  }
}

// ============================================================
// FITUR VOUCHER / KODE PROMO DISKON
// ============================================================

function evaluateVoucherInternal(sheet, rawKode, subtotal) {
  const cleanKode = String(rawKode || "").trim().toUpperCase();
  if (!cleanKode) return { valid: false, message: "Kode voucher kosong." };
  if (!sheet || sheet.getLastRow() < 2) {
    return { valid: false, message: "Kode voucher tidak ditemukan." };
  }

  ensureColumns(sheet, VOUCHER_HEADERS);
  const lastRow = sheet.getLastRow();
  const data = sheet.getRange(2, 1, lastRow - 1, VOUCHER_HEADERS.length).getValues();
  const disp = sheet.getRange(2, 1, lastRow - 1, VOUCHER_HEADERS.length).getDisplayValues();
  const todayStr = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd");

  for (let i = 0; i < data.length; i++) {
    const rowKode = String(data[i][1] || "").trim().toUpperCase();
    if (rowKode !== cleanKode) continue;

    const aktifVal = String(data[i][8] || "YA").trim().toUpperCase();
    if (aktifVal === "TIDAK" || aktifVal === "FALSE" || aktifVal === "0") {
      return { valid: false, message: "Kode voucher sedang tidak aktif." };
    }

    let expStr = "";
    if (data[i][7] instanceof Date && !isNaN(data[i][7].getTime())) {
      expStr = Utilities.formatDate(data[i][7], Session.getScriptTimeZone(), "yyyy-MM-dd");
    } else {
      expStr = String(disp[i][7] || "").trim();
    }
    if (/^\d{4}-\d{2}-\d{2}$/.test(expStr) && todayStr > expStr) {
      return { valid: false, message: "Masa berlaku kode voucher sudah habis (" + expStr + ")." };
    }

    const kuota = parseNumberSafe(data[i][5]);
    const terpakai = parseNumberSafe(data[i][6]);
    if (kuota > 0 && terpakai >= kuota) {
      return { valid: false, message: "Kuota pemakaian kode voucher ini sudah habis." };
    }

    const minBelanja = parseNumberSafe(data[i][4]);
    const subVal = parseNumberSafe(subtotal);
    if (subVal < minBelanja) {
      return {
        valid: false,
        message: "Minimal belanja untuk voucher " + rowKode + " adalah Rp " + minBelanja.toLocaleString("id-ID") + "."
      };
    }

    const tipe = String(data[i][2] || "nominal").trim().toLowerCase() === "persen" ? "persen" : "nominal";
    const nilai = parseNumberSafe(data[i][3]);
    let discount = 0;
    if (tipe === "persen") {
      const pct = Math.min(100, Math.max(1, nilai));
      discount = Math.floor((subVal * pct) / 100);
    } else {
      discount = Math.min(subVal, Math.max(0, nilai));
    }

    return {
      valid: true,
      rowIdx: i + 2,
      id: String(data[i][0]),
      kode: rowKode,
      tipe: tipe,
      nilai: nilai,
      minBelanja: minBelanja,
      kuota: kuota,
      terpakai: terpakai,
      discount: discount,
      finalTotal: Math.max(0, subVal - discount)
    };
  }

  return { valid: false, message: "Kode promo / voucher tidak ditemukan." };
}

function validateVoucher(kode, subtotal) {
  const ss = SpreadsheetApp.getActive();
  const sheet = ss.getSheetByName("Voucher");
  const evalRes = evaluateVoucherInternal(sheet, kode, subtotal);
  if (!evalRes.valid) {
    return { status: "error", message: evalRes.message };
  }
  return {
    status: "success",
    voucher: {
      kode: evalRes.kode,
      tipe: evalRes.tipe,
      nilai: evalRes.nilai,
      discount: evalRes.discount,
      finalTotal: evalRes.finalTotal
    }
  };
}

function getVouchers(auth) {
  requireAdmin(auth);
  const ss = SpreadsheetApp.getActive();
  const sheet = setupSheet(ss, "Voucher", VOUCHER_HEADERS);
  if (sheet.getLastRow() < 2) return [];

  const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, VOUCHER_HEADERS.length).getValues();
  const disp = sheet.getRange(2, 1, sheet.getLastRow() - 1, VOUCHER_HEADERS.length).getDisplayValues();
  const list = [];

  for (let i = 0; i < data.length; i++) {
    const id = String(data[i][0] || "").trim();
    if (!id) continue;
    let expStr = "";
    if (data[i][7] instanceof Date && !isNaN(data[i][7].getTime())) {
      expStr = Utilities.formatDate(data[i][7], Session.getScriptTimeZone(), "yyyy-MM-dd");
    } else {
      expStr = String(disp[i][7] || "").trim();
    }
    list.push({
      id: id,
      kode: String(data[i][1] || "").trim().toUpperCase(),
      tipe: String(data[i][2] || "nominal").trim().toLowerCase(),
      nilai: parseNumberSafe(data[i][3]),
      minBelanja: parseNumberSafe(data[i][4]),
      kuota: parseNumberSafe(data[i][5]),
      terpakai: parseNumberSafe(data[i][6]),
      expired: expStr,
      aktif: String(data[i][8] || "YA").trim().toUpperCase() !== "TIDAK"
    });
  }
  return list;
}

function saveVoucher(auth, voucherData) {
  requireAdmin(auth);
  return withLock(function () {
    const ss = SpreadsheetApp.getActive();
    const sheet = setupSheet(ss, "Voucher", VOUCHER_HEADERS);

    const kode = String((voucherData && voucherData.kode) || "").trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "");
    const tipe = String((voucherData && voucherData.tipe) || "nominal").toLowerCase() === "persen" ? "persen" : "nominal";
    const nilai = parseNumberSafe(voucherData && voucherData.nilai);
    const minBelanja = Math.max(0, parseNumberSafe(voucherData && voucherData.minBelanja));
    const kuota = Math.max(0, parseNumberSafe(voucherData && voucherData.kuota));
    const expired = String((voucherData && voucherData.expired) || "").trim();
    const aktif = voucherData && voucherData.aktif === false ? "TIDAK" : "YA";

    if (!kode || nilai <= 0) {
      return { status: "error", message: "Kode voucher (huruf/angka) dan nilai potongan (> 0) wajib diisi." };
    }
    if (tipe === "persen" && nilai > 100) {
      return { status: "error", message: "Diskon persen maksimal 100%." };
    }

    const data = sheet.getDataRange().getValues();
    let targetRow = -1;
    let currentTerpakai = 0;

    for (let i = 1; i < data.length; i++) {
      const rowId = String(data[i][0] || "");
      const rowKode = String(data[i][1] || "").trim().toUpperCase();
      if (voucherData && voucherData.id && rowId === String(voucherData.id)) {
        targetRow = i + 1;
        currentTerpakai = parseNumberSafe(data[i][6]);
      } else if (rowKode === kode) {
        return { status: "error", message: "Kode voucher " + kode + " sudah digunakan. Gunakan kode lain." };
      }
    }

    if (voucherData && voucherData.id) {
      if (targetRow === -1) return { status: "error", message: "Voucher tidak ditemukan." };
      sheet.getRange(targetRow, 2, 1, 8).setValues([[kode, tipe, nilai, minBelanja, kuota, currentTerpakai, expired, aktif]]);
      return { status: "success" };
    } else {
      const newId = "VCH-" + Date.now();
      sheet.appendRow([newId, kode, tipe, nilai, minBelanja, kuota, 0, expired, aktif]);
      return { status: "success", id: newId };
    }
  });
}

function deleteVoucher(auth, voucherId) {
  requireAdmin(auth);
  return withLock(function () {
    const sheet = SpreadsheetApp.getActive().getSheetByName("Voucher");
    if (!sheet) return { status: "error", message: "Sheet Voucher belum ada." };
    const data = sheet.getDataRange().getValues();
    for (let i = 1; i < data.length; i++) {
      if (String(data[i][0]) === String(voucherId)) {
        sheet.deleteRow(i + 1);
        return { status: "success" };
      }
    }
    return { status: "error", message: "Voucher tidak ditemukan." };
  });
}

// ============================================================
// MANAJEMEN AKUN ADMIN & GANTI PASSWORD VIA WEB
// ============================================================

function getUsers(auth) {
  requireAdmin(auth);
  const sheet = SpreadsheetApp.getActive().getSheetByName("Users");
  if (!sheet || sheet.getLastRow() < 2) return [];

  const data = sheet.getDataRange().getValues();
  const users = [];
  for (let i = 1; i < data.length; i++) {
    const id = String(data[i][0] || "").trim();
    if (!id) continue;
    users.push({
      id: id,
      nama: String(data[i][1] || "").trim(),
      email: String(data[i][2] || "").trim().toLowerCase(),
      role: String(data[i][4] || "admin").trim(),
      foto: String(data[i][5] || "").trim()
    });
  }
  return users;
}

function saveUser(auth, userData) {
  requireAdmin(auth);
  return withLock(function () {
    const sheet = SpreadsheetApp.getActive().getSheetByName("Users");
    if (!sheet) throw new Error("Sheet Users tidak ditemukan.");

    const nama = sanitizeCell(userData && userData.nama, 100);
    const email = String((userData && userData.email) || "").trim().toLowerCase();
    const plainPass = String((userData && userData.password) || "");

    if (!nama || !email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return { status: "error", message: "Nama dan alamat email valid wajib diisi." };
    }

    const data = sheet.getDataRange().getValues();
    let targetRow = -1;
    let existingHash = "";
    let existingFoto = "";

    for (let i = 1; i < data.length; i++) {
      const rowId = String(data[i][0] || "");
      const rowEmail = String(data[i][2] || "").trim().toLowerCase();
      if (userData && userData.id && rowId === String(userData.id)) {
        targetRow = i + 1;
        existingHash = String(data[i][3] || "");
        existingFoto = String(data[i][5] || "");
      } else if (rowEmail === email) {
        return { status: "error", message: "Email " + email + " sudah terdaftar pada akun lain." };
      }
    }

    if (userData && userData.id) {
      if (targetRow === -1) return { status: "error", message: "Akun admin tidak ditemukan." };
      let nextHash = existingHash;
      if (plainPass) {
        if (plainPass.length < 6) {
          return { status: "error", message: "Password baru minimal 6 karakter." };
        }
        nextHash = hashPasswordSalted(plainPass);
      }
      sheet.getRange(targetRow, 2, 1, 5).setValues([[nama, email, nextHash, "admin", existingFoto]]);
      return { status: "success" };
    } else {
      if (!plainPass || plainPass.length < 6) {
        return { status: "error", message: "Password wajib diisi (minimal 6 karakter) untuk akun baru." };
      }
      const newId = "U-" + Date.now();
      sheet.appendRow([newId, nama, email, hashPasswordSalted(plainPass), "admin", ""]);
      return { status: "success", id: newId };
    }
  });
}

function deleteUser(auth, userId) {
  requireAdmin(auth);
  return withLock(function () {
    const sheet = SpreadsheetApp.getActive().getSheetByName("Users");
    if (!sheet || sheet.getLastRow() <= 2) {
      return { status: "error", message: "Tidak dapat menghapus satu-satunya akun Admin yang tersisa." };
    }

    const data = sheet.getDataRange().getValues();
    for (let i = 1; i < data.length; i++) {
      if (String(data[i][0]) === String(userId)) {
        const rowEmail = String(data[i][2] || "").trim().toLowerCase();
        if (rowEmail === String(auth.email || "").trim().toLowerCase()) {
          return { status: "error", message: "Anda tidak dapat menghapus akun yang sedang Anda gunakan login." };
        }
        sheet.deleteRow(i + 1);
        return { status: "success" };
      }
    }
    return { status: "error", message: "Akun tidak ditemukan." };
  });
}

function changeMyPassword(auth, oldPassword, newPassword) {
  requireAdmin(auth);
  return withLock(function () {
    const newPass = String(newPassword || "");
    if (newPass.length < 6) {
      return { status: "error", message: "Password baru minimal 6 karakter." };
    }

    const sheet = SpreadsheetApp.getActive().getSheetByName("Users");
    if (!sheet) return { status: "error", message: "Database pengguna tidak ditemukan." };

    const data = sheet.getDataRange().getValues();
    const myEmail = String(auth.email || "").trim().toLowerCase();

    for (let i = 1; i < data.length; i++) {
      if (String(data[i][2] || "").trim().toLowerCase() === myEmail) {
        const check = verifyPassword(String(oldPassword || ""), data[i][3]);
        if (!check.valid) {
          return { status: "error", message: "Password lama yang Anda masukkan salah." };
        }
        sheet.getRange(i + 1, 4).setValue(hashPasswordSalted(newPass));
        return { status: "success" };
      }
    }
    return { status: "error", message: "Akun tidak ditemukan." };
  });
}

// ============================================================
// NOTIFIKASI OTOMATIS PESANAN MASUK (TELEGRAM & EMAIL)
// ============================================================

function readNotifConfigInternal() {
  const raw = PropertiesService.getScriptProperties().getProperty(NOTIF_CONFIG_PROP_KEY);
  if (!raw) {
    return { enableEmail: false, notifEmail: "", enableTelegram: false, tgBotToken: "", tgChatId: "" };
  }
  try {
    const parsed = JSON.parse(raw);
    return {
      enableEmail: Boolean(parsed.enableEmail),
      notifEmail: String(parsed.notifEmail || "").trim(),
      enableTelegram: Boolean(parsed.enableTelegram),
      tgBotToken: String(parsed.tgBotToken || "").trim(),
      tgChatId: String(parsed.tgChatId || "").trim()
    };
  } catch (e) {
    return { enableEmail: false, notifEmail: "", enableTelegram: false, tgBotToken: "", tgChatId: "" };
  }
}

function getNotificationSettings(auth) {
  requireAdmin(auth);
  const cfg = readNotifConfigInternal();
  const maskedToken = cfg.tgBotToken
    ? cfg.tgBotToken.substring(0, 6) + "••••••••" + cfg.tgBotToken.substring(Math.max(0, cfg.tgBotToken.length - 4))
    : "";
  return {
    status: "success",
    config: {
      enableEmail: cfg.enableEmail,
      notifEmail: cfg.notifEmail,
      enableTelegram: cfg.enableTelegram,
      hasTgToken: Boolean(cfg.tgBotToken),
      tgBotTokenMasked: maskedToken,
      tgChatId: cfg.tgChatId
    }
  };
}

function saveNotificationSettings(auth, notifConfig) {
  requireAdmin(auth);
  const prev = readNotifConfigInternal();
  const incomingToken = String((notifConfig && notifConfig.tgBotToken) || "").trim();

  const updated = {
    enableEmail: Boolean(notifConfig && notifConfig.enableEmail),
    notifEmail: String((notifConfig && notifConfig.notifEmail) || "").trim(),
    enableTelegram: Boolean(notifConfig && notifConfig.enableTelegram),
    tgBotToken: incomingToken ? incomingToken : prev.tgBotToken,
    tgChatId: String((notifConfig && notifConfig.tgChatId) || "").trim()
  };

  if (notifConfig && notifConfig.clearTgToken) {
    updated.tgBotToken = "";
  }

  PropertiesService.getScriptProperties().setProperty(NOTIF_CONFIG_PROP_KEY, JSON.stringify(updated));
  return { status: "success" };
}

function sendTelegramMessage(botToken, chatId, messageText) {
  const url = "https://api.telegram.org/bot" + botToken + "/sendMessage";
  const resp = UrlFetchApp.fetch(url, {
    method: "post",
    contentType: "application/json",
    payload: JSON.stringify({
      chat_id: chatId,
      text: messageText,
      parse_mode: "HTML"
    }),
    muteHttpExceptions: true
  });
  if (resp.getResponseCode() < 200 || resp.getResponseCode() >= 300) {
    throw new Error("Telegram API Error (" + resp.getResponseCode() + "): " + resp.getContentText());
  }
}

function escapeHtmlServer(val) {
  return String(val === null || val === undefined ? "" : val)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function sendNewOrderNotifications(orderInfo) {
  try {
    const cfg = readNotifConfigInternal();
    if (!cfg.enableEmail && !cfg.enableTelegram) return;

    const itemLinesPlain = orderInfo.items.map(function (it) {
      return "• " + escapeHtmlServer(it.nama) + " (" + it.qty + "x) — Rp " + it.subtotal.toLocaleString("id-ID");
    }).join("\n");

    if (cfg.enableTelegram && cfg.tgBotToken && cfg.tgChatId) {
      try {
        let tgText = "🛒 <b>PESANAN BARU FPSTORE</b>\n\n" +
          "<b>ID Order:</b> " + escapeHtmlServer(orderInfo.orderId) + "\n" +
          "<b>Waktu:</b> " + escapeHtmlServer(orderInfo.tanggal) + "\n" +
          "<b>Pemesan:</b> " + escapeHtmlServer(orderInfo.nama) + "\n" +
          (orderInfo.instansi ? "<b>Instansi:</b> " + escapeHtmlServer(orderInfo.instansi) + "\n" : "") +
          "<b>Kota:</b> " + escapeHtmlServer(orderInfo.kota) + "\n" +
          "<b>WhatsApp:</b> +" + escapeHtmlServer(orderInfo.wa) + "\n\n" +
          "<b>Rincian Item:</b>\n" + itemLinesPlain + "\n\n";

        if (orderInfo.voucherCode && orderInfo.discountAmount > 0) {
          tgText += "<b>Voucher (" + escapeHtmlServer(orderInfo.voucherCode) + "):</b> -Rp " +
            orderInfo.discountAmount.toLocaleString("id-ID") + "\n";
        }
        tgText += "<b>TOTAL BAYAR: Rp " + orderInfo.grandTotal.toLocaleString("id-ID") + "</b>";
        sendTelegramMessage(cfg.tgBotToken, cfg.tgChatId, tgText);
      } catch (tgErr) {
        Logger.log("Gagal kirim Telegram: " + tgErr.message);
      }
    }

    if (cfg.enableEmail && cfg.notifEmail) {
      try {
        const rowsHtml = orderInfo.items.map(function (it) {
          return "<tr><td style='padding:6px 8px;border:1px solid #e2e8f0;'>" + escapeHtmlServer(it.nama) +
            "</td><td style='padding:6px 8px;border:1px solid #e2e8f0;text-align:center;'>" + it.qty +
            "</td><td style='padding:6px 8px;border:1px solid #e2e8f0;text-align:right;'>Rp " +
            it.subtotal.toLocaleString("id-ID") + "</td></tr>";
        }).join("");

        const emailHtml =
          "<div style='font-family:Arial,sans-serif;max-width:600px;border:1px solid #e2e8f0;border-radius:12px;padding:20px;'>" +
          "<h2 style='color:#4f46e5;margin-top:0;'>Pesanan Baru Masuk — " + escapeHtmlServer(orderInfo.orderId) + "</h2>" +
          "<p><b>Tanggal:</b> " + escapeHtmlServer(orderInfo.tanggal) + "<br>" +
          "<b>Nama Pemesan:</b> " + escapeHtmlServer(orderInfo.nama) + "<br>" +
          (orderInfo.instansi ? "<b>Instansi:</b> " + escapeHtmlServer(orderInfo.instansi) + "<br>" : "") +
          "<b>Kota:</b> " + escapeHtmlServer(orderInfo.kota) + "<br>" +
          "<b>WhatsApp:</b> <a href='https://wa.me/" + escapeHtmlServer(orderInfo.wa) + "'>+" + escapeHtmlServer(orderInfo.wa) + "</a></p>" +
          "<table style='width:100%;border-collapse:collapse;font-size:14px;'>" +
          "<thead><tr style='background:#f1f5f9;'><th style='padding:8px;border:1px solid #e2e8f0;text-align:left;'>Produk</th><th style='padding:8px;border:1px solid #e2e8f0;'>Qty</th><th style='padding:8px;border:1px solid #e2e8f0;text-align:right;'>Subtotal</th></tr></thead>" +
          "<tbody>" + rowsHtml + "</tbody></table>" +
          (orderInfo.voucherCode && orderInfo.discountAmount > 0
            ? "<p style='text-align:right;margin-bottom:4px;'>Diskon Voucher (" + escapeHtmlServer(orderInfo.voucherCode) + "): <b>-Rp " + orderInfo.discountAmount.toLocaleString("id-ID") + "</b></p>"
            : "") +
          "<h3 style='text-align:right;color:#1e1b4b;'>Total: Rp " + orderInfo.grandTotal.toLocaleString("id-ID") + "</h3>" +
          "</div>";

        MailApp.sendEmail({
          to: cfg.notifEmail,
          subject: "[FPstore] Pesanan Baru " + orderInfo.orderId + " — " + orderInfo.nama,
          htmlBody: emailHtml
        });
      } catch (mailErr) {
        Logger.log("Gagal kirim Email: " + mailErr.message);
      }
    }
  } catch (err) {
    Logger.log("Error sendNewOrderNotifications: " + err.message);
  }
}

function testNotification(auth) {
  requireAdmin(auth);
  const cfg = readNotifConfigInternal();
  const reports = [];

  if (cfg.enableTelegram) {
    if (!cfg.tgBotToken || !cfg.tgChatId) {
      reports.push("Telegram: Bot Token atau Chat ID belum diisi.");
    } else {
      sendTelegramMessage(cfg.tgBotToken, cfg.tgChatId, "✅ <b>Tes Notifikasi FPstore Berhasil!</b>\nBot Telegram siap menerima notifikasi pesanan baru.");
      reports.push("Telegram: Terkirim ke Chat ID " + cfg.tgChatId);
    }
  }

  if (cfg.enableEmail) {
    if (!cfg.notifEmail) {
      reports.push("Email: Alamat email tujuan belum diisi.");
    } else {
      MailApp.sendEmail({
        to: cfg.notifEmail,
        subject: "[FPstore] Tes Notifikasi Pesanan",
        htmlBody: "<p>Tes notifikasi email untuk <b>FPstore</b> berhasil. Pesanan baru akan dikirim ke alamat email ini.</p>"
      });
      reports.push("Email: Terkirim ke " + cfg.notifEmail);
    }
  }

  if (reports.length === 0) {
    return { status: "error", message: "Aktifkan minimal salah satu kanal (Telegram atau Email) lalu simpan pengaturan terlebih dahulu." };
  }
  return { status: "success", message: reports.join(" | ") };
}

// ============================================================
// FITUR INVOICE & KWITANSI MANUAL (OFF-CATALOG / CUSTOM ORDER)
// ============================================================

function formatIsoDateCell(cellVal, dispVal) {
  if (cellVal instanceof Date && !isNaN(cellVal.getTime())) {
    return Utilities.formatDate(cellVal, Session.getScriptTimeZone(), "yyyy-MM-dd");
  }
  return String(dispVal || "").trim();
}

function parseSignedNumberServer(raw, isPercent) {
  if (typeof raw === "number") {
    return !isNaN(raw) && isFinite(raw) ? raw : 0;
  }
  const str = String(raw || "").trim();
  if (!str) return 0;
  const hasMinus = str.indexOf("-") > -1;
  if (isPercent) {
    const cleaned = str.replace(/%/g, "").replace(/,/g, ".").replace(/[^\d.]/g, "");
    const parts = cleaned.split(".");
    const numStr = parts.length > 2 ? (parts[0] + "." + parts.slice(1).join("")) : cleaned;
    const val = parseFloat(numStr);
    const absVal = (!isNaN(val) && isFinite(val)) ? Number(val.toFixed(2)) : 0;
    if (hasMinus) return absVal > 0 ? -absVal : -1;
    return absVal;
  }
  const digits = str.replace(/[^\d]/g, "");
  const parsed = parseInt(digits, 10);
  const absRp = isNaN(parsed) ? 0 : parsed;
  if (hasMinus) return absRp > 0 ? -absRp : -1;
  return absRp;
}

function validateAndNormalizeInvKwtItemServer(it, rowNumber) {
  const src = it || {};
  const labelBaris = "pada baris ke-" + (rowNumber || 1);
  const jenisBarang = String(src.jenisBarang || "Aplikasi Digital").trim().substring(0, 100);
  const namaBarang = String(src.namaBarang || "").trim().substring(0, 200);
  const detailBarang = String(src.detailBarang || "").trim().substring(0, 220);

  if (!namaBarang) {
    return { error: "Nama barang " + labelBaris + " wajib diisi." };
  }

  const rawQty = parseSignedNumberServer(src.jumlah, false);
  if (rawQty < 1) {
    return { error: "Jumlah barang " + labelBaris + " minimal 1 dan tidak boleh minus." };
  }
  const jumlah = Math.max(1, Math.round(rawQty));

  const rawHarga = parseSignedNumberServer(src.hargaSatuan, false);
  if (rawHarga < 0) {
    return { error: "Harga satuan " + labelBaris + " tidak boleh bernilai minus." };
  }
  const hargaSatuan = Math.max(0, Math.round(rawHarga));
  const subtotal = jumlah * hargaSatuan;

  const rawNilaiStr = String(src.diskonNilai !== undefined ? src.diskonNilai : "").trim();
  const rawTipe = String(src.diskonTipe || "rp").trim().toLowerCase();
  const isPersen = rawTipe === "persen" || rawTipe === "%" || rawNilaiStr.indexOf("%") > -1;
  const diskonTipe = isPersen ? "persen" : "rp";

  const signedDiskon = parseSignedNumberServer(src.diskonNilai, isPersen);
  if (signedDiskon < 0) {
    return { error: "Diskon " + labelBaris + " tidak boleh bernilai minus." };
  }

  if (isPersen && signedDiskon > 100) {
    return { error: "Diskon persentase " + labelBaris + " tidak boleh lebih dari 100%." };
  }

  const diskonNilai = isPersen ? Number(signedDiskon.toFixed(2)) : Math.round(signedDiskon);
  const diskonNominal = isPersen ? Math.round(subtotal * (diskonNilai / 100)) : diskonNilai;

  if (diskonNominal > subtotal) {
    return {
      error: "Diskon " + labelBaris + " (Rp " + diskonNominal.toLocaleString("id-ID") +
        ") tidak boleh lebih besar dari jumlah harga total barang (Rp " + subtotal.toLocaleString("id-ID") + ")."
    };
  }

  const hargaTotal = Math.max(0, subtotal - diskonNominal);
  return {
    item: {
      jenisBarang: jenisBarang,
      namaBarang: namaBarang,
      detailBarang: detailBarang,
      jumlah: jumlah,
      hargaSatuan: hargaSatuan,
      diskonTipe: diskonTipe,
      diskonNilai: diskonNilai,
      diskonNominal: diskonNominal,
      subtotal: subtotal,
      hargaTotal: hargaTotal
    }
  };
}

function normalizeInvKwtItemServer(it) {
  const checked = validateAndNormalizeInvKwtItemServer(it, 1);
  if (checked.item) return checked.item;
  const src = it || {};
  const jumlah = Math.max(1, parseInt(src.jumlah, 10) || 1);
  const hargaSatuan = Math.max(0, parseNumberSafe(src.hargaSatuan));
  const subtotal = jumlah * hargaSatuan;
  const rawNilaiStr = String(src.diskonNilai !== undefined ? src.diskonNilai : "").trim();
  const rawTipe = String(src.diskonTipe || "rp").trim().toLowerCase();
  const isPersen = rawTipe === "persen" || rawTipe === "%" || rawNilaiStr.indexOf("%") > -1;
  const diskonTipe = isPersen ? "persen" : "rp";
  const parsedPos = Math.max(0, parseSignedNumberServer(src.diskonNilai, isPersen));
  const diskonNilai = isPersen ? Math.min(100, Number(parsedPos.toFixed(2))) : Math.round(parsedPos);
  const diskonNominal = Math.min(subtotal, Math.max(0, isPersen ? Math.round(subtotal * (diskonNilai / 100)) : diskonNilai));
  return {
    jenisBarang: String(src.jenisBarang || "Aplikasi Digital").trim().substring(0, 100),
    namaBarang: String(src.namaBarang || "").trim().substring(0, 200),
    detailBarang: String(src.detailBarang || "").trim().substring(0, 220),
    jumlah: jumlah,
    hargaSatuan: hargaSatuan,
    diskonTipe: diskonTipe,
    diskonNilai: diskonNilai,
    diskonNominal: diskonNominal,
    subtotal: subtotal,
    hargaTotal: Math.max(0, subtotal - diskonNominal)
  };
}

function buildInvKwtDiscountSummaryTextServer(items) {
  const parts = [];
  for (let i = 0; i < (items || []).length; i++) {
    const it = items[i];
    if (!it || !(it.diskonNominal > 0)) continue;
    const discTxt = it.diskonTipe === "persen" && it.diskonNilai > 0
      ? "-" + it.diskonNilai + "% (-Rp " + Number(it.diskonNominal).toLocaleString("id-ID") + ")"
      : "-Rp " + Number(it.diskonNominal).toLocaleString("id-ID");
    parts.push(it.namaBarang + ": " + discTxt);
  }
  return parts.length ? sanitizeCell(parts.join("; "), 400) : "-";
}

function getInvoiceKwitansi(auth) {
  requireAdmin(auth);
  const ss = SpreadsheetApp.getActive();
  const sheet = setupSheet(ss, "InvoiceKwitansi", INVKWT_HEADERS);
  if (sheet.getLastRow() < 2) return [];

  const lastRow = sheet.getLastRow();
  const raw = sheet.getRange(2, 1, lastRow - 1, INVKWT_HEADERS.length).getValues();
  const disp = sheet.getRange(2, 1, lastRow - 1, INVKWT_HEADERS.length).getDisplayValues();
  const records = [];

  for (let i = raw.length - 1; i >= 0; i--) {
    const id = String(raw[i][0] || "").trim();
    if (!id) continue;

    let items = [];
    try {
      const parsed = JSON.parse(String(raw[i][10] || "[]"));
      if (Array.isArray(parsed)) items = parsed;
    } catch (e) {
      items = [];
    }

    // Fallback bila diedit manual di Spreadsheet
    if (items.length === 0 && raw[i][12]) {
      const gt = parseNumberSafe(raw[i][13]);
      items = [{
        jenisBarang: String(disp[i][11] || "Aplikasi Digital"),
        namaBarang: String(disp[i][12] || ""),
        jumlah: 1,
        hargaSatuan: gt,
        hargaTotal: gt
      }];
    }

    const normalizedItems = items.map(normalizeInvKwtItemServer);
    const itemSubtotalSum = normalizedItems.reduce(function (acc, it) { return acc + (it.subtotal || 0); }, 0);
    const itemDiscountSum = normalizedItems.reduce(function (acc, it) { return acc + (it.diskonNominal || 0); }, 0);
    const storedSubtotal = parseNumberSafe(raw[i][18]);
    const storedDiscount = parseNumberSafe(raw[i][19]);
    const rincianDiskon = String(disp[i][20] || "").replace(/^'/, "").trim();

    records.push({
      id: id,
      noInvoice: String(disp[i][1] || "").replace(/^'/, "").trim(),
      noKwitansi: String(disp[i][2] || "").replace(/^'/, "").trim(),
      namaPembeli: String(disp[i][3] || "").replace(/^'/, "").trim(),
      instansi: String(disp[i][4] || "").replace(/^'/, "").trim(),
      noHp: String(disp[i][5] || "").replace(/^'/, "").trim(),
      email: String(disp[i][6] || "").replace(/^'/, "").trim(),
      alamat: String(disp[i][7] || "").replace(/^'/, "").trim(),
      tglPemesanan: formatIsoDateCell(raw[i][8], disp[i][8]),
      tglPelunasan: formatIsoDateCell(raw[i][9], disp[i][9]),
      items: normalizedItems,
      jenisBarangRingkas: String(disp[i][11] || "").replace(/^'/, "").trim(),
      namaBarangRingkas: String(disp[i][12] || "").replace(/^'/, "").trim(),
      grandTotal: parseNumberSafe(raw[i][13]),
      catatan: String(disp[i][14] || "").replace(/^'/, "").trim(),
      dibuatPada: String(disp[i][15] || "").trim(),
      penandaTangan: String(disp[i][16] || "pemilik").trim() || "pemilik",
      modeTtd: String(disp[i][17] || "ttd_stempel").trim() || "ttd_stempel",
      subtotalAsli: storedSubtotal > 0 ? storedSubtotal : itemSubtotalSum,
      totalDiskon: raw[i][19] !== "" && raw[i][19] !== undefined ? storedDiscount : itemDiscountSum,
      rincianDiskon: rincianDiskon || buildInvKwtDiscountSummaryTextServer(normalizedItems)
    });
  }

  return records;
}

function saveInvoiceKwitansi(auth, invData) {
  requireAdmin(auth);
  return withLock(function () {
    const ss = SpreadsheetApp.getActive();
    const sheet = setupSheet(ss, "InvoiceKwitansi", INVKWT_HEADERS);

    const namaPembeli = sanitizeCell(invData && invData.namaPembeli, 150);
    const instansi = sanitizeCell((invData && invData.instansi) || "", 150);
    const rawHp = String((invData && invData.noHp) || "").trim();
    const noHpClean = normalizePhone(rawHp) || sanitizeCell(rawHp, 30);
    const email = sanitizeCell((invData && invData.email) || "", 120);
    const alamat = sanitizeCell(invData && invData.alamat, 400);
    const tglPemesanan = String((invData && invData.tglPemesanan) || "").trim();
    const tglPelunasan = String((invData && invData.tglPelunasan) || "").trim();
    const catatan = sanitizeCell((invData && invData.catatan) || "", 600);
    const penandaTangan = String((invData && invData.penandaTangan) || "pemilik").trim() === "developer" ? "developer" : "pemilik";
    const rawMode = String((invData && invData.modeTtd) || "ttd_stempel").trim();
    const modeTtd = ["ttd_stempel", "ttd_only", "manual"].indexOf(rawMode) > -1 ? rawMode : "ttd_stempel";

    if (!namaPembeli || !noHpClean || !alamat || !tglPemesanan) {
      return { status: "error", message: "Nama Pembeli, No. HP, Alamat, dan Tanggal Pemesanan wajib diisi." };
    }

    const incomingItems = Array.isArray(invData && invData.items) ? invData.items : [];
    if (incomingItems.length === 0) {
      return { status: "error", message: "Minimal 1 baris barang harus diisi." };
    }

    const validItems = [];
    let subtotalAsli = 0;
    let totalDiskon = 0;
    let grandTotal = 0;

    for (let i = 0; i < incomingItems.length; i++) {
      const check = validateAndNormalizeInvKwtItemServer(incomingItems[i], i + 1);
      if (check.error) {
        return { status: "error", message: check.error };
      }

      subtotalAsli += check.item.subtotal;
      totalDiskon += check.item.diskonNominal;
      grandTotal += check.item.hargaTotal;
      validItems.push(check.item);
    }

    const rincianDiskon = buildInvKwtDiscountSummaryTextServer(validItems);

    const jenisRingkas = sanitizeCell(
      validItems.map(function (x) { return x.jenisBarang; }).filter(function (v, idx, arr) { return arr.indexOf(v) === idx; }).join(", "),
      200
    );
    const namaRingkas = sanitizeCell(
      validItems.map(function (x) { return x.namaBarang + " (" + x.jumlah + "x)"; }).join("; "),
      400
    );

    const nowDate = new Date();
    const ymStr = Utilities.formatDate(nowDate, Session.getScriptTimeZone(), "yyyy/MM");
    const createdStr = Utilities.formatDate(nowDate, Session.getScriptTimeZone(), "dd/MM/yyyy HH:mm");

    if (invData && invData.id) {
      const data = sheet.getDataRange().getValues();
      for (let r = 1; r < data.length; r++) {
        if (String(data[r][0]) === String(invData.id)) {
          const keepNoInv = sanitizeCell(invData.noInvoice || data[r][1], 60);
          const keepNoKwt = sanitizeCell(invData.noKwitansi || data[r][2], 60);
          const keepCreated = String(data[r][15] || createdStr);

          sheet.getRange(r + 1, 2, 1, INVKWT_HEADERS.length - 1).setValues([[
            keepNoInv,
            keepNoKwt,
            namaPembeli,
            instansi,
            "'" + noHpClean,
            email,
            alamat,
            tglPemesanan,
            tglPelunasan,
            JSON.stringify(validItems),
            jenisRingkas,
            namaRingkas,
            grandTotal,
            catatan,
            keepCreated,
            penandaTangan,
            modeTtd,
            subtotalAsli,
            totalDiskon,
            rincianDiskon
          ]]);

          return { status: "success", id: String(invData.id) };
        }
      }
      return { status: "error", message: "Data Invoice/Kwitansi tidak ditemukan." };
    } else {
      const seqNum = String(sheet.getLastRow()).padStart(3, "0");
      const newId = "IK-" + Date.now();
      const noInv = sanitizeCell((invData && invData.noInvoice) || ("INV/FP/" + ymStr + "/" + seqNum), 60);
      const noKwt = sanitizeCell((invData && invData.noKwitansi) || ("KWT/FP/" + ymStr + "/" + seqNum), 60);

      sheet.appendRow([
        newId,
        noInv,
        noKwt,
        namaPembeli,
        instansi,
        "'" + noHpClean,
        email,
        alamat,
        tglPemesanan,
        tglPelunasan,
        JSON.stringify(validItems),
        jenisRingkas,
        namaRingkas,
        grandTotal,
        catatan,
        createdStr,
        penandaTangan,
        modeTtd,
        subtotalAsli,
        totalDiskon,
        rincianDiskon
      ]);

      return { status: "success", id: newId, noInvoice: noInv, noKwitansi: noKwt };
    }
  });
}

function deleteInvoiceKwitansi(auth, invId) {
  requireAdmin(auth);
  return withLock(function () {
    const sheet = SpreadsheetApp.getActive().getSheetByName("InvoiceKwitansi");
    if (!sheet || sheet.getLastRow() < 2) {
      return { status: "error", message: "Data belum tersedia." };
    }
    const data = sheet.getDataRange().getValues();
    for (let i = 1; i < data.length; i++) {
      if (String(data[i][0]) === String(invId)) {
        sheet.deleteRow(i + 1);
        return { status: "success" };
      }
    }
    return { status: "error", message: "Data tidak ditemukan." };
  });
}

// ============================================================
// PENGATURAN SCAN TANDA TANGAN & STEMPEL BASE64 (< 50.000 KARAKTER)
// ============================================================

function getSignatureSettings(auth) {
  requireAdmin(auth);
  const ss = SpreadsheetApp.getActive();
  const sheet = setupSheet(ss, "Settings", ["Key", "Value"]);
  const result = { ttdPemilik: "", ttdDeveloper: "", stempel: "", layout: null };

  if (sheet.getLastRow() < 2) {
    return { status: "success", signatures: result };
  }

  const data = sheet.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    const k = String(data[i][0] || "").trim();
    const v = String(data[i][1] || "").trim();
    if (k === "sigTtdPemilik") result.ttdPemilik = v;
    else if (k === "sigTtdDeveloper") result.ttdDeveloper = v;
    else if (k === "sigStempel") result.stempel = v;
    else if (k === "sigLayout" && v) {
      try {
        result.layout = JSON.parse(v);
      } catch (e) {
        result.layout = null;
      }
    }
  }

  return { status: "success", signatures: result };
}

function saveSignatureSettings(auth, sigData) {
  requireAdmin(auth);
  return withLock(function () {
    const ss = SpreadsheetApp.getActive();
    const sheet = setupSheet(ss, "Settings", ["Key", "Value"]);

    const mapping = {
      sigTtdPemilik: sigData && sigData.ttdPemilik !== undefined ? String(sigData.ttdPemilik || "").trim() : null,
      sigTtdDeveloper: sigData && sigData.ttdDeveloper !== undefined ? String(sigData.ttdDeveloper || "").trim() : null,
      sigStempel: sigData && sigData.stempel !== undefined ? String(sigData.stempel || "").trim() : null
    };

    for (let key in mapping) {
      const val = mapping[key];
      if (val === null) continue;
      if (val !== "" && val.indexOf("data:image/") !== 0) {
        return { status: "error", message: "Format gambar Base64 untuk " + key + " tidak valid." };
      }
      if (val.length > MAX_CELL_BASE64_CHARS) {
        return {
          status: "error",
          message: "Ukuran Base64 (" + val.length + " karakter) melebihi batas aman 50.000 karakter sel Spreadsheet."
        };
      }
    }

    let layoutJsonStr = null;
    if (sigData && sigData.layout !== undefined && sigData.layout !== null) {
      layoutJsonStr = typeof sigData.layout === "string"
        ? sigData.layout
        : JSON.stringify(sigData.layout);
      if (layoutJsonStr.length > 1200) {
        return { status: "error", message: "Konfigurasi posisi tanda tangan terlalu besar." };
      }
    }

    const data = sheet.getDataRange().getValues();
    const rowMap = {};
    for (let i = 1; i < data.length; i++) {
      rowMap[String(data[i][0] || "").trim()] = i + 1;
    }

    for (let key in mapping) {
      if (mapping[key] === null) continue;
      if (rowMap[key]) {
        sheet.getRange(rowMap[key], 2).setValue(mapping[key]);
      } else {
        sheet.appendRow([key, mapping[key]]);
      }
    }

    if (layoutJsonStr !== null) {
      if (rowMap.sigLayout) {
        sheet.getRange(rowMap.sigLayout, 2).setValue(layoutJsonStr);
      } else {
        sheet.appendRow(["sigLayout", layoutJsonStr]);
      }
    }

    return { status: "success" };
  });
}

// ============================================================
// PENGIRIMAN EMAIL (DENGAN LAMPIRAN PDF) & UPLOAD LINK PDF WA
// ============================================================

function buildPdfBlobFromBase64(pdfBase64, fileName) {
  const raw = String(pdfBase64 || "").trim();
  if (!raw) throw new Error("Data PDF kosong.");

  const commaIdx = raw.indexOf(",");
  const b64Part = commaIdx > -1 ? raw.substring(commaIdx + 1).trim() : raw;
  if (!b64Part) throw new Error("Data Base64 PDF tidak valid.");

  const decodedBytes = Utilities.base64Decode(b64Part);
  if (!decodedBytes || decodedBytes.length < 10) {
    throw new Error("File PDF kosong atau rusak.");
  }
  if (decodedBytes.length > MAX_UPLOAD_BYTES) {
    throw new Error("Ukuran file PDF melebihi batas maksimal 5 MB.");
  }

  // Validasi header magic bytes "%PDF" (37, 80, 68, 70)
  if ((decodedBytes[0] & 0xFF) !== 37 ||
      (decodedBytes[1] & 0xFF) !== 80 ||
      (decodedBytes[2] & 0xFF) !== 68 ||
      (decodedBytes[3] & 0xFF) !== 70) {
    throw new Error("Format file lampiran bukan dokumen PDF yang valid.");
  }

  const baseName = String(fileName || "Dokumen_Farypin.pdf")
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .replace(/\.pdf$/i, "");
  const safeName = (baseName || "Dokumen_Farypin").substring(0, 80) + ".pdf";

  return Utilities.newBlob(decodedBytes, "application/pdf", safeName);
}

function uploadInvKwtPdfToDrive(auth, pdfData) {
  requireAdmin(auth);
  return withLock(function () {
    const blob = buildPdfBlobFromBase64(pdfData && pdfData.pdfBase64, pdfData && pdfData.fileName);
    const rootFolder = getOrCreateUploadFolder();

    let targetFolder = rootFolder;
    const subIt = rootFolder.getFoldersByName("Dokumen_Invoice_Kwitansi");
    if (subIt.hasNext()) {
      targetFolder = subIt.next();
    } else {
      targetFolder = rootFolder.createFolder("Dokumen_Invoice_Kwitansi");
      targetFolder.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    }

    const file = targetFolder.createFile(blob);
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    const fileId = file.getId();

    return {
      status: "success",
      fileId: fileId,
      fileName: blob.getName(),
      viewUrl: "https://drive.google.com/file/d/" + fileId + "/view?usp=sharing",
      downloadUrl: "https://drive.google.com/uc?export=download&id=" + fileId
    };
  });
}

function buildInvKwtEmailHtmlServer(docInfo, extraNote) {
  const info = docInfo || {};
  const isKwt = info.docType === "kwitansi" || info.docType === "kwitansi_v2";
  const accentColor = isKwt ? "#059669" : "#4f46e5";
  const docLabel = info.docType === "kwitansi_v2"
    ? "KWITANSI PEMBAYARAN (RESMI)"
    : (isKwt ? "KWITANSI PEMBAYARAN" : "INVOICE / FAKTUR");

  const items = Array.isArray(info.items) ? info.items : [];
  const hasDiscount = items.some(function (it) { return parseNumberSafe(it.diskonNominal) > 0; });
  let subtotalAll = 0;
  let totalDiskonAll = 0;

  const itemRows = items.map(function (it, idx) {
    const nama = escapeHtmlServer(String(it.nama || "-"));
    const detail = it.detail ? "<div style='font-size:11px;color:#64748b;margin-top:2px;'>(" + escapeHtmlServer(String(it.detail)) + ")</div>" : "";
    const qty = parseInt(it.qty, 10) || 1;
    const hargaSatuanNum = parseNumberSafe(it.hargaSatuan);
    const diskonNomNum = Math.max(0, parseNumberSafe(it.diskonNominal));
    const hargaTotalNum = parseNumberSafe(it.hargaTotal);
    const rowSubtotalNum = parseNumberSafe(it.subtotal) || (qty * hargaSatuanNum);
    subtotalAll += rowSubtotalNum;
    totalDiskonAll += diskonNomNum;

    const harga = hargaSatuanNum.toLocaleString("id-ID");
    const total = hargaTotalNum.toLocaleString("id-ID");
    let diskonHtml = "<td style='padding:8px;border:1px solid #cbd5e1;text-align:right;color:#64748b;'>-</td>";
    if (diskonNomNum > 0) {
      const diskonTxt = String(it.diskonTipe || "").toLowerCase() === "persen" && Number(it.diskonNilai) > 0
        ? "-" + Number(it.diskonNilai) + "% (Rp " + diskonNomNum.toLocaleString("id-ID") + ")"
        : "-Rp " + diskonNomNum.toLocaleString("id-ID");
      diskonHtml = "<td style='padding:8px;border:1px solid #cbd5e1;text-align:right;color:#b91c1c;font-weight:bold;'>" + escapeHtmlServer(diskonTxt) + "</td>";
    }

    return (
      "<tr>" +
      "<td style='padding:8px;border:1px solid #cbd5e1;text-align:center;'>" + (idx + 1) + "</td>" +
      "<td style='padding:8px;border:1px solid #cbd5e1;'><b>" + nama + "</b>" + detail + "</td>" +
      "<td style='padding:8px;border:1px solid #cbd5e1;text-align:center;'>" + qty + "</td>" +
      "<td style='padding:8px;border:1px solid #cbd5e1;text-align:right;'>Rp " + harga + "</td>" +
      (hasDiscount ? diskonHtml : "") +
      "<td style='padding:8px;border:1px solid #cbd5e1;text-align:right;font-weight:bold;'>Rp " + total + "</td>" +
      "</tr>"
    );
  }).join("");

  const cleanNote = String(extraNote || "").trim();
  const noteBlock = cleanNote
    ? "<div style='background:#f8fafc;border-left:4px solid " + accentColor + ";padding:10px 14px;margin:14px 0;font-size:13px;color:#334155;'>" +
      escapeHtmlServer(cleanNote).replace(/\n/g, "<br>") + "</div>"
    : "";

  const discountSummaryHtml = (hasDiscount && totalDiskonAll > 0)
    ? "<div style='text-align:right;font-size:12px;color:#475569;margin-top:6px;'>Subtotal Harga Asli: Rp " +
      (parseNumberSafe(info.subtotalAsli) || subtotalAll).toLocaleString("id-ID") +
      " &bull; <span style='color:#b91c1c;font-weight:bold;'>Total Diskon: -Rp " +
      (parseNumberSafe(info.totalDiskon) || totalDiskonAll).toLocaleString("id-ID") +
      "</span></div>"
    : "";

  return (
    "<div style='font-family:Arial,Helvetica,sans-serif;max-width:660px;margin:0 auto;border:1px solid #cbd5e1;border-radius:10px;overflow:hidden;color:#1e293b;'>" +
      "<div style='background:" + accentColor + ";color:#ffffff;padding:16px 20px;'>" +
        "<div style='font-size:18px;font-weight:bold;'>FARYPIN INOVASI TEKNOLOGI</div>" +
        "<div style='font-size:12px;opacity:0.92;'>Jl. Padang Lama, Bano Rejo, Kec. Sumay, Kab. Tebo, Jambi &bull; Hp/WA: 085219901909</div>" +
      "</div>" +
      "<div style='padding:20px;background:#ffffff;'>" +
        "<div style='display:inline-block;background:" + accentColor + ";color:#ffffff;font-weight:bold;font-size:12px;padding:4px 10px;border-radius:5px;margin-bottom:10px;'>" + docLabel + "</div>" +
        "<p style='margin:0 0 10px;font-size:14px;'>Yth. Bpk/Ibu <b>" + escapeHtmlServer(info.namaPembeli || "Pelanggan") + "</b>" +
          (info.instansi ? " (" + escapeHtmlServer(info.instansi) + ")" : "") + ",</p>" +
        noteBlock +
        "<table style='width:100%;font-size:13px;margin-bottom:14px;background:#f8fafc;border:1px solid #e2e8f0;'>" +
          "<tr><td style='padding:6px 10px;width:155px;'><b>No. Dokumen</b></td><td style='padding:6px 10px;'>: " + escapeHtmlServer(info.docNo || "-") + "</td></tr>" +
          "<tr><td style='padding:6px 10px;'><b>Tanggal</b></td><td style='padding:6px 10px;'>: " + escapeHtmlServer(info.tanggalTxt || "-") + "</td></tr>" +
          "<tr><td style='padding:6px 10px;'><b>Status Pembayaran</b></td><td style='padding:6px 10px;'>: <b>" + escapeHtmlServer(info.statusTxt || "-") + "</b></td></tr>" +
        "</table>" +
        (itemRows
          ? "<table style='width:100%;border-collapse:collapse;font-size:13px;margin-bottom:12px;'>" +
              "<thead><tr style='background:#1e1b4b;color:#ffffff;'>" +
                "<th style='padding:8px;border:1px solid #cbd5e1;width:36px;'>No</th>" +
                "<th style='padding:8px;border:1px solid #cbd5e1;text-align:left;'>Nama Aplikasi / Barang</th>" +
                "<th style='padding:8px;border:1px solid #cbd5e1;width:55px;'>Qty</th>" +
                "<th style='padding:8px;border:1px solid #cbd5e1;text-align:right;'>Harga</th>" +
                (hasDiscount ? "<th style='padding:8px;border:1px solid #cbd5e1;text-align:right;'>Diskon</th>" : "") +
                "<th style='padding:8px;border:1px solid #cbd5e1;text-align:right;'>" + (hasDiscount ? "Jumlah Akhir" : "Total") + "</th>" +
              "</tr></thead><tbody>" + itemRows + "</tbody>" +
            "</table>"
          : "") +
        discountSummaryHtml +
        "<div style='text-align:right;font-size:16px;font-weight:bold;color:#1e1b4b;margin-top:6px;'>TOTAL: Rp " +
          parseNumberSafe(info.grandTotal).toLocaleString("id-ID") + "</div>" +
        (info.terbilang ? "<div style='text-align:right;font-size:12px;color:#475569;font-style:italic;margin-top:3px;'># " + escapeHtmlServer(info.terbilang) + " #</div>" : "") +
        "<p style='font-size:12px;color:#64748b;margin-top:18px;border-top:1px solid #e2e8f0;padding-top:12px;'>" +
          "Hormat kami,<br><b>" + escapeHtmlServer(info.signerName || "MUHAMMAD RIPIN") + "</b> (" + escapeHtmlServer(info.signerRole || "Pemilik") + ")<br>" +
          "Farypin Inovasi Teknologi &bull; WA: 085219901909" +
        "</p>" +
      "</div>" +
    "</div>"
  );
}

function sendInvoiceKwitansiEmail(auth, mailData) {
  requireAdmin(auth);
  if (!mailData || typeof mailData !== "object") {
    return { status: "error", message: "Payload email tidak lengkap." };
  }

  const toEmail = String(mailData.toEmail || "").trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(toEmail)) {
    return { status: "error", message: "Alamat email pembeli tidak valid." };
  }

  const subject = String(mailData.subject || "Dokumen Invoice / Kwitansi — Farypin Inovasi Teknologi").trim().substring(0, 180);
  const htmlBody = buildInvKwtEmailHtmlServer(mailData.docInfo || {}, mailData.messageNote || "");
  const attachments = [];

  if (mailData.pdfBase64) {
    attachments.push(buildPdfBlobFromBase64(mailData.pdfBase64, mailData.fileName));
  }

  const sendOpts = {
    to: toEmail,
    subject: subject,
    name: "Farypin Inovasi Teknologi",
    htmlBody: htmlBody
  };
  if (attachments.length > 0) {
    sendOpts.attachments = attachments;
  }

  MailApp.sendEmail(sendOpts);

  let remainingQuota = null;
  try {
    remainingQuota = MailApp.getRemainingDailyQuota();
  } catch (e) {
    remainingQuota = null;
  }

  return {
    status: "success",
    toEmail: toEmail,
    attachedPdf: attachments.length > 0,
    remainingQuota: remainingQuota
  };
}
