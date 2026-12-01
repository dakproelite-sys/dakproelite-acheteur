import {
    getDatabase,
    ref,
    onValue,
    update
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-database.js";

/* ============================================================
   MODULE ADMINISTRATEUR : GESTION CATALOGUE & ANALYTICS PRODUITS
   Fichier : admin-produits.js
============================================================ */

export async function init() {
    const container = document.getElementById('module-container');
    if (!container) return;

    const db = getDatabase();

    container.innerHTML = `
        <style>
            * { box-sizing: border-box; }
            .prd-container { color: #f5f5f7; font-family: system-ui, -apple-system, sans-serif; background: #0d0d11; padding: 16px; border-radius: 12px; width: 100%; }
            .prd-title { color: #ffcc00; font-size: 19px; font-weight: 900; text-transform: uppercase; margin-bottom: 18px; letter-spacing: 0.5px; border-left: 4px solid #ffcc00; padding-left: 10px; display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 10px; }

            /* KPIs & ANALYTICS */
            .kpi-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 12px; margin-bottom: 20px; }
            .kpi-card { background: #13131a; border: 1px solid #282836; border-radius: 10px; padding: 14px 10px; text-align: center; box-shadow: 0 4px 15px rgba(0,0,0,0.4); }
            .kpi-card-highlight { border-color: #ffcc00; box-shadow: 0 0 12px rgba(255, 204, 0, 0.12); }
            .kpi-val { font-size: 22px; font-weight: 900; color: #ffcc00; margin-top: 4px; }
            .kpi-lbl { font-size: 10px; color: #a1a1aa; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px; }

            /* BARRE DE CONTRÔLE, FILTRES & SÉLECTION */
            .prd-header { display: flex; flex-direction: column; gap: 12px; margin-bottom: 20px; background: #13131a; padding: 15px; border-radius: 10px; border: 1px solid #282836; }
            .prd-controls { display: grid; grid-template-columns: 2fr 1fr 1fr; gap: 10px; width: 100%; }
            @media (max-width: 768px) {
                .prd-controls { grid-template-columns: 1fr; }
            }
            .prd-input, .prd-select, .prd-textarea { width: 100%; background: #0d0d11; border: 1px solid #282836; color: #fff; padding: 10px 12px; border-radius: 8px; font-size: 13px; outline: none; }
            .prd-input:focus, .prd-select:focus, .prd-textarea:focus { border-color: #ffcc00; }

            /* BARRE D'OUTILS DE SÉLECTION ET SUPPRESSION */
            .prd-toolbar { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; justify-content: space-between; padding-top: 12px; border-top: 1px solid #282836; }
            .prd-toolbar-left, .prd-toolbar-right { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }

            .btn-mode-select { background: #1f2937; color: #ffcc00; border: 1.5px solid #ffcc00; padding: 9px 14px; border-radius: 8px; font-size: 12px; font-weight: 800; cursor: pointer; transition: 0.2s; }
            .btn-mode-select.active { background: #ffcc00; color: #000; }

            .btn-select-all { background: #1e293b; color: #38bdf8; border: 1px solid #38bdf8; padding: 8px 12px; border-radius: 8px; font-size: 12px; font-weight: 700; cursor: pointer; }
            .btn-del-selected { background: #dc2626; color: #fff; border: 1px solid #f87171; padding: 8px 14px; border-radius: 8px; font-size: 12px; font-weight: 800; cursor: pointer; }
            .btn-del-selected:disabled { opacity: 0.45; cursor: not-allowed; }

            .btn-danger-pub { background: rgba(168, 85, 247, 0.18); color: #e9d5ff; border: 1px solid #a855f7; padding: 8px 12px; border-radius: 8px; font-size: 12px; font-weight: 800; cursor: pointer; }
            .btn-danger-pub:hover { background: #9333ea; color: #fff; }
            .btn-danger-all { background: #991b1b; color: #fff; border: 1px solid #f87171; padding: 8px 12px; border-radius: 8px; font-size: 12px; font-weight: 800; cursor: pointer; }
            .btn-danger-all:hover { background: #dc2626; }

            /* SECTIONS PAR CATÉGORIE */
            .cat-sections-wrap { display: flex; flex-direction: column; gap: 18px; }
            .cat-section-box { background: #13131a; border: 1px solid #282836; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 18px rgba(0,0,0,0.45); }
            .cat-section-header { background: #181822; padding: 12px 15px; display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 10px; border-bottom: 1px solid #282836; }
            .cat-section-title-group { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
            .cat-checkbox { width: 18px; height: 18px; accent-color: #ffcc00; cursor: pointer; }
            .cat-section-name { font-size: 15px; font-weight: 900; color: #ffcc00; }
            .cat-section-count { background: #272738; color: #f5f5f7; padding: 3px 9px; border-radius: 999px; font-size: 11px; font-weight: 800; }
            .cat-section-actions { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
            .btn-cat-toggle { background: #232332; color: #d4d4d8; border: 1px solid #3f3f46; padding: 6px 10px; border-radius: 6px; font-size: 11px; font-weight: 700; cursor: pointer; }
            .btn-cat-delete { background: rgba(239, 68, 68, 0.16); color: #fca5a5; border: 1px solid #ef4444; padding: 6px 11px; border-radius: 6px; font-size: 11px; font-weight: 800; cursor: pointer; }
            .btn-cat-delete:hover { background: #ef4444; color: #fff; }

            /* GRILLE RESPONSIVE ANDROID / TABLETTE / ORDINATEUR */
            .prd-cards-grid { display: grid; grid-template-columns: repeat(1, minmax(0, 1fr)); gap: 12px; padding: 14px; }
            @media (min-width: 600px) {
                .prd-cards-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
            }
            @media (min-width: 960px) {
                .prd-cards-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
            }
            @media (min-width: 1280px) {
                .prd-cards-grid { grid-template-columns: repeat(4, minmax(0, 1fr)); }
            }

            .prd-item-card { background: #0d0d11; border: 1px solid #282836; border-radius: 10px; padding: 12px; display: flex; flex-direction: column; justify-content: space-between; gap: 10px; transition: border-color 0.2s, transform 0.15s; position: relative; }
            .prd-item-card:hover { border-color: #ffcc00; }
            .prd-item-card.selected-card { border: 2px solid #ffcc00; background: #17150d; }

            .prd-card-top { display: flex; gap: 12px; align-items: flex-start; }
            .prd-select-check { width: 20px; height: 20px; accent-color: #ffcc00; cursor: pointer; flex-shrink: 0; margin-top: 2px; }
            .prd-thumb { width: 74px; height: 74px; border-radius: 8px; object-fit: cover; background: #1c1c24; border: 1px solid #2e2e3e; flex-shrink: 0; }
            .prd-info { flex: 1; min-width: 0; }
            .prd-name { font-size: 13px; font-weight: 800; color: #ffffff; line-height: 1.3; margin-bottom: 4px; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
            .prd-price { font-size: 14px; font-weight: 900; color: #ffcc00; }
            .prd-id { font-size: 10px; color: #71717a; margin-top: 2px; word-break: break-all; }

            .prd-meta-row { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; justify-content: space-between; font-size: 11px; color: #a1a1aa; border-top: 1px solid #1e1e2a; padding-top: 8px; }
            .source-tag { background: #1e1b2e; color: #c4b5fd; border: 1px solid #4c1d95; padding: 2px 6px; border-radius: 4px; font-size: 10px; font-weight: 700; }
            .status-badge { padding: 3px 7px; border-radius: 4px; font-size: 10px; font-weight: 800; text-transform: uppercase; }
            .status-actif { background: rgba(16, 185, 129, 0.2); color: #10b981; border: 1px solid #10b981; }
            .status-masque { background: rgba(239, 68, 68, 0.2); color: #ef4444; border: 1px solid #ef4444; }
            .status-rupture { background: rgba(255, 204, 0, 0.2); color: #ffcc00; border: 1px solid #ffcc00; }

            .prd-card-actions { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }
            .btn-act { padding: 7px 6px; border-radius: 6px; font-size: 11px; font-weight: 800; border: none; cursor: pointer; text-align: center; transition: 0.15s; }
            .btn-act:hover { opacity: 0.88; }
            .btn-edit { background: #eab308; color: #000; }
            .btn-toggle { background: #2563eb; color: #fff; }
            .btn-del { background: rgba(239, 68, 68, 0.2); color: #f87171; border: 1px solid #ef4444; }
            .btn-del:hover { background: #ef4444; color: #fff; }

            /* MODALE D'ÉDITION DIRECTE */
            .prd-modal-backdrop { display: none; position: fixed; inset: 0; background: rgba(0, 0, 0, 0.85); z-index: 99999; align-items: center; justify-content: center; padding: 15px; }
            .prd-modal-backdrop.open { display: flex; }
            .prd-modal-card { background: #13131a; border: 1px solid #ffcc00; border-radius: 12px; width: 100%; max-width: 520px; padding: 20px; max-height: 90vh; overflow-y: auto; }
            .prd-modal-title { font-size: 16px; font-weight: 900; color: #ffcc00; margin-bottom: 14px; }
            .prd-field { display: flex; flex-direction: column; gap: 5px; margin-bottom: 12px; }
            .prd-field label { font-size: 11px; font-weight: 700; color: #a1a1aa; text-transform: uppercase; }
            .prd-modal-actions { display: flex; justify-content: flex-end; gap: 10px; margin-top: 15px; }
            .btn-save-edit { background: #16a34a; color: #fff; border: none; padding: 9px 16px; border-radius: 6px; font-weight: 800; cursor: pointer; }
            .btn-cancel-edit { background: #27272a; color: #f5f5f7; border: 1px solid #3f3f46; padding: 9px 14px; border-radius: 6px; font-weight: 700; cursor: pointer; }
        </style>

        <div class="prd-container">
            <div class="prd-title">
                <span>📦 Gestion Catalogue & Publications (Temps Réel)</span>
                <span id="selection-status-pill" style="font-size:12px; color:#a1a1aa; text-transform:none;">Mode normal</span>
            </div>

            <!-- DASHBOARD ANALYTIQUE -->
            <div class="kpi-grid">
                <div class="kpi-card kpi-card-highlight">
                    <div class="kpi-lbl">Total Articles</div>
                    <div class="kpi-val" id="stat-total-published">0</div>
                </div>
                <div class="kpi-card kpi-card-highlight">
                    <div class="kpi-lbl">Dans /publications</div>
                    <div class="kpi-val" id="stat-in-publications" style="color: #c084fc;">0</div>
                </div>
                <div class="kpi-card kpi-card-highlight">
                    <div class="kpi-lbl">Unités Vendues</div>
                    <div class="kpi-val" id="stat-total-sold" style="color: #10b981;">0</div>
                </div>
                <div class="kpi-card kpi-card-highlight">
                    <div class="kpi-lbl">Rupture / Masqués</div>
                    <div class="kpi-val" id="stat-out-hidden" style="color: #f87171;">0</div>
                </div>
            </div>

            <!-- RECHERCHE, FILTRES & BARRE D'ACTION -->
            <div class="prd-header">
                <div class="prd-controls">
                    <input type="text" id="prd-search" class="prd-input" placeholder="🔍 Rechercher par nom, description, catégorie ou ID...">
                    <select id="prd-category-filter" class="prd-select">
                        <option value="all">Toutes les catégories</option>
                    </select>
                    <select id="prd-status-filter" class="prd-select">
                        <option value="all">Tous les statuts</option>
                        <option value="actif">En vente (Actifs)</option>
                        <option value="rupture">En rupture de stock</option>
                        <option value="masque">Masqués / Inactifs</option>
                    </select>
                </div>

                <div class="prd-toolbar">
                    <div class="prd-toolbar-left">
                        <button type="button" id="btn-toggle-selection-mode" class="btn-mode-select">☑️ Activer la sélection</button>
                        <button type="button" id="btn-select-all-visible" class="btn-select-all" style="display:none;">Tout sélectionner (0)</button>
                        <button type="button" id="btn-delete-selected" class="btn-del-selected" style="display:none;" disabled>🗑️ Supprimer la sélection (0)</button>
                    </div>
                    <div class="prd-toolbar-right">
                        <button type="button" id="btn-delete-all-publications" class="btn-danger-pub">🧹 Vider tout /publications</button>
                        <button type="button" id="btn-delete-entire-catalog" class="btn-danger-all">🗑️ Supprimer TOUT le catalogue</button>
                    </div>
                </div>
            </div>

            <!-- LISTE DES PRODUITS ORGANISÉE CATÉGORIE PAR CATÉGORIE -->
            <div id="cat-sections-container" class="cat-sections-wrap">
                <div style="text-align: center; color: #ffcc00; padding: 25px; background:#13131a; border-radius:12px;">
                    Chargement en temps réel des articles et catégories...
                </div>
            </div>
        </div>

        <!-- MODALE DE MODIFICATION DIRECTE -->
        <div class="prd-modal-backdrop" id="prd-edit-modal">
            <div class="prd-modal-card">
                <div class="prd-modal-title">✏️ Modifier l'Article dans Firebase</div>
                <input type="hidden" id="prd-edit-id">

                <div class="prd-field">
                    <label>Nom du produit</label>
                    <input type="text" id="prd-edit-nom" class="prd-input">
                </div>

                <div class="prd-field">
                    <label>Catégorie</label>
                    <input type="text" id="prd-edit-categorie" class="prd-input" list="prd-edit-cat-datalist">
                    <datalist id="prd-edit-cat-datalist"></datalist>
                </div>

                <div class="prd-field">
                    <label>Prix (FCFA)</label>
                    <input type="number" id="prd-edit-prix" class="prd-input" step="0.01">
                </div>

                <div class="prd-field">
                    <label>Prix Promo (Optionnel)</label>
                    <input type="number" id="prd-edit-promo" class="prd-input" step="0.01">
                </div>

                <div class="prd-field">
                    <label>Stock</label>
                    <input type="number" id="prd-edit-stock" class="prd-input">
                </div>

                <div class="prd-field">
                    <label>Description</label>
                    <textarea id="prd-edit-description" class="prd-textarea" rows="4"></textarea>
                </div>

                <div class="prd-modal-actions">
                    <button type="button" id="prd-cancel-edit" class="btn-cancel-edit">Annuler</button>
                    <button type="button" id="prd-save-edit" class="btn-save-edit">💾 Enregistrer</button>
                </div>
            </div>
        </div>
    `;

    const sectionsContainer = document.getElementById('cat-sections-container');
    const searchInput = document.getElementById('prd-search');
    const categoryFilter = document.getElementById('prd-category-filter');
    const statusFilter = document.getElementById('prd-status-filter');

    const toggleSelectionBtn = document.getElementById('btn-toggle-selection-mode');
    const selectAllVisibleBtn = document.getElementById('btn-select-all-visible');
    const deleteSelectedBtn = document.getElementById('btn-delete-selected');
    const deleteAllPubBtn = document.getElementById('btn-delete-all-publications');
    const deleteEntireCatalogBtn = document.getElementById('btn-delete-entire-catalog');
    const selectionStatusPill = document.getElementById('selection-status-pill');

    const editModal = document.getElementById('prd-edit-modal');
    const editIdInput = document.getElementById('prd-edit-id');
    const editNomInput = document.getElementById('prd-edit-nom');
    const editCatInput = document.getElementById('prd-edit-categorie');
    const editCatDatalist = document.getElementById('prd-edit-cat-datalist');
    const editPrixInput = document.getElementById('prd-edit-prix');
    const editPromoInput = document.getElementById('prd-edit-promo');
    const editStockInput = document.getElementById('prd-edit-stock');
    const editDescInput = document.getElementById('prd-edit-description');
    const cancelEditBtn = document.getElementById('prd-cancel-edit');
    const saveEditBtn = document.getElementById('prd-save-edit');

    let productsData = {};
    let publicationsData = {};
    let allProductsData = {};
    let selectionMode = false;
    const selectedIds = new Set();
    const collapsedCategories = new Set();

    function getItemCategory(item) {
        return String(item.categorie || item.sousCategorie || item.categoryName || item.category || 'Général').trim() || 'Général';
    }

    function escapeHtml(str) {
        return String(str ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function escapeAttr(str) {
        return String(str ?? '').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }

    function getEffectiveStatus(item) {
        const rawStatus = String(item.statut || '').toLowerCase();
        const stock = item.stock !== undefined && item.stock !== null ? parseInt(item.stock, 10) : null;
        const isInactive = rawStatus === 'masque' || rawStatus === 'inactif' || item.actif === false;

        if (isInactive) return 'masque';
        if (rawStatus === 'rupture' || (stock !== null && stock <= 0)) return 'rupture';
        return 'actif';
    }

    function getFilteredEntries() {
        const query = searchInput.value.toLowerCase().trim();
        const catVal = categoryFilter.value;
        const filterVal = statusFilter.value;

        return Object.entries(allProductsData).filter(([prodId, item]) => {
            if (!item || typeof item !== 'object') return false;
            const name = String(item.nom || item.titre || item.name || '').toLowerCase();
            const description = String(item.description || '').toLowerCase();
            const category = getItemCategory(item);
            const effectiveStatus = getEffectiveStatus(item);

            if (query) {
                const match = name.includes(query) ||
                    prodId.toLowerCase().includes(query) ||
                    description.includes(query) ||
                    category.toLowerCase().includes(query);
                if (!match) return false;
            }
            if (catVal !== 'all' && category !== catVal) return false;
            if (filterVal !== 'all' && effectiveStatus !== filterVal) return false;
            return true;
        });
    }

    function syncCategoryFilterOptions(data) {
        const categoriesSet = new Set();
        Object.values(data).forEach(item => {
            if (item && typeof item === 'object') {
                categoriesSet.add(getItemCategory(item));
            }
        });
        const sortedCats = Array.from(categoriesSet).sort((a, b) => a.localeCompare(b, 'fr'));

        const currentVal = categoryFilter.value;
        categoryFilter.innerHTML = `<option value="all">Toutes les catégories (${sortedCats.length})</option>` +
            sortedCats.map(cat => `<option value="${escapeAttr(cat)}">${escapeHtml(cat)}</option>`).join('');
        if ([...categoryFilter.options].some(o => o.value === currentVal)) {
            categoryFilter.value = currentVal;
        }

        if (editCatDatalist) {
            editCatDatalist.innerHTML = sortedCats.map(cat => `<option value="${escapeAttr(cat)}"></option>`).join('');
        }
    }

    function updateSelectionToolbar(visibleEntries) {
        for (const id of Array.from(selectedIds)) {
            if (!allProductsData[id]) selectedIds.delete(id);
        }

        const totalSelected = selectedIds.size;
        const visibleCount = visibleEntries.length;
        const allVisibleChecked = visibleCount > 0 && visibleEntries.every(([id]) => selectedIds.has(id));

        if (selectionMode) {
            toggleSelectionBtn.classList.add('active');
            toggleSelectionBtn.textContent = '✅ Sélection activée (Quitter)';
            selectAllVisibleBtn.style.display = 'inline-block';
            deleteSelectedBtn.style.display = 'inline-block';
            selectAllVisibleBtn.textContent = allVisibleChecked
                ? `Tout désélectionner (${visibleCount})`
                : `Tout sélectionner (${visibleCount})`;
            deleteSelectedBtn.textContent = `🗑️ Supprimer la sélection (${totalSelected})`;
            deleteSelectedBtn.disabled = totalSelected === 0;
            selectionStatusPill.textContent = `${totalSelected} article(s) sélectionné(s)`;
            selectionStatusPill.style.color = '#ffcc00';
        } else {
            toggleSelectionBtn.classList.remove('active');
            toggleSelectionBtn.textContent = '☑️ Activer la sélection';
            selectAllVisibleBtn.style.display = 'none';
            deleteSelectedBtn.style.display = 'none';
            selectionStatusPill.textContent = 'Mode normal';
            selectionStatusPill.style.color = '#a1a1aa';
        }
    }

    function updateStatistics(data) {
        const prods = Object.values(data).filter(v => v && typeof v === 'object');
        let totalSold = 0;
        let outOrHiddenCount = 0;

        prods.forEach(item => {
            totalSold += parseInt(item.nombreVentes || item.quantiteVendue || item.vendus || 0, 10);
            const status = getEffectiveStatus(item);
            if (status === 'rupture' || status === 'masque') outOrHiddenCount++;
        });

        document.getElementById('stat-total-published').innerText = prods.length;
        document.getElementById('stat-in-publications').innerText = Object.keys(publicationsData).length;
        document.getElementById('stat-total-sold').innerText = totalSold.toLocaleString();
        document.getElementById('stat-out-hidden').innerText = outOrHiddenCount;
    }

    function renderByCategory() {
        const visibleEntries = getFilteredEntries();
        updateSelectionToolbar(visibleEntries);

        if (visibleEntries.length === 0) {
            sectionsContainer.innerHTML = `
                <div style="text-align: center; color: #a1a1aa; padding: 25px; background:#13131a; border-radius:12px; border:1px solid #282836;">
                    Aucun produit trouvé dans cette vue.
                </div>`;
            return;
        }

        // Regroupement catégorie par catégorie
        const grouped = new Map();
        visibleEntries.forEach(([prodId, item]) => {
            const cat = getItemCategory(item);
            if (!grouped.has(cat)) grouped.set(cat, []);
            grouped.get(cat).push([prodId, item]);
        });

        const sortedCategories = Array.from(grouped.keys()).sort((a, b) => a.localeCompare(b, 'fr'));

        sectionsContainer.innerHTML = sortedCategories.map(cat => {
            const items = grouped.get(cat);
            const isCollapsed = collapsedCategories.has(cat);
            const allCatSelected = items.every(([id]) => selectedIds.has(id));

            const cardsHtml = isCollapsed ? '' : `
                <div class="prd-cards-grid">
                    ${items.map(([prodId, item]) => {
                        const name = item.nom || item.titre || item.name || 'Produit sans titre';
                        const effectiveStatus = getEffectiveStatus(item);
                        const stock = item.stock !== undefined ? item.stock : 'N/A';
                        const vendus = item.nombreVentes || item.quantiteVendue || item.vendus || 0;
                        const prix = item.prixPromo || item.prix || item.price || 0;
                        const devise = item.devise || 'FCFA';
                        const isChecked = selectedIds.has(prodId);

                        let img = item.image || item.imageUrl || item.mediaUrl || '';
                        if (!img && Array.isArray(item.images) && item.images.length > 0) img = item.images[0];
                        if (!img) img = 'https://via.placeholder.com/120?text=Sans+Image';

                        let badgeClass = 'status-actif';
                        let badgeText = '✅ En vente';
                        if (effectiveStatus === 'masque') {
                            badgeClass = 'status-masque';
                            badgeText = '🚫 Masqué';
                        } else if (effectiveStatus === 'rupture') {
                            badgeClass = 'status-rupture';
                            badgeText = '⚠️ Rupture';
                        }

                        const inPub = Boolean(publicationsData[prodId]);
                        const inProd = Boolean(productsData[prodId]);
                        const sourceLabel = inPub && inProd ? 'Pub + Catalogue' : (inPub ? 'Publications' : 'Produits');

                        return `
                            <div class="prd-item-card ${isChecked ? 'selected-card' : ''}" data-card-id="${escapeAttr(prodId)}">
                                <div class="prd-card-top">
                                    ${selectionMode ? `<input type="checkbox" class="prd-select-check" data-check-id="${escapeAttr(prodId)}" ${isChecked ? 'checked' : ''}>` : ''}
                                    <img src="${escapeAttr(img)}" class="prd-thumb" loading="lazy" onerror="this.src='https://via.placeholder.com/120?text=Erreur'" alt="Aperçu">
                                    <div class="prd-info">
                                        <div class="prd-name">${escapeHtml(name)}</div>
                                        <div class="prd-price">${parseFloat(prix || 0).toLocaleString()} ${escapeHtml(devise)}</div>
                                        <div class="prd-id">ID: ${escapeHtml(prodId)}</div>
                                    </div>
                                </div>

                                <div class="prd-meta-row">
                                    <span class="source-tag">${sourceLabel}</span>
                                    <span>Stock: <strong>${escapeHtml(stock)}</strong> • Vendus: <strong style="color:#10b981;">${escapeHtml(vendus)}</strong></span>
                                    <span class="status-badge ${badgeClass}">${badgeText}</span>
                                </div>

                                <div class="prd-card-actions">
                                    <button type="button" class="btn-act btn-edit" data-action="edit" data-id="${escapeAttr(prodId)}">✏️ Modifier</button>
                                    <button type="button" class="btn-act btn-toggle" data-action="toggle" data-id="${escapeAttr(prodId)}" data-status="${effectiveStatus}">
                                        ${effectiveStatus === 'masque' ? '👁️ Activer' : '🚫 Masquer'}
                                    </button>
                                    <button type="button" class="btn-act btn-del" data-action="delete" data-id="${escapeAttr(prodId)}">🗑️ Supprimer</button>
                                </div>
                            </div>
                        `;
                    }).join('')}
                </div>
            `;

            return `
                <div class="cat-section-box" data-cat-box="${escapeAttr(cat)}">
                    <div class="cat-section-header">
                        <div class="cat-section-title-group">
                            ${selectionMode ? `<input type="checkbox" class="cat-checkbox" data-cat-check="${escapeAttr(cat)}" ${allCatSelected ? 'checked' : ''} title="Sélectionner toute la catégorie">` : ''}
                            <span class="cat-section-name">📁 ${escapeHtml(cat)}</span>
                            <span class="cat-section-count">${items.length} article(s)</span>
                        </div>
                        <div class="cat-section-actions">
                            <button type="button" class="btn-cat-toggle" data-cat-toggle="${escapeAttr(cat)}">
                                ${isCollapsed ? '➕ Afficher' : '➖ Réduire'}
                            </button>
                            <button type="button" class="btn-cat-delete" data-cat-delete="${escapeAttr(cat)}">
                                🗑️ Supprimer cette catégorie (${items.length})
                            </button>
                        </div>
                    </div>
                    ${cardsHtml}
                </div>
            `;
        }).join('');
    }

    const mergeData = () => {
        allProductsData = { ...publicationsData, ...productsData };
        syncCategoryFilterOptions(allProductsData);
        updateStatistics(allProductsData);
        renderByCategory();
    };

    onValue(ref(db, 'produits'), (snapshot) => {
        productsData = snapshot.exists() ? snapshot.val() : {};
        mergeData();
    });

    onValue(ref(db, 'publications'), (snapshot) => {
        publicationsData = snapshot.exists() ? snapshot.val() : {};
        mergeData();
    });

    searchInput.addEventListener('input', renderByCategory);
    categoryFilter.addEventListener('change', renderByCategory);
    statusFilter.addEventListener('change', renderByCategory);

    // ACTIVER / DÉSACTIVER LE MODE SÉLECTION
    toggleSelectionBtn.addEventListener('click', () => {
        selectionMode = !selectionMode;
        if (!selectionMode) {
            selectedIds.clear();
        }
        renderByCategory();
    });

    // TOUT SÉLECTIONNER / TOUT DÉSÉLECTIONNER (LES ARTICLES AFFICHÉS)
    selectAllVisibleBtn.addEventListener('click', () => {
        const visibleEntries = getFilteredEntries();
        const allChecked = visibleEntries.length > 0 && visibleEntries.every(([id]) => selectedIds.has(id));
        if (allChecked) {
            visibleEntries.forEach(([id]) => selectedIds.delete(id));
        } else {
            visibleEntries.forEach(([id]) => selectedIds.add(id));
        }
        renderByCategory();
    });

    // SUPPRIMER LA SÉLECTION COCHÉE
    deleteSelectedBtn.addEventListener('click', async () => {
        const idsToDelete = Array.from(selectedIds);
        if (idsToDelete.length === 0) return;

        if (!confirm(
            `⚠️ Supprimer les ${idsToDelete.length} article(s) sélectionné(s) ?\n\n` +
            `Ils seront retirés définitivement de /publications et /produits.`
        )) {
            return;
        }

        const updates = {};
        idsToDelete.forEach(prodId => {
            if (publicationsData[prodId]) updates[`publications/${prodId}`] = null;
            if (productsData[prodId]) updates[`produits/${prodId}`] = null;
        });

        try {
            await update(ref(db), updates);
            selectedIds.clear();
            alert(`✅ ${idsToDelete.length} article(s) supprimé(s) avec succès.`);
        } catch (err) {
            alert("❌ Erreur lors de la suppression groupée : " + err.message);
        }
    });

    // VIDER UNIQUEMENT /publications
    deleteAllPubBtn.addEventListener('click', async () => {
        const pubCount = Object.keys(publicationsData).length;
        if (pubCount === 0) {
            return alert("ℹ️ Le dossier /publications est déjà vide.");
        }
        if (!confirm(
            `⚠️ Supprimer TOUS les ${pubCount} article(s) présents dans /publications ?\n\n` +
            `Les articles uniquement dans /produits seront conservés.`
        )) {
            return;
        }

        try {
            await update(ref(db), { publications: null });
            selectedIds.clear();
            alert("✅ Tous les articles de /publications ont été supprimés.");
        } catch (err) {
            alert("❌ Erreur lors de la suppression de /publications : " + err.message);
        }
    });

    // SUPPRIMER TOUT LE CATALOGUE (/publications + /produits)
    deleteEntireCatalogBtn.addEventListener('click', async () => {
        const totalCount = Object.keys(allProductsData).length;
        if (totalCount === 0) {
            return alert("ℹ️ Le catalogue est déjà vide.");
        }

        if (!confirm(
            `⚠️ ATTENTION : Vous allez supprimer TOUT le catalogue (${totalCount} article(s) dans /publications et /produits).\n\n` +
            `Continuer ?`
        )) {
            return;
        }
        if (!confirm("🚨 DERNIÈRE CONFIRMATION : Tout effacer définitivement ?")) {
            return;
        }

        try {
            await update(ref(db), { publications: null, produits: null });
            selectedIds.clear();
            alert("✅ Tout le catalogue a été supprimé définitivement.");
        } catch (err) {
            alert("❌ Erreur lors de l'effacement total : " + err.message);
        }
    });

    // GESTION DES CLICS DANS LES SECTIONS DE CATÉGORIES ET CARTES
    sectionsContainer.addEventListener('change', (e) => {
        const itemCheckbox = e.target.closest('.prd-select-check');
        if (itemCheckbox) {
            const id = itemCheckbox.getAttribute('data-check-id');
            if (itemCheckbox.checked) selectedIds.add(id);
            else selectedIds.delete(id);
            renderByCategory();
            return;
        }

        const catCheckbox = e.target.closest('.cat-checkbox');
        if (catCheckbox) {
            const cat = catCheckbox.getAttribute('data-cat-check');
            const visibleEntries = getFilteredEntries().filter(([, item]) => getItemCategory(item) === cat);
            if (catCheckbox.checked) {
                visibleEntries.forEach(([id]) => selectedIds.add(id));
            } else {
                visibleEntries.forEach(([id]) => selectedIds.delete(id));
            }
            renderByCategory();
        }
    });

    sectionsContainer.addEventListener('click', async (e) => {
        // Réduire / Afficher une catégorie
        const toggleCatBtn = e.target.closest('[data-cat-toggle]');
        if (toggleCatBtn) {
            const cat = toggleCatBtn.getAttribute('data-cat-toggle');
            if (collapsedCategories.has(cat)) collapsedCategories.delete(cat);
            else collapsedCategories.add(cat);
            renderByCategory();
            return;
        }

        // Supprimer uniquement une catégorie précise (les autres restent intactes)
        const deleteCatBtn = e.target.closest('[data-cat-delete]');
        if (deleteCatBtn) {
            const cat = deleteCatBtn.getAttribute('data-cat-delete');
            const matchingIds = Object.keys(allProductsData).filter(
                id => getItemCategory(allProductsData[id] || {}) === cat
            );
            if (matchingIds.length === 0) return;

            if (!confirm(
                `⚠️ Supprimer uniquement la catégorie "${cat}" ?\n\n` +
                `Les ${matchingIds.length} produit(s) de cette catégorie seront supprimés. Toutes les autres catégories resteront en place.`
            )) {
                return;
            }

            const updates = {};
            matchingIds.forEach(prodId => {
                if (publicationsData[prodId]) updates[`publications/${prodId}`] = null;
                if (productsData[prodId]) updates[`produits/${prodId}`] = null;
                selectedIds.delete(prodId);
            });

            try {
                await update(ref(db), updates);
                if (categoryFilter.value === cat) categoryFilter.value = 'all';
                alert(`✅ Catégorie "${cat}" (${matchingIds.length} produit(s)) supprimée. Les autres catégories ont été conservées.`);
            } catch (err) {
                alert("❌ Erreur lors de la suppression de la catégorie : " + err.message);
            }
            return;
        }

        // Actions sur une carte produit
        const actionBtn = e.target.closest('[data-action]');
        if (!actionBtn) return;

        const action = actionBtn.getAttribute('data-action');
        const prodId = actionBtn.getAttribute('data-id');

        if (action === 'edit') {
            openEditModal(prodId);
        } else if (action === 'toggle') {
            const currentStatus = actionBtn.getAttribute('data-status');
            const newStatus = currentStatus === 'masque' ? 'actif' : 'masque';
            const isActive = newStatus === 'actif';

            const updates = {};
            if (productsData[prodId]) {
                updates[`produits/${prodId}/statut`] = newStatus;
                updates[`produits/${prodId}/actif`] = isActive;
            }
            if (publicationsData[prodId]) {
                updates[`publications/${prodId}/statut`] = newStatus;
                updates[`publications/${prodId}/actif`] = isActive;
            }

            try {
                await update(ref(db), updates);
            } catch (err) {
                alert("❌ Erreur de modification du statut : " + err.message);
            }
        } else if (action === 'delete') {
            if (!confirm(`⚠️ Supprimer définitivement l'article "${prodId}" ?`)) return;

            const updates = {};
            if (productsData[prodId]) updates[`produits/${prodId}`] = null;
            if (publicationsData[prodId]) updates[`publications/${prodId}`] = null;
            selectedIds.delete(prodId);

            try {
                await update(ref(db), updates);
            } catch (err) {
                alert("❌ Erreur lors de la suppression : " + err.message);
            }
        }
    });

    // MODALE D'ÉDITION
    function openEditModal(prodId) {
        const item = allProductsData[prodId];
        if (!item) return;

        editIdInput.value = prodId;
        editNomInput.value = item.nom || item.titre || item.name || '';
        editCatInput.value = getItemCategory(item);
        editPrixInput.value = item.prix ?? item.price ?? 0;
        editPromoInput.value = item.prixPromo ?? '';
        editStockInput.value = item.stock ?? '';
        editDescInput.value = item.description || '';

        editModal.classList.add('open');
    }

    function closeEditModal() {
        editModal.classList.remove('open');
    }

    cancelEditBtn.addEventListener('click', closeEditModal);
    editModal.addEventListener('click', (e) => {
        if (e.target === editModal) closeEditModal();
    });

    saveEditBtn.addEventListener('click', async () => {
        const prodId = editIdInput.value;
        if (!prodId) return;

        const nom = editNomInput.value.trim();
        const categorie = editCatInput.value.trim() || 'Général';
        const prix = parseFloat(editPrixInput.value);
        const promoRaw = editPromoInput.value;
        const prixPromo = promoRaw !== '' ? parseFloat(promoRaw) : null;
        const stockRaw = editStockInput.value;
        const stock = stockRaw !== '' ? parseInt(stockRaw, 10) : null;
        const description = editDescInput.value;

        if (!nom || isNaN(prix) || prix < 0) {
            return alert("⚠️ Veuillez saisir un nom valide et un prix positif.");
        }

        const updates = {};
        const applyFields = (basePath) => {
            updates[`${basePath}/${prodId}/nom`] = nom;
            updates[`${basePath}/${prodId}/titre`] = nom;
            updates[`${basePath}/${prodId}/categorie`] = categorie;
            updates[`${basePath}/${prodId}/sousCategorie`] = categorie;
            updates[`${basePath}/${prodId}/prix`] = prix;
            updates[`${basePath}/${prodId}/prixPromo`] = prixPromo;
            updates[`${basePath}/${prodId}/description`] = description;
            if (stock !== null && !isNaN(stock)) {
                updates[`${basePath}/${prodId}/stock`] = stock;
            }
        };

        if (productsData[prodId]) applyFields('produits');
        if (publicationsData[prodId]) applyFields('publications');
        if (Object.keys(updates).length === 0) applyFields('produits');

        try {
            await update(ref(db), updates);
            closeEditModal();
            alert("✅ Produit modifié directement dans Firebase.");
        } catch (err) {
            alert("❌ Erreur lors de la modification : " + err.message);
        }
    });
}
