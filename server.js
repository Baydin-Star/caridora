/* ==========================================================================
   CARIDORA FULL-STACK COMMERCE, LIVE CHAT, WHATSAPP & ADMIN BACKEND
   Runtime: Node.js 22+ with native built-in SQLite (node:sqlite)
   ========================================================================== */
"use strict";

const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const crypto = require("node:crypto");
const { DatabaseSync } = require("node:sqlite");

const PORT = Number(process.env.PORT || 4173);
const ADMIN_PIN = String(process.env.CARIDORA_ADMIN_PIN || "2026");
const ROOT_DIR = __dirname;
const DATA_DIR = process.env.CARIDORA_DATA_DIR || path.join(ROOT_DIR, "data");
const DB_PATH = path.join(DATA_DIR, "caridora.sqlite");

fs.mkdirSync(DATA_DIR, { recursive: true });

/* Load seed catalog from scripts/catalog.js */
function loadCatalogSeed() {
  const catalogPath = path.join(ROOT_DIR, "scripts", "catalog.js");
  const code = fs.readFileSync(catalogPath, "utf8");
  const sandbox = { window: {} };
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox);
  return {
    config: sandbox.window.CARIDORA_CONFIG || {},
    products: sandbox.window.CARIDORA_PRODUCTS || [],
    racks: sandbox.window.CARIDORA_RACK_ARCHIVE || [],
    chapters: sandbox.window.CARIDORA_HERO_CHAPTERS || []
  };
}

const SEED = loadCatalogSeed();
const db = new DatabaseSync(DB_PATH);

/* Initialize SQLite Schema */
db.exec(`
  PRAGMA journal_mode = WAL;

  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS products (
    id TEXT PRIMARY KEY,
    stock_count INTEGER NOT NULL,
    active INTEGER NOT NULL DEFAULT 1,
    product_json TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_code TEXT UNIQUE NOT NULL,
    customer_name TEXT NOT NULL,
    customer_phone TEXT NOT NULL,
    customer_email TEXT DEFAULT '',
    city TEXT NOT NULL,
    district TEXT DEFAULT '',
    address TEXT NOT NULL,
    delivery_mode TEXT NOT NULL,
    payment_method TEXT NOT NULL,
    customer_note TEXT DEFAULT '',
    items_json TEXT NOT NULL,
    subtotal_kurus INTEGER NOT NULL,
    discount_kurus INTEGER NOT NULL,
    shipping_kurus INTEGER NOT NULL,
    total_kurus INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'confirmed',
    courier_name TEXT DEFAULT 'Yurtiçi / Aras Termal Ekspres',
    tracking_number TEXT DEFAULT '',
    status_note TEXT DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS chat_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id TEXT NOT NULL,
    sender TEXT NOT NULL,
    customer_name TEXT DEFAULT 'Ziyaretçi',
    customer_phone TEXT DEFAULT '',
    message TEXT NOT NULL,
    is_read INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS leads (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    type TEXT NOT NULL,
    name TEXT NOT NULL,
    contact TEXT NOT NULL,
    product_id TEXT DEFAULT '',
    details TEXT DEFAULT '',
    status TEXT DEFAULT 'new',
    created_at TEXT NOT NULL
  );
`);

function seedDatabaseIfNeeded() {
  const now = new Date().toISOString();
  const defaultSettings = {
    brandName: "CARIDORA",
    whatsappNumber: "905550000000",
    whatsappAgentName: "Caridora Üretimhane Uzmanı",
    whatsappStatusText: "Çevrimiçi · Tank başından canlı yanıt & video",
    orderEmail: "siparis@caridora.com.tr",
    ibanHolder: "CARIDORA AKVARYUM VE GENETİK ÜRETİM",
    ibanNumber: "TR00 0000 0000 0000 0000 0000 00",
    bankName: "Garanti BBVA / Ziraat Bankası",
    freeShippingThreshold: "1500",
    standardThermalShipping: "165",
    eftDiscountRate: "0.05",
    bundleDiscountRate: "0.10",
    welcomeChatGreeting:
      "Merhaba! Caridora Üretimhane Canlı Destek hattına hoş geldiniz. Su değerleriniz (pH / TDS), uygun koloni seçimi veya tanktan güncel video talebiniz için buradan yazabilir ya da tek tıkla WhatsApp'a geçebilirsiniz."
  };

  const upsertSetting = db.prepare(
    "INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)"
  );
  for (const [k, v] of Object.entries(defaultSettings)) {
    upsertSetting.run(k, String(v));
  }

  const checkProd = db.prepare("SELECT id FROM products WHERE id = ?");
  const insertProd = db.prepare(
    "INSERT INTO products (id, stock_count, active, product_json, updated_at) VALUES (?, ?, 1, ?, ?)"
  );
  for (const p of SEED.products) {
    if (!checkProd.get(p.id)) {
      insertProd.run(p.id, Number(p.stockCount) || 10, JSON.stringify(p), now);
    }
  }

  const demoOrderCheck = db.prepare("SELECT id FROM orders WHERE order_code = ?");
  if (!demoOrderCheck.get("CRD-2026-1042")) {
    const demoItems = [
      {
        productId: "red-fancy-tiger",
        name: "Red Fancy Tiger",
        tierId: "t5",
        tierLabel: "5+1 Koloni",
        qty: 1,
        unitKurus: 815000,
        lineKurus: 815000
      },
      {
        productId: "bucephalandra-kok",
        name: "Bucephalandra Kök Tasarım",
        tierId: "t1",
        tierLabel: "Tekli Kök",
        qty: 1,
        unitKurus: 115000,
        lineKurus: 115000
      }
    ];
    db.prepare(`
      INSERT INTO orders (
        order_code, customer_name, customer_phone, customer_email, city, district, address,
        delivery_mode, payment_method, customer_note, items_json,
        subtotal_kurus, discount_kurus, shipping_kurus, total_kurus,
        status, courier_name, tracking_number, status_note, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      "CRD-2026-1042",
      "Örnek Koleksiyoner Siparişi",
      "0532 000 10 42",
      "ornek@caridora.com.tr",
      "İstanbul",
      "Kadıköy",
      "Moda Mah. Örnek Sok. No: 12 D: 4",
      "Adrese Ekspres Teslim",
      "eft",
      "Tank A kolonisi, sabah TDS etiketi rica ederim.",
      JSON.stringify(demoItems),
      930000,
      46500,
      0,
      883500,
      "fasting",
      "Yurtiçi Termal Ekspres",
      "",
      "Tank A (TDS 132 ppm, pH 5.8) bireyleri ayrıldı; 24 saatlik açlık ve oksijen hazırlık protokolünde.",
      now,
      now
    );
  }
}

seedDatabaseIfNeeded();

/* Helpers */
function getSettingsObject() {
  const rows = db.prepare("SELECT key, value FROM settings").all();
  const out = {};
  for (const r of rows) out[r.key] = r.value;
  return out;
}

function getAllProducts(includeInactive) {
  const sql = includeInactive
    ? "SELECT id, stock_count, active, product_json FROM products"
    : "SELECT id, stock_count, active, product_json FROM products WHERE active = 1";
  const rows = db.prepare(sql).all();
  return rows
    .map(function (row) {
      try {
        const obj = JSON.parse(row.product_json);
        obj.stockCount = row.stock_count;
        obj.active = row.active === 1;
        return obj;
      } catch (_) {
        return null;
      }
    })
    .filter(Boolean)
    .sort(function (a, b) {
      return (a.featuredRank || 99) - (b.featuredRank || 99);
    });
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise(function (resolve, reject) {
    let raw = "";
    req.on("data", function (chunk) {
      raw += chunk;
      if (raw.length > 1_500_000) {
        reject(new Error("Payload too large"));
        req.destroy();
      }
    });
    req.on("end", function () {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch (err) {
        reject(new Error("Invalid JSON"));
      }
    });
    req.on("error", reject);
  });
}

function isAdminAuthorized(req) {
  const pin = req.headers["x-admin-pin"];
  return typeof pin === "string" && pin === ADMIN_PIN;
}

function generateOrderCode() {
  const num = crypto.randomInt(1100, 9999);
  return "CRD-2026-" + num;
}

function formatKurusTL(kurus) {
  return (
    (Number(kurus) / 100).toLocaleString("tr-TR", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    }) + " TL"
  );
}

/* Smart Specialist Auto-Triage for Live Website Chat */
function buildAutoSpecialistReply(text, settings) {
  const q = String(text || "").toLowerCase();
  if (q.includes("çeşme") || q.includes("şebeke") || q.includes("başlangıç")) {
    return "Dinlenmiş çeşme suyunda (pH 6.8–7.8, TDS 180–260 ppm) RO cihazına gerek kalmadan Yellow Goldenback, Bloody Mary Sakura ve Clea Helena kolonilerimiz çok yüksek üreme verimiyle yaşar. Üretimhane sorumlumuz da mesajınızı gördü; isterseniz akvaryum litrenizi yazın, tam paket önerelim.";
  }
  if (q.includes("osmos") || q.includes("ro") || q.includes("boa") || q.includes("tiger") || q.includes("panda") || q.includes("caridina")) {
    return "Red Fancy Tiger, Black Galaxy BOA ve Blue Shadow Panda hatlarımız aktif karides toprağı (pH 5.5–6.0) ve GH+ mineralize RO osmos suyunda (TDS 125–140 ppm) üretilmektedir. Dilerseniz seçtiğiniz tanktan bugünkü damızlıkların kısa videosunu WhatsApp üzerinden hemen paylaşabiliriz.";
  }
  if (q.includes("kargo") || q.includes("garanti") || q.includes("canlı") || q.includes("ölüm") || q.includes("soğuk")) {
    return "Tüm gönderimlerimiz %100 Caridora Canlı Varış Garantisi altındadır. Kargo riski kesinlikle alıcıya yüklenmez; 24 saat açlık protokolü, saf oksijenli çift torba, 30 mm EPS strafor kutu ve mevsime göre ısıtıcı/buz aküsü ile Pazartesi–Çarşamba günleri çıkış yapıyoruz.";
  }
  if (q.includes("toptan") || q.includes("bayi") || q.includes("petshop") || q.includes("mağaza")) {
    return "Mağaza ve üretimhanelere 50+ adetlik toptan koloni, su altı Bucephalandra/Moss ve mineral tedariğimiz mevcuttur. Şehir ve talep ettiğiniz adetleri bırakırsanız kurumsal fiyat listemizi hemen iletelim.";
  }
  return "Mesajınız Caridora Üretimhane ekranına düştü. Uzmanımız buradan canlı yanıt verecek; anında sesli/videolu görüşmek veya tank videosu istemek için alttaki 'WhatsApp'a Aktar' butonuna da basabilirsiniz.";
}

/* MIME Map for Static Assets */
const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webp": "image/webp",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".mp4": "video/mp4"
};

function serveStaticFile(req, res, pathname) {
  let relPath = pathname === "/" ? "/index.html" : pathname;
  try {
    relPath = decodeURIComponent(relPath);
  } catch (_) {
    res.writeHead(400);
    return res.end("Bad Request");
  }

  const safePath = path.normalize(path.join(ROOT_DIR, relPath));
  if (!safePath.startsWith(ROOT_DIR)) {
    res.writeHead(403);
    return res.end("Forbidden");
  }

  // Block direct access to SQLite database directory
  if (safePath.startsWith(DATA_DIR)) {
    res.writeHead(403);
    return res.end("Forbidden");
  }

  fs.stat(safePath, function (err, stat) {
    if (err || !stat.isFile()) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      return res.end("404 Bulunamadı");
    }

    const ext = path.extname(safePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || "application/octet-stream";

    /* Full HTTP 206 Range Streaming for Smooth MP4 Video Playback */
    if (ext === ".mp4" && req.headers.range) {
      const range = req.headers.range;
      const parts = range.replace(/bytes=/, "").split("-");
      const start = parseInt(parts[0], 10);
      const end = parts[1] ? parseInt(parts[1], 10) : stat.size - 1;

      if (isNaN(start) || isNaN(end) || start > end || end >= stat.size) {
        res.writeHead(416, { "Content-Range": `bytes */${stat.size}` });
        return res.end();
      }

      res.writeHead(206, {
        "Content-Range": `bytes ${start}-${end}/${stat.size}`,
        "Accept-Ranges": "bytes",
        "Content-Length": end - start + 1,
        "Content-Type": contentType,
        "Cache-Control": "public, max-age=3600"
      });
      fs.createReadStream(safePath, { start, end }).pipe(res);
      return;
    }

    res.writeHead(200, {
      "Content-Type": contentType,
      "Content-Length": stat.size,
      "Accept-Ranges": ext === ".mp4" ? "bytes" : "none",
      "Cache-Control": ext === ".html" ? "no-cache" : "public, max-age=300"
    });
    fs.createReadStream(safePath).pipe(res);
  });
}

/* Main HTTP Server & API Router */
const server = http.createServer(async function (req, res) {
  const parsedUrl = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  const pathname = parsedUrl.pathname;
  const method = req.method || "GET";

  try {
    /* 0. Cloud Healthcheck */
    if (pathname === "/healthz" && method === "GET") {
      return sendJson(res, 200, { ok: true, status: "healthy" });
    }

    /* 1. Public Storefront Bootstrap (Settings + Live Stock/Prices) */
    if (pathname === "/api/bootstrap" && method === "GET") {
      return sendJson(res, 200, {
        ok: true,
        settings: getSettingsObject(),
        products: getAllProducts(false)
      });
    }

    /* 2. Place Real E-Commerce Order (Atomic Stock Check + Exact Kurus Math) */
    if (pathname === "/api/orders" && method === "POST") {
      const body = await readJsonBody(req);
      const customerName = String(body.customerName || "").trim();
      const customerPhone = String(body.customerPhone || "").trim();
      const customerEmail = String(body.customerEmail || "").trim();
      const city = String(body.city || "").trim();
      const district = String(body.district || "").trim();
      const address = String(body.address || "").trim();
      const deliveryMode = String(body.deliveryMode || "Adrese Ekspres Teslim").trim();
      const paymentMethod = String(body.paymentMethod || "eft").trim();
      const customerNote = String(body.customerNote || "").trim();
      const itemsInput = Array.isArray(body.items) ? body.items : [];

      if (!customerName || !customerPhone || !city || !address) {
        return sendJson(res, 400, {
          ok: false,
          error: "Lütfen Ad Soyad, Telefon, İl ve Teslimat Adresi alanlarını eksiksiz doldurun."
        });
      }
      if (!itemsInput.length) {
        return sendJson(res, 400, { ok: false, error: "Sepetinizde ürün bulunmuyor." });
      }

      const settings = getSettingsObject();
      const productsMap = new Map(getAllProducts(false).map((p) => [p.id, p]));
      const eftRate = Number(settings.eftDiscountRate || 0.05);
      const bundleRate = Number(settings.bundleDiscountRate || 0.10);
      const freeThresholdKurus = Math.round(Number(settings.freeShippingThreshold || 1500) * 100);
      const shippingFeeKurus = Math.round(Number(settings.standardThermalShipping || 165) * 100);

      let subtotalKurus = 0;
      const verifiedItems = [];
      const stockDeductions = new Map();

      for (const rawItem of itemsInput) {
        const prod = productsMap.get(String(rawItem.productId || ""));
        if (!prod) {
          return sendJson(res, 400, { ok: false, error: "Geçersiz ürün seçimi bulundu." });
        }
        const qty = Math.max(1, Math.min(50, parseInt(rawItem.qty, 10) || 1));
        const tier =
          prod.tiers.find((t) => t.id === rawItem.tierId) || prod.tiers[0];
        const isBundle = Boolean(rawItem.isBundle);

        const baseKurus = Math.round(Number(tier.price) * 100);
        const unitKurus = isBundle
          ? Math.round(baseKurus * (1 - bundleRate))
          : baseKurus;
        const lineKurus = unitKurus * qty;

        const neededUnits = qty;
        const prevDeducted = stockDeductions.get(prod.id) || 0;
        if (prod.stockCount < prevDeducted + neededUnits) {
          return sendJson(res, 400, {
            ok: false,
            error: `${prod.name} için yeterli stok kalmadı (Mevcut stok: ${prod.stockCount}).`
          });
        }
        stockDeductions.set(prod.id, prevDeducted + neededUnits);
        subtotalKurus += lineKurus;

        verifiedItems.push({
          productId: prod.id,
          sku: prod.sku,
          name: prod.name,
          tierId: tier.id,
          tierLabel: tier.label + (isBundle ? " (%10 Set)" : ""),
          qty: qty,
          unitKurus: unitKurus,
          lineKurus: lineKurus
        });
      }

      const discountKurus =
        paymentMethod === "eft" ? Math.round(subtotalKurus * eftRate) : 0;
      const afterDiscountKurus = subtotalKurus - discountKurus;
      const shippingKurus =
        afterDiscountKurus >= freeThresholdKurus ? 0 : shippingFeeKurus;
      const totalKurus = afterDiscountKurus + shippingKurus;

      let orderCode = generateOrderCode();
      while (db.prepare("SELECT id FROM orders WHERE order_code = ?").get(orderCode)) {
        orderCode = generateOrderCode();
      }

      const now = new Date().toISOString();
      db.exec("BEGIN");
      try {
        db.prepare(`
          INSERT INTO orders (
            order_code, customer_name, customer_phone, customer_email, city, district, address,
            delivery_mode, payment_method, customer_note, items_json,
            subtotal_kurus, discount_kurus, shipping_kurus, total_kurus,
            status, status_note, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'confirmed', ?, ?, ?)
        `).run(
          orderCode,
          customerName,
          customerPhone,
          customerEmail,
          city,
          district,
          address,
          deliveryMode,
          paymentMethod,
          customerNote,
          JSON.stringify(verifiedItems),
          subtotalKurus,
          discountKurus,
          shippingKurus,
          totalKurus,
          "Siparişiniz üretimhane sistemine kaydedildi. Canlı sevkiyat hazırlık sırasına alındı.",
          now,
          now
        );

        const decStmt = db.prepare(
          "UPDATE products SET stock_count = MAX(0, stock_count - ?), updated_at = ? WHERE id = ?"
        );
        for (const [pid, deduct] of stockDeductions.entries()) {
          decStmt.run(deduct, now, pid);
        }
        db.exec("COMMIT");
      } catch (txErr) {
        db.exec("ROLLBACK");
        throw txErr;
      }

      const payText =
        paymentMethod === "eft"
          ? "Havale / EFT (%5 İndirimli)"
          : paymentMethod === "whatsapp"
            ? "WhatsApp Üzerinden Ödeme Teyidi"
            : "Kredi Kartı (3D Secure Ödeme Bağlantısı)";

      const waLines = [
        `Merhaba CARIDORA, *${orderCode}* numaralı siparişimi oluşturdum:`,
        "",
        `Ad Soyad: ${customerName}`,
        `Telefon: ${customerPhone}`,
        `İl / İlçe: ${city}${district ? " / " + district : ""}`,
        `Teslimat: ${deliveryMode}`,
        `Ödeme: ${payText}`,
        ""
      ];
      for (const it of verifiedItems) {
        waLines.push(`• ${it.qty}x ${it.name} (${it.tierLabel}) = ${formatKurusTL(it.lineKurus)}`);
      }
      waLines.push("");
      waLines.push(`Genel Toplam: *${formatKurusTL(totalKurus)}*`);
      if (customerNote) waLines.push(`Not: ${customerNote}`);

      const waUrl =
        "https://wa.me/" +
        encodeURIComponent(settings.whatsappNumber) +
        "?text=" +
        encodeURIComponent(waLines.join("\n"));

      return sendJson(res, 201, {
        ok: true,
        order: {
          orderCode: orderCode,
          customerName: customerName,
          city: city,
          district: district,
          deliveryMode: deliveryMode,
          paymentMethod: paymentMethod,
          items: verifiedItems,
          subtotalKurus: subtotalKurus,
          discountKurus: discountKurus,
          shippingKurus: shippingKurus,
          totalKurus: totalKurus,
          ibanHolder: settings.ibanHolder,
          ibanNumber: settings.ibanNumber,
          bankName: settings.bankName,
          whatsappUrl: waUrl
        }
      });
    }

    /* 3. Live Order Tracking Endpoint (Sipariş Takip) */
    if (pathname.startsWith("/api/orders/track/") && method === "GET") {
      const code = decodeURIComponent(pathname.replace("/api/orders/track/", ""))
        .trim()
        .toUpperCase();
      const row = db
        .prepare("SELECT * FROM orders WHERE UPPER(order_code) = ?")
        .get(code);
      if (!row) {
        return sendJson(res, 404, {
          ok: false,
          error: "Bu sipariş koduna ait kayıt bulunamadı. Örnek test kodu: CRD-2026-1042"
        });
      }
      return sendJson(res, 200, {
        ok: true,
        order: {
          orderCode: row.order_code,
          customerName: row.customer_name,
          city: row.city,
          district: row.district,
          deliveryMode: row.delivery_mode,
          paymentMethod: row.payment_method,
          items: JSON.parse(row.items_json || "[]"),
          totalKurus: row.total_kurus,
          status: row.status,
          courierName: row.courier_name,
          trackingNumber: row.tracking_number,
          statusNote: row.status_note,
          createdAt: row.created_at,
          updatedAt: row.updated_at
        }
      });
    }

    /* 4. Live Website Chat (Customer <-> Breeder Admin + Smart Water Triage) */
    if (pathname === "/api/chat/messages" && method === "GET") {
      const sessionId = String(parsedUrl.searchParams.get("sessionId") || "").trim();
      if (!sessionId) return sendJson(res, 400, { ok: false, error: "sessionId gerekli" });

      const rows = db
        .prepare(
          "SELECT id, sender, customer_name, message, created_at FROM chat_messages WHERE session_id = ? ORDER BY id ASC"
        )
        .all(sessionId);

      const settings = getSettingsObject();
      return sendJson(res, 200, {
        ok: true,
        greeting: settings.welcomeChatGreeting,
        agentName: settings.whatsappAgentName,
        statusText: settings.whatsappStatusText,
        whatsappNumber: settings.whatsappNumber,
        messages: rows
      });
    }

    if (pathname === "/api/chat/messages" && method === "POST") {
      const body = await readJsonBody(req);
      const sessionId = String(body.sessionId || "").trim();
      const message = String(body.message || "").trim();
      const customerName = String(body.customerName || "Ziyaretçi").trim().slice(0, 80);
      const customerPhone = String(body.customerPhone || "").trim().slice(0, 40);

      if (!sessionId || !message) {
        return sendJson(res, 400, { ok: false, error: "Mesaj boş olamaz." });
      }

      const existingCount = db
        .prepare("SELECT COUNT(*) AS c FROM chat_messages WHERE session_id = ? AND sender = 'customer'")
        .get(sessionId).c;

      const now = new Date().toISOString();
      db.prepare(`
        INSERT INTO chat_messages (session_id, sender, customer_name, customer_phone, message, is_read, created_at)
        VALUES (?, 'customer', ?, ?, ?, 0, ?)
      `).run(sessionId, customerName, customerPhone, message.slice(0, 1000), now);

      /* Auto-assist on first message or keyword match so visitor gets instant value */
      const settings = getSettingsObject();
      if (existingCount === 0 || /çeşme|osmos|ro|tds|ph|kargo|garanti|toptan|boa|tiger|panda/i.test(message)) {
        const replyText = buildAutoSpecialistReply(message, settings);
        db.prepare(`
          INSERT INTO chat_messages (session_id, sender, customer_name, customer_phone, message, is_read, created_at)
          VALUES (?, 'bot', ?, ?, ?, 1, ?)
        `).run(sessionId, settings.whatsappAgentName || "Caridora Asistan", "", replyText, now);
      }

      const rows = db
        .prepare(
          "SELECT id, sender, customer_name, message, created_at FROM chat_messages WHERE session_id = ? ORDER BY id ASC"
        )
        .all(sessionId);

      return sendJson(res, 201, { ok: true, messages: rows });
    }

    /* 5. Leads: Stock Alerts, B2B Wholesale & DOA Guarantee Claims */
    if (pathname === "/api/leads" && method === "POST") {
      const body = await readJsonBody(req);
      const type = String(body.type || "inquiry").trim();
      const name = String(body.name || "Ziyaretçi").trim();
      const contact = String(body.contact || "").trim();
      const productId = String(body.productId || "").trim();
      const details = String(body.details || "").trim();

      if (!contact) {
        return sendJson(res, 400, { ok: false, error: "Lütfen telefon veya e-posta bilginizi girin." });
      }

      db.prepare(`
        INSERT INTO leads (type, name, contact, product_id, details, created_at)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(type, name, contact, productId, details, new Date().toISOString());

      return sendJson(res, 201, { ok: true });
    }

    /* ======================================================================
       PROTECTED ADMIN API (/api/admin/*)
       ====================================================================== */
    if (pathname.startsWith("/api/admin/")) {
      if (!isAdminAuthorized(req)) {
        return sendJson(res, 401, { ok: false, error: "Yetkisiz erişim. Admin PIN hatalı." });
      }

      if (pathname === "/api/admin/overview" && method === "GET") {
        const orders = db.prepare("SELECT * FROM orders ORDER BY id DESC LIMIT 100").all();
        const products = getAllProducts(true);
        const settings = getSettingsObject();
        const leads = db.prepare("SELECT * FROM leads ORDER BY id DESC LIMIT 100").all();

        const chatSessions = db.prepare(`
          SELECT
            session_id,
            MAX(customer_name) AS customer_name,
            MAX(customer_phone) AS customer_phone,
            MAX(created_at) AS last_at,
            SUM(CASE WHEN sender = 'customer' AND is_read = 0 THEN 1 ELSE 0 END) AS unread_count
          FROM chat_messages
          GROUP BY session_id
          ORDER BY last_at DESC
        `).all();

        const allChats = db
          .prepare("SELECT * FROM chat_messages ORDER BY id ASC LIMIT 500")
          .all();

        return sendJson(res, 200, {
          ok: true,
          settings: settings,
          products: products,
          orders: orders.map((o) => ({
            ...o,
            items: JSON.parse(o.items_json || "[]")
          })),
          chatSessions: chatSessions,
          chatMessages: allChats,
          leads: leads
        });
      }

      if (pathname === "/api/admin/settings" && method === "POST") {
        const body = await readJsonBody(req);
        const upsert = db.prepare(
          "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
        );
        for (const [k, v] of Object.entries(body)) {
          if (typeof v === "string" || typeof v === "number") {
            upsert.run(k, String(v));
          }
        }
        return sendJson(res, 200, { ok: true, settings: getSettingsObject() });
      }

      if (pathname === "/api/admin/products/update" && method === "POST") {
        const body = await readJsonBody(req);
        const id = String(body.id || "");
        const row = db.prepare("SELECT * FROM products WHERE id = ?").get(id);
        if (!row) return sendJson(res, 404, { ok: false, error: "Ürün bulunamadı." });

        const prod = JSON.parse(row.product_json);
        const nextStock =
          body.stockCount !== undefined ? Math.max(0, parseInt(body.stockCount, 10) || 0) : row.stock_count;
        if (typeof body.name === "string" && body.name.trim()) prod.name = body.name.trim();
        if (typeof body.gradeBadge === "string") prod.gradeBadge = body.gradeBadge.trim();
        if (Array.isArray(body.tiers) && body.tiers.length) {
          prod.tiers = prod.tiers.map(function (t, idx) {
            const incoming = body.tiers[idx];
            if (incoming && incoming.price !== undefined) {
              return { ...t, price: Math.max(1, Number(incoming.price) || t.price) };
            }
            return t;
          });
        }
        prod.stockCount = nextStock;

        db.prepare(
          "UPDATE products SET stock_count = ?, product_json = ?, updated_at = ? WHERE id = ?"
        ).run(nextStock, JSON.stringify(prod), new Date().toISOString(), id);

        return sendJson(res, 200, { ok: true, product: prod });
      }

      if (pathname === "/api/admin/orders/status" && method === "POST") {
        const body = await readJsonBody(req);
        const orderCode = String(body.orderCode || "");
        const status = String(body.status || "confirmed");
        const trackingNumber = String(body.trackingNumber || "").trim();
        const courierName = String(body.courierName || "Yurtiçi Termal Ekspres").trim();
        const statusNote = String(body.statusNote || "").trim();

        db.prepare(`
          UPDATE orders
          SET status = ?, tracking_number = ?, courier_name = ?, status_note = ?, updated_at = ?
          WHERE order_code = ?
        `).run(status, trackingNumber, courierName, statusNote, new Date().toISOString(), orderCode);

        return sendJson(res, 200, { ok: true });
      }

      if (pathname === "/api/admin/chat/reply" && method === "POST") {
        const body = await readJsonBody(req);
        const sessionId = String(body.sessionId || "").trim();
        const message = String(body.message || "").trim();
        if (!sessionId || !message) {
          return sendJson(res, 400, { ok: false, error: "sessionId ve mesaj gerekli." });
        }
        const now = new Date().toISOString();
        db.prepare(
          "UPDATE chat_messages SET is_read = 1 WHERE session_id = ? AND sender = 'customer'"
        ).run(sessionId);
        db.prepare(`
          INSERT INTO chat_messages (session_id, sender, customer_name, message, is_read, created_at)
          VALUES (?, 'specialist', 'Caridora Üretimhane', ?, 1, ?)
        `).run(sessionId, message, now);

        return sendJson(res, 201, { ok: true });
      }
    }

    /* Static Asset Fallback */
    return serveStaticFile(req, res, pathname);
  } catch (err) {
    console.error("Server error:", err);
    return sendJson(res, 500, { ok: false, error: "Sunucu hatası: " + err.message });
  }
});

server.listen(PORT, "0.0.0.0", function () {
  console.log(`CARIDORA Full-Stack Shop & Chat Server running on 0.0.0.0:${PORT}`);
  console.log(`Admin Backoffice available at /admin.html`);
});
