// ============================================================
// FPSTORE — Lapisan Komunikasi API (Google Apps Script)
// ============================================================

async function fetchWithTimeout(url, options, timeoutMs) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
        const response = await fetch(url, Object.assign({}, options, { signal: controller.signal }));
        if (!response.ok) {
            throw new Error(`HTTP ${response.status}: Gagal menghubungi server.`);
        }
        const text = await response.text();
        try {
            return JSON.parse(text);
        } catch (parseErr) {
            throw new Error("Respons server tidak valid (bukan JSON).");
        }
    } catch (error) {
        if (error && error.name === "AbortError") {
            throw new Error("Waktu koneksi ke server habis (timeout). Silakan coba lagi.");
        }
        throw error;
    } finally {
        clearTimeout(timer);
    }
}

async function gasAPI_GET(action, extraParams = "") {
    const url = `${APP_CONFIG.GAS_API_URL}?action=${encodeURIComponent(action)}${extraParams}`;
    try {
        return await fetchWithTimeout(url, { method: "GET" }, APP_CONFIG.GET_TIMEOUT_MS);
    } catch (error) {
        console.error("[API GET Error]", action, error);
        throw error;
    }
}

async function gasAPI_POST(payload) {
    try {
        const result = await fetchWithTimeout(
            APP_CONFIG.GAS_API_URL,
            {
                method: "POST",
                headers: { "Content-Type": "text/plain;charset=utf-8" },
                body: JSON.stringify(payload)
            },
            APP_CONFIG.POST_TIMEOUT_MS
        );

        // Tangani sesi admin yang kedaluwarsa secara otomatis
        if (result && result.code === "AUTH_EXPIRED" && typeof forceLogoutExpired === "function") {
            forceLogoutExpired(result.message);
        }

        return result;
    } catch (error) {
        console.error("[API POST Error]", payload && payload.action, error);
        throw error;
    }
}
