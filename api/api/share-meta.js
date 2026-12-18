const LANG_ALIASES = {
  fr: "fr", francais: "fr", français: "fr", french: "fr",
  en: "en", english: "en", anglais: "en",
  es: "es", espanol: "es", español: "es", spanish: "es",
  yo: "yo", yoruba: "yo", yorùbá: "yo",
  fon: "fon", fongbe: "fon", "fɔ̀ngbè": "fon"
};

const SHARE_I18N = {
  fr: {
    locale: "fr_FR",
    inStock: "En stock",
    lowStock: "Stock limité",
    defaultDesc: "Découvrez ce produit et commandez en toute sécurité sur DAKPROÉLITE.",
    priceOnRequest: "Voir tarif",
    discountText: (pct, orig) => ` (-${pct}% au lieu de ${orig})`,
    ratingText: (rating, count) => `⭐ ${rating}/5${count > 0 ? ` (${count} avis)` : ""}`,
    orderHere: (url) => `👉 Commander ici : ${url}`
  },
  en: {
    locale: "en_US",
    inStock: "In stock",
    lowStock: "Limited stock",
    defaultDesc: "Discover this product and order safely on DAKPROÉLITE.",
    priceOnRequest: "See price",
    discountText: (pct, orig) => ` (-${pct}% instead of ${orig})`,
    ratingText: (rating, count) => `⭐ ${rating}/5${count > 0 ? ` (${count} reviews)` : ""}`,
    orderHere: (url) => `👉 Order here: ${url}`
  },
  es: {
    locale: "es_ES",
    inStock: "En stock",
    lowStock: "Stock limitado",
    defaultDesc: "Descubre este producto y pide con seguridad en DAKPROÉLITE.",
    priceOnRequest: "Ver precio",
    discountText: (pct, orig) => ` (-${pct}% en lugar de ${orig})`,
    ratingText: (rating, count) => `⭐ ${rating}/5${count > 0 ? ` (${count} reseñas)` : ""}`,
    orderHere: (url) => `👉 Pedir aquí: ${url}`
  },
  yo: {
    locale: "yo_NG",
    inStock: "Wà ní ìṣúra",
    lowStock: "Ìṣúra díẹ̀",
    defaultDesc: "Ṣàwárí ọjà yìí kí o sì pàṣẹ láìléwu lórí DAKPROÉLITE.",
    priceOnRequest: "Wo iye owó",
    discountText: (pct, orig) => ` (-${pct}% dípò ${orig})`,
    ratingText: (rating, count) => `⭐ ${rating}/5${count > 0 ? ` (${count} àtúnyẹ̀wò)` : ""}`,
    orderHere: (url) => `👉 Pàṣẹ níbí: ${url}`
  },
  fon: {
    locale: "fon_BJ",
    inStock: "É tíìn",
    lowStock: "É kpé kpéɖé",
    defaultDesc: "Kpɔ́n nǔ élɔ́ bo sɔ́ ɖò ayijayǐ mɛ ɖò DAKPROÉLITE.",
    priceOnRequest: "Kpɔ́n axɔ",
    discountText: (pct, orig) => ` (-${pct}% gbɔn ${orig} gúdo)`,
    ratingText: (rating, count) => `⭐ ${rating}/5${count > 0 ? ` (${count} linlin)` : ""}`,
    orderHere: (url) => `👉 Sɔ́ ɖò fí: ${url}`
  }
};

// Cache mémoire léger (évite de retraduire le même produit à chaque aperçu social)
const AUTO_TRANSLATE_CACHE = new Map();
const CACHE_TTL_MS = 60 * 60 * 1000;

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, HEAD, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") {
    return res.status(204).end();
  }

  if (req.method !== "GET" && req.method !== "HEAD") {
    res.setHeader("Allow", "GET, HEAD, OPTIONS");
    return res.status(405).json({ ok: false, error: "Method Not Allowed" });
  }

  const rawId = Array.isArray(req.query.id) ? req.query.id[0] : req.query.id;
  const rawRef = Array.isArray(req.query.ref) ? req.query.ref[0] : req.query.ref;
  const rawLang = Array.isArray(req.query.lang) ? req.query.lang[0] : req.query.lang;

  const SITE_URL = (process.env.SITE_URL || "https://dakproelite-acheteur.vercel.app").replace(/\/+$/, "");
  const FIREBASE_DB_URL = (process.env.FIREBASE_DB_URL || "").replace(/\/+$/, "");
  const FIREBASE_DB_SECRET = process.env.FIREBASE_DB_SECRET || "";
  const TRANSLATE_API_URL = (process.env.TRANSLATE_API_URL || "").trim();

  const safeId = sanitizeSegment(rawId);
  const safeRef = sanitizeSegment(rawRef);
  const safeLang = normalizeLang(rawLang);
  const dict = SHARE_I18N[safeLang] || SHARE_I18N.fr;

  if (!safeId) {
    return res.status(400).json({ ok: false, error: "Missing or invalid product id" });
  }

  const destinationUrl = buildDestinationUrl(SITE_URL, safeId, safeRef, safeLang);
  const shareUrl = buildShareUrl(SITE_URL, safeId, safeRef, safeLang);

  if (!FIREBASE_DB_URL) {
    return res.status(503).json({
      ok: false,
      error: "FIREBASE_DB_URL is not configured",
      destinationUrl,
      shareUrl
    });
  }

  try {
    const found = await fetchProductWithSource(FIREBASE_DB_URL, safeId, FIREBASE_DB_SECRET);

    if (!found || !found.product || typeof found.product !== "object") {
      return res.status(404).json({
        ok: false,
        error: "Product not found",
        id: safeId,
        destinationUrl,
        shareUrl
      });
    }

    const { product, sourcePath } = found;

    // 1. Lecture prioritaire des champs traduits, puis fallback auto
    const sourceLang = normalizeLang(product.lang || product.langue || "fr");
    const rawTitle =
      pickLocalizedField(product, safeLang, ["nom", "titre", "title"]) || "Produit DAKPROÉLITE";
    const rawDesc =
      pickLocalizedField(product, safeLang, ["description", "desc"]) || dict.defaultDesc;

    const hasExplicitTranslation = Boolean(
      product?.translations?.[safeLang]?.nom ||
        product?.translations?.[safeLang]?.titre ||
        product?.[`nom_${safeLang}`] ||
        product?.[`titre_${safeLang}`]
    );

    let title = cleanText(rawTitle);
    let description = cleanText(rawDesc);
    let autoTranslated = false;

    if (!hasExplicitTranslation && safeLang !== sourceLang && TRANSLATE_API_URL) {
      const [trTitle, trDesc] = await Promise.all([
        autoTranslateText(title, sourceLang, safeLang, TRANSLATE_API_URL),
        autoTranslateText(description, sourceLang, safeLang, TRANSLATE_API_URL)
      ]);
      if (trTitle && trTitle !== title) {
        title = trTitle;
        autoTranslated = true;
      }
      if (trDesc && trDesc !== description) {
        description = trDesc;
        autoTranslated = true;
      }
    }

    const ogTitle = title.length > 75 ? `${title.slice(0, 72)}...` : title;
    const shortDesc = description.length > 160 ? `${description.slice(0, 157)}...` : description;

    // 2. Galerie d'images sécurisée
    const images = collectProductImages(product, SITE_URL);
    const image = images[0];

    // 3. Prix & promotion
    const priceNum = Number(product.prix ?? product.price ?? product.montant ?? 0);
    const hasPrice = Number.isFinite(priceNum) && priceNum > 0;
    const originalPriceNum = Number(
      product.ancienPrix ?? product.prixBarre ?? product.originalPrice ?? product.compareAtPrice ?? 0
    );
    const hasDiscount = hasPrice && Number.isFinite(originalPriceNum) && originalPriceNum > priceNum;
    const discountPercent = hasDiscount
      ? Math.round(((originalPriceNum - priceNum) / originalPriceNum) * 100)
      : 0;

    const currencyRaw = String(product.devise || product.currency || "FCFA").trim().toUpperCase();
    const isoCurrency = currencyRaw === "FCFA" ? "XOF" : currencyRaw;
    const priceLabel = hasPrice ? `${priceNum.toLocaleString("fr-FR")} ${currencyRaw}` : null;
    const originalPriceLabel = hasDiscount ? `${originalPriceNum.toLocaleString("fr-FR")} ${currencyRaw}` : null;

    // 4. Stock & confiance
    const stockQty = Number(product.stock ?? product.quantite ?? 1);
    const inStock = product.enStock !== false && (!Number.isFinite(stockQty) || stockQty > 0);
    const stockLabel = inStock ? dict.inStock : dict.lowStock;
    const availabilitySchema = inStock ? "https://schema.org/InStock" : "https://schema.org/OutOfStock";
    const availabilityOg = inStock ? "instock" : "oos";

    const ratingNum = Number(product.note ?? product.rating ?? product.etoiles ?? 0);
    const reviewCount = Number(product.nbAvis ?? product.reviewCount ?? product.avis ?? 0);
    const soldCount = Number(product.ventes ?? product.soldCount ?? product.commandes ?? 0);
    const brand = String(product.marque || product.brand || "DAKPROÉLITE").trim();
    const sellerName = String(product.vendeur || product.boutique || product.sellerName || brand).trim();
    const category = String(product.categorie || product.category || "").trim() || null;

    // 5. Texte de partage multilingue
    const shareText = [
      `🔥 ${ogTitle}`,
      priceLabel
        ? `💰 ${priceLabel}${hasDiscount ? dict.discountText(discountPercent, originalPriceLabel) : ""}`
        : `💰 ${dict.priceOnRequest}`,
      ratingNum > 0 ? dict.ratingText(ratingNum.toFixed(1), reviewCount) : null,
      `✅ ${stockLabel} • ${sellerName}`,
      dict.orderHere(shareUrl)
    ]
      .filter(Boolean)
      .join("\n");

    const ogTitleFull = priceLabel
      ? `${ogTitle} — ${priceLabel}${hasDiscount ? ` (-${discountPercent}%)` : ""}`
      : ogTitle;

    const og = {
      type: "product",
      siteName: "DAKPROÉLITE",
      locale: dict.locale,
      title: ogTitleFull,
      description: shortDesc,
      url: shareUrl,
      image,
      imageSecureUrl: image,
      imageWidth: 1200,
      imageHeight: 630,
      imageAlt: title,
      productPriceAmount: hasPrice ? String(priceNum) : null,
      productPriceCurrency: isoCurrency,
      productAvailability: availabilityOg,
      productBrand: brand,
      productCondition: "new"
    };

    const twitter = {
      card: "summary_large_image",
      title: ogTitleFull,
      description: shortDesc,
      image,
      imageAlt: title
    };

    const jsonLd = {
      "@context": "https://schema.org",
      "@type": "Product",
      name: title,
      description: shortDesc,
      image: images,
      sku: safeId,
      ...(category ? { category } : {}),
      brand: { "@type": "Brand", name: brand },
      offers: {
        "@type": "Offer",
        url: destinationUrl,
        priceCurrency: isoCurrency,
        ...(hasPrice ? { price: priceNum } : {}),
        availability: availabilitySchema,
        itemCondition: "https://schema.org/NewCondition",
        seller: { "@type": "Organization", name: sellerName }
      },
      ...(ratingNum > 0 && reviewCount > 0
        ? {
            aggregateRating: {
              "@type": "AggregateRating",
              ratingValue: Number(ratingNum.toFixed(1)),
              reviewCount
            }
          }
        : {})
    };

    const metaTagsHtml = [
      `<meta property="og:type" content="${escapeAttr(og.type)}">`,
      `<meta property="og:site_name" content="${escapeAttr(og.siteName)}">`,
      `<meta property="og:locale" content="${escapeAttr(og.locale)}">`,
      `<meta property="og:title" content="${escapeAttr(og.title)}">`,
      `<meta property="og:description" content="${escapeAttr(og.description)}">`,
      `<meta property="og:url" content="${escapeAttr(og.url)}">`,
      `<meta property="og:image" content="${escapeAttr(og.image)}">`,
      `<meta property="og:image:secure_url" content="${escapeAttr(og.imageSecureUrl)}">`,
      `<meta property="og:image:width" content="${og.imageWidth}">`,
      `<meta property="og:image:height" content="${og.imageHeight}">`,
      `<meta property="og:image:alt" content="${escapeAttr(og.imageAlt)}">`,
      hasPrice ? `<meta property="product:price:amount" content="${escapeAttr(og.productPriceAmount)}">` : "",
      `<meta property="product:price:currency" content="${escapeAttr(og.productPriceCurrency)}">`,
      `<meta property="product:availability" content="${escapeAttr(og.productAvailability)}">`,
      `<meta property="product:brand" content="${escapeAttr(og.productBrand)}">`,
      `<meta name="twitter:card" content="${escapeAttr(twitter.card)}">`,
      `<meta name="twitter:title" content="${escapeAttr(twitter.title)}">`,
      `<meta name="twitter:description" content="${escapeAttr(twitter.description)}">`,
      `<meta name="twitter:image" content="${escapeAttr(twitter.image)}">`,
      `<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, "\\u003c")}</script>`
    ]
      .filter(Boolean)
      .join("\n");

    const payload = {
      ok: true,
      id: safeId,
      ref: safeRef || null,
      lang: safeLang,
      sourceLang,
      autoTranslated,
      sourcePath,
      title,
      description: shortDesc,
      category,
      brand,
      sellerName,
      image,
      images,
      price: hasPrice ? priceNum : null,
      originalPrice: hasDiscount ? originalPriceNum : null,
      discountPercent: hasDiscount ? discountPercent : 0,
      currency: currencyRaw,
      isoCurrency,
      priceLabel,
      originalPriceLabel,
      inStock,
      stockLabel,
      rating: ratingNum > 0 ? Number(ratingNum.toFixed(1)) : null,
      reviewCount: reviewCount > 0 ? reviewCount : 0,
      soldCount: soldCount > 0 ? soldCount : 0,
      shareUrl,
      destinationUrl,
      shareText,
      seo: { og, twitter, jsonLd, metaTagsHtml },
      updatedAt: new Date().toISOString()
    };

    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Cache-Control", "public, s-maxage=120, stale-while-revalidate=600");
    if (req.method === "HEAD") return res.status(200).end();
    return res.status(200).json(payload);
  } catch (error) {
    console.error("Erreur api/share-meta :", error);
    return res.status(500).json({
      ok: false,
      error: "Internal server error",
      destinationUrl,
      shareUrl
    });
  }
}

function normalizeLang(rawLang) {
  const clean = String(rawLang || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
  return LANG_ALIASES[clean] || "fr";
}

function pickLocalizedField(product, lang, keys) {
  const tr = product?.translations?.[lang];
  if (tr && typeof tr === "object") {
    for (const k of keys) {
      if (tr[k]) return tr[k];
    }
  }
  for (const k of keys) {
    if (product?.[`${k}_${lang}`]) return product[`${k}_${lang}`];
  }
  for (const k of keys) {
    if (product?.[k]) return product[k];
  }
  return "";
}

async function autoTranslateText(text, sourceLang, targetLang, apiUrl) {
  if (!text || sourceLang === targetLang) return text;
  const cacheKey = `${sourceLang}:${targetLang}:${text}`;
  const cached = AUTO_TRANSLATE_CACHE.get(cacheKey);
  if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
    return cached.value;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2200);
  try {
    const response = await fetch(apiUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ q: text, source: sourceLang, target: targetLang, format: "text" }),
      signal: controller.signal
    });
    if (!response.ok) return text;
    const data = await response.json();
    const translated = cleanText(data?.translatedText || data?.text || "");
    if (translated) {
      AUTO_TRANSLATE_CACHE.set(cacheKey, { value: translated, ts: Date.now() });
      return translated;
    }
    return text;
  } catch {
    return text;
  } finally {
    clearTimeout(timer);
  }
}

function cleanText(str) {
  return String(str || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
}

async function fetchProductWithSource(dbUrl, id, secret) {
  const authQuery = secret ? `?auth=${encodeURIComponent(secret)}` : "";
  const paths = ["publications", "produits"];

  for (const sourcePath of paths) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    try {
      const response = await fetch(`${dbUrl}/${sourcePath}/${encodeURIComponent(id)}.json${authQuery}`, {
        signal: controller.signal
      });
      if (!response.ok) continue;
      const data = await response.json();
      if (data && typeof data === "object") {
        return { product: data, sourcePath };
      }
    } catch {
      // Essaie le chemin suivant
    } finally {
      clearTimeout(timer);
    }
  }
  return null;
}

function collectProductImages(product, siteUrl) {
  const candidates = [];
  if (product.image) candidates.push(product.image);
  if (product.imageUrl) candidates.push(product.imageUrl);
  if (product.photo) candidates.push(product.photo);
  if (product.preuveUrl) candidates.push(product.preuveUrl);
  if (Array.isArray(product.images)) candidates.push(...product.images);

  const unique = [];
  for (const item of candidates) {
    const normalized = normalizeImageUrl(item, siteUrl, true);
    if (normalized && !unique.includes(normalized)) {
      unique.push(normalized);
    }
    if (unique.length >= 5) break;
  }

  return unique.length > 0 ? unique : [`${siteUrl}/icon.png`];
}

function sanitizeSegment(val) {
  if (!val) return "";
  return String(val).trim().replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 80);
}

function normalizeImageUrl(rawUrl, siteUrl, allowNull = false) {
  const fallback = allowNull ? null : `${siteUrl}/icon.png`;
  if (!rawUrl || typeof rawUrl !== "string") return fallback;
  const trimmed = rawUrl.trim();
  if (/^https:\/\//i.test(trimmed)) return trimmed;
  if (/^http:\/\//i.test(trimmed)) return trimmed.replace(/^http:\/\//i, "https://");
  if (trimmed.startsWith("/")) return `${siteUrl}${trimmed}`;
  return fallback;
}

function buildDestinationUrl(siteUrl, id, ref, lang) {
  const url = new URL(`${siteUrl}/index.html`);
  url.searchParams.set("id", id);
  if (ref) url.searchParams.set("ref", ref);
  if (lang && lang !== "fr") url.searchParams.set("lang", lang);
  return url.toString();
}

function buildShareUrl(siteUrl, id, ref, lang) {
  const url = new URL(`${siteUrl}/api/share`);
  url.searchParams.set("id", id);
  if (ref) url.searchParams.set("ref", ref);
  if (lang && lang !== "fr") url.searchParams.set("lang", lang);
  return url.toString();
}

function escapeAttr(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
