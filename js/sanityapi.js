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
        homeServices: '*[_type == "sectionFourUkVisaServicesSectionHomepage" && isActive != false][0]{ ..., services[]{ ..., "imageUrl": image.asset->url } }' ,  // NEW
            contactPage: '*[_type == "contactPage" && isActive != false][0]',
            homeTraining: '*[_type == "homepageTrainingSectionSeven" && isActive != false][0]{ ..., trainings[]{ ..., "imageUrl": image.asset->url } }' ,  // NEW
            heroCarousel: '*[_type == "homepageherotopslidimgimage" && isActive != false][0]'  , // NEW
          homeAbout: '*[_type == "homepagesectiontwoabout" && isActive != false][0]{ ..., "img1": images.firstImage.asset->url, "img2": images.secondImage.asset->url }' ,
          homeCounters: '*[_type == "sectionThreeVisaProcessCounterHomepage" && isActive != false][0]' ,  // NEW
          homeCta: '*[_type == "homepageCtaSectionEight" && isActive != false][0]' ,   // NEW
          homeCountries: '*[_type == "sectionSixCountriesHomepage" && isActive != false][0]{ ..., countries[]{ ..., "bgUrl": backgroundImage.asset->url, "flagUrl": flagImage.asset->url } }' ,
          homeWhyUs: '*[_type == "sectionFiveWhyChooseUsHomepage" && isActive != false][0]'   // NEW   // NEW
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



/* ------------------------------------------------------------------
 * SERVICES PAGE (works on pages that have <div id="svcVisaGrid">)
 * ------------------------------------------------------------------ */
function initServicesPage() {
    if (!document.getElementById('svcVisaGrid')) return;   // not the services page

    sanityFetch(QUERIES.servicesPage).then(function (p) {
        if (!p) return;   // nothing in Sanity
        setText('svcPageTitle', p.pageTitle);
        renderVisaServices(p.visaServicesSection || {});
        renderStats(p.statistics);
        renderCountries(p.countriesSection || {});
        renderTraining(p.trainingSection || {});

        try {
            if (typeof WOW !== 'undefined') new WOW({ live: false }).init();
        } catch (e) { /* animation is optional */ }
    }).catch(function (err) {
        console.error('Services page load failed.', err);
    });
}

function renderVisaServices(s) {
    setText('svcVisaSubtitle', s.subtitle);
    setText('svcVisaHeading', s.heading);
    setText('svcVisaDescription', s.description);

    var grid = document.getElementById('svcVisaGrid');
    if (!grid || !s.services || !s.services.length) return;

    var html = '';
    s.services.forEach(function (it, i) {
        var title = clean(it.serviceName);
        if (!title) return;
        var name = esc(title);
        var link = esc(clean(it.link) || 'contact.html');
        var btn = esc(clean(it.buttonText) || 'Explore More');
        var src = it.imageUrl || imageUrl(it.image);
        var alt = esc(clean(it.alt) || title);
        var delay = ((i % 3) * 0.2 + 0.1).toFixed(1) + 's';

        console.log(title + ' image URL:', src);   // remove once working

        html +=
            '<div class="col-lg-6 col-xl-4 wow fadeInUp" data-wow-delay="' + delay + '"><div class="service-item"><div class="service-inner">' +
                '<div class="service-img">' +
                    (src ? '<img src="' + esc(src) + '" class="img-fluid w-100 rounded" alt="' + alt + '">' : '') +
                '</div>' +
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
    if (!row || !stats || !stats.length) return;

    var html = '';
    stats.forEach(function (st, i) {
        var delay = (i * 0.2 + 0.1).toFixed(1) + 's';
        html +=
            '<div class="col-12 col-sm-6 col-md-6 col-xl-3 wow fadeInUp" data-wow-delay="' + delay + '"><div class="counter">' +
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

    try {
        if (window.jQuery && jQuery.fn.counterUp) {
            jQuery('#svcStatsRow [data-toggle="counter-up"]').counterUp({ delay: 10, time: 2000 });
        }
    } catch (e) { /* numbers are already visible */ }
}

function renderCountries(s) {
    setText('svcCountriesSubtitle', s.subtitle);
    setText('svcCountriesHeading', s.heading);
    setText('svcCountriesDescription', s.description);
    setLink('svcCountriesBtn', s.buttonText, s.buttonLink);

    var row = document.getElementById('svcCountriesRow');
    var btnCol = document.getElementById('svcCountriesBtnCol');
    if (!row || !btnCol || !s.countries || !s.countries.length) return;

    var html = '';
    s.countries.forEach(function (c, i) {
        var title = clean(c.countryName);
        if (!title) return;
        var name = esc(title);
        var link = esc(clean(c.link) || 'contact.html');
        var bg = c.imageUrl || imageUrl(c.image);
        var flag = c.flagImgUrl || imageUrl(c.flag) || clean(c.flagUrl);   // uploaded flag first, then URL
        var delay = (i * 0.2 + 0.1).toFixed(1) + 's';

        console.log(title + ' image URLs:', bg, flag);   // remove once working

        html +=
            '<div class="col-lg-6 col-xl-4 mb-5 mb-lg-0 wow fadeInUp" data-wow-delay="' + delay + '" data-card><div class="country-item">' +
                (bg ? '<div class="rounded overflow-hidden"><img src="' + esc(bg) + '" class="img-fluid w-100 rounded" alt="' + esc(clean(c.alt) || title) + '"></div>' : '') +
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
    if (!row || !btnCol || !s.courses || !s.courses.length) return;

    var html = '';
    s.courses.forEach(function (c, i) {
        var title = clean(c.courseName);
        if (!title) return;
        var name = esc(title);
        var shortName = esc(clean(c.shortName) || title.replace(/\s*coaching\s*$/i, ''));
        var link = esc(clean(c.link) || 'contact.html');
        var linkText = esc(clean(c.linkText) || 'Read More');
        var src = c.imageUrl || imageUrl(c.image);
        var delay = (i * 0.2 + 0.1).toFixed(1) + 's';

        console.log(title + ' image URL:', src);   // remove once working

        html +=
            '<div class="col-lg-6 col-xl-3 wow fadeInUp" data-wow-delay="' + delay + '" data-card><div class="training-item">' +
                '<div class="training-inner">' +
                    (src ? '<img src="' + esc(src) + '" class="img-fluid w-100 rounded" alt="' + esc(clean(c.alt) || title) + '">' : '') +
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
// function pickFallback(prefix, i, count) {
//     return prefix + ((i % count) + 1) + '.jpg';   // e.g. img/service-1.jpg
// }

// function initServicesPage() {
//     if (!document.getElementById('svcVisaGrid')) return;   // not the services page

//     sanityFetch(QUERIES.servicesPage).then(function (p) {
//         if (!p) return;   // nothing in Sanity -> keep static content
//         setText('svcPageTitle', p.pageTitle);
//         renderVisaServices(p.visaServicesSection || {});
//         renderStats(p.statistics);
//         renderCountries(p.countriesSection || {});
//         renderTraining(p.trainingSection || {});
//     }).catch(function (err) {
//         console.error('Services page load failed, keeping static content.', err);
//     });
// }

// function renderVisaServices(s) {
//     setText('svcVisaSubtitle', s.subtitle);
//     setText('svcVisaHeading', s.heading);
//     setText('svcVisaDescription', s.description);

//     var grid = document.getElementById('svcVisaGrid');
//     if (!grid || !s.services || !s.services.length) return;   // keep static cards

//     var html = '';
//     s.services.forEach(function (it, i) {
//         var name = esc(clean(it.serviceName));
//         var link = esc(clean(it.link) || 'contact.html');
//         var btn = esc(clean(it.buttonText) || 'Explore More');
//         var img = imageUrl(it.image) || pickFallback('img/service-', i, 3);
//         var img = imageUrl(it.image);   // visa services
// var img = imageUrl(c.image);    // countries
// var img = imageUrl(c.image);    // training
//         var alt = esc(clean(it.alt) || clean(it.serviceName));
//         html +=
//             '<div class="col-lg-6 col-xl-4"><div class="service-item"><div class="service-inner">' +
//                 '<div class="service-img"><img src="' + esc(img) + '" class="img-fluid w-100 rounded" alt="' + alt + '"></div>' +
//                 '<div class="service-title">' +
//                     '<div class="service-title-name">' +
//                         '<div class="bg-primary text-center rounded p-3 mx-5 mb-4"><a href="' + link + '" class="h4 text-white mb-0">' + name + '</a></div>' +
//                         '<a class="btn bg-light text-secondary rounded-pill py-3 px-5 mb-4" href="' + link + '">' + btn + '</a>' +
//                     '</div>' +
//                     '<div class="service-content pb-4">' +
//                         '<a href="' + link + '"><h4 class="text-white mb-4 py-3">' + name + '</h4></a>' +
//                         '<div class="px-4"><p class="mb-4">' + esc(clean(it.description)) + '</p>' +
//                         '<a class="btn btn-primary border-secondary rounded-pill text-white py-3 px-5" href="' + link + '">' + btn + '</a></div>' +
//                     '</div>' +
//                 '</div>' +
//             '</div></div></div>';
//     });
//     grid.innerHTML = html;
// }

// function renderStats(stats) {
//     var row = document.getElementById('svcStatsRow');
//     if (!row || !stats || !stats.length) return;   // keep static counters

//     var html = '';
//     stats.forEach(function (st) {
//         html +=
//             '<div class="col-12 col-sm-6 col-md-6 col-xl-3"><div class="counter">' +
//                 '<div class="counter-icon"><i class="' + esc(clean(st.icon) || 'fas fa-star') + '"></i></div>' +
//                 '<div class="counter-content"><h3>' + esc(clean(st.title)) + '</h3>' +
//                     '<div class="d-flex align-items-center justify-content-center">' +
//                         '<span class="counter-value" data-toggle="counter-up">' + esc(clean(st.count)) + '</span>' +
//                         (st.showPlus ? '<h4 class="text-secondary mb-0" style="font-weight: 600; font-size: 25px;">+</h4>' : '') +
//                     '</div>' +
//                 '</div>' +
//             '</div></div>';
//     });
//     row.innerHTML = html;

//     // Re-run the counter animation on the new numbers (safe if plugin is missing)
//     try {
//         if (window.jQuery && jQuery.fn.counterUp) {
//             jQuery('#svcStatsRow [data-toggle="counter-up"]').counterUp({ delay: 10, time: 2000 });
//         }
//     } catch (e) { /* numbers are already visible, animation is optional */ }
// }

// function renderCountries(s) {
//     setText('svcCountriesSubtitle', s.subtitle);
//     setText('svcCountriesHeading', s.heading);
//     setText('svcCountriesDescription', s.description);
//     setLink('svcCountriesBtn', s.buttonText, s.buttonLink);

//     var row = document.getElementById('svcCountriesRow');
//     var btnCol = document.getElementById('svcCountriesBtnCol');
//     if (!row || !btnCol || !s.countries || !s.countries.length) return;   // keep static cards

//     var html = '';
//     s.countries.forEach(function (c, i) {
//         var name = esc(clean(c.countryName));
//         var link = esc(clean(c.link) || 'contact.html');
//         var img = imageUrl(c.image) || pickFallback('img/country-', i, 2);
//         var flag = imageUrl(c.flag) || clean(c.flagUrl) || '';
//         html +=
//             '<div class="col-lg-6 col-xl-4 mb-5 mb-lg-0" data-card><div class="country-item">' +
//                 '<div class="rounded overflow-hidden"><img src="' + esc(img) + '" class="img-fluid w-100 rounded" alt="' + esc(clean(c.alt) || clean(c.countryName)) + '"></div>' +
//                 (flag ? '<div class="country-flag"><img src="' + esc(flag) + '" class="img-fluid rounded-circle" style="width:90px;height:90px;object-fit:cover;" alt="' + name + ' flag"></div>' : '') +
//                 '<div class="country-name"><a href="' + link + '" class="text-white fs-4">' + name + '</a></div>' +
//             '</div></div>';
//     });

//     Array.prototype.forEach.call(row.querySelectorAll('[data-card]'), function (el) { el.remove(); });
//     btnCol.insertAdjacentHTML('beforebegin', html);
// }

// function renderTraining(s) {
//     setText('svcTrainingSubtitle', s.subtitle);
//     setText('svcTrainingHeading', s.heading);
//     setText('svcTrainingDescription', s.description);
//     setLink('svcTrainingBtn', s.buttonText, s.buttonLink);

//     var row = document.getElementById('svcTrainingRow');
//     var btnCol = document.getElementById('svcTrainingBtnCol');
//     if (!row || !btnCol || !s.courses || !s.courses.length) return;   // keep static cards

//     var html = '';
//     s.courses.forEach(function (c, i) {
//         var name = esc(clean(c.courseName));
//         var shortName = esc(clean(c.shortName) || clean(c.courseName).replace(/\s*coaching\s*$/i, ''));
//         var link = esc(clean(c.link) || 'contact.html');
//         var linkText = esc(clean(c.linkText) || 'Read More');
//         var img = imageUrl(c.image) || pickFallback('img/training-', i, 4);
//         html +=
//             '<div class="col-lg-6 col-xl-3" data-card><div class="training-item">' +
//                 '<div class="training-inner">' +
//                     '<img src="' + esc(img) + '" class="img-fluid w-100 rounded" alt="' + esc(clean(c.alt) || clean(c.courseName)) + '">' +
//                     '<div class="training-title-name">' +
//                         '<a href="' + link + '" class="h4 text-white mb-0">' + shortName + '</a>' +
//                         '<a href="' + link + '" class="h4 text-white mb-0">Coaching</a>' +
//                     '</div>' +
//                 '</div>' +
//                 '<div class="training-content bg-secondary rounded-bottom p-4">' +
//                     '<a href="' + link + '"><h4 class="text-white">' + name + '</h4></a>' +
//                     '<p class="text-white-50">' + esc(clean(c.description)) + '</p>' +
//                     '<a class="btn btn-secondary rounded-pill text-white p-0" href="' + link + '">' + linkText + ' <i class="fa fa-arrow-right"></i></a>' +
//                 '</div>' +
//             '</div></div>';
//     });

//     Array.prototype.forEach.call(row.querySelectorAll('[data-card]'), function (el) { el.remove(); });
//     btnCol.insertAdjacentHTML('beforebegin', html);
// }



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
 * HOME HERO CAROUSEL (works on pages that have <div id="carouselInner">)
 * ------------------------------------------------------------------ */
function initHeroCarousel() {
    var inner = document.getElementById('carouselInner');
    var indicators = document.getElementById('carouselIndicators');
    if (!inner) return;   // not the home page

    sanityFetch(QUERIES.heroCarousel).then(function (doc) {
        if (!doc || !doc.slides) return;   // nothing in Sanity -> keep static slides

        // Only active slides that have an image
        var slides = doc.slides.filter(function (s) {
            return s && s.isActive !== false && imageUrl(s.image);
        });
        if (!slides.length) return;

        var slidesHtml = '';
        var dotsHtml = '';

        slides.forEach(function (s, i) {
            var active = i === 0 ? ' active' : '';
            var src = imageUrl(s.image);
            var alt = clean(s.imageAlt) || clean(s.heading);
            var link = clean(s.buttonLink) || 'contact.html';

            dotsHtml += '<li data-bs-target="#carouselId" data-bs-slide-to="' + i + '"' +
                (i === 0 ? ' class="active"' : '') + '></li>';

            slidesHtml +=
                '<div class="carousel-item' + active + '">' +
                    '<img src="' + esc(src) + '" class="img-fluid" alt="' + esc(alt) + '">' +
                    '<div class="carousel-caption">' +
                        '<div class="text-center p-4" style="max-width: 900px;">' +
                            '<h4 class="text-white text-uppercase fw-bold mb-3 mb-md-4">' + esc(clean(s.subtitle)) + '</h4>' +
                            '<h1 class="display-1 text-capitalize text-white mb-3 mb-md-4">' + esc(clean(s.heading)) + '</h1>' +
                            '<p class="text-white mb-4 mb-md-5 fs-5">' + esc(clean(s.description)) + '</p>' +
                            (clean(s.buttonText)
                                ? '<a class="btn btn-primary border-secondary rounded-pill text-white py-3 px-5" href="' + esc(link) + '">' + esc(clean(s.buttonText)) + '</a>'
                                : '') +
                        '</div>' +
                    '</div>' +
                '</div>';
        });

        inner.innerHTML = slidesHtml;
        if (indicators) indicators.innerHTML = dotsHtml;

        // Hide arrows/dots if there is only one slide
        if (slides.length < 2) {
            document.querySelectorAll('#carouselId .carousel-control-prev, #carouselId .carousel-control-next')
                .forEach(function (b) { b.classList.add('d-none'); });
            if (indicators) indicators.classList.add('d-none');
        }

        // Re-initialise Bootstrap carousel on the new slides
        var el = document.getElementById('carouselId');
        if (el && typeof bootstrap !== 'undefined') {
            var existing = bootstrap.Carousel.getInstance(el);
            if (existing) existing.dispose();
            new bootstrap.Carousel(el, { ride: 'carousel' });
        }
    }).catch(function (err) {
        console.error('Hero carousel load failed, keeping static slides.', err);
    });
}

/* ------------------------------------------------------------------
 * HOME ABOUT SECTION (works on pages that have <div id="homeAbout">)
 * ------------------------------------------------------------------ */
function initHomeAbout() {
    if (!document.getElementById('homeAbout')) return;   // not the home page

    sanityFetch(QUERIES.homeAbout).then(function (a) {
        if (!a) return;   // nothing in Sanity

        // Texts
        setText('homeAboutSubtitle', a.subtitle);
        setText('homeAboutHeading', a.heading);
        setText('homeAboutDescription', a.description);

        // Features (icon + title)
        var featBox = document.getElementById('homeAboutFeatures');
        if (featBox) {
            featBox.innerHTML = (a.features || []).map(function (f) {
                return '<div class="col-12 col-sm-6 d-flex align-items-center">' +
                    '<i class="' + esc(clean(f.icon)) + ' fa-3x text-secondary"></i>' +
                    '<h5 class="ms-4">' + esc(clean(f.title)) + '</h5>' +
                '</div>';
            }).join('');
        }

        // Experience box
        if (a.experience) {
            setText('homeAboutExpNumber', a.experience.number);
            setText('homeAboutExpLabel', a.experience.label);
            var expIcon = document.getElementById('homeAboutExpIcon');
            if (expIcon && clean(a.experience.icon)) {
                expIcon.className = clean(a.experience.icon) + ' fa-4x text-primary';
            }
        }

        // Checklist (skips inactive items)
        var listBox = document.getElementById('homeAboutChecklist');
        if (listBox) {
            listBox.innerHTML = (a.checklist || [])
                .filter(function (c) { return c && c.isActive !== false && clean(c.text); })
                .map(function (c) {
                    return '<p class="text-primary h6 mb-3"><i class="fa fa-check-circle text-secondary me-2"></i> ' +
                        esc(clean(c.text)) + '</p>';
                }).join('');
        }

        // Contact / phone
        if (a.contact) {
            var raw = clean(a.contact.phoneLink || a.contact.phoneNumber);
            var tel = 'tel:' + raw.replace(/[^\d+]/g, '');
            ['homeAboutPhoneIconLink', 'homeAboutPhoneLink'].forEach(function (id) {
                var el = document.getElementById(id);
                if (el && raw) el.setAttribute('href', tel);
            });
            if (a.contact.phoneNumber) setText('homeAboutPhoneLink', 'Call: ' + clean(a.contact.phoneNumber));
            setText('homeAboutQuestion', a.contact.questionText);
            var phIcon = document.getElementById('homeAboutPhoneIcon');
            if (phIcon && clean(a.contact.icon)) {
                phIcon.className = clean(a.contact.icon) + ' text-primary fa-3x';
            }
        }

        // Images
        var imgs = a.images || {};
        var img1 = document.getElementById('homeAboutImg1');
        var img2 = document.getElementById('homeAboutImg2');

        // Build CDN URLs from the Sanity image references
        var img1Url = imageUrl(imgs.firstImage);    // https://cdn.sanity.io/images/e0m6havz/production/26f416cc...-500x250.png
        var img2Url = imageUrl(imgs.secondImage);   // empty if secondImage is not uploaded in Sanity

        console.log('About image URLs:', img1Url, img2Url);   // check in browser console (F12)

        if (img1 && img1Url) {
            img1.src = img1Url;
            img1.alt = clean(imgs.firstImageAlt);
            img1.classList.remove('d-none');
        }
        if (img2 && img2Url) {
            img2.src = img2Url;
            img2.alt = clean(imgs.secondImageAlt);
            img2.classList.remove('d-none');
        }
    }).catch(function (err) {
        console.error('Home about load failed.', err);
    });
}

/* ------------------------------------------------------------------
 * HOME COUNTERS (works on pages that have <div id="homeCounterRow">)
 * ------------------------------------------------------------------ */
function initHomeCounters() {
    var row = document.getElementById('homeCounterRow');
    if (!row) return;   // not the home page

    sanityFetch(QUERIES.homeCounters).then(function (doc) {
        if (!doc || !doc.counters || !doc.counters.length) return;

        // Sort by displayOrder (stable)
        var counters = doc.counters
            .map(function (c, idx) { c.idx = idx; return c; })
            .sort(function (a, b) {
                var ao = typeof a.displayOrder === 'number' ? a.displayOrder : 9999;
                var bo = typeof b.displayOrder === 'number' ? b.displayOrder : 9999;
                return (ao - bo) || (a.idx - b.idx);
            });

        var html = '';
        counters.forEach(function (c) {
            var delay = clean(c.animationDelay);
            html +=
                '<div class="col-12 col-sm-6 col-md-6 col-xl-3 wow fadeInUp"' +
                    (delay ? ' data-wow-delay="' + esc(delay) + '"' : '') + '>' +
                    '<div class="counter">' +
                        '<div class="counter-icon"><i class="' + esc(clean(c.icon)) + '"></i></div>' +
                        '<div class="counter-content">' +
                            '<h3>' + esc(clean(c.title)) + '</h3>' +
                            '<div class="d-flex align-items-center justify-content-center">' +
                                '<span class="counter-value" data-toggle="counter-up">' + esc(c.value) + '</span>' +
                                (clean(c.suffix)
                                    ? '<h4 class="text-secondary mb-0" style="font-weight: 600; font-size: 25px;">' + esc(clean(c.suffix)) + '</h4>'
                                    : '') +
                            '</div>' +
                        '</div>' +
                    '</div>' +
                '</div>';
        });
        row.innerHTML = html;

        // Run the count-up animation on the new numbers (safe if plugin is missing)
        try {
            if (window.jQuery && jQuery.fn.counterUp) {
                jQuery('#homeCounterRow [data-toggle="counter-up"]').counterUp({ delay: 10, time: 2000 });
            }
        } catch (e) { /* numbers are already visible, animation is optional */ }

        // Make the new .wow elements animate (safe if WOW is missing)
        try {
            if (typeof WOW !== 'undefined') new WOW({ live: false }).init();
        } catch (e) { /* animation is optional */ }
    }).catch(function (err) {
        console.error('Home counters load failed.', err);
    });
}


/* ------------------------------------------------------------------
 * HOME CTA BANNER (works on pages that have <div id="homeCta">)
 * ------------------------------------------------------------------ */
function initHomeCta() {
    if (!document.getElementById('homeCta')) return;   // not the home page

    sanityFetch(QUERIES.homeCta).then(function (c) {
        if (!c) return;   // nothing in Sanity

        // Texts
        setText('homeCtaSubtitle', c.subtitle);
        setText('homeCtaHeading', c.heading);
        setText('homeCtaDescription', c.description);

        // Consultation button (icon + text + link)
        var cb = c.consultationButton;
        var consult = document.getElementById('homeCtaConsult');
        if (consult && cb && clean(cb.text)) {
            var cIcon = clean(cb.icon) ? '<i class="' + esc(clean(cb.icon)) + ' me-2"></i>' : '';
            consult.innerHTML = cIcon + esc(clean(cb.text));
            consult.setAttribute('href', clean(cb.link) || 'contact.html');
            consult.classList.remove('d-none');
        }

        // Call button (icon + text + tel link)
        var cl = c.callButton;
        var call = document.getElementById('homeCtaCall');
        if (call && cl && clean(cl.text)) {
            var pIcon = clean(cl.icon) ? '<i class="' + esc(clean(cl.icon)) + ' me-2"></i>' : '';
            call.innerHTML = pIcon + esc(clean(cl.text));
            if (clean(cl.phoneNumber)) {
                call.setAttribute('href', 'tel:' + clean(cl.phoneNumber).replace(/[^\d+]/g, ''));
            }
            call.classList.remove('d-none');
        }
    }).catch(function (err) {
        console.error('Home CTA load failed.', err);
    });
}

/* ------------------------------------------------------------------
 * HOME COUNTRIES (works on pages that have <div id="homeCountriesRow">)
 * ------------------------------------------------------------------ */
function initHomeCountries() {
    var row = document.getElementById('homeCountriesRow');
    var btnCol = document.getElementById('homeCountriesBtnCol');
    if (!row || !btnCol) return;   // not the home page

    sanityFetch(QUERIES.homeCountries).then(function (doc) {
        if (!doc) return;   // nothing in Sanity

        // Header texts
        setText('homeCountriesSubtitle', doc.subtitle);
        setText('homeCountriesHeading', doc.heading);
        setText('homeCountriesDescription', doc.description);

        // Bottom button
        var btn = document.getElementById('homeCountriesBtn');
        if (btn && clean(doc.bottomButtonText)) {
            btn.textContent = clean(doc.bottomButtonText);
            btn.setAttribute('href', clean(doc.bottomButtonLink) || 'contact.html');
            btn.classList.remove('d-none');
        }

        // Active countries, sorted by displayOrder (stable)
        var countries = (doc.countries || [])
            .filter(function (c) { return c && c.isActive !== false && clean(c.countryName); })
            .map(function (c, idx) { c.idx = idx; return c; })
            .sort(function (a, b) {
                var ao = typeof a.displayOrder === 'number' ? a.displayOrder : 9999;
                var bo = typeof b.displayOrder === 'number' ? b.displayOrder : 9999;
                return (ao - bo) || (a.idx - b.idx);
            });

        var html = '';
        countries.forEach(function (c, i) {
            var name = clean(c.countryName);
            var link = clean(c.link) || 'contact.html';
            var bg = c.bgUrl || imageUrl(c.backgroundImage);
            var flag = c.flagUrl || imageUrl(c.flagImage);
            var delay = (0.1 + i * 0.2).toFixed(1) + 's';

            console.log(name + ' image URLs:', bg, flag);   // remove once working

            html +=
                '<div class="col-lg-6 col-xl-4 mb-5 mb-lg-0 wow fadeInUp" data-wow-delay="' + delay + '" data-card>' +
                    '<div class="country-item">' +
                        (bg
                            ? '<div class="rounded overflow-hidden"><img src="' + esc(bg) + '" class="img-fluid w-100 rounded" alt="' + esc(name) + ' immigration and visa services"></div>'
                            : '') +
                        (flag
                            ? '<div class="country-flag"><img src="' + esc(flag) + '" class="img-fluid rounded-circle" style="width:90px;height:90px;object-fit:cover;" alt="' + esc(name) + ' flag"></div>'
                            : '') +
                        '<div class="country-name"><a href="' + esc(link) + '" class="text-white fs-4">' + esc(name) + '</a></div>' +
                    '</div>' +
                '</div>';
        });

        // Remove any old cards, then insert the new ones before the button column
        Array.prototype.forEach.call(row.querySelectorAll('[data-card]'), function (el) { el.remove(); });
        btnCol.insertAdjacentHTML('beforebegin', html);

        // Make the new .wow elements animate (safe if WOW is missing)
        try {
            if (typeof WOW !== 'undefined') new WOW({ live: false }).init();
        } catch (e) { /* animation is optional */ }
    }).catch(function (err) {
        console.error('Home countries load failed.', err);
    });
}


/* ------------------------------------------------------------------
 * HOME WHY CHOOSE US (works on pages that have <div id="homeWhyRow">)
 * ------------------------------------------------------------------ */
function initHomeWhyUs() {
    var row = document.getElementById('homeWhyRow');
    var btnCol = document.getElementById('homeWhyBtnCol');
    if (!row || !btnCol) return;   // not the home page

    sanityFetch(QUERIES.homeWhyUs).then(function (doc) {
        if (!doc) return;   // nothing in Sanity

        // Header texts
        setText('homeWhySubtitle', doc.subtitle);
        setText('homeWhyHeading', doc.heading);
        setText('homeWhyDescription', doc.description);

        // Bottom button
        var btn = document.getElementById('homeWhyBtn');
        if (btn && clean(doc.bottomButtonText)) {
            btn.textContent = clean(doc.bottomButtonText);
            btn.setAttribute('href', clean(doc.bottomButtonLink) || 'contact.html');
            btn.classList.remove('d-none');
        }

        // Active features, sorted by displayOrder (stable)
        var features = (doc.features || [])
            .filter(function (f) { return f && f.isActive !== false && clean(f.title); })
            .map(function (f, idx) { f.idx = idx; return f; })
            .sort(function (a, b) {
                var ao = typeof a.displayOrder === 'number' ? a.displayOrder : 9999;
                var bo = typeof b.displayOrder === 'number' ? b.displayOrder : 9999;
                return (ao - bo) || (a.idx - b.idx);
            });

        var html = '';
        features.forEach(function (f, i) {
            var delay = (0.1 + i * 0.2).toFixed(1) + 's';
            var link = clean(f.link) || 'contact.html';
            var btnText = clean(f.buttonText);

            html +=
                '<div class="col-md-6 col-lg-6 col-xl-3 wow fadeInUp" data-wow-delay="' + delay + '" data-card>' +
                    '<div class="feature-item text-center p-4">' +
                        '<div class="feature-icon p-3 mb-4">' +
                            '<i class="' + esc(clean(f.icon)) + ' fa-4x text-primary"></i>' +
                        '</div>' +
                        '<div class="feature-content d-flex flex-column">' +
                            '<h5 class="mb-3">' + esc(clean(f.title)) + '</h5>' +
                            '<p class="mb-3">' + esc(clean(f.description)) + '</p>' +
                            (btnText
                                ? '<a class="btn btn-secondary rounded-pill" href="' + esc(link) + '">' + esc(btnText) + '<i class="fas fa-arrow-right ms-2"></i></a>'
                                : '') +
                        '</div>' +
                    '</div>' +
                '</div>';
        });

        // Remove any old cards, then insert the new ones before the button column
        Array.prototype.forEach.call(row.querySelectorAll('[data-card]'), function (el) { el.remove(); });
        btnCol.insertAdjacentHTML('beforebegin', html);

        // Make the new .wow elements animate (safe if WOW is missing)
        try {
            if (typeof WOW !== 'undefined') new WOW({ live: false }).init();
        } catch (e) { /* animation is optional */ }
    }).catch(function (err) {
        console.error('Home why-choose-us load failed.', err);
    });
}

/* ------------------------------------------------------------------
 * HOME TRAINING (works on pages that have <div id="homeTrainingRow">)
 * ------------------------------------------------------------------ */
function initHomeTraining() {
    var row = document.getElementById('homeTrainingRow');
    var btnCol = document.getElementById('homeTrainingBtnCol');
    if (!row || !btnCol) return;   // not the home page

    sanityFetch(QUERIES.homeTraining).then(function (doc) {
        if (!doc) return;   // nothing in Sanity

        // Header texts
        setText('homeTrainingSubtitle', doc.subtitle);
        setText('homeTrainingHeading', doc.heading);
        setText('homeTrainingDescription', doc.description);

        // Bottom button
        var btn = document.getElementById('homeTrainingBtn');
        if (btn && clean(doc.bottomButtonText)) {
            btn.textContent = clean(doc.bottomButtonText);
            btn.setAttribute('href', clean(doc.bottomButtonLink) || 'contact.html');
            btn.classList.remove('d-none');
        }

        // Active courses, sorted by displayOrder (stable)
        var courses = (doc.trainings || [])
            .filter(function (t) { return t && t.isActive !== false && clean(t.title); })
            .map(function (t, idx) { t.idx = idx; return t; })
            .sort(function (a, b) {
                var ao = typeof a.displayOrder === 'number' ? a.displayOrder : 9999;
                var bo = typeof b.displayOrder === 'number' ? b.displayOrder : 9999;
                return (ao - bo) || (a.idx - b.idx);
            });

        var html = '';
        courses.forEach(function (t, i) {
            var title = clean(t.title);
            // "IELTS Coaching" -> "IELTS" (first line of the image label)
            var shortName = title.replace(/\s*coaching\s*$/i, '');
            var link = clean(t.link) || 'contact.html';
            var btnText = clean(t.buttonText);
            var src = t.imageUrl || imageUrl(t.image);
            var delay = (0.1 + i * 0.2).toFixed(1) + 's';

            console.log(title + ' image URL:', src);   // remove once working

            html +=
                '<div class="col-lg-6 col-xl-3 wow fadeInUp" data-wow-delay="' + delay + '" data-card>' +
                    '<div class="training-item">' +
                        '<div class="training-inner">' +
                            (src
                                ? '<img src="' + esc(src) + '" class="img-fluid w-100 rounded" alt="' + esc(title) + '">'
                                : '') +
                            '<div class="training-title-name">' +
                                '<a href="' + esc(link) + '" class="h4 text-white mb-0">' + esc(shortName) + '</a>' +
                                '<a href="' + esc(link) + '" class="h4 text-white mb-0">Coaching</a>' +
                            '</div>' +
                        '</div>' +
                        '<div class="training-content bg-secondary rounded-bottom p-4">' +
                            '<a href="' + esc(link) + '"><h4 class="text-white">' + esc(title) + '</h4></a>' +
                            '<p class="text-white-50">' + esc(clean(t.description)) + '</p>' +
                            (btnText
                                ? '<a class="btn btn-secondary rounded-pill text-white p-0" href="' + esc(link) + '">' + esc(btnText) + ' <i class="fa fa-arrow-right"></i></a>'
                                : '') +
                        '</div>' +
                    '</div>' +
                '</div>';
        });

        // Remove any old cards, then insert the new ones before the button column
        Array.prototype.forEach.call(row.querySelectorAll('[data-card]'), function (el) { el.remove(); });
        btnCol.insertAdjacentHTML('beforebegin', html);

        // Make the new .wow elements animate (safe if WOW is missing)
        try {
            if (typeof WOW !== 'undefined') new WOW({ live: false }).init();
        } catch (e) { /* animation is optional */ }
    }).catch(function (err) {
        console.error('Home training load failed.', err);
    });
}

/* ------------------------------------------------------------------
 * HOME UK VISA SERVICES (works on pages that have <div id="homeServicesRow">)
 * ------------------------------------------------------------------ */
function initHomeServices() {
    var row = document.getElementById('homeServicesRow');
    if (!row) return;   // not the home page

    sanityFetch(QUERIES.homeServices).then(function (doc) {
        if (!doc) return;   // nothing in Sanity

        // Header texts
        setText('homeServicesSubtitle', doc.subtitle);
        setText('homeServicesHeading', doc.heading);
        setText('homeServicesDescription', doc.description);

        // Active services, sorted by displayOrder (stable)
        var services = (doc.services || [])
            .filter(function (s) { return s && s.isActive !== false && clean(s.title); })
            .map(function (s, idx) { s.idx = idx; return s; })
            .sort(function (a, b) {
                var ao = typeof a.displayOrder === 'number' ? a.displayOrder : 9999;
                var bo = typeof b.displayOrder === 'number' ? b.displayOrder : 9999;
                return (ao - bo) || (a.idx - b.idx);
            });

        var html = '';
        services.forEach(function (s, i) {
            var title = clean(s.title);
            var link = clean(s.link) || 'contact.html';
            var btnText = clean(s.buttonText);
            var src = s.imageUrl || imageUrl(s.image);
            var delay = ((i % 3) * 0.2 + 0.1).toFixed(1) + 's';   // 0.1s, 0.3s, 0.5s per row

            console.log(title + ' image URL:', src);   // remove once working

            html +=
                '<div class="col-lg-6 col-xl-4 wow fadeInUp" data-wow-delay="' + delay + '">' +
                    '<div class="service-item"><div class="service-inner">' +
                        '<div class="service-img">' +
                            (src
                                ? '<img src="' + esc(src) + '" class="img-fluid w-100 rounded" alt="' + esc(title) + ' guidance">'
                                : '') +
                        '</div>' +
                        '<div class="service-title">' +
                            '<div class="service-title-name">' +
                                '<div class="bg-primary text-center rounded p-3 mx-5 mb-4">' +
                                    '<a href="' + esc(link) + '" class="h4 text-white mb-0">' + esc(title) + '</a>' +
                                '</div>' +
                                (btnText
                                    ? '<a class="btn bg-light text-secondary rounded-pill py-3 px-5 mb-4" href="' + esc(link) + '">' + esc(btnText) + '</a>'
                                    : '') +
                            '</div>' +
                            '<div class="service-content pb-4">' +
                                '<a href="' + esc(link) + '"><h4 class="text-white mb-4 py-3">' + esc(title) + '</h4></a>' +
                                '<div class="px-4">' +
                                    '<p class="mb-4">' + esc(clean(s.description)) + '</p>' +
                                    (btnText
                                        ? '<a class="btn btn-primary border-secondary rounded-pill text-white py-3 px-5" href="' + esc(link) + '">' + esc(btnText) + '</a>'
                                        : '') +
                                '</div>' +
                            '</div>' +
                        '</div>' +
                    '</div></div>' +
                '</div>';
        });

        row.innerHTML = html;

        // Make the new .wow elements animate (safe if WOW is missing)
        try {
            if (typeof WOW !== 'undefined') new WOW({ live: false }).init();
        } catch (e) { /* animation is optional */ }
    }).catch(function (err) {
        console.error('Home services load failed.', err);
    });
}


/* ------------------------------------------------------------------
 * STUDENT VISA PAGE
 * Paste inside sanityapi.js, ABOVE "EXPOSE + AUTO INIT"
 * (it must stay inside the (function () { ... })(); wrapper).
 * ------------------------------------------------------------------ */
function initStudentVisa() {
    var faqBox = document.getElementById('studentVisaFaq');
    if (!faqBox) return;   // not the student visa page

    var query = '*[_type == "studentVisa" && isActive != false][0]{ ..., "imageUrl": image.asset->url }';

    // set text only when both the element and the value exist
    function put(root, selector, value) {
        var el = root && root.querySelector(selector);
        if (el && value) el.textContent = clean(value);
    }
    // replace HTML only when Sanity has items (otherwise static content stays)
    function fill(el, items, template) {
        if (el && items && items.length) el.innerHTML = items.map(template).join('');
    }

    sanityFetch(query).then(function (d) {
        if (!d) return;

        /* 1. Intro */
        var intro = document.querySelector('.about-page');
        if (intro) {
            put(intro, 'h5.sub-title', d.subtitle);
            put(intro, 'h2', d.heading);
            put(intro, 'a.btn', d.ctaButtonText);

            var ps = intro.querySelectorAll('.col-xl-7 p');
            var para = function (label, text) {
                return '<strong class="text-primary">' + label + '</strong> ' + esc(clean(text));
            };
            if (ps[0] && d.description) ps[0].textContent = clean(d.description);
            if (ps[1] && d.whoItIsFor) ps[1].innerHTML = para('Who it is for.', d.whoItIsFor);
            if (ps[2] && d.howWeHelp) ps[2].innerHTML = para('How we help.', d.howWeHelp);
            if (ps[3] && d.tagline) {
                var label = 'Your Dream. Our Support.';
                ps[3].innerHTML = para(label, d.tagline.replace(label, ''));
            }

            var img = intro.querySelector('.about-images img');
            var src = d.imageUrl || imageUrl(d.image);
            if (img && src) img.src = src;
            if (img && d.imageAlt) img.alt = clean(d.imageAlt);
        }

        /* 2. What we offer */
        var offer = document.querySelector('.features');
        if (offer) {
            put(offer, 'h5.sub-title', d.offerSubtitle);
            put(offer, '.section-title h1', d.offerHeading);
            put(offer, '.section-title p', d.offerDescription);
            fill(offer.querySelector('.row.g-4'), d.offers, function (o) {
                return '<div class="col-md-6 col-lg-6 col-xl-3"><div class="feature-item text-center p-4">' +
                    '<div class="feature-icon p-3 mb-4"><i class="' + esc(o.icon) + ' fa-4x text-primary"></i></div>' +
                    '<div class="feature-content d-flex flex-column"><h5 class="mb-3">' + esc(o.title) + '</h5>' +
                    '<p class="mb-3">' + esc(o.description) + '</p></div></div></div>';
            });
        }

        /* 3. Counters */
        fill(document.querySelector('.counter-facts .row'), d.counters, function (c) {
            return '<div class="col-12 col-sm-6 col-md-6 col-xl-3"><div class="counter">' +
                '<div class="counter-icon"><i class="' + esc(c.icon) + '"></i></div>' +
                '<div class="counter-content"><h3>' + esc(c.title) + '</h3>' +
                '<div class="d-flex align-items-center justify-content-center">' +
                '<span class="counter-value">' + esc(c.number) + '</span>' +
                '<h4 class="text-secondary mb-0" style="font-weight:600;font-size:25px;">' + esc(c.suffix) + '</h4>' +
                '</div></div></div></div>';
        });

        /* 4. Process (split into two columns) */
        var proc = document.querySelector('.service');
        if (proc) {
            put(proc, 'h5.sub-title', d.processSubtitle);
            put(proc, '.section-title h1', d.processHeading);
            put(proc, '.section-title p', d.processDescription);

            var steps = d.processSteps || [];
            var half = Math.ceil(steps.length / 2);
            fill(proc.querySelector('.row.g-4'), steps.length ? [steps.slice(0, half), steps.slice(half)] : [], function (column) {
                return '<div class="col-lg-6">' + column.map(function (s) {
                    return '<div class="d-flex border-bottom mb-4 pb-4">' +
                        '<i class="' + esc(s.icon) + ' fa-3x text-primary bg-light p-3 rounded"></i>' +
                        '<div class="ps-3"><h5>' + esc(s.title) + '</h5>' +
                        '<p class="mb-0">' + esc(s.description) + '</p></div></div>';
                }).join('') + '</div>';
            });
        }

        /* 5. Documents + FAQs */
        var cols = faqBox.closest('.about-section').querySelectorAll('.col-xl-6');
        put(cols[0], 'h5.sub-title', d.documentSubtitle);
        put(cols[0], 'h2', d.documentHeading);
        put(cols[0], 'p.mb-4', d.documentDescription);
        put(cols[0], 'p.small', d.documentNote);
        fill(cols[0] && cols[0].querySelector('div.mb-4'), d.documents, function (doc) {
            return '<p class="text-primary h6 mb-3"><i class="fa fa-check-circle text-secondary me-2"></i> ' +
                esc(doc.title) + '</p>';
        });

        put(cols[1], 'h5.sub-title', d.faqSubtitle);
        put(cols[1], 'h2.display-5', d.faqHeading);
        fill(faqBox, d.faqs, function (f, i) {
            var id = 'faq' + (i + 1);
            return '<div class="accordion-item"><h2 class="accordion-header">' +
                '<button class="accordion-button' + (i ? ' collapsed' : '') + '" type="button" data-bs-toggle="collapse" ' +
                'data-bs-target="#' + id + '" aria-expanded="' + (i === 0) + '">' + esc(f.question) + '</button></h2>' +
                '<div id="' + id + '" class="accordion-collapse collapse' + (i ? '' : ' show') + '" data-bs-parent="#studentVisaFaq">' +
                '<div class="accordion-body">' + esc(f.answer) + '</div></div></div>';
        });

        /* 6. Bottom CTA banner */
        var cta = document.querySelector('.cta-banner');
        if (cta) {
            put(cta, 'h5.cta-tag', d.ctaTagline);
            put(cta, 'h1', d.ctaHeading);
            put(cta, 'p', d.ctaDescription);
            put(cta, 'a.btn', d.ctaButtonText);
        }
    }).catch(function (err) {
        console.error('Student visa load failed, keeping static content.', err);
    });
}
// ---------------------------------------------------------
    //  * 7. EXPOSE + AUTO INIT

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
        initHeroCarousel(); 
         initHomeAbout(); 
         initHomeCounters(); 
          initHomeCta(); 
        initHomeCountries();   // NEW
        initHomeWhyUs(); 
        initHomeTraining();
          initHomeServices();
          initStudentVisa();
        // add future inits here, e.g. initTestimonials(); initServices();
    });
})();