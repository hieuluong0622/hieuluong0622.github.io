document.addEventListener('DOMContentLoaded', () => {
    const packsGrid = document.getElementById('lut-packs-grid');
    const cardsGrid = document.getElementById('lut-cards-grid');
    const emptyState = document.getElementById('lut-empty-state');
    const resultsCount = document.getElementById('lut-results-count');
    const contextBanner = document.getElementById('lut-context-banner');

    const searchInput = document.getElementById('lut-search-input');
    const categorySelect = document.getElementById('lut-category-select');
    const sortSelect = document.getElementById('lut-sort-select');
    const resetBtn = document.getElementById('lut-reset-btn');
    const emptyResetBtn = document.getElementById('lut-empty-reset-btn');

    const softwareGroup = document.getElementById('filter-software-group');
    const footageGroup = document.getElementById('filter-footage-group');

    const toggleGuideBtn = document.getElementById('toggleGuideBtn');
    const guideDrawer = document.getElementById('guideDrawer');

    if (toggleGuideBtn && guideDrawer) {
        toggleGuideBtn.addEventListener('click', () => {
            const isOpen = guideDrawer.classList.toggle('open');
            toggleGuideBtn.classList.toggle('active', isOpen);
            toggleGuideBtn.setAttribute('aria-expanded', String(isOpen));
        });
    }

    const state = {
        software: 'all',
        footage: 'all',
        category: 'all',
        query: '',
        sort: 'recommended',
    };

    let catalog = null;

    const escapeHtml = (str) => String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');

    const formatBytes = (bytes) => {
        if (!Number.isFinite(bytes) || bytes < 1024) return `${bytes || 0} B`;
        if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
        return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    };

    const trackDownload = (kind, name, category) => {
        if (typeof gtag === 'function') {
            gtag('event', 'download_lut', {
                download_type: kind,
                lut_name: name,
                category: category || 'pack',
            });
        }
    };

    const syncFilterButtons = () => {
        if (softwareGroup) {
            softwareGroup.querySelectorAll('.lut-filter-pill').forEach((btn) => {
                btn.classList.toggle('active', btn.dataset.software === state.software);
            });
        }
        if (footageGroup) {
            footageGroup.querySelectorAll('.lut-filter-pill').forEach((btn) => {
                btn.classList.toggle('active', btn.dataset.footage === state.footage);
            });
        }
        if (categorySelect) {
            categorySelect.value = state.category;
        }
        if (searchInput && searchInput.value !== state.query) {
            searchInput.value = state.query;
        }
        if (sortSelect) {
            sortSelect.value = state.sort;
        }
    };

    const updateContextBanner = () => {
        if (!contextBanner) return;
        let msg = '';
        if (state.category === 'Film Looks') {
            msg = '<strong>Film Print Emulation Note:</strong> All 12 Kodak 2383 &amp; Fujifilm 3513DI LUTs expect <strong>Cineon Log input</strong> (<code>Rec709</code> / <code>DCI-P3</code> in the filename indicates the output display). All 12 are Premiere Pro &amp; DaVinci Resolve ready.';
        } else if (state.footage === 'rec709') {
            msg = '<strong>Rec.709 / SDR Input Note:</strong> These 22 LUTs are technical color-pipeline transforms (Rec.709 &rarr; DCI-XYZ cinema, SDR Gamma &rarr; HDR PQ/HLG, and Rec.709 &rarr; Linear VFX), not creative look LUTs.';
        } else if (state.software === 'both') {
            msg = '<strong>Premiere Pro &amp; Resolve Ready:</strong> All 43 3D <code>.cube</code> LUTs below use universal Adobe <code>DOMAIN_MIN</code>/<code>DOMAIN_MAX</code> headers and load directly in Lumetri Color and DaVinci Resolve.';
        }

        if (msg) {
            contextBanner.innerHTML = `<i class="fas fa-circle-info" aria-hidden="true"></i><div>${msg}</div>`;
            contextBanner.hidden = false;
        } else {
            contextBanner.hidden = true;
            contextBanner.innerHTML = '';
        }
    };

    const renderPacks = (packs) => {
        if (!packsGrid) return;
        packsGrid.innerHTML = packs.map((pack) => `
            <article class="lut-pack-card" data-accent="${escapeHtml(pack.accent)}">
                <div>
                    <div class="lut-pack-top">
                        <span class="lut-pack-badge">${escapeHtml(pack.badge)}</span>
                        <span class="lut-pack-size">${pack.count} LUTs &bull; ${formatBytes(pack.sizeBytes)}</span>
                    </div>
                    <h3 class="lut-pack-title">${escapeHtml(pack.title)}</h3>
                    <p class="lut-pack-desc">${escapeHtml(pack.subtitle)}</p>
                </div>
                <div class="lut-pack-actions">
                    <a
                        class="lut-pack-dl-btn"
                        href="${encodeURI(pack.path)}"
                        download="${escapeHtml(pack.filename)}"
                        data-pack-name="${escapeHtml(pack.title)}"
                    >
                        <i class="fas fa-file-zipper"></i> Download ZIP
                    </a>
                    <button
                        type="button"
                        class="lut-pack-inspect-btn"
                        data-inspect-pack="${escapeHtml(pack.id)}"
                        title="Filter library to view LUTs in this pack"
                    >
                        Inspect
                    </button>
                </div>
            </article>
        `).join('');

        packsGrid.querySelectorAll('.lut-pack-dl-btn').forEach((link) => {
            link.addEventListener('click', () => {
                trackDownload('pack_zip', link.dataset.packName, 'zip_pack');
            });
        });

        packsGrid.querySelectorAll('.lut-pack-inspect-btn').forEach((btn) => {
            btn.addEventListener('click', () => {
                const id = btn.dataset.inspectPack;
                state.query = '';
                state.category = 'all';
                if (id === 'premiere-ready') {
                    state.software = 'both';
                    state.footage = 'all';
                } else if (id === 'resolve-complete') {
                    state.software = 'all';
                    state.footage = 'all';
                } else if (id === 'camera-log') {
                    state.software = 'all';
                    state.footage = 'log';
                } else if (id === 'film-looks') {
                    state.software = 'both';
                    state.footage = 'log';
                    state.category = 'Film Looks';
                }
                syncFilterButtons();
                renderCatalog();
                const browseHeading = document.getElementById('browse-heading');
                if (browseHeading) {
                    browseHeading.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }
            });
        });
    };

    const populateCategories = (luts) => {
        if (!categorySelect) return;
        const counts = new Map();
        luts.forEach((lut) => {
            counts.set(lut.category, (counts.get(lut.category) || 0) + 1);
        });
        const preferredOrder = [
            'Film Looks',
            'Blackmagic Design',
            'Sony',
            'DJI',
            'Panasonic',
            'Canon',
            'ARRI',
            'Astrodesign',
            'HDR ST 2084',
            'HDR HLG',
            'VFX IO',
            'DCI Cinema',
            'ACES',
            'Film Scan',
            'Utilities',
        ];
        const ordered = [
            ...preferredOrder.filter((c) => counts.has(c)),
            ...[...counts.keys()].filter((c) => !preferredOrder.includes(c)).sort(),
        ];
        ordered.forEach((cat) => {
            const opt = document.createElement('option');
            opt.value = cat;
            opt.textContent = `${cat} (${counts.get(cat)})`;
            categorySelect.appendChild(opt);
        });
    };

    const footageBadgeMeta = {
        log: { label: 'LOG INPUT', cls: 'lut-badge-log' },
        rec709: { label: 'REC.709 / SDR', cls: 'lut-badge-rec709' },
        other: { label: 'HDR / VFX / ACES', cls: 'lut-badge-other' },
    };

    const categoryRank = (cat) => {
        const order = [
            'Film Looks',
            'Sony',
            'Blackmagic Design',
            'DJI',
            'Panasonic',
            'Canon',
            'ARRI',
            'Astrodesign',
            'DCI Cinema',
            'HDR ST 2084',
            'HDR HLG',
            'VFX IO',
            'ACES',
            'Film Scan',
            'Utilities',
        ];
        const idx = order.indexOf(cat);
        return idx === -1 ? 999 : idx;
    };

    const renderCatalog = () => {
        if (!catalog || !cardsGrid) return;
        const q = state.query.trim().toLowerCase();

        const filtered = catalog.luts.filter((lut) => {
            if (state.software !== 'all' && lut.software !== state.software) return false;
            if (state.footage !== 'all' && lut.footage !== state.footage) return false;
            if (state.category !== 'all' && lut.category !== state.category) return false;
            if (q) {
                const hay = `${lut.name} ${lut.filename} ${lut.category} ${lut.inputSpace} ${lut.outputSpace} ${lut.formatLabel} ${lut.note}`.toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        });

        filtered.sort((a, b) => {
            if (state.sort === 'name-asc') return a.name.localeCompare(b.name);
            if (state.sort === 'size-asc') return a.sizeBytes - b.sizeBytes;
            if (state.sort === 'premiere-first') {
                const swDiff = (a.software === 'both' ? 0 : 1) - (b.software === 'both' ? 0 : 1);
                if (swDiff !== 0) return swDiff;
                return a.name.localeCompare(b.name);
            }
            // recommended: featured categories first, Rec709 Film Looks before DCI-P3, Premiere-ready before Resolve-only
            const cDiff = categoryRank(a.category) - categoryRank(b.category);
            if (cDiff !== 0) return cDiff;
            if (a.category === 'Film Looks') {
                const rDiff = (a.name.startsWith('Rec709') ? 0 : 1) - (b.name.startsWith('Rec709') ? 0 : 1);
                if (rDiff !== 0) return rDiff;
            }
            const swDiff = (a.software === 'both' ? 0 : 1) - (b.software === 'both' ? 0 : 1);
            if (swDiff !== 0) return swDiff;
            return a.name.localeCompare(b.name);
        });

        updateContextBanner();

        if (resultsCount) {
            resultsCount.textContent = `Showing ${filtered.length} of ${catalog.totalCount} LUTs`;
        }

        if (filtered.length === 0) {
            cardsGrid.innerHTML = '';
            if (emptyState) emptyState.hidden = false;
            return;
        }

        if (emptyState) emptyState.hidden = true;

        cardsGrid.innerHTML = filtered.map((lut) => {
            const ft = footageBadgeMeta[lut.footage] || footageBadgeMeta.other;
            const swBadges = lut.software === 'both'
                ? '<span class="lut-badge lut-badge-premiere">Premiere Pro</span><span class="lut-badge lut-badge-resolve">DaVinci Resolve</span>'
                : '<span class="lut-badge lut-badge-resolve">DaVinci Resolve</span>';

            return `
                <article class="lut-item-card">
                    <div>
                        <div class="lut-item-top">
                            <div>
                                <div class="lut-item-eyebrow">${escapeHtml(lut.category)}</div>
                                <h3 class="lut-item-name">${escapeHtml(lut.name)}</h3>
                            </div>
                            <span class="lut-format-chip">${escapeHtml(lut.formatLabel)}</span>
                        </div>
                    </div>

                    <div class="lut-pipeline-row" title="Input color space to output">
                        <span>${escapeHtml(lut.inputSpace)}</span>
                        <span class="lut-pipeline-arrow">&rarr;</span>
                        <span>${escapeHtml(lut.outputSpace)}</span>
                    </div>

                    ${lut.note ? `<p class="lut-item-note">${escapeHtml(lut.note)}</p>` : ''}

                    <div class="lut-item-footer">
                        <div class="lut-badges-wrap">
                            ${swBadges}
                            <span class="lut-badge ${ft.cls}">${ft.label}</span>
                        </div>
                        <a
                            class="lut-download-btn"
                            href="${encodeURI(lut.path)}"
                            download="${escapeHtml(lut.filename)}"
                            data-lut-name="${escapeHtml(lut.filename)}"
                            data-lut-cat="${escapeHtml(lut.category)}"
                        >
                            <i class="fas fa-download"></i>
                            <span>Download</span>
                            <span class="lut-size-sub">(${formatBytes(lut.sizeBytes)})</span>
                        </a>
                    </div>
                </article>
            `;
        }).join('');

        cardsGrid.querySelectorAll('.lut-download-btn').forEach((link) => {
            link.addEventListener('click', () => {
                trackDownload('single_lut', link.dataset.lutName, link.dataset.lutCat);
            });
        });
    };

    const resetFilters = () => {
        state.software = 'all';
        state.footage = 'all';
        state.category = 'all';
        state.query = '';
        state.sort = 'recommended';
        syncFilterButtons();
        renderCatalog();
    };

    if (softwareGroup) {
        softwareGroup.addEventListener('click', (e) => {
            const btn = e.target.closest('.lut-filter-pill');
            if (!btn || !btn.dataset.software) return;
            state.software = btn.dataset.software;
            syncFilterButtons();
            renderCatalog();
        });
    }

    if (footageGroup) {
        footageGroup.addEventListener('click', (e) => {
            const btn = e.target.closest('.lut-filter-pill');
            if (!btn || !btn.dataset.footage) return;
            state.footage = btn.dataset.footage;
            syncFilterButtons();
            renderCatalog();
        });
    }

    if (categorySelect) {
        categorySelect.addEventListener('change', () => {
            state.category = categorySelect.value;
            renderCatalog();
        });
    }

    if (sortSelect) {
        sortSelect.addEventListener('change', () => {
            state.sort = sortSelect.value;
            renderCatalog();
        });
    }

    if (searchInput) {
        searchInput.addEventListener('input', () => {
            state.query = searchInput.value;
            renderCatalog();
        });
    }

    if (resetBtn) resetBtn.addEventListener('click', resetFilters);
    if (emptyResetBtn) emptyResetBtn.addEventListener('click', resetFilters);

    fetch('data/luts.json')
        .then((res) => {
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            return res.json();
        })
        .then((data) => {
            catalog = data;
            populateCategories(data.luts);
            renderPacks(data.packs);
            renderCatalog();
        })
        .catch(() => {
            if (packsGrid) {
                packsGrid.innerHTML = '<div class="lut-loading-placeholder">Unable to load LUT packs. Please refresh the page.</div>';
            }
            if (cardsGrid) {
                cardsGrid.innerHTML = '<div class="lut-loading-placeholder">Unable to load LUT catalog. Please refresh the page.</div>';
            }
        });
});
