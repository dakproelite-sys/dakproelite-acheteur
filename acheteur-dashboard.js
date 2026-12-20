import { ref, onValue, get, set, update } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-database.js";

/**
 * Architecture R2 + API Calcul Prix (tableau commandes & stats conservés, catalogue supprimé)
 */
const R2_BASE_URL = "https://pub-540cb77467cc4ec1b4a6326433f9bc00.r2.dev";
const CALCULATE_PRICE_API_URL = "https://dakpro-cj-backend-yei5.vercel.app/api/calculate-price";

const FALLBACK_IMAGE = "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='40' height='40' viewBox='0 0 24 24' fill='none' stroke='%23d4af37' stroke-width='1.5'><rect x='3' y='3' width='18' height='18' rx='2'/><path d='M21 16l-5-5-4 5-3-3-4 4'/><circle cx='8.5' cy='8.5' r='1.5'/></svg>";

/**
 * Construit l'URL publique R2 à partir d'une clé relative ou conserve une URL complète valide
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

/**
 * Extrait la meilleure source image (priorité à r2Key pour économiser Firebase)
 */
function getEntityImage(entity, fallback = FALLBACK_IMAGE) {
    if (!entity) return fallback;
    const candidate =
        entity.r2Key ||
        entity.imageKey ||
        entity.image ||
        entity.imageUrl ||
        (Array.isArray(entity.images) ? entity.images[0] : "");
    return resolveR2MediaUrl(candidate, fallback);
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
        console.warn("Repli calcul prix local (API indisponible) :", err);
        return null;
    }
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
    return new Intl.NumberFormat('fr-FR').format(Math.round(amount || 0)) + " FCFA";
}

/**
 * Initialisation du Tableau de Bord Acheteur pour DAKPROELITE
 * @param {HTMLElement} container - Élément DOM parent (#dashboard-container)
 * @param {Database} db - Instance Realtime Database
 * @param {Auth} auth - Instance Firebase Auth
 * @param {string} userId - UID de l'utilisateur connecté
 */
export function init(container, db, auth, userId) {
    const currentUid = userId || (auth && auth.currentUser ? auth.currentUser.uid : null);

    if (!container || !db) return;

    if (!currentUid) {
        container.innerHTML = `
            <div style="text-align: center; padding: 40px; color: #ff8585;">
                Veuillez vous connecter pour accéder à votre tableau de bord acheteur DAKPROELITE.
            </div>
        `;
        return;
    }

    container.innerHTML = `
        <style>
            .user-welcome-card {
                background: linear-gradient(135deg, #0a0d14 0%, #161b26 100%);
                border: 1px solid #2a2a32;
                border-radius: 12px;
                padding: 20px;
                margin-bottom: 20px;
                display: flex;
                align-items: center;
                justify-content: space-between;
            }
            .user-welcome-title {
                color: #d4af37;
                font-size: 20px;
                font-weight: bold;
            }
            .user-email-badge {
                color: #aaa;
                font-size: 13px;
                margin-top: 4px;
            }
            .stats-grid {
                display: grid;
                grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
                gap: 12px;
                margin-bottom: 25px;
            }
            .stat-card {
                background: #0a0d14;
                border: 1px solid #2a2a32;
                border-radius: 10px;
                padding: 15px;
                text-align: center;
                transition: 0.3s;
            }
            .stat-card:hover {
                border-color: #d4af37;
            }
            .stat-value {
                font-size: 20px;
                font-weight: bold;
                color: #d4af37;
                margin-top: 5px;
            }
            .stat-label {
                font-size: 12px;
                color: #aaa;
            }
            .section-title {
                color: #d4af37;
                font-size: 18px;
                margin: 25px 0 12px 0;
                border-bottom: 1px solid #222;
                padding-bottom: 8px;
                display: flex;
                justify-content: space-between;
                align-items: center;
            }
            .affiliation-box {
                background: #0a0d14;
                border: 1px solid #d4af37;
                border-radius: 10px;
                padding: 15px;
                margin-bottom: 25px;
            }
            .orders-list-table-container {
                width: 100%;
                overflow-x: auto;
            }
            .orders-list-table {
                width: 100%;
                border-collapse: collapse;
                margin-top: 10px;
                background: #0a0d14;
                border-radius: 8px;
                overflow: hidden;
                border: 1px solid #222;
                min-width: 650px;
            }
            .orders-list-table th, .orders-list-table td {
                padding: 12px;
                text-align: left;
                border-bottom: 1px solid #1a1a22;
                font-size: 13px;
                vertical-align: middle;
            }
            .orders-list-table th {
                background: #121620;
                color: #d4af37;
            }
            .item-preview-img {
                width: 40px;
                height: 40px;
                object-fit: cover;
                border-radius: 6px;
                border: 1px solid #333;
                margin-right: 8px;
            }
            .status-badge {
                padding: 4px 8px;
                border-radius: 4px;
                font-size: 11px;
                font-weight: bold;
                display: inline-block;
            }
            .status-payee { background: rgba(34, 197, 94, 0.2); color: #22c55e; }
            .status-attente { background: rgba(212, 175, 55, 0.2); color: #d4af37; }
            .status-livree { background: rgba(52, 152, 219, 0.2); color: #3498db; }
        </style>

        <!-- Carte de Bienvenue Utilisateur -->
        <div class="user-welcome-card">
            <div>
                <div class="user-welcome-title" id="welcomeUserName">Chargement du profil...</div>
                <div class="user-email-badge" id="welcomeUserEmail">...</div>
            </div>
            <div style="font-size: 28px;">🛒</div>
        </div>

        <!-- Section Lien d'Affiliation & Suivi -->
        <div class="affiliation-box">
            <div style="color: #d4af37; font-weight: bold; margin-bottom: 8px;">🔗 Votre Lien d'Affiliation & Trçage</div>
            <div style="font-size: 13px; color: #aaa; margin-bottom: 6px;">Partagez votre lien pour suivre vos commissions :</div>
            <div style="display: flex; gap: 10px; align-items: center;">
                <input type="text" id="affiliateLinkInput" readonly style="background: #12161f; border: 1px solid #333; color: #fff; padding: 8px; border-radius: 6px; width: 100%; font-size: 12px;" value="Chargement du lien...">
                <button id="copyAffiliateBtn" style="background: #d4af37; border: none; padding: 8px 15px; border-radius: 6px; font-weight: bold; cursor: pointer; color: #000;">Copier</button>
            </div>
            <div style="margin-top: 10px; font-size: 13px; color: #22c55e;" id="affiliateEarningsText">Commission tracée : 0 FCFA</div>
        </div>

        <!-- Statistiques Acheteur Calculées en Temps Réel -->
        <div class="stats-grid">
            <div class="stat-card">
                <div class="stat-label">Achetés Aujourd'hui</div>
                <div class="stat-value" id="statTodayCount">0</div>
            </div>
            <div class="stat-card">
                <div class="stat-label">Achetés Cette Semaine</div>
                <div class="stat-value" id="statWeekCount">0</div>
            </div>
            <div class="stat-card">
                <div class="stat-label">Achetés Ce Mois</div>
                <div class="stat-value" id="statMonthCount">0</div>
            </div>
            <div class="stat-card">
                <div class="stat-label">Total Dépensé (Validé)</div>
                <div class="stat-value" id="statTotalSpent">0 FCFA</div>
            </div>
            <div class="stat-card">
                <div class="stat-label">Paiements en Attente</div>
                <div class="stat-value" id="statPendingOrders" style="color: #d4af37;">0</div>
            </div>
        </div>

        <!-- Section Dernières Commandes / Livraisons -->
        <div class="section-title">
            <span>📦 Mes Commandes & Produits Achetés</span>
        </div>
        <div id="recentOrdersContainer" class="orders-list-table-container">
            <div style="color: #888; padding: 15px; text-align: center; background: #0a0d14; border-radius: 8px;">
                Chargement de vos commandes...
            </div>
        </div>
    `;

    // 1. CHARGEMENT DES INFOS DU PROFIL UTILISATEUR ET LIEN D'AFFILIATION
    const userProfileRef = ref(db, `users/${currentUid}`);
    onValue(userProfileRef, (snapshot) => {
        const nameEl = document.getElementById("welcomeUserName");
        const emailEl = document.getElementById("welcomeUserEmail");
        const affiliateInput = document.getElementById("affiliateLinkInput");

        if (snapshot.exists()) {
            const data = snapshot.val();
            const nom = data.nom || data.displayName || data.prenom || "Acheteur";
            if (nameEl) nameEl.textContent = `Bienvenue, ${nom} 👋`;
            if (emailEl) emailEl.textContent = data.email || (auth.currentUser ? auth.currentUser.email : "");

            const codeAff = data.codeAffiliation || data.affiliateCode || currentUid.substring(0, 8);
            const generatedLink = `${window.location.origin}/?ref=${codeAff}`;
            if (affiliateInput) affiliateInput.value = generatedLink;
        } else {
            if (nameEl) nameEl.textContent = `Bienvenue, ${auth.currentUser ? (auth.currentUser.displayName || 'Acheteur') : 'Acheteur'} 👋`;
            if (emailEl) emailEl.textContent = auth.currentUser ? auth.currentUser.email : "";
            if (affiliateInput) affiliateInput.value = `${window.location.origin}/?ref=${currentUid.substring(0, 8)}`;
        }
    });

    // Copie du lien d'affiliation au clic (évite les doublons d'écouteurs)
    if (!window.__dakproAffiliateCopyBound) {
        window.__dakproAffiliateCopyBound = true;
        document.addEventListener("click", (e) => {
            if (e.target && e.target.id === "copyAffiliateBtn") {
                const affiliateInput = document.getElementById("affiliateLinkInput");
                if (affiliateInput) {
                    navigator.clipboard.writeText(affiliateInput.value);
                    e.target.textContent = "Copié !";
                    setTimeout(() => { e.target.textContent = "Copier"; }, 2000);
                }
            }
        });
    }

    // Suivi des commissions d'affiliation
    const affiliationRef = ref(db, `commissions_affiliation`);
    onValue(affiliationRef, (snapshot) => {
        let totalCommissions = 0;
        if (snapshot.exists()) {
            const comms = snapshot.val();
            Object.values(comms).forEach(comm => {
                if (comm.affiliateUid === currentUid || comm.affilieUid === currentUid) {
                    totalCommissions += parseFloat(comm.montantCommission || comm.montant || 0);
                }
            });
        }
        const earningsText = document.getElementById("affiliateEarningsText");
        if (earningsText) earningsText.textContent = `Commission tracée : ${formatCFA(totalCommissions)}`;
    });

    // 2. ÉCOUTE ET CALCULS EN TEMPS RÉEL DES COMMANDES (`commandes/{userId}`)
    const ordersRef = ref(db, `commandes/${currentUid}`);
    onValue(ordersRef, (snapshot) => {
        let totalSpent = 0;
        let pendingCount = 0;

        let todayItemsCount = 0;
        let weekItemsCount = 0;
        let monthItemsCount = 0;

        const now = new Date();
        const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();

        const dayOfWeek = now.getDay();
        const distanceToMonday = (dayOfWeek === 0 ? 6 : dayOfWeek - 1);
        const startOfWeek = new Date(now.getFullYear(), now.getMonth(), now.getDate() - distanceToMonday).getTime();

        const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).getTime();

        const ordersContainer = document.getElementById("recentOrdersContainer");

        if (snapshot.exists()) {
            const orders = snapshot.val();
            const orderKeys = Object.keys(orders).reverse();

            let tableHTML = `
                <table class="orders-list-table">
                    <thead>
                        <tr>
                            <th>N° Commande</th>
                            <th>Produit(s)</th>
                            <th>Qté</th>
                            <th>Date</th>
                            <th>Montant</th>
                            <th>Statut Paiement</th>
                            <th>Livraison</th>
                        </tr>
                    </thead>
                    <tbody>
            `;

            orderKeys.forEach((orderId) => {
                const order = orders[orderId];
                const amount = parseFloat(order.montantTotal || order.total || 0);

                const statusPaiement = order.statut || "Payée";
                const statusLivraison = order.statutLivraison || "En préparation";

                const isPaymentPending = statusPaiement.toLowerCase().includes("attente");
                const isPending = isPaymentPending || statusLivraison.toLowerCase().includes("cours") || statusLivraison.toLowerCase().includes("préparation");

                if (isPaymentPending) {
                    pendingCount++;
                } else {
                    totalSpent += amount;
                }

                const orderTimestamp = order.date ? new Date(order.date).getTime() : 0;
                const dateStr = order.date ? new Date(order.date).toLocaleDateString("fr-FR") : "Récents";

                let productDisplay = "";
                let totalOrderQty = 0;

                if (order.articles) {
                    const articlesArr = Object.values(order.articles);

                    articlesArr.forEach((item) => {
                        const qty = parseInt(item.quantite || item.qty || 1, 10);
                        totalOrderQty += qty;

                        if (!isPaymentPending) {
                            if (orderTimestamp >= startOfToday) todayItemsCount += qty;
                            if (orderTimestamp >= startOfWeek) weekItemsCount += qty;
                            if (orderTimestamp >= startOfMonth) monthItemsCount += qty;
                        }
                    });

                    const firstItem = articlesArr[0];
                    const itemTitle = firstItem.nom || firstItem.titre || "Produit DAKPROELITE";
                    const itemImg = getEntityImage(firstItem, FALLBACK_IMAGE);

                    if (articlesArr.length > 1) {
                        productDisplay = `
                            <div style="display:flex; align-items:center;">
                                <img src="${escapeHTML(itemImg)}" class="item-preview-img" loading="lazy" onerror="this.src='${FALLBACK_IMAGE}';">
                                <div>
                                    <div style="font-weight:bold; color:#fff;">${escapeHTML(itemTitle)}</div>
                                    <div style="font-size:11px; color:#aaa;">+ ${articlesArr.length - 1} autre(s) produit(s)</div>
                                </div>
                            </div>
                        `;
                    } else {
                        productDisplay = `
                            <div style="display:flex; align-items:center;">
                                <img src="${escapeHTML(itemImg)}" class="item-preview-img" loading="lazy" onerror="this.src='${FALLBACK_IMAGE}';">
                                <span style="font-weight:bold; color:#fff;">${escapeHTML(itemTitle)}</span>
                            </div>
                        `;
                    }
                } else {
                    productDisplay = `<span style="color:#aaa;">Produit DAKPROELITE</span>`;
                    totalOrderQty = 1;
                }

                const badgePaiementClass = isPaymentPending ? "status-attente" : "status-payee";
                const displayPaiementText = isPaymentPending ? "Paiement en attente" : "Dépôt effectué";
                const badgeLivraisonClass = isPending ? "status-attente" : "status-livree";

                tableHTML += `
                    <tr>
                        <td style="font-weight:bold; color:#d4af37;">${escapeHTML(order.commandeId || orderId)}</td>
                        <td>${productDisplay}</td>
                        <td style="font-weight:bold; text-align:center;">${totalOrderQty}</td>
                        <td>${escapeHTML(dateStr)}</td>
                        <td style="color:#22c55e; font-weight:bold;">${formatCFA(amount)}</td>
                        <td><span class="status-badge ${badgePaiementClass}">${escapeHTML(displayPaiementText)}</span></td>
                        <td><span class="status-badge ${badgeLivraisonClass}">${escapeHTML(statusLivraison)}</span></td>
                    </tr>
                `;
            });

            tableHTML += `</tbody></table>`;
            if (ordersContainer) ordersContainer.innerHTML = tableHTML;
        } else {
            if (ordersContainer) {
                ordersContainer.innerHTML = `
                    <div style="color: #888; padding: 20px; text-align: center; background: #0a0d14; border-radius: 8px;">
                        Vous n'avez pas encore passé de commande sur DAKPROELITE.
                    </div>
                `;
            }
        }

        const statTodayEl = document.getElementById("statTodayCount");
        const statWeekEl = document.getElementById("statWeekCount");
        const statMonthEl = document.getElementById("statMonthCount");
        const statTotalSpentEl = document.getElementById("statTotalSpent");
        const statPendingEl = document.getElementById("statPendingOrders");

        if (statTodayEl) statTodayEl.textContent = todayItemsCount;
        if (statWeekEl) statWeekEl.textContent = weekItemsCount;
        if (statMonthEl) statMonthEl.textContent = monthItemsCount;
        if (statTotalSpentEl) statTotalSpentEl.textContent = formatCFA(totalSpent);
        if (statPendingEl) statPendingEl.textContent = pendingCount;
    });
}

/**
 * Fonction d'ajout au panier synchronisée dans `users/{userId}/gs/cart/{productId}` et `users/{userId}/panier/{productId}`
 * + calcul/validation des montants via l'API Vercel (`calculate-price`)
 */
export async function ajouterAuPanierDirect(productId, db, userId, btn, cachedProduct = null) {
    if (!userId) {
        alert("Veuillez vous connecter pour ajouter des articles au panier.");
        return;
    }

    try {
        if (btn) {
            btn.disabled = true;
            btn.textContent = "✔ Ajouté !";
            btn.style.background = "#22c55e";
            btn.style.color = "#fff";
        }

        let product = cachedProduct;
        if (!product) {
            const pubSnap = await get(ref(db, `publications/${productId}`));
            if (!pubSnap.exists()) {
                alert("Ce produit n'est plus disponible.");
                if (btn) {
                    btn.disabled = false;
                    btn.textContent = "🛒 Ajouter au panier";
                    btn.style.background = "#d4af37";
                    btn.style.color = "#000";
                }
                return;
            }
            product = pubSnap.val();
        }

        const priceNormal = parseFloat(product.prixNormal || product.prix || 0);
        const pricePromo = parseFloat(product.prixPromo || 0);
        let unitPrice = (pricePromo > 0 && pricePromo < priceNormal) ? pricePromo : priceNormal;
        const title = product.nom || product.titre || "Produit DAKPROELITE";
        const image = getEntityImage(product, "");

        const cartItemRef = ref(db, `users/${userId}/gs/cart/${productId}`);
        const currentItemSnap = await get(cartItemRef);

        let newQty = 1;
        if (currentItemSnap.exists()) {
            const currentData = currentItemSnap.val();
            newQty = (parseInt(currentData.quantite || currentData.qty || 0, 10)) + 1;
        }

        const apiCalc = await calculatePriceViaApi({
            productId,
            quantite: newQty,
            prixNormal: priceNormal,
            prixPromo: pricePromo,
            prixUnitaire: unitPrice,
            userId
        });

        let itemTotal = unitPrice * newQty;
        if (apiCalc && typeof apiCalc === "object") {
            const apiUnit = parseFloat(apiCalc.prixUnitaire ?? apiCalc.unitPrice ?? apiCalc.price ?? unitPrice);
            const apiTotal = parseFloat(apiCalc.total ?? apiCalc.montantTotal ?? apiCalc.calculatedTotal ?? NaN);
            if (!Number.isNaN(apiUnit) && apiUnit > 0) unitPrice = apiUnit;
            if (!Number.isNaN(apiTotal) && apiTotal >= 0) {
                itemTotal = apiTotal;
            } else {
                itemTotal = unitPrice * newQty;
            }
        }

        const itemPayload = {
            id: productId,
            nom: title,
            prixUnitaire: unitPrice,
            quantite: newQty,
            total: itemTotal,
            image: image,
            r2Key: product.r2Key || "",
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
            if (btn) {
                btn.disabled = false;
                btn.textContent = "🛒 Ajouter au panier";
                btn.style.background = "#d4af37";
                btn.style.color = "#000";
            }
        }, 1200);

    } catch (error) {
        console.error("Erreur lors de l'ajout au panier GS :", error);
        alert("Erreur lors de l'ajout au panier.");
        if (btn) {
            btn.disabled = false;
            btn.textContent = "🛒 Ajouter au panier";
            btn.style.background = "#d4af37";
            btn.style.color = "#000";
        }
    }
}
