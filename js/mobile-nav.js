(function () {
    var body = document.body;
    var toggle = document.getElementById('navToggle');
    var closeBtn = document.getElementById('navClose');
    var backdrop = document.getElementById('drawerBackdrop');
    var drawer = document.getElementById('navbarCollapse');
    if (!toggle || !drawer) return;

    function openDrawer() {
        body.classList.add('drawer-open');
        toggle.setAttribute('aria-expanded', 'true');
    }

    function closeDrawer() {
        body.classList.remove('drawer-open');
        toggle.setAttribute('aria-expanded', 'false');
    }

    toggle.addEventListener('click', openDrawer);
    if (closeBtn) closeBtn.addEventListener('click', closeDrawer);
    if (backdrop) backdrop.addEventListener('click', closeDrawer);

    drawer.querySelectorAll('.nav-link:not([data-bs-toggle]), .dropdown-item, .drawer-actions .btn')
        .forEach(function (el) { el.addEventListener('click', closeDrawer); });

    document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') closeDrawer();
    });

    window.addEventListener('resize', function () {
        if (window.innerWidth >= 992) closeDrawer();
    });
})();