import { ref, get, set, update } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-database.js";

const R2_BASE_URL = "https://pub-540cb77467cc4ec1b4a6326433f9bc00.r2.dev";
const R2_CATALOG_URL = `${R2_BASE_URL}/catalog/index.json`;
const CALCULATE_PRICE_API_URL = "https://dakpro-cj-backend-yei5.vercel.app/api/calculate-price";

const FALLBACK_IMAGE = "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='280' height='190' viewBox='0 0 24 24' fill='none' stroke='%23d4af37' stroke-width='1.5'><rect x='3' y='3' width='18' height='18' rx='2'/><path d='M21 16l-5-5-4 5-3-3-4 4'/><circle cx='8.5' cy='8.5' r='1.5'/></svg>";

/**
 * Résout une clé R2 ou une URL existante vers l'URL publique Cloudflare R2
 */
function resolveR2MediaUrl(source, fallback = FALLBACK_IMAGE) {
    if (!source) return fallback;
    const raw = String(source).trim();
    if (!raw) return fallback;
    if (raw.startsWith("data:") || raw.startsWith("blob:")) return raw;
    if (raw.startsWith(`${R2_BASE_URL}/`)) return raw;
    if (raw.startsWith("http://") || raw.startsWith("https://")) {
        const pubIndex = raw.indexOf("publications/");
        if (pubIndex !== -1) {
            return `${R2_BASE_URL}/${raw.slice(pubIndex).replace(/^\/+/, "")}`;
        }
        return raw;
    }
    return `${R2_BASE_URL}/${raw.replace(/^\/+/, "")}`;
}

function getProductImage(item, fallback = FALLBACK_IMAGE) {
    if (!item) return fallback;
    const candidate =
        item.r2Key ||
        item.imageKey ||
        item.image ||
        item.imageUrl ||
        (Array.isArray(item.images) ? item.images[0] : "");
    return resolveR2MediaUrl(candidate, fallback);
}

function getProductVideo(item) {
    if (!item) return "";
    const candidate = item.videoR2Key || item.video || item.videoUrl || "";
    if (!candidate) return "";
    return resolveR2MediaUrl(candidate, "");
}

/**
 * Helper d'échappement anti-XSS
 */
function escapeHTML(str) {
    return String(str ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}

/**
 * Formateur monétaire pour Franc CFA (FCFA)
 */
function formatCFA(amount) {
    const num = Number(amount) || 0;
    return new Intl.NumberFormat('fr-FR').format(Math.round(num)) + " FCFA";
}

/**
 * Appel sécurisé à l'API Vercel de calcul de prix (avec repli local)
 */
async function calculatePriceViaApi(payload) {
    try {
        const res = await fetch(CALCULATE_PRICE_API_URL, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload)
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return await res.json();
    } catch (err) {
        return null;
    }
}

/**
 * Normalise les produits reçus depuis R2 (objet ou tableau)
 */
function normalizeProductsMap(data) {
    const source = data?.items || data?.publications || data || {};
    const map = {};

    if (Array.isArray(source)) {
        source.forEach((item, index) => {
            if (!item) return;
            const id = String(item.id || item.pubId || index);
            map[id] = { id, ...item };
        });
    } else if (typeof source === "object") {
        Object.entries(source).forEach(([id, item]) => {
            if (!item) return;
            map[id] = { id, ...item };
        });
    }

    return map;
}

/**
 * Charge le catalogue depuis Cloudflare R2 (avec repli Firebase si absent)
 */
async function fetchCatalogProducts(db) {
    try {
        const cacheBust = Math.floor(Date.now() / 60000);
        const resp = await fetch(`${R2_CATALOG_URL}?t=${cacheBust}`, { cache: "no-store" });
        if (resp.ok) {
            const json = await resp.json();
            const map = normalizeProductsMap(json);
            if (Object.keys(map).length > 0) {
                window.__dakproCatalogCache = map;
                return map;
            }
        }
    } catch (err) {
        // Repli silencieux sur Firebase si catalog/index.json n'est pas encore généré sur R2
    }

    const pubSnap = await get(ref(db, "publications"));
    const fallbackMap = pubSnap.exists() ? normalizeProductsMap(pubSnap.val()) : {};
    window.__dakproCatalogCache = fallbackMap;
    return fallbackMap;
}

/**
 * Initialisation du catalogue produits dynamique pour DAKPROELITE
 */
export function init(container, db, auth, userId) {
    if (!container || !db) return;

    const currentUid = userId || (auth && auth.currentUser ? auth.currentUser.uid : null);

    container.innerHTML = `
        <style>
            .catalog-header {
                display: flex;
                justify-content: space-between;
                align-items: center;
                margin-bottom: 20px;
                border-bottom: 1px solid rgba(212, 175, 55, 0.3);
                padding-bottom: 12px;
            }
            .catalog-title { color: #d4af37; font-size: 20px; font-weight: bold; }

            .products-grid {
                display: grid;
                grid-template-columns: repeat(2, 1fr);
                gap: 12px;
                align-items: stretch;
            }

            @media (min-width: 600px) {
                .products-grid { grid-template-columns: repeat(3, 1fr); gap: 14px; }
            }
            @media (min-width: 1024px) {
                .products-grid { grid-template-columns: repeat(4, 1fr); gap: 16px; }
            }
            @media (min-width: 1600px) {
                .products-grid { grid-template-columns: repeat(6, 1fr); gap: 16px; }
            }

            .product-card {
                background: #0a0d14;
                border: 1px solid #222;
                border-radius: 10px;
                padding: 10px;
                display: flex;
                flex-direction: column;
                justify-content: space-between;
                transition: border-color 0.3s ease, transform 0.2s ease;
                height: 100%;
            }
            .product-card:hover {
                border-color: #d4af37;
                transform: translateY(-2px);
            }
            .media-wrapper {
                width: 100%;
                height: 160px;
                border-radius: 6px;
                background: #080b10;
                display: flex;
                align-items: center;
                justify-content: center;
                overflow: hidden;
                margin-bottom: 8px;
            }
            .product-img {
                width: 100%;
                height: 100%;
                object-fit: contain;
                display: block;
            }
            .product-video {
                width: 100%;
                height: 100%;
                object-fit: cover;
            }
            .product-info-body {
                flex: 1;
                display: flex;
                flex-direction: column;
                justify-content: space-between;
            }
            .product-title {
                font-size: 13px;
                font-weight: 700;
                color: #fff;
                margin-bottom: 4px;
                line-height: 1.2;
                word-break: break-word;
                display: -webkit-box;
                -webkit-line-clamp: 2;
                -webkit-box-orient: vertical;
                overflow: hidden;
            }
            .product-desc {
                font-size: 11px;
                color: #aaa;
                margin-bottom: 8px;
                line-height: 1.3;
                display: -webkit-box;
                -webkit-line-clamp: 2;
                -webkit-box-orient: vertical;
                overflow: hidden;
                white-space: pre-line;
            }
            .price-container {
                display: flex;
                align-items: center;
                gap: 6px;
                margin-bottom: 8px;
                flex-wrap: wrap;
            }
            .price-promo { color: #d4af37; font-weight: 800; font-size: 14px; }
            .price-normal { color: #777; font-size: 11px; text-decoration: line-through; }
            .badge-reduction { background: #ef4444; color: #fff; font-size: 9px; padding: 2px 4px; border-radius: 4px; font-weight: 700; }

            .card-actions { display: flex; gap: 6px; flex-direction: column; margin-top: auto; }
            .btn-view {
                width: 100%;
                background: #12161f;
                color: #d4af37;
                border: 1px solid #d4af37;
                padding: 7px;
                border-radius: 6px;
                font-weight: 700;
                cursor: pointer;
                font-size: 11px;
                transition: 0.2s;
            }
            .btn-view:hover { background: #d4af37; color: #000; }
            .btn-share {
                width: 100%;
                background: #1e293b;
                color: #38bdf8;
                border: 1px solid #38bdf8;
                padding: 6px;
                border-radius: 6px;
                font-weight: 700;
                cursor: pointer;
                font-size: 11px;
                transition: 0.2s;
            }
            .btn-share:hover { background: #38bdf8; color: #000; }
            .btn-order {
                width: 100%;
                background: #22c55e;
                color: #fff;
                border: none;
                padding: 8px;
                border-radius: 6px;
                font-weight: 800;
                cursor: pointer;
                font-size: 11px;
                transition: 0.2s;
            }
            .btn-order:hover { background: #16a34a; }

            .modal-overlay {
                position: fixed;
                top: 0; left: 0; width: 100%; height: 100%;
                background: rgba(0, 0, 0, 0.85);
                display: flex; justify-content: center; align-items: center;
                z-index: 10000; padding: 15px;
            }
            .modal-content {
                background: #0a0d14;
                border: 1px solid #d4af37;
                border-radius: 14px;
                padding: 20px;
                max-width: 520px;
                width: 100%;
                max-height: 90vh;
                overflow-y: auto;
            }
        </style>

        <div class="catalog-header">
            <div class="catalog-title">🛍️ Catalogue des Produits DAKPROÉLITE</div>
        </div>

        <div id="productsGrid" class="products-grid">
            <div style="color: #888; text-align: center; grid-column: 1/-1; padding: 40px;">
                Chargement des produits en cours...
            </div>
        </div>

        <div id="productModalContainer"></div>
    `;

    const renderGrid = (products) => {
        const gridContainer = document.getElementById("productsGrid");
        if (!gridContainer) return;

        const keys = Object.keys(products || {});
        if (keys.length === 0) {
            gridContainer.innerHTML = `<div style="color: #888; text-align: center; grid-column: 1/-1; padding: 40px;">Aucun produit disponible pour le moment.</div>`;
            return;
        }

        gridContainer.innerHTML = "";

        keys.forEach((pubId) => {
            const item = products[pubId];
            if (!item || item.actif === false) return;

            const prixNormal = parseFloat(item.prixNormal || item.prix || item.price || 0);
            const prixPromo = parseFloat(item.prixPromo || item.promoPrice || 0);

            const effectivePrice = (prixPromo > 0 && prixPromo < prixNormal) ? prixPromo : prixNormal;
            const isPromo = (prixPromo > 0 && prixPromo < prixNormal);
            const reduction = isPromo ? Math.round(((prixNormal - prixPromo) / prixNormal) * 100) : 0;

            const title = item.nom || item.titre || item.title || "Produit DAKPROÉLITE";
            const description = item.description || item.description_en || "Aucune description disponible.";
            const image = getProductImage(item, FALLBACK_IMAGE);
            const video = getProductVideo(item);

            const isVideo = Boolean(video) || /\.(mp4|webm|ogg)(\?|$)/i.test(image);
            const mediaSrc = video || image;

            const mediaHTML = isVideo && mediaSrc
                ? `<video src="${escapeHTML(mediaSrc)}" class="product-video" controls preload="metadata"></video>`
                : `<img src="${escapeHTML(image)}" alt="${escapeHTML(title)}" class="product-img" loading="lazy" onerror="this.onerror=null; this.src='${FALLBACK_IMAGE}';">`;

            const card = document.createElement("div");
            card.className = "product-card";
            card.innerHTML = `
                <div class="media-wrapper">
                    ${mediaHTML}
                </div>
                <div class="product-info-body">
                    <div>
                        <div class="product-title">${escapeHTML(title)}</div>
                        <div class="product-desc">${escapeHTML(description)}</div>
                    </div>
                    <div>
                        <div class="price-container">
                            <span class="price-promo">${formatCFA(effectivePrice)}</span>
                            ${isPromo ? `<span class="price-normal">${formatCFA(prixNormal)}</span> <span class="badge-reduction">-${reduction}%</span>` : ''}
                        </div>
                        <div class="card-actions">
                            <button class="btn-view" type="button">👁️ Aperçu</button>
                            <button class="btn-share" type="button">🔗 Lien Affiliation</button>
                            <button class="btn-order" type="button">🛒 Ajouter au Panier</button>
                        </div>
                    </div>
                </div>
            `;

            gridContainer.appendChild(card);

            card.querySelector(".btn-view")?.addEventListener("click", () => {
                afficherDetailsProduit(pubId, db, currentUid, item);
            });

            card.querySelector(".btn-share")?.addEventListener("click", () => {
                partagerLienAffilie(pubId, title, currentUid);
            });

            card.querySelector(".btn-order")?.addEventListener("click", (e) => {
                ajouterAuPanierGS(pubId, db, currentUid, item, e.currentTarget);
            });
        });
    };

    fetchCatalogProducts(db).then(renderGrid);
}

/**
 * Génère et copie le lien d'affiliation Serverless Vercel
 */
function partagerLienAffilie(pubId, title, currentUid) {
    const siteBase = "https://dakproelite-acheteur.vercel.app";
    const affiliateUrl = `${siteBase}/api/share?id=${encodeURIComponent(pubId)}${currentUid ? '&ref=' + encodeURIComponent(currentUid) : ''}`;

    if (navigator.clipboard && window.isSecureContext) {
        navigator.clipboard.writeText(affiliateUrl).then(() => {
            alert(`✅ Lien d'affiliation copié pour "${title}" !\n\nPartagez-le sur WhatsApp ou vos réseaux sociaux pour afficher l'aperçu dynamique du produit.\n\nLien : ${affiliateUrl}`);
        }).catch(() => {
            prompt("Copiez votre lien d'affiliation :", affiliateUrl);
        });
    } else {
        prompt("Copiez votre lien d'affiliation :", affiliateUrl);
    }
}

/**
 * Affichage complet dans la modale d'aperçu
 */
async function afficherDetailsProduit(productId, db, userId, cachedProduct = null) {
    let product = cachedProduct || window.__dakproCatalogCache?.[productId] || null;
    if (!product) {
        const pubSnap = await get(ref(db, `publications/${productId}`));
        if (!pubSnap.exists()) return alert("Produit introuvable dans la base de données.");
        product = pubSnap.val();
    }

    const prixNormal = parseFloat(product.prixNormal || product.prix || product.price || 0);
    const prixPromo = parseFloat(product.prixPromo || product.promoPrice || 0);
    const unitPrice = (prixPromo > 0 && prixPromo < prixNormal) ? prixPromo : prixNormal;
    const isPromo = (prixPromo > 0 && prixPromo < prixNormal);
    const reduction = isPromo ? Math.round(((prixNormal - prixPromo) / prixNormal) * 100) : 0;

    const title = product.nom || product.titre || product.title || "Produit DAKPROÉLITE";
    const description = product.description || product.description_en || "Aucune description détaillée disponible.";
    const image = getProductImage(product, FALLBACK_IMAGE);
    const vendeur = product.vendeurNom || "DAKPROÉLITE";
    const categorie = product.categorie || product.sousCategorie || "Général";

    const modalEl = document.getElementById("productModalContainer");
    modalEl.innerHTML = `
        <div class="modal-overlay">
            <div class="modal-content">
                <img src="${escapeHTML(image)}" alt="${escapeHTML(title)}" style="width:100%; height:220px; object-fit:contain; background:#080b10; border-radius:10px; margin-bottom:12px; border:1px solid #333;" onerror="this.onerror=null; this.src='${FALLBACK_IMAGE}';">

                <div style="font-size:11px; color:#38bdf8; font-weight:bold; margin-bottom:4px;">Catégorie : ${escapeHTML(categorie)}</div>
                <h2 style="color: #d4af37; margin-bottom: 8px; font-size: 18px;">${escapeHTML(title)}</h2>

                <div class="price-container" style="margin-bottom: 12px;">
                    <span class="price-promo" style="font-size: 18px;">${formatCFA(unitPrice)}</span>
                    ${isPromo ? `<span class="price-normal" style="font-size: 13px;">${formatCFA(prixNormal)}</span> <span class="badge-reduction">-${reduction}%</span>` : ''}
                </div>

                <div style="background:#12161f; padding:12px; border-radius:8px; border:1px solid #222; margin-bottom:15px;">
                    <div style="color:#888; font-size:11px; margin-bottom:6px;">Vendeur : <strong style="color:#fff;">${escapeHTML(vendeur)}</strong></div>
                    <h4 style="color:#fff; font-size:12px; margin-bottom:6px;">Description complète :</h4>
                    <p style="color:#ccc; font-size:13px; line-height:1.5; white-space:pre-line;">${escapeHTML(description)}</p>
                </div>

                <div style="display: flex; gap: 10px;">
                    <button class="btn-order" id="btn-modal-add" type="button" style="flex:1;">💳 SHOP NOW (Acheter)</button>
                    <button class="btn-view" id="btn-modal-close" type="button" style="background: #222; color: #fff; border-color:#444;">Fermer</button>
                </div>
            </div>
        </div>
    `;

    document.getElementById("btn-modal-add")?.addEventListener("click", (e) => {
        ajouterAuPanierGS(productId, db, userId, product, e.currentTarget);
    });

    document.getElementById("btn-modal-close")?.addEventListener("click", () => {
        modalEl.innerHTML = "";
    });
}

/**
 * Ajout au panier avec calcul/validation API et mise à jour synchronisée du total
 */
async function ajouterAuPanierGS(productId, db, userId, cachedProduct = null, triggerBtn = null) {
    if (!userId) {
        alert("Veuillez vous connecter pour commander sur DAKPROÉLITE.");
        return;
    }

    const btn = triggerBtn || document.getElementById("btn-modal-add");
    if (btn) {
        btn.disabled = true;
        btn.textContent = "✔ Ajouté !";
        btn.style.background = "#22c55e";
        btn.style.color = "#fff";
    }

    try {
        let product = cachedProduct || window.__dakproCatalogCache?.[productId] || null;
        if (!product) {
            const pubSnap = await get(ref(db, `publications/${productId}`));
            if (!pubSnap.exists()) return alert("Produit introuvable.");
            product = pubSnap.val();
        }

        const prixNormal = parseFloat(product.prixNormal || product.prix || product.price || 0);
        const prixPromo = parseFloat(product.prixPromo || product.promoPrice || 0);
        let unitPrice = (prixPromo > 0 && prixPromo < prixNormal) ? prixPromo : prixNormal;
        const title = product.nom || product.titre || product.title || "Produit DAKPROÉLITE";
        const image = getProductImage(product, "");

        const gsCartItemRef = ref(db, `users/${userId}/gs/cart/${productId}`);
        const currentItemSnap = await get(gsCartItemRef);

        let newQty = 1;
        if (currentItemSnap.exists()) {
            newQty = parseInt(currentItemSnap.val().quantite || currentItemSnap.val().qty || 0, 10) + 1;
        }

        const apiCalc = await calculatePriceViaApi({
            productId,
            quantite: newQty,
            prixNormal,
            prixPromo,
            prixUnitaire: unitPrice,
            userId
        });

        let itemTotal = unitPrice * newQty;
        if (apiCalc && typeof apiCalc === "object") {
            const apiUnit = parseFloat(apiCalc.prixUnitaire ?? apiCalc.unitPrice ?? apiCalc.price ?? unitPrice);
            const apiTotal = parseFloat(apiCalc.total ?? apiCalc.montantTotal ?? apiCalc.calculatedTotal ?? NaN);
            if (!Number.isNaN(apiUnit) && apiUnit > 0) unitPrice = apiUnit;
            itemTotal = (!Number.isNaN(apiTotal) && apiTotal >= 0) ? apiTotal : unitPrice * newQty;
        }

        const itemPayload = {
            id: productId,
            nom: title,
            quantite: newQty,
            prixUnitaire: unitPrice,
            total: itemTotal,
            image,
            r2Key: product.r2Key || "",
            devise: product.devise || "FCFA",
            dateAjout: Date.now()
        };

        const updates = {};
        updates[`users/${userId}/gs/cart/${productId}`] = itemPayload;
        updates[`users/${userId}/panier/${productId}`] = itemPayload;

        await update(ref(db), updates);

        const allGsCartSnap = await get(ref(db, `users/${userId}/gs/cart`));
        let globalTotal = 0;
        if (allGsCartSnap.exists()) {
            const items = allGsCartSnap.val();
            Object.values(items).forEach(item => {
                globalTotal += parseFloat(item.total || 0);
            });
        }

        await set(ref(db, `users/${userId}/gs/total`), globalTotal);

        setTimeout(() => {
            if (typeof window.chargerModule === 'function') {
                window.chargerModule('paiement');
            } else {
                const modalEl = document.getElementById("productModalContainer");
                if (modalEl) modalEl.innerHTML = "";
            }
        }, 600);

    } catch (error) {
        console.error("Erreur lors de l'ajout au panier :", error);
        alert("❌ Une erreur est survenue lors de l'ajout au panier.");
        if (btn) {
            btn.disabled = false;
            btn.textContent = "🛒 Ajouter au Panier";
            btn.style.background = "#22c55e";
            btn.style.color = "#fff";
        }
    }
}
