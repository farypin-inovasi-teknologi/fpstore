/**
 * ============================================================================
 * FPSTORE — Cloudflare Worker Dynamic Open Graph Proxy (Fitur #11)
 * ============================================================================
 * Tujuan:
 * Karena GitHub Pages bersifat statis, bot crawler WhatsApp, Telegram, Facebook,
 * dan X/Twitter tidak menjalankan JavaScript saat membuat preview link (?produk=P-xxx).
 *
 * Cara Pasang (Opsional jika domain www.farypinstore.my.id memakai Cloudflare):
 * 1. Buka Dashboard Cloudflare -> Workers & Pages -> Create Worker.
 * 2. Tempel seluruh kode file ini -> Deploy.
 * 3. Tambahkan Route di domain farypinstore.my.id:
 *    `www.farypinstore.my.id/*` -> arahkan ke Worker ini.
 *
 * Cara Kerja:
 * - Pengunjung biasa langsung diteruskan tanpa hambatan (nol latensi tambahan).
 * - Jika User-Agent adalah bot sosial media DAN URL memiliki `?produk=ID`, Worker
 *   mengambil detail produk dari GAS API (di-cache 5 menit di Edge Cloudflare) lalu
 *   menyuntikkan tag og:title, og:description, dan og:image spesifik produk tersebut!
 */

const GAS_API_URL = "https://script.google.com/macros/s/AKfycbz3zREDpzcy4nadi2fcPzM6DbLtd0sVhDRMacsXgzdR4_O-SXYp2VJYQKw2YnOlbi7L/exec";
const BOT_REGEX = /WhatsApp|TelegramBot|facebookexternalhit|Facebot|Twitterbot|Slackbot|LinkedInBot|Discordbot/i;

function escapeAttr(str) {
    return String(str || "")
        .replace(/&/g, "&amp;")
        .replace(/"/g, "&quot;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");
}

function formatRupiahEdge(val) {
    const num = parseInt(String(val || "0").replace(/[^\d]/g, ""), 10) || 0;
    return "Rp " + num.toLocaleString("id-ID");
}

export default {
    async fetch(request, env, ctx) {
        const url = new URL(request.url);
        const prodId = url.searchParams.get("produk");
        const ua = request.headers.get("user-agent") || "";

        // Lewatkan langsung jika bukan link produk atau bukan bot preview sosial media
        if (!prodId || !BOT_REGEX.test(ua)) {
            return fetch(request);
        }

        const originResponse = await fetch(request);
        const contentType = originResponse.headers.get("content-type") || "";
        if (!contentType.includes("text/html")) {
            return originResponse;
        }

        try {
            const apiResp = await fetch(`${GAS_API_URL}?action=getProducts`, {
                cf: { cacheTtl: 300, cacheEverything: true }
            });
            const products = await apiResp.json();
            const product = Array.isArray(products)
                ? products.find(p => String(p.id) === String(prodId))
                : null;

            if (!product) return originResponse;

            let lowestPrice = parseInt(product.hAsli, 10) || 0;
            if (Array.isArray(product.opsiList) && product.opsiList.length > 0) {
                const prices = product.opsiList.map(o => parseInt(o.harga, 10) || 0).filter(h => h > 0);
                if (prices.length > 0) lowestPrice = Math.min(...prices);
            }

            const ogTitle = `${product.nama} (${formatRupiahEdge(lowestPrice)}) — Farypin Store`;
            const ogDesc = product.detail || `Aplikasi digital resmi ${product.nama} di Farypin Store.`;
            const ogImage = product.fotoUrl || `${url.origin}/logo.png`;
            const ogUrl = url.toString();

            let html = await originResponse.text();
            html = html
                .replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeAttr(ogTitle)}</title>`)
                .replace(/<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:title" content="${escapeAttr(ogTitle)}">`)
                .replace(/<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:description" content="${escapeAttr(ogDesc)}">`)
                .replace(/<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:image" content="${escapeAttr(ogImage)}">`)
                .replace(/<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:url" content="${escapeAttr(ogUrl)}">`);

            return new Response(html, {
                status: originResponse.status,
                headers: originResponse.headers
            });
        } catch (err) {
            return originResponse;
        }
    }
};
