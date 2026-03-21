(function () {
    const products = Array.isArray(window.PRODUCTS) ? window.PRODUCTS : [];
    const isGithubPages = /(^|\.)github\.io$/i.test(window.location.hostname);
    const primaryImageByCode = (window.PRIMARY_IMAGE_BY_CODE && typeof window.PRIMARY_IMAGE_BY_CODE === 'object')
        ? window.PRIMARY_IMAGE_BY_CODE
        : {};
    const byCode = new Map(products.map((product) => [normalizeCode(product.cikkszam), product]));
    const categoryRules = [
        { key: 'furo-csavarozok', label: 'Furok es csavarozok', terms: ['furo', 'csavaroz', 'utvecsavaroz', 'furokalapacs'] },
        { key: 'fureszek', label: 'Fureszek', terms: ['furesz', 'dekopir', 'korfuresz', 'lancfuresz', 'multifuresz'] },
        { key: 'csiszolok', label: 'Csiszolok es marok', terms: ['csiszolo', 'polirozo', 'maro', 'vago', 'sarokcsiszolo'] },
        { key: 'kerti-gepek', label: 'Kerti gepek', terms: ['funyiro', 'szegelynyiro', 'sovenynyiro', 'lombfuvo', 'agvago', 'talajfuro'] },
        { key: 'szivattyuk', label: 'Szivattyuk', terms: ['szivattyu', 'buvarszivattyu', 'hazi-vizmu'] },
        { key: 'kompresszorok', label: 'Kompresszorok', terms: ['kompresszor', 'legszerszam'] },
        { key: 'hegeszto-gepek', label: 'Hegeszto gepek', terms: ['hegeszto', 'forraszto'] },
        { key: 'energia-es-akkuk', label: 'Akkuk es toltok', terms: ['akku', 'tolto', 'power-x-change', 'indito'] },
        { key: 'tartozekok', label: 'Tartozekok', terms: ['tartozek', 'keses henger', 'drotos henger', 'szar', 'keszlet'] }
    ];

    const productGrid = document.getElementById('product-grid');
    const statusPanel = document.getElementById('status-panel');
    const queryForm = document.getElementById('query-form');
    const input = document.getElementById('cikkszam-input');
    const queryHint = document.getElementById('query-hint');
    const exampleLink = document.getElementById('example-link');

    if (!productGrid || !statusPanel || !queryForm || !input || !queryHint || !exampleLink) {
        return;
    }

    const selectedUrl = new URL(window.location.href);
    const selectedCodes = getSelectedCodes(selectedUrl);
    const selectedCategoryKey = getSelectedCategoryKey(selectedUrl);
    input.value = selectedCodes.join(', ');
    queryHint.textContent = 'Paraméter példa: ?cikkszam=3405570,3405941 vagy ?cikkszam=3405570&cikkszam=3405941';
    exampleLink.href = withCodes(['3405570', '3405941']);

    queryForm.addEventListener('submit', function (event) {
        event.preventDefault();
        const nextCodes = splitCodes(input.value);
        const currentUrl = new URL(window.location.href);
        const visitor = currentUrl.searchParams.get('visitor');
        const nextSearch = [];

        if (visitor) {
            nextSearch.push('visitor=' + encodeURIComponent(visitor));
        }

        if (nextCodes.length > 0) {
            nextSearch.push('cikkszam=' + encodeURIComponent(nextCodes.join(',')));
        }

        window.location.search = nextSearch.join('&');
    });

    document.addEventListener('click', function (event) {
        if (!shouldNavigateHomeFromBackgroundClick(event)) {
            return;
        }

        window.location.href = buildHomeUrl();
    });

    initialize(selectedCodes, selectedCategoryKey);

    function initialize(urlCodes, categoryKey) {
        if (urlCodes.length > 0 || categoryKey) {
            render(urlCodes, categoryKey || null);
            return;
        }

        resolveServerCodes()
            .then(function (serverCodes) {
                const codes = Array.isArray(serverCodes) ? serverCodes : [];
                input.value = codes.join(', ');
                render(codes, null);
            })
            .catch(function () {
                render([], null);
            });
    }

    function render(codes, categoryKey) {
        const heroEl = document.querySelector('.app-hero');
        if (heroEl) heroEl.style.display = 'none';

        statusPanel.classList.add('app-status--compact');

        const found = [];
        const missing = [];

        if (categoryKey) {
            const categoryProducts = getCategoryProducts(categoryKey).slice(0, 24);
            categoryProducts.forEach(function (product) {
                if (product) {
                    found.push(product);
                }
            });
        } else {
            codes.forEach(function (code) {
                const product = byCode.get(normalizeCode(code));
                if (product) {
                    found.push(product);
                } else {
                    missing.push(code);
                }
            });
        }

        sortProductsSaleFirst(found);

        statusPanel.innerHTML = buildStatus(codes, found, missing, categoryKey);

        if (codes.length === 0 && !categoryKey) {
            productGrid.classList.add('product-grid--home');
            productGrid.innerHTML = buildHomeCategoryMenu();
            return;
        }

        productGrid.classList.remove('product-grid--home');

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

    function buildStatus(codes, found, missing, categoryKey) {
        if (codes.length === 0 && !categoryKey) {
            return '';
        }

        const pageQrUrl = buildQrUrl(buildPublicQrTargetUrl(categoryKey));
        const closeHref = buildHomeUrl();
        return [
            '<div class="app-status__page-qr">',
            '  <img src="' + escapeAttribute(pageQrUrl) + '" alt="QR-kód ehhez az oldalhoz" width="112" height="112">',
            '  <span class="app-status__page-qr-label">Oldal QR kód</span>',
            '</div>',
            '<a class="app-status__close" href="' + escapeAttribute(closeHref) + '">Bezár</a>'
        ].join('');
    }

    function buildProductCard(product) {
        const hasSale = hasValue(product.saleNetPrice) || hasValue(product.saleGrossPrice);
        const primaryImage = Array.isArray(product.imageLinks) && product.imageLinks.length > 0
            ? proxiedImageUrl(product.imageLinks[0], product.cikkszam)
            : '';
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

    function buildHomeCategoryMenu() {
        const categories = collectCategories();
        if (categories.length === 0) {
            return [
                '<article class="app-empty">',
                '  <h2 class="beta">Nincs kategorizalhato termek</h2>',
                '  <p class="paragraph">Az adathalmaz nem tartalmaz eleg adatot a kategoriamenuehoz.</p>',
                '</article>'
            ].join('');
        }

        return categories.map(function (category) {
            const href = withCategory(category.key);
            const slides = category.images.slice(0, 4).map(function (src, index) {
                const sourceCode = category.imageCodes[index] || '';
                return '<img class="home-card__slide" src="' + escapeAttribute(proxiedImageUrl(src, sourceCode)) + '" alt="' + escapeAttribute(category.label) + '" loading="lazy" style="--slide-index:' + index + '">';
            }).join('');

            return [
                '<a class="home-card" href="' + escapeAttribute(href) + '">',
                '  <div class="home-card__slider' + (category.images.length <= 1 ? ' home-card__slider--single' : '') + '">',
                slides || '<div class="home-card__no-image">Nincs kep</div>',
                '  </div>',
                '  <div class="home-card__body">',
                '      <h3 class="gamma home-card__title">' + escapeHtml(category.label) + '</h3>',
                '      <p class="home-card__meta">' + escapeHtml(String(category.items.length)) + ' termek</p>',
                '  </div>',
                '</a>'
            ].join('');
        }).join('');
    }

    function collectCategories() {
        const map = new Map();

        products.forEach(function (product) {
            const category = resolveCategory(product);
            if (!map.has(category.key)) {
                map.set(category.key, { key: category.key, label: category.label, items: [], images: [], imageCodes: [] });
            }

            const bucket = map.get(category.key);
            bucket.items.push(product);
            if (Array.isArray(product.imageLinks) && product.imageLinks[0] && bucket.images.length < 8) {
                if (!bucket.images.includes(product.imageLinks[0])) {
                    bucket.images.push(product.imageLinks[0]);
                    bucket.imageCodes.push(normalizeCode(product.cikkszam));
                }
            }
        });

        map.forEach(function (bucket) {
            sortProductsSaleFirst(bucket.items);
        });

        return Array.from(map.values())
            .filter(function (category) { return category.items.length > 0; })
            .sort(function (a, b) { return b.items.length - a.items.length; });
    }

    function getCategoryProducts(categoryKey) {
        const categories = collectCategories();
        const category = categories.find(function (item) { return item.key === categoryKey; });
        return category ? category.items : [];
    }

    function getSelectedCategoryKey(url) {
        const raw = url.searchParams.get('category') || url.searchParams.get('cat');
        const normalized = normalizeKey(raw);
        if (!normalized) {
            return '';
        }

        if (normalized === 'egyeb') {
            return normalized;
        }

        const matchesRule = categoryRules.some(function (rule) { return normalizeKey(rule.key) === normalized; });
        return matchesRule ? normalized : '';
    }

    function sortProductsSaleFirst(items) {
        items.sort(function (a, b) {
            const aHasSaleGross = hasValue(a && a.saleGrossPrice) ? 1 : 0;
            const bHasSaleGross = hasValue(b && b.saleGrossPrice) ? 1 : 0;

            if (aHasSaleGross !== bHasSaleGross) {
                return bHasSaleGross - aHasSaleGross;
            }

            return String(a && a.name || '').localeCompare(String(b && b.name || ''), 'hu');
        });

        return items;
    }

    function resolveCategory(product) {
        const haystack = normalizeKey((product.name || '') + ' ' + (product.shortDescription || ''));
        for (let i = 0; i < categoryRules.length; i += 1) {
            const rule = categoryRules[i];
            if (rule.terms.some(function (term) { return haystack.includes(term); })) {
                return { key: rule.key, label: rule.label };
            }
        }
        return { key: 'egyeb', label: 'Egyeb gepek es tartozekok' };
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

    function buildHomeUrl() {
        const url = new URL(window.location.href);
        const visitor = url.searchParams.get('visitor');
        url.search = visitor ? 'visitor=' + encodeURIComponent(visitor) : '';
        return url.search || '?';
    }

    function proxiedImageUrl(src, code) {
        if (!hasValue(src)) {
            return '';
        }

        if (isGithubPages) {
            const normalizedCode = normalizeCode(code);
            if (normalizedCode && hasValue(primaryImageByCode[normalizedCode])) {
                return String(primaryImageByCode[normalizedCode]);
            }

            return toGithubExternalImageUrl(src, normalizedCode);
        }

        try {
            const source = new URL(String(src), window.location.href);
            if (source.origin === window.location.origin) {
                return source.toString();
            }

            return '/api/image-proxy?src=' + encodeURIComponent(source.toString());
        } catch {
            return String(src);
        }
    }

    function toGithubExternalImageUrl(src, code) {
        try {
            const source = new URL(String(src), window.location.href);

            if (source.protocol === 'http:' || source.protocol === 'https:') {
                if (source.hostname === 'entin-hun.github.io' && source.pathname.startsWith('/einhell-present-entries/images/')) {
                    const mirroredName = source.pathname.split('/').pop() || '';
                    return rebuildEinhellImageUrlFromMirroredName(mirroredName, code) || source.toString();
                }

                return source.toString();
            }
        } catch {
            // Fall through to mirrored-name parsing below.
        }

        const raw = String(src).trim();
        if (raw.startsWith('/images/')) {
            const mirroredName = raw.split('/').pop() || '';
            return rebuildEinhellImageUrlFromMirroredName(mirroredName, code) || raw;
        }

        return raw;
    }

    function rebuildEinhellImageUrlFromMirroredName(name, code) {
        const normalizedCode = normalizeCode(code);
        if (normalizedCode && hasValue(primaryImageByCode[normalizedCode])) {
            return String(primaryImageByCode[normalizedCode]);
        }

        const mirroredName = String(name || '').trim();
        if (!mirroredName) {
            return '';
        }

        const originalPart = mirroredName.replace(/^[a-f0-9]{12}-/i, '');
        const isAlt = /_altpic_\d+\.[a-z0-9]+$/i.test(originalPart);
        const folder = isAlt ? 'shop_altpic' : 'shop_pic';
        return 'https://www.einhelljoker.hu/shop_ordered/27228/' + folder + '/' + originalPart;
    }

    function resolveServerCodes() {
        const url = new URL(window.location.href);
        const visitor = url.searchParams.get('visitor');
        const apiUrl = visitor
            ? '/api/current-view?visitor=' + encodeURIComponent(visitor)
            : '/api/current-view';

        return fetch(apiUrl, {
            method: 'GET',
            credentials: 'same-origin',
            headers: {
                'Accept': 'application/json'
            }
        })
            .then(function (response) {
                if (!response.ok) {
                    return [];
                }
                return response.json();
            })
            .then(function (payload) {
                if (!payload || !Array.isArray(payload.codes)) {
                    return [];
                }
                return dedupe(payload.codes);
            })
            .catch(function () {
                return [];
            });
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
        if (isGithubPages) {
            return 'https://api.qrserver.com/v1/create-qr-code/?size=420x420&margin=0&data=' + encodeURIComponent(productLink || '');
        }

        return '/api/qr?size=420&margin=0&data=' + encodeURIComponent(productLink || '');
    }

    function buildPublicQrTargetUrl(categoryKey) {
        const publicBase = new URL('https://entin-hun.github.io/einhell-present-entries/index.html');
        const current = new URL(window.location.href);

        if (categoryKey) {
            const visitor = current.searchParams.get('visitor');
            const query = [];

            if (visitor) {
                query.push('visitor=' + encodeURIComponent(visitor));
            }
            query.push('category=' + encodeURIComponent(categoryKey));

            publicBase.search = query.join('&');
            return publicBase.toString();
        }

        publicBase.search = current.search;
        return publicBase.toString();
    }

    function withCodes(codes) {
        const url = new URL(window.location.href);
        const visitor = url.searchParams.get('visitor');
        if (codes.length > 0) {
            url.search = (visitor ? 'visitor=' + encodeURIComponent(visitor) + '&' : '') + 'cikkszam=' + encodeURIComponent(codes.join(','));
        } else {
            url.search = visitor ? 'visitor=' + encodeURIComponent(visitor) : '';
        }
        return url.search || '?';
    }

    function withCategory(categoryKey) {
        const url = new URL(window.location.href);
        const visitor = url.searchParams.get('visitor');
        const query = [];

        if (visitor) {
            query.push('visitor=' + encodeURIComponent(visitor));
        }

        if (hasValue(categoryKey)) {
            query.push('category=' + encodeURIComponent(categoryKey));
        }

        url.search = query.join('&');
        return url.search || '?';
    }

    function shouldNavigateHomeFromBackgroundClick(event) {
        if (!event || event.defaultPrevented || event.button !== 0) {
            return false;
        }

        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
            return false;
        }

        const currentUrl = new URL(window.location.href);
        const hasCodes = getSelectedCodes(currentUrl).length > 0;
        const hasCategory = Boolean(getSelectedCategoryKey(currentUrl));
        if (!hasCodes && !hasCategory) {
            return false;
        }

        const target = event.target;
        if (!(target instanceof Element)) {
            return false;
        }

        if (target.closest('a,button,input,textarea,select,label,.product-card,.home-card,.app-status__page-qr,.app-status__close')) {
            return false;
        }

        return true;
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