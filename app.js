(function () {
    const products = Array.isArray(window.PRODUCTS) ? window.PRODUCTS : [];
    const byCode = new Map(products.map((product) => [normalizeCode(product.cikkszam), product]));

    const productGrid = document.getElementById('product-grid');
    const statusPanel = document.getElementById('status-panel');
    const queryForm = document.getElementById('query-form');
    const input = document.getElementById('cikkszam-input');
    const queryHint = document.getElementById('query-hint');
    const exampleLink = document.getElementById('example-link');

    if (!productGrid || !statusPanel || !queryForm || !input || !queryHint || !exampleLink) {
        return;
    }

    const selectedCodes = getSelectedCodes(new URL(window.location.href));
    input.value = selectedCodes.join(', ');
    queryHint.textContent = 'Paraméter példa: ?cikkszam=3405570,3405941 vagy ?cikkszam=3405570&cikkszam=3405941';
    exampleLink.href = withCodes(['3405570', '3405941']);

    queryForm.addEventListener('submit', function (event) {
        event.preventDefault();
        const nextCodes = splitCodes(input.value);
        window.location.search = nextCodes.length > 0 ? 'cikkszam=' + encodeURIComponent(nextCodes.join(',')) : '';
    });

    render(selectedCodes);

    function render(codes) {
        if (codes.length > 0) {
            const heroEl = document.querySelector('.app-hero');
            if (heroEl) heroEl.style.display = 'none';
        }

        const found = [];
        const missing = [];

        codes.forEach(function (code) {
            const product = byCode.get(normalizeCode(code));
            if (product) {
                found.push(product);
            } else {
                missing.push(code);
            }
        });

        statusPanel.innerHTML = buildStatus(codes, found, missing);

        if (codes.length === 0) {
            productGrid.innerHTML = [
                '<article class="app-empty">',
                '  <h2 class="beta">Nincs megadott cikkszám</h2>',
                '  <p class="paragraph">Adj meg egy vagy több cikkszámot a fenti mezőben, vagy nyisd meg a mintapéldát.</p>',
                '</article>'
            ].join('');
            return;
        }

        if (found.length === 0) {
            productGrid.innerHTML = [
                '<article class="app-empty">',
                '  <h2 class="beta">Nincs találat</h2>',
                '  <p class="paragraph">A megadott cikkszámok egyikéhez sem találtam terméket az adatfájlban.</p>',
                '</article>'
            ].join('');
            return;
        }

        productGrid.innerHTML = found.map(buildProductCard).join('');
    }

    function buildStatus(codes, found, missing) {
        if (codes.length === 0) {
            return '<div class="app-status__content"><p class="app-status__line">A megjelenítés a <strong>cikkszam</strong> query paraméter alapján történik.</p></div>';
        }

        const lines = [
            '<p class="app-status__line"><strong>' + found.length + '</strong> termék megjelenítve a kért <strong>' + codes.length + '</strong> cikkszámból.</p>'
        ];

        if (missing.length > 0) {
            lines.push('<p class="app-status__line">Nem található: <strong>' + escapeHtml(missing.join(', ')) + '</strong></p>');
        }

        const pageQrUrl = buildQrUrl(window.location.href);
        return [
            '<div class="app-status__content">' + lines.join('') + '</div>',
            '<div class="app-status__page-qr">',
            '  <img src="' + escapeAttribute(pageQrUrl) + '" alt="QR-kód ehhez az oldalhoz" width="76" height="76">',
            '  <span class="app-status__page-qr-label">Oldal QR kód</span>',
            '</div>'
        ].join('');
    }

    function buildProductCard(product) {
        const hasSale = hasValue(product.saleNetPrice) || hasValue(product.saleGrossPrice);
        const primaryImage = Array.isArray(product.imageLinks) && product.imageLinks.length > 0 ? product.imageLinks[0] : '';
        const safeName = escapeHtml(product.name || 'Ismeretlen termék');
        const description = sanitizeHtml(product.shortDescription);
        const features = sanitizeHtml(product.featuresHtml);
        const details = buildCombinedDetails(description, features);
        const href = product.productLink ? escapeAttribute(product.productLink) : '#';

        return [
            '<a class="product-card" href="' + href + '" target="_blank" rel="noreferrer">',
            '  <div class="product-card__image-wrap">',
            primaryImage
                ? '      <img class="product-card__image" src="' + escapeAttribute(primaryImage) + '" alt="' + safeName + '" loading="lazy">'
                : '      <div class="product-card__image-placeholder"><span>Nincs elérhető termékkép</span></div>',
            '  </div>',
            '  <div class="product-card__body">',
            '      <h2 class="product-card__title">' + safeName + '</h2>',
            buildPriceBlocks(product, hasSale),
            details,
            '  </div>',
            '</a>'
        ].join('');
    }

    function buildCombinedDetails(description, features) {
        const parts = [];

        if (description) {
            parts.push('<div class="product-card__details-description">' + description + '</div>');
        }

        if (features) {
            parts.push('<div class="product-card__details-features">' + features + '</div>');
        }

        if (parts.length === 0) {
            return '';
        }

        return '<div class="product-card__details paragraph">' + parts.join('') + '</div>';
    }

    function buildPriceBlocks(product, hasSale) {
        const blocks = [];
        const salePercent = hasSale ? discountPercent(product.grossPrice, product.saleGrossPrice) : 0;

        if (hasSale) {
            blocks.push(buildPriceBlock('Akciós ár', product.saleNetPrice, product.saleGrossPrice, true, salePercent));
        }

        blocks.push(buildPriceBlock(hasSale ? 'Eredeti ár' : 'Ár', product.netPrice, product.grossPrice, false));
        return '<div class="product-card__prices">' + blocks.join('') + '</div>';
    }

    function buildPriceBlock(title, netPrice, grossPrice, isSale, salePercent) {
        const titleHtml = isSale && salePercent > 0
            ? escapeHtml(title) + '<span class="price-block__discount">-' + escapeHtml(String(salePercent)) + '%</span>'
            : escapeHtml(title);

        return [
            '<section class="' + (isSale ? 'price-block--sale' : 'price-block') + '">',
            '  <span class="price-block__eyebrow">' + titleHtml + '</span>',
            '  <div class="price-block__grid">',
            '      <div class="price-cell">',
            '          <span class="price-cell__label">Nettó ár</span>',
            '          <span class="price-cell__value">' + escapeHtml(formatPrice(netPrice)) + '</span>',
            '      </div>',
            '      <div class="price-cell">',
            '          <span class="price-cell__label">Bruttó ár</span>',
            '          <span class="price-cell__value">' + escapeHtml(formatPrice(grossPrice)) + '</span>',
            '      </div>',
            '  </div>',
            '</section>'
        ].join('');
    }

    function getSelectedCodes(url) {
        const codes = [];

        url.searchParams.forEach(function (value, key) {
            const normalizedKey = normalizeKey(key);
            if (normalizedKey === 'cikkszam' || normalizedKey === 'sku') {
                codes.push.apply(codes, splitCodes(value));
            }
        });

        return dedupe(codes);
    }

    function splitCodes(rawValue) {
        return dedupe(String(rawValue || '')
            .split(/[\s,;|]+/)
            .map(function (value) { return value.trim(); })
            .filter(Boolean));
    }

    function dedupe(items) {
        const seen = new Set();
        return items.filter(function (item) {
            const normalized = normalizeCode(item);
            if (!normalized || seen.has(normalized)) {
                return false;
            }
            seen.add(normalized);
            return true;
        });
    }

    function normalizeKey(value) {
        return String(value || '')
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase()
            .trim();
    }

    function normalizeCode(value) {
        return String(value || '').replace(/\s+/g, '').trim();
    }

    function hasValue(value) {
        const normalized = String(value || '').trim().toLowerCase();
        return Boolean(normalized && normalized !== 'null' && normalized !== 'undefined');
    }

    function formatPrice(value) {
        if (!hasValue(value)) {
            return 'Nincs megadva';
        }

        const normalized = String(value).replace(/\./g, '').replace(',', '.');
        const parsed = Number.parseFloat(normalized);
        if (Number.isNaN(parsed)) {
            return String(value).trim() + ' Ft';
        }

        return new Intl.NumberFormat('hu-HU', {
            maximumFractionDigits: 0
        }).format(parsed) + ' Ft';
    }

    function buildQrUrl(productLink) {
        return 'https://api.qrserver.com/v1/create-qr-code/?size=220x220&format=svg&margin=0&data=' + encodeURIComponent(productLink || '');
    }

    function withCodes(codes) {
        const url = new URL(window.location.href);
        if (codes.length > 0) {
            url.search = 'cikkszam=' + encodeURIComponent(codes.join(','));
        } else {
            url.search = '';
        }
        return url.search || '?';
    }

    function sanitizeHtml(rawHtml) {
        if (!hasValue(rawHtml)) {
            return '';
        }

        const parser = new DOMParser();
        const doc = parser.parseFromString(String(rawHtml).replace(/<!HTML KOD>/gi, '').trim(), 'text/html');
        const forbiddenSelectors = ['script', 'style', 'iframe', 'object', 'embed', 'meta', 'link'];

        forbiddenSelectors.forEach(function (selector) {
            doc.querySelectorAll(selector).forEach(function (node) {
                node.remove();
            });
        });

        doc.body.querySelectorAll('*').forEach(function (node) {
            Array.from(node.attributes).forEach(function (attribute) {
                if (/^on/i.test(attribute.name) || attribute.name === 'style') {
                    node.removeAttribute(attribute.name);
                }
            });

            const text = normalizeKey(node.textContent || '');
            const isSmallMetaNode = text.length > 0 && text.length < 180;
            const shouldHideMeta = isSmallMetaNode && (
                text.includes('cikkszam') ||
                text.includes('gyartoi cikkszam') ||
                text.startsWith('suly:') ||
                text.startsWith('tomeg:') ||
                text === 'suly' ||
                text === 'tomeg'
            );

            if (shouldHideMeta) {
                node.remove();
            }
        });

        return doc.body.innerHTML.trim();
    }

    function parsePrice(value) {
        if (!hasValue(value)) return null;
        const n = Number.parseFloat(String(value).replace(/\./g, '').replace(',', '.'));
        return Number.isNaN(n) ? null : n;
    }

    function discountPercent(grossPrice, saleGrossPrice) {
        const gross = parsePrice(grossPrice);
        const sale = parsePrice(saleGrossPrice);
        if (!gross || !sale || gross <= 0) return 0;
        return Math.round((1 - sale / gross) * 100);
    }

    function escapeHtml(value) {
        return String(value || '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function escapeAttribute(value) {
        return escapeHtml(value).replace(/`/g, '&#96;');
    }
})();