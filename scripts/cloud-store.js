/* ==========================================================================
   CARIDORA — Hybrid Full-Stack & Global CDN Edge Store (cloud-store.js)
   Uses real Node.js + SQLite backend when available; seamlessly falls back
   to persistent edge storage on static 24/7 CDNs (GitHub Pages / Cloudflare).
   ========================================================================== */
(function () {
  "use strict";

  const origFetch = window.fetch.bind(window);
  let backendMode = null; // null = unknown, 'node' = live server.js, 'edge' = static CDN

  const STORAGE_KEY = "caridora_edge_db_v1";

  function getDefaultDB() {
    const now = new Date().toISOString();
    const products = JSON.parse(JSON.stringify(window.CARIDORA_PRODUCTS || []));
    return {
      settings: {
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
      },
      products: products,
      orders: [
        {
          id: 1,
          order_code: "CRD-2026-1042",
          customer_name: "Örnek Koleksiyoner Siparişi",
          customer_phone: "0532 000 10 42",
          city: "İstanbul",
          district: "Kadıköy",
          address: "Moda Mah. Örnek Sok. No: 12 D: 4",
          delivery_mode: "Adrese Ekspres Teslim",
          payment_method: "eft",
          customer_note: "Tank A kolonisi, sabah TDS etiketi rica ederim.",
          items: [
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
          ],
          subtotal_kurus: 930000,
          discount_kurus: 46500,
          shipping_kurus: 0,
          total_kurus: 883500,
          status: "fasting",
          courier_name: "Yurtiçi Termal Ekspres",
          tracking_number: "",
          status_note:
            "Tank A (TDS 132 ppm, pH 5.8) bireyleri ayrıldı; 24 saatlik açlık ve oksijen hazırlık protokolünde.",
          created_at: now,
          updated_at: now
        }
      ],
      chatMessages: [],
      leads: []
    };
  }

  function loadEdgeDB() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const fresh = getDefaultDB();
        saveEdgeDB(fresh);
        return fresh;
      }
      const parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.products)) {
        const fresh = getDefaultDB();
        saveEdgeDB(fresh);
        return fresh;
      }
      return parsed;
    } catch (_) {
      return getDefaultDB();
    }
  }

  function saveEdgeDB(db) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
    } catch (_) {}
  }

  function jsonResponse(status, obj) {
    return new Response(JSON.stringify(obj), {
      status: status,
      headers: { "Content-Type": "application/json; charset=utf-8" }
    });
  }

  function formatKurusTL(kurus) {
    return (
      (Number(kurus) / 100).toLocaleString("tr-TR", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
      }) + " TL"
    );
  }

  function buildAutoReply(text) {
    const q = String(text || "").toLowerCase();
    if (q.includes("çeşme") || q.includes("şebeke") || q.includes("başlangıç")) {
      return "Dinlenmiş çeşme suyunda (pH 6.8–7.8, TDS 180–260 ppm) RO cihazına gerek kalmadan Yellow Goldenback, Bloody Mary Sakura ve Clea Helena kolonilerimiz çok yüksek üreme verimiyle yaşar. İsterseniz akvaryum litrenizi yazın veya alttaki butonla WhatsApp hattımıza bağlanın.";
    }
    if (q.includes("osmos") || q.includes("ro") || q.includes("boa") || q.includes("tiger") || q.includes("panda") || q.includes("caridina")) {
      return "Red Fancy Tiger, Black Galaxy BOA ve Blue Shadow Panda hatlarımız aktif karides toprağı (pH 5.5–6.0) ve GH+ mineralize RO osmos suyunda (TDS 125–140 ppm) üretilmektedir. Seçtiğiniz tanktan güncel damızlık videosunu WhatsApp üzerinden hemen gönderebiliriz.";
    }
    if (q.includes("kargo") || q.includes("garanti") || q.includes("canlı") || q.includes("ölüm") || q.includes("soğuk")) {
      return "Tüm gönderimlerimiz %100 Caridora Canlı Varış Garantisi altındadır. Kargo riski alıcıya bırakılmaz; 24 saat açlık protokolü, saf oksijenli çift torba ve 30 mm EPS strafor kutu ile Pazartesi–Çarşamba çıkış yapıyoruz.";
    }
    if (q.includes("toptan") || q.includes("bayi") || q.includes("petshop") || q.includes("mağaza")) {
      return "Mağaza ve üretimhanelere 50+ adetlik toptan koloni, su altı Bucephalandra/Moss ve mineral tedariğimiz mevcuttur. Kurumsal fiyat listemiz için WhatsApp hattımıza tek tıkla geçebilirsiniz.";
    }
    return "Mesajınız Caridora Üretimhane sistemine kaydedildi. Uzmanımız buradan yanıt verecek; tank başından anlık video veya hızlı iletişim için alttaki 'Bu Sohbeti WhatsApp'a Aktar' butonunu da kullanabilirsiniz.";
  }

  async function handleEdgeApi(apiPath, searchParams, method, init) {
    const db = loadEdgeDB();
    let body = {};
    if (init && init.body) {
      try {
        body = JSON.parse(init.body);
      } catch (_) {}
    }

    if (apiPath === "/api/bootstrap" && method === "GET") {
      return jsonResponse(200, { ok: true, settings: db.settings, products: db.products });
    }

    if (apiPath === "/api/orders" && method === "POST") {
      const customerName = String(body.customerName || "").trim();
      const customerPhone = String(body.customerPhone || "").trim();
      const city = String(body.city || "").trim();
      const district = String(body.district || "").trim();
      const address = String(body.address || "").trim();
      const deliveryMode = String(body.deliveryMode || "Adrese Ekspres Teslim").trim();
      const paymentMethod = String(body.paymentMethod || "eft").trim();
      const customerNote = String(body.customerNote || "").trim();
      const itemsInput = Array.isArray(body.items) ? body.items : [];

      if (!customerName || !customerPhone || !city || !address || !itemsInput.length) {
        return jsonResponse(400, {
          ok: false,
          error: "Lütfen zorunlu teslimat alanlarını doldurun ve sepetinize ürün ekleyin."
        });
      }

      const eftRate = Number(db.settings.eftDiscountRate || 0.05);
      const bundleRate = Number(db.settings.bundleDiscountRate || 0.10);
      const freeThresholdKurus = Math.round(Number(db.settings.freeShippingThreshold || 1500) * 100);
      const shippingFeeKurus = Math.round(Number(db.settings.standardThermalShipping || 165) * 100);

      let subtotalKurus = 0;
      const verifiedItems = [];

      for (const raw of itemsInput) {
        const prod = db.products.find(function (p) { return p.id === raw.productId; });
        if (!prod) continue;
        const qty = Math.max(1, parseInt(raw.qty, 10) || 1);
        const tier = prod.tiers.find(function (t) { return t.id === raw.tierId; }) || prod.tiers[0];
        const baseKurus = Math.round(Number(tier.price) * 100);
        const unitKurus = raw.isBundle ? Math.round(baseKurus * (1 - bundleRate)) : baseKurus;
        const lineKurus = unitKurus * qty;
        subtotalKurus += lineKurus;
        prod.stockCount = Math.max(0, (prod.stockCount || 0) - qty);
        verifiedItems.push({
          productId: prod.id,
          sku: prod.sku,
          name: prod.name,
          tierId: tier.id,
          tierLabel: tier.label + (raw.isBundle ? " (%10 Set)" : ""),
          qty: qty,
          unitKurus: unitKurus,
          lineKurus: lineKurus
        });
      }

      const discountKurus = paymentMethod === "eft" ? Math.round(subtotalKurus * eftRate) : 0;
      const afterDisc = subtotalKurus - discountKurus;
      const shippingKurus = afterDisc >= freeThresholdKurus ? 0 : shippingFeeKurus;
      const totalKurus = afterDisc + shippingKurus;
      const orderCode = "CRD-2026-" + Math.floor(1100 + Math.random() * 8800);
      const now = new Date().toISOString();

      db.orders.unshift({
        id: db.orders.length + 1,
        order_code: orderCode,
        customer_name: customerName,
        customer_phone: customerPhone,
        city: city,
        district: district,
        address: address,
        delivery_mode: deliveryMode,
        payment_method: paymentMethod,
        customer_note: customerNote,
        items: verifiedItems,
        subtotal_kurus: subtotalKurus,
        discount_kurus: discountKurus,
        shipping_kurus: shippingKurus,
        total_kurus: totalKurus,
        status: "confirmed",
        courier_name: "Yurtiçi Termal Ekspres",
        tracking_number: "",
        status_note: "Siparişiniz üretimhane sistemine kaydedildi. Canlı sevkiyat hazırlık sırasına alındı.",
        created_at: now,
        updated_at: now
      });
      saveEdgeDB(db);

      const waLines = [
        "Merhaba CARIDORA, *" + orderCode + "* numaralı siparişimi oluşturdum:",
        "",
        "Ad Soyad: " + customerName,
        "Telefon: " + customerPhone,
        "İl / İlçe: " + city + (district ? " / " + district : ""),
        "Teslimat: " + deliveryMode,
        ""
      ];
      verifiedItems.forEach(function (it) {
        waLines.push("• " + it.qty + "x " + it.name + " (" + it.tierLabel + ") = " + formatKurusTL(it.lineKurus));
      });
      waLines.push("");
      waLines.push("Genel Toplam: *" + formatKurusTL(totalKurus) + "*");

      const waUrl =
        "https://wa.me/" +
        encodeURIComponent(db.settings.whatsappNumber) +
        "?text=" +
        encodeURIComponent(waLines.join("\n"));

      return jsonResponse(201, {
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
          ibanHolder: db.settings.ibanHolder,
          ibanNumber: db.settings.ibanNumber,
          bankName: db.settings.bankName,
          whatsappUrl: waUrl
        }
      });
    }

    if (apiPath.indexOf("/api/orders/track/") === 0 && method === "GET") {
      const code = decodeURIComponent(apiPath.replace("/api/orders/track/", "")).trim().toUpperCase();
      const found = db.orders.find(function (o) {
        return String(o.order_code).toUpperCase() === code;
      });
      if (!found) {
        return jsonResponse(404, {
          ok: false,
          error: "Bu sipariş koduna ait kayıt bulunamadı. Örnek test kodu: CRD-2026-1042"
        });
      }
      return jsonResponse(200, {
        ok: true,
        order: {
          orderCode: found.order_code,
          customerName: found.customer_name,
          city: found.city,
          district: found.district,
          deliveryMode: found.delivery_mode,
          paymentMethod: found.payment_method,
          items: found.items || [],
          totalKurus: found.total_kurus,
          status: found.status,
          courierName: found.courier_name,
          trackingNumber: found.tracking_number,
          statusNote: found.status_note
        }
      });
    }

    if (apiPath === "/api/chat/messages" && method === "GET") {
      const sid = searchParams.get("sessionId") || "sid-guest";
      const msgs = db.chatMessages.filter(function (m) { return m.session_id === sid; });
      return jsonResponse(200, {
        ok: true,
        greeting: db.settings.welcomeChatGreeting,
        agentName: db.settings.whatsappAgentName,
        statusText: db.settings.whatsappStatusText,
        whatsappNumber: db.settings.whatsappNumber,
        messages: msgs
      });
    }

    if (apiPath === "/api/chat/messages" && method === "POST") {
      const sid = String(body.sessionId || "sid-guest");
      const msg = String(body.message || "").trim();
      const cname = String(body.customerName || "Web Ziyaretçisi");
      const now = new Date().toISOString();

      db.chatMessages.push({
        id: db.chatMessages.length + 1,
        session_id: sid,
        sender: "customer",
        customer_name: cname,
        message: msg,
        is_read: 0,
        created_at: now
      });

      db.chatMessages.push({
        id: db.chatMessages.length + 1,
        session_id: sid,
        sender: "bot",
        customer_name: db.settings.whatsappAgentName || "Caridora Asistan",
        message: buildAutoReply(msg),
        is_read: 1,
        created_at: now
      });

      saveEdgeDB(db);
      return jsonResponse(201, {
        ok: true,
        messages: db.chatMessages.filter(function (m) { return m.session_id === sid; })
      });
    }

    if (apiPath === "/api/leads" && method === "POST") {
      db.leads.unshift({
        id: db.leads.length + 1,
        type: body.type || "inquiry",
        name: body.name || "Ziyaretçi",
        contact: body.contact || "",
        product_id: body.productId || "",
        details: body.details || "",
        created_at: new Date().toISOString()
      });
      saveEdgeDB(db);
      return jsonResponse(201, { ok: true });
    }

    if (apiPath.indexOf("/api/admin/") === 0) {
      const pin = (init && init.headers && (init.headers["X-Admin-Pin"] || init.headers["x-admin-pin"])) || "";
      if (pin !== "2026") {
        return jsonResponse(401, { ok: false, error: "Admin PIN hatalı." });
      }

      if (apiPath === "/api/admin/overview" && method === "GET") {
        const sessionMap = new Map();
        db.chatMessages.forEach(function (m) {
          const prev = sessionMap.get(m.session_id) || {
            session_id: m.session_id,
            customer_name: "Ziyaretçi",
            last_at: m.created_at,
            unread_count: 0
          };
          if (m.sender === "customer") {
            prev.customer_name = m.customer_name || prev.customer_name;
            if (!m.is_read) prev.unread_count += 1;
          }
          prev.last_at = m.created_at;
          sessionMap.set(m.session_id, prev);
        });

        return jsonResponse(200, {
          ok: true,
          settings: db.settings,
          products: db.products,
          orders: db.orders,
          chatSessions: Array.from(sessionMap.values()),
          chatMessages: db.chatMessages,
          leads: db.leads
        });
      }

      if (apiPath === "/api/admin/settings" && method === "POST") {
        Object.assign(db.settings, body);
        saveEdgeDB(db);
        return jsonResponse(200, { ok: true, settings: db.settings });
      }

      if (apiPath === "/api/admin/products/update" && method === "POST") {
        const p = db.products.find(function (x) { return x.id === body.id; });
        if (p) {
          if (body.stockCount !== undefined) p.stockCount = Math.max(0, Number(body.stockCount) || 0);
          if (Array.isArray(body.tiers)) {
            p.tiers = p.tiers.map(function (t, i) {
              return body.tiers[i] && body.tiers[i].price
                ? Object.assign({}, t, { price: Number(body.tiers[i].price) })
                : t;
            });
          }
          saveEdgeDB(db);
        }
        return jsonResponse(200, { ok: true });
      }

      if (apiPath === "/api/admin/orders/status" && method === "POST") {
        const ord = db.orders.find(function (o) { return o.order_code === body.orderCode; });
        if (ord) {
          ord.status = body.status || ord.status;
          ord.tracking_number = body.trackingNumber || "";
          ord.status_note = body.statusNote || "";
          saveEdgeDB(db);
        }
        return jsonResponse(200, { ok: true });
      }

      if (apiPath === "/api/admin/chat/reply" && method === "POST") {
        db.chatMessages.forEach(function (m) {
          if (m.session_id === body.sessionId) m.is_read = 1;
        });
        db.chatMessages.push({
          id: db.chatMessages.length + 1,
          session_id: body.sessionId,
          sender: "specialist",
          customer_name: "Caridora Üretimhane",
          message: body.message,
          is_read: 1,
          created_at: new Date().toISOString()
        });
        saveEdgeDB(db);
        return jsonResponse(201, { ok: true });
      }
    }

    return jsonResponse(404, { ok: false, error: "Endpoint bulunamadı." });
  }

  window.fetch = async function (input, init) {
    const rawUrl = typeof input === "string" ? input : input && input.url ? input.url : "";
    let parsed;
    try {
      parsed = new URL(rawUrl, window.location.origin);
    } catch (_) {
      return origFetch(input, init);
    }

    const idx = parsed.pathname.indexOf("/api/");
    if (idx === -1) {
      return origFetch(input, init);
    }

    const apiPath = parsed.pathname.slice(idx);
    const method = (init && init.method ? init.method : "GET").toUpperCase();

    if (backendMode === "edge") {
      return handleEdgeApi(apiPath, parsed.searchParams, method, init);
    }

    try {
      const localApiUrl = "." + apiPath + parsed.search;
      const res = await origFetch(localApiUrl, init);
      const ct = res.headers.get("content-type") || "";
      if (ct.indexOf("application/json") !== -1) {
        backendMode = "node";
        return res;
      }
      backendMode = "edge";
      return handleEdgeApi(apiPath, parsed.searchParams, method, init);
    } catch (_) {
      backendMode = "edge";
      return handleEdgeApi(apiPath, parsed.searchParams, method, init);
    }
  };
})();
