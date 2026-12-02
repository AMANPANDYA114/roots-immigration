/*!
 * sanityapi.js
 * All Sanity (schema / API fetch) logic for Roots Immigration website.
 * Handles: Gallery page, Footer (all pages), About page.
 * To add more schemas later, add a new entry in QUERIES and a new init function.
 */
(function () {
    'use strict';

    /* ------------------------------------------------------------------
     * 1. CONFIG
     * ------------------------------------------------------------------ */
    var SANITY = {
        projectId: 'e0m6havz',
        dataset: 'production',
        apiVersion: '2024-01-01',
        useCdn: true                    // true = fast cached API. Set false while testing new content
    };

    /* Nice names for category tabs (key = category value saved in Sanity) */
    var CATEGORY_LABELS = {
        office: 'Our Office',
        countries: 'Countries',
        services: 'Services',
        training: 'Training',
        clients: 'Clients'
    };

    /* Sanity "platform" value -> Font Awesome icon class */
    var PLATFORM_ICONS = {
        facebook: 'fab fa-facebook-f',
        instagram: 'fab fa-instagram',
        linkedin: 'fab fa-linkedin-in',
        twitter: 'fab fa-twitter',
        x: 'fab fa-twitter',
        youtube: 'fab fa-youtube',
        whatsapp: 'fab fa-whatsapp',
        tiktok: 'fab fa-tiktok',
        telegram: 'fab fa-telegram-plane'
    };

    /* Fallback social links, used only when Sanity has no socialLinks. */
    var FOOTER_SOCIALS = [
        { icon: 'fab fa-facebook-f', label: 'Facebook', url: '#' },
        { icon: 'fab fa-twitter', label: 'Twitter', url: '#' },
        { icon: 'fab fa-instagram', label: 'Instagram', url: '#' },
        { icon: 'fab fa-linkedin-in', label: 'LinkedIn', url: '#' }
    ];

    /* ------------------------------------------------------------------
     * 2. GROQ QUERIES  (add new schemas here)
     * ------------------------------------------------------------------ */
    var QUERIES = {
             topbar: '*[_type == "topbar" && isActive != false][0]',
        gallery: '*[_type == "gallery" && isActive != false]',
        footer: '*[_type == "footer" && isActive != false][0]',
        about: '*[_type == "about" && isActive != false][0]{ ..., "imageUrl": image.asset->url }',
        servicesPage: '*[_type == "servicesPage" && isActive != false][0]',
            contactPage: '*[_type == "contactPage" && isActive != false][0]'
    };

    /* ------------------------------------------------------------------
     * 3. CORE HELPERS
     * ------------------------------------------------------------------ */
    function apiBase() {
        var host = SANITY.useCdn ? 'apicdn.sanity.io' : 'api.sanity.io';
        return 'https://' + SANITY.projectId + '.' + host + '/v' + SANITY.apiVersion +
            '/data/query/' + SANITY.dataset;
    }

    /** Generic fetch: sanityFetch(groqString) -> Promise<result> */
    function sanityFetch(groq) {
        var url = apiBase() + '?query=' + encodeURIComponent(groq);
        return fetch(url).then(function (res) {
            if (!res.ok) throw new Error('Sanity API error: ' + res.status);
            return res.json();
        }).then(function (json) {
            return json.result;
        });
    }

    /**
     * Convert a Sanity image reference to a CDN url.
     * "image-0146...-500x300-jpg"  ->  https://cdn.sanity.io/images/<project>/<dataset>/0146...-500x300.jpg
     */
    function imageUrl(image, width) {
        if (!image || !image.asset || !image.asset._ref) return '';
        var parts = image.asset._ref.split('-');   // ["image", id, "500x300", "jpg"]
        if (parts.length < 4) return '';
        var ext = parts.pop();
        var dims = parts.pop();
        var id = parts.slice(1).join('-');
        var url = 'https://cdn.sanity.io/images/' + SANITY.projectId + '/' + SANITY.dataset +
            '/' + id + '-' + dims + '.' + ext;
        if (width) url += '?w=' + width + '&auto=format';
        return url;
    }

    function esc(str) {
        return String(str == null ? '' : str).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }

    function clean(str) {
        return String(str == null ? '' : str).replace(/\s+/g, ' ').trim();
    }

    function prettyLabel(slug) {
        if (CATEGORY_LABELS[slug]) return CATEGORY_LABELS[slug];
        return String(slug).replace(/[-_]/g, ' ').replace(/\b\w/g, function (c) { return c.toUpperCase(); });
    }

    /* ------------------------------------------------------------------
     * 4. GALLERY PAGE  (needs <div id="galleryGrid"> and <div id="galleryFilters">)
     * ------------------------------------------------------------------ */
    function initGallery() {
        var grid = document.getElementById('galleryGrid');
        var filters = document.getElementById('galleryFilters');
        if (!grid || !filters) return;   // not the gallery page

        grid.innerHTML = '<div class="col-12 text-center py-5"><div class="spinner-border text-secondary" role="status"></div></div>';

        sanityFetch(QUERIES.gallery).then(function (docs) {
            docs = docs || [];
            applyHeading(docs[0]);

            // Flatten all images from all gallery documents
            var all = [];
            docs.forEach(function (doc) {
                (doc.images || []).forEach(function (img) {
                    var src = imageUrl(img.image);
                    if (!src) return;
                    all.push({
                        src: src,
                        title: img.title || '',
                        alt: img.alt || img.title || 'Roots Immigration gallery image',
                        category: img.category || (doc.categories && doc.categories[0]) || 'other',
                        order: typeof img.displayOrder === 'number' ? img.displayOrder : 9999
                    });
                });
            });

            // Sort by "Display Order" (stable)
            all = all.map(function (item, idx) { item.idx = idx; return item; })
                     .sort(function (a, b) { return (a.order - b.order) || (a.idx - b.idx); });

            if (!all.length) {
                grid.innerHTML = '<div class="col-12 text-center py-5"><p class="mb-0">No gallery images found.</p></div>';
                filters.innerHTML = '';
                return;
            }

            buildFilters(all);
            buildGrid(all);
            setupFilterClicks();
            setupLightbox();
        }).catch(function (err) {
            console.error(err);
            grid.innerHTML = '<div class="col-12 text-center py-5"><p class="mb-0 text-danger">Unable to load gallery right now. Please try again later.</p></div>';
        });
    }

    function applyHeading(doc) {
        if (!doc) return;
        var sub = document.getElementById('gallerySubtitle');
        var head = document.getElementById('galleryHeading');
        var desc = document.getElementById('galleryDescription');
        if (sub && doc.subtitle) sub.textContent = doc.subtitle;
        if (head && doc.heading) head.textContent = doc.heading;
        if (desc && doc.description) desc.textContent = doc.description;
    }

    function buildFilters(all) {
        var filters = document.getElementById('galleryFilters');
        var cats = Object.keys(CATEGORY_LABELS);   // always show every tab, even if empty
        all.forEach(function (i) { if (cats.indexOf(i.category) === -1) cats.push(i.category); });

        var html = '<button type="button" class="filter-btn active" data-filter="all">All</button>';
        cats.forEach(function (c) {
            html += '<button type="button" class="filter-btn" data-filter="' + esc(c) + '">' + esc(prettyLabel(c)) + '</button>';
        });
        filters.innerHTML = html;
    }

    function buildGrid(all) {
        var grid = document.getElementById('galleryGrid');
        var html = '';
        all.forEach(function (i) {
            html +=
                '<div class="col-sm-6 col-lg-4 gallery-item" data-category="' + esc(i.category) + '">' +
                    '<div class="gallery-card" tabindex="0" role="button" data-title="' + esc(i.title) + '">' +
                        '<img src="' + esc(i.src) + '" alt="' + esc(i.alt) + '" loading="lazy">' +
                        '<div class="gallery-overlay"><i class="fas fa-search-plus"></i><h6>' + esc(i.title) + '</h6></div>' +
                    '</div>' +
                '</div>';
        });
        html += '<div class="col-12 text-center py-5 d-none" id="galleryEmpty"><p class="mb-0">No images in this category yet.</p></div>';
        grid.innerHTML = html;
    }

    function setupFilterClicks() {
        var buttons = document.querySelectorAll('#galleryFilters .filter-btn');
        var items = document.querySelectorAll('.gallery-item');
        buttons.forEach(function (btn) {
            btn.addEventListener('click', function () {
                buttons.forEach(function (b) { b.classList.remove('active'); });
                btn.classList.add('active');
                var f = btn.getAttribute('data-filter');
                items.forEach(function (item) {
                    var show = f === 'all' || item.getAttribute('data-category') === f;
                    item.classList.toggle('hide', !show);
                });
                var anyVisible = Array.prototype.some.call(items, function (i) { return !i.classList.contains('hide'); });
                document.getElementById('galleryEmpty').classList.toggle('d-none', anyVisible);
            });
        });
    }

    function setupLightbox() {
        var items = Array.prototype.slice.call(document.querySelectorAll('.gallery-item'));
        var modalEl = document.getElementById('galleryModal');
        if (!modalEl || typeof bootstrap === 'undefined') return;
        var modal = new bootstrap.Modal(modalEl);
        var modalImg = document.getElementById('modalImg');
        var modalCaption = document.getElementById('modalCaption');
        var current = 0;

        function visibleItems() {
            return items.filter(function (i) { return !i.classList.contains('hide'); });
        }

        function show(index) {
            var list = visibleItems();
            if (!list.length) return;
            current = (index + list.length) % list.length;
            var card = list[current].querySelector('.gallery-card');
            var img = card.querySelector('img');
            modalImg.src = img.getAttribute('src');
            modalImg.alt = img.getAttribute('alt');
            modalCaption.textContent = card.getAttribute('data-title') || '';
        }

        items.forEach(function (item) {
            var card = item.querySelector('.gallery-card');
            function open() {
                show(visibleItems().indexOf(item));
                modal.show();
            }
            card.addEventListener('click', open);
            card.addEventListener('keydown', function (e) {
                if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); }
            });
        });

        modalEl.querySelector('.lb-prev').addEventListener('click', function () { show(current - 1); });
        modalEl.querySelector('.lb-next').addEventListener('click', function () { show(current + 1); });
        document.addEventListener('keydown', function (e) {
            if (!modalEl.classList.contains('show')) return;
            if (e.key === 'ArrowLeft') show(current - 1);
            if (e.key === 'ArrowRight') show(current + 1);
        });
    }

    /* ------------------------------------------------------------------
     * 5. FOOTER  (works on every page that has <div id="footerRow">)
     * ------------------------------------------------------------------ */
    function initFooter() {
        var row = document.getElementById('footerRow');
        if (!row) return;   // page has no dynamic footer

        sanityFetch(QUERIES.footer).then(function (f) {
            if (!f) return;   // nothing in Sanity -> keep static footer as fallback
            var html = '';
            html += footerContact(f.contactInfo || {}, f.socialLinks);
            html += footerOpening(f.openingTime || {});
            html += footerServices(f.services || {});
            html += footerNewsletter(f.newsletter || {});
            row.innerHTML = html;
        }).catch(function (err) {
            console.error('Footer load failed, keeping static footer.', err);
        });
    }

    function footerContact(c, socials) {
        var email = clean(c.email);
        var phone = clean(c.phone);
        var wa = clean(c.whatsapp);
        var h = '<div class="col-md-6 col-lg-6 col-xl-3"><div class="footer-item d-flex flex-column">' +
            '<h4 class="text-secondary mb-4">' + esc(c.heading || 'Contact Info') + '</h4>';

        (c.addresses || []).forEach(function (a) {
            var loc = clean(a.location).replace(/^location\s*:\s*/i, '');
            h += '<a href="#"><i class="fa fa-map-marker-alt me-2"></i> ' + esc(loc) +
                (a.isComingSoon ? ' (Coming Soon)' : '') + '</a>';
        });

        if (email) {
            h += '<a href="mailto:' + esc(email) + '" class="footer-email d-flex align-items-center flex-nowrap">' +
                '<i class="fas fa-envelope me-2 flex-shrink-0"></i><span>' + esc(email) + '</span></a>';
        }
        if (phone) {
            h += '<a href="tel:' + esc(phone.replace(/[^\d+]/g, '')) + '"><i class="fas fa-phone me-2"></i> ' + esc(phone) + '</a>';
        }
        if (wa) {
            h += '<a href="https://wa.me/' + esc(wa.replace(/\D/g, '')) + '" class="mb-3"><i class="fab fa-whatsapp me-2"></i> ' + esc(wa) + '</a>';
        }

        h += '<div class="d-flex align-items-center"><i class="fas fa-share fa-2x text-secondary me-2"></i>';
        var list = FOOTER_SOCIALS;
        if (socials && socials.length) {
            list = socials.filter(function (s) { return s && s.url; }).map(function (s) {
                var p = clean(s.platform).toLowerCase();
                return {
                    icon: PLATFORM_ICONS[p] || 'fas fa-link',
                    label: p.charAt(0).toUpperCase() + p.slice(1),
                    url: clean(s.url)
                };
            });
        }
        list.forEach(function (s) {
            h += '<a class="btn mx-1" href="' + esc(s.url) + '" target="_blank" rel="noopener" aria-label="' + esc(s.label) + '"><i class="' + esc(s.icon) + '"></i></a>';
        });
        h += '</div></div></div>';
        return h;
    }

    function footerOpening(o) {
        var h = '<div class="col-md-6 col-lg-6 col-xl-3"><div class="footer-item d-flex flex-column">' +
            '<h4 class="text-secondary mb-4">' + esc(o.heading || 'Opening Time') + '</h4>';
        (o.schedule || []).forEach(function (d) {
            var day = clean(d.day);
            day = day.charAt(0).toUpperCase() + day.slice(1);
            h += '<div class="mb-3"><h6 class="text-muted mb-0">' + esc(day) + ':</h6>' +
                '<p class="text-white mb-0">' + (d.isClosed ? 'Closed' : esc(clean(d.time))) + '</p></div>';
        });
        h += '</div></div>';
        return h;
    }

    function footerServices(s) {
        var h = '<div class="col-md-6 col-lg-6 col-xl-3"><div class="footer-item d-flex flex-column">' +
            '<h4 class="text-secondary mb-4">' + esc(s.heading || 'Our Services') + '</h4>';
        (s.items || []).forEach(function (it) {
            h += '<a href="' + esc(it.link || 'service.html') + '"><i class="fas fa-angle-right me-2"></i> ' + esc(clean(it.name)) + '</a>';
        });
        h += '</div></div>';
        return h;
    }

    function footerNewsletter(n) {
        return '<div class="col-md-6 col-lg-6 col-xl-3"><div class="footer-item">' +
            '<h4 class="text-secondary mb-4">' + esc(n.heading || 'Newsletter') + '</h4>' +
            '<p class="text-white mb-3">' + esc(n.description || '') + '</p>' +
            '<div class="position-relative mx-auto rounded-pill">' +
            '<input class="form-control border-0 rounded-pill w-100 py-3 ps-4 pe-5" type="email" placeholder="' + esc(n.placeholder || 'Enter your email') + '">' +
            '<button type="button" class="btn btn-primary rounded-pill position-absolute top-0 end-0 py-2 mt-2 me-2">' + esc(n.buttonText || 'Sign Up') + '</button>' +
            '</div></div></div>';
    }

    /* ------------------------------------------------------------------
     * 6. ABOUT PAGE  (works on pages that have <div id="aboutSections">)
     * ------------------------------------------------------------------ */
    function initAbout() {
        var sections = document.getElementById('aboutSections');
        if (!sections) return;   // not the about page

        sanityFetch(QUERIES.about).then(function (a) {
            if (!a) return;   // nothing in Sanity -> keep static content

            var sub = document.getElementById('aboutSubtitle');
            var head = document.getElementById('aboutHeading');
            var desc = document.getElementById('aboutDescription');
            var closing = document.getElementById('aboutClosing');

            if (sub && a.subtitle) sub.textContent = clean(a.subtitle);
            if (head && a.heading) head.textContent = clean(a.heading);
            if (desc && a.description) desc.textContent = clean(a.description);

            // Titled paragraphs: "Immigration.", "Education.", "How we work."
            if (a.contentSections && a.contentSections.length) {
                var html = '';
                a.contentSections.forEach(function (s) {
                    html += '<p class="mb-3"><strong class="text-primary">' + esc(clean(s.title)) + '</strong> ' +
                        esc(clean(s.description)) + '</p>';
                });
                sections.innerHTML = html;
            }

            // Closing paragraph + bold tagline
            if (closing && a.closingDescription) {
                closing.innerHTML = esc(clean(a.closingDescription)) +
                    (a.tagline ? ' <strong class="text-primary">' + esc(clean(a.tagline)) + '</strong>' : '');
            }

            // Image from Sanity (replaces the first image in .about-images)
            var img = document.querySelector('.about-images img');
            if (img) {
                var src = a.imageUrl || imageUrl(a.image);
                if (src) {
                    var original = img.getAttribute('src');
                    img.onerror = function () { img.onerror = null; img.src = original; };   // fallback to old image
                    img.src = src;
                }
                if (a.imageAlt) img.alt = clean(a.imageAlt);
            }
        }).catch(function (err) {
            console.error('About load failed, keeping static content.', err);
        });
    }

    /* ------------------------------------------------------------------
 * SERVICES PAGE (works on pages that have <div id="svcVisaGrid">)
 * ------------------------------------------------------------------ */
function setText(id, value) {
    var el = document.getElementById(id);
    if (el && value) el.textContent = clean(value);
}

function setLink(id, text, href) {
    var el = document.getElementById(id);
    if (!el) return;
    if (text) el.textContent = clean(text);
    if (href) el.setAttribute('href', clean(href));
        if (text) el.classList.remove('d-none'); 
}

function pickFallback(prefix, i, count) {
    return prefix + ((i % count) + 1) + '.jpg';   // e.g. img/service-1.jpg
}

function initServicesPage() {
    if (!document.getElementById('svcVisaGrid')) return;   // not the services page

    sanityFetch(QUERIES.servicesPage).then(function (p) {
        if (!p) return;   // nothing in Sanity -> keep static content
        setText('svcPageTitle', p.pageTitle);
        renderVisaServices(p.visaServicesSection || {});
        renderStats(p.statistics);
        renderCountries(p.countriesSection || {});
        renderTraining(p.trainingSection || {});
    }).catch(function (err) {
        console.error('Services page load failed, keeping static content.', err);
    });
}

function renderVisaServices(s) {
    setText('svcVisaSubtitle', s.subtitle);
    setText('svcVisaHeading', s.heading);
    setText('svcVisaDescription', s.description);

    var grid = document.getElementById('svcVisaGrid');
    if (!grid || !s.services || !s.services.length) return;   // keep static cards

    var html = '';
    s.services.forEach(function (it, i) {
        var name = esc(clean(it.serviceName));
        var link = esc(clean(it.link) || 'contact.html');
        var btn = esc(clean(it.buttonText) || 'Explore More');
        var img = imageUrl(it.image) || pickFallback('img/service-', i, 3);
        var img = imageUrl(it.image);   // visa services
var img = imageUrl(c.image);    // countries
var img = imageUrl(c.image);    // training
        var alt = esc(clean(it.alt) || clean(it.serviceName));
        html +=
            '<div class="col-lg-6 col-xl-4"><div class="service-item"><div class="service-inner">' +
                '<div class="service-img"><img src="' + esc(img) + '" class="img-fluid w-100 rounded" alt="' + alt + '"></div>' +
                '<div class="service-title">' +
                    '<div class="service-title-name">' +
                        '<div class="bg-primary text-center rounded p-3 mx-5 mb-4"><a href="' + link + '" class="h4 text-white mb-0">' + name + '</a></div>' +
                        '<a class="btn bg-light text-secondary rounded-pill py-3 px-5 mb-4" href="' + link + '">' + btn + '</a>' +
                    '</div>' +
                    '<div class="service-content pb-4">' +
                        '<a href="' + link + '"><h4 class="text-white mb-4 py-3">' + name + '</h4></a>' +
                        '<div class="px-4"><p class="mb-4">' + esc(clean(it.description)) + '</p>' +
                        '<a class="btn btn-primary border-secondary rounded-pill text-white py-3 px-5" href="' + link + '">' + btn + '</a></div>' +
                    '</div>' +
                '</div>' +
            '</div></div></div>';
    });
    grid.innerHTML = html;
}

function renderStats(stats) {
    var row = document.getElementById('svcStatsRow');
    if (!row || !stats || !stats.length) return;   // keep static counters

    var html = '';
    stats.forEach(function (st) {
        html +=
            '<div class="col-12 col-sm-6 col-md-6 col-xl-3"><div class="counter">' +
                '<div class="counter-icon"><i class="' + esc(clean(st.icon) || 'fas fa-star') + '"></i></div>' +
                '<div class="counter-content"><h3>' + esc(clean(st.title)) + '</h3>' +
                    '<div class="d-flex align-items-center justify-content-center">' +
                        '<span class="counter-value" data-toggle="counter-up">' + esc(clean(st.count)) + '</span>' +
                        (st.showPlus ? '<h4 class="text-secondary mb-0" style="font-weight: 600; font-size: 25px;">+</h4>' : '') +
                    '</div>' +
                '</div>' +
            '</div></div>';
    });
    row.innerHTML = html;

    // Re-run the counter animation on the new numbers (safe if plugin is missing)
    try {
        if (window.jQuery && jQuery.fn.counterUp) {
            jQuery('#svcStatsRow [data-toggle="counter-up"]').counterUp({ delay: 10, time: 2000 });
        }
    } catch (e) { /* numbers are already visible, animation is optional */ }
}

function renderCountries(s) {
    setText('svcCountriesSubtitle', s.subtitle);
    setText('svcCountriesHeading', s.heading);
    setText('svcCountriesDescription', s.description);
    setLink('svcCountriesBtn', s.buttonText, s.buttonLink);

    var row = document.getElementById('svcCountriesRow');
    var btnCol = document.getElementById('svcCountriesBtnCol');
    if (!row || !btnCol || !s.countries || !s.countries.length) return;   // keep static cards

    var html = '';
    s.countries.forEach(function (c, i) {
        var name = esc(clean(c.countryName));
        var link = esc(clean(c.link) || 'contact.html');
        var img = imageUrl(c.image) || pickFallback('img/country-', i, 2);
        var flag = imageUrl(c.flag) || clean(c.flagUrl) || '';
        html +=
            '<div class="col-lg-6 col-xl-4 mb-5 mb-lg-0" data-card><div class="country-item">' +
                '<div class="rounded overflow-hidden"><img src="' + esc(img) + '" class="img-fluid w-100 rounded" alt="' + esc(clean(c.alt) || clean(c.countryName)) + '"></div>' +
                (flag ? '<div class="country-flag"><img src="' + esc(flag) + '" class="img-fluid rounded-circle" style="width:90px;height:90px;object-fit:cover;" alt="' + name + ' flag"></div>' : '') +
                '<div class="country-name"><a href="' + link + '" class="text-white fs-4">' + name + '</a></div>' +
            '</div></div>';
    });

    Array.prototype.forEach.call(row.querySelectorAll('[data-card]'), function (el) { el.remove(); });
    btnCol.insertAdjacentHTML('beforebegin', html);
}

function renderTraining(s) {
    setText('svcTrainingSubtitle', s.subtitle);
    setText('svcTrainingHeading', s.heading);
    setText('svcTrainingDescription', s.description);
    setLink('svcTrainingBtn', s.buttonText, s.buttonLink);

    var row = document.getElementById('svcTrainingRow');
    var btnCol = document.getElementById('svcTrainingBtnCol');
    if (!row || !btnCol || !s.courses || !s.courses.length) return;   // keep static cards

    var html = '';
    s.courses.forEach(function (c, i) {
        var name = esc(clean(c.courseName));
        var shortName = esc(clean(c.shortName) || clean(c.courseName).replace(/\s*coaching\s*$/i, ''));
        var link = esc(clean(c.link) || 'contact.html');
        var linkText = esc(clean(c.linkText) || 'Read More');
        var img = imageUrl(c.image) || pickFallback('img/training-', i, 4);
        html +=
            '<div class="col-lg-6 col-xl-3" data-card><div class="training-item">' +
                '<div class="training-inner">' +
                    '<img src="' + esc(img) + '" class="img-fluid w-100 rounded" alt="' + esc(clean(c.alt) || clean(c.courseName)) + '">' +
                    '<div class="training-title-name">' +
                        '<a href="' + link + '" class="h4 text-white mb-0">' + shortName + '</a>' +
                        '<a href="' + link + '" class="h4 text-white mb-0">Coaching</a>' +
                    '</div>' +
                '</div>' +
                '<div class="training-content bg-secondary rounded-bottom p-4">' +
                    '<a href="' + link + '"><h4 class="text-white">' + name + '</h4></a>' +
                    '<p class="text-white-50">' + esc(clean(c.description)) + '</p>' +
                    '<a class="btn btn-secondary rounded-pill text-white p-0" href="' + link + '">' + linkText + ' <i class="fa fa-arrow-right"></i></a>' +
                '</div>' +
            '</div></div>';
    });

    Array.prototype.forEach.call(row.querySelectorAll('[data-card]'), function (el) { el.remove(); });
    btnCol.insertAdjacentHTML('beforebegin', html);
}



    /* ------------------------------------------------------------------
     * TOPBAR  (works on every page that has <div id="topbarSocials">)
     * ------------------------------------------------------------------ */
    function initTopbar() {
        var emailEl = document.getElementById('topbarEmail');
        var phoneEl = document.getElementById('topbarPhone');
        var socialsEl = document.getElementById('topbarSocials');
        if (!emailEl && !phoneEl && !socialsEl) return;   // page has no dynamic topbar

        sanityFetch(QUERIES.topbar).then(function (t) {
            if (!t) return;   // nothing in Sanity -> keep static topbar

            // Email
            var email = clean(t.email);
            if (emailEl && email) {
                emailEl.setAttribute('href', 'mailto:' + email);
                var emailText = document.getElementById('topbarEmailText');
                if (emailText) emailText.textContent = email;
            }

            // Phone
            var phone = clean(t.phone);
            if (phoneEl && phone) {
                phoneEl.setAttribute('href', 'tel:' + phone.replace(/[^\d+]/g, ''));
                var phoneText = document.getElementById('topbarPhoneText');
                if (phoneText) phoneText.textContent = phone;
            }

            // Social links (skips inactive ones and ones with no platform/url)
            if (socialsEl && t.socialLinks && t.socialLinks.length) {
                var list = t.socialLinks.filter(function (s) {
                    return s && s.isActive !== false && clean(s.url) && clean(s.platform);
                });
                if (!list.length) return;   // keep static icons

                var html = '';
                list.forEach(function (s, i) {
                    var p = clean(s.platform).toLowerCase();
                    var icon = PLATFORM_ICONS[p] || 'fas fa-link';
                    var last = (i === list.length - 1);
                    html += '<a class="btn btn-sm btn-outline-light btn-square rounded-circle' + (last ? '' : ' me-2') + '"' +
                        ' href="' + esc(clean(s.url)) + '" target="_blank" rel="noopener" aria-label="' + esc(p) + '">' +
                        '<i class="' + esc(icon) + ' fw-normal text-secondary"></i></a>';
                });
                socialsEl.innerHTML = html;
            }
        }).catch(function (err) {
            console.error('Topbar load failed, keeping static topbar.', err);
        });
    }


        /* ------------------------------------------------------------------
     * CONTACT PAGE  (works on pages that have <div id="contactOffices">)
     * ------------------------------------------------------------------ */
    var OFFICE_ICONS = {
        map: 'fas fa-map-marked-alt',
        building: 'fas fa-building'
    };

    function setContactLink(wrapId, linkId, value, type) {
        var wrap = document.getElementById(wrapId);
        var link = document.getElementById(linkId);
        var val = clean(value);
        if (!wrap || !link || !val) return;
        link.textContent = val;
        link.setAttribute('href', type === 'tel'
            ? 'tel:' + val.replace(/[^\d+]/g, '')
            : 'mailto:' + val);
        wrap.classList.remove('d-none');
    }

    function initContactPage() {
        var officesEl = document.getElementById('contactOffices');
        if (!officesEl) return;   // not the contact page

        sanityFetch(QUERIES.contactPage).then(function (c) {
            if (!c) return;   // nothing in Sanity

            // Header texts
            setText('contactSubtitle', c.subtitle);
            setText('contactHeading', c.heading);
            setText('contactDescription', c.description);
            setText('contactQuickTitle', c.quickContactTitle);

            // Offices (skips hidden ones)
            var offices = (c.offices || []).filter(function (o) {
                return o && o.isActive !== false && clean(o.officeName);
            });
            var html = '';
            offices.forEach(function (o) {
                var icon = OFFICE_ICONS[o.icon] || OFFICE_ICONS.map;
                var badge = clean(o.status)
                    ? ' <span class="badge bg-secondary ms-2">' + esc(clean(o.status)) + '</span>'
                    : '';
                html +=
                    '<div class="d-flex border-bottom mb-4 pb-4">' +
                        '<i class="' + esc(icon) + ' fa-4x text-primary bg-light p-3 rounded contact-icon"></i>' +
                        '<div class="ps-3">' +
                            '<h5>' + esc(clean(o.officeName)) + badge + '</h5>' +
                            '<p class="mb-0">' + esc(clean(o.location)) + '</p>' +
                        '</div>' +
                    '</div>';
            });
            officesEl.innerHTML = html;

            // Quick contact details
            setContactLink('contactUkPhoneWrap', 'contactUkPhone', c.ukPhone, 'tel');
            setContactLink('contactIndiaPhoneWrap', 'contactIndiaPhone', c.indiaPhone, 'tel');
            setContactLink('contactEmailWrap', 'contactEmail', c.email, 'mailto');

            // Show the Quick Contact block only if the title or any detail exists
            var quick = document.getElementById('contactQuickBlock');
            if (quick && (clean(c.quickContactTitle) || clean(c.ukPhone) || clean(c.indiaPhone) || clean(c.email))) {
                quick.classList.remove('d-none');
            }
        }).catch(function (err) {
            console.error('Contact page load failed.', err);
        });
    }
    /* ------------------------------------------------------------------
     * 7. EXPOSE + AUTO INIT
     * ------------------------------------------------------------------ */
    window.RootsSanity = {
        config: SANITY,
        fetch: sanityFetch,
        imageUrl: imageUrl,
        queries: QUERIES
    };

    document.addEventListener('DOMContentLoaded', function () {
        initGallery();
        initFooter();
        initAbout();
         initServicesPage(); 
             initTopbar();
                initContactPage();
        // add future inits here, e.g. initTestimonials(); initServices();
    });
})();