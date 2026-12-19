const siteHeader = document.querySelector('#site-header');
const siteFooter = document.querySelector('#site-footer');
const siteSettings = demoAdminStore.read().settings || {};
const galleryEnabled = siteSettings.showGallery !== false;
const currentPage = location.pathname.split('/').pop();
const activePage = page => currentPage.replace(/\.html$/, '') === page.replace(/\.html$/, '') ? ' aria-current="page"' : '';
const hotelProfile = new URLSearchParams(location.search).has('hotel') && document.querySelector('#hotel-page');

const visibleCatalog = getManagedStays().filter(stay => stay.visible !== false);
const regionCatalog = new Map();
for (const stay of visibleCatalog) {
    const entries = regionCatalog.get(stay.region) || [];
    entries.push(stay);
    regionCatalog.set(stay.region, entries);
}
const regionHref = name => './?region=' + encodeURIComponent(name) + '#malazi';
const hotelHref = id => './?hotel=' + encodeURIComponent(id) + '#vyumba';

siteHeader.innerHTML = `
    <div class="wrap header-inner">
        <a class="brand" href="./">Safari <span>Tanzania</span></a>
        <nav aria-label="Menyu kuu">
            <a href="./">Mwanzo</a>
            <a href="./#malazi">Malazi</a>
            <a href="destinations.html"${activePage('destinations.html')}>Maeneo</a>
            ${galleryEnabled ? `<a href="gallery.html"${activePage('gallery.html')}>Galeri</a>` : ''}
            <a href="about.html"${activePage('about.html')}>Kuhusu sisi</a>
            <a href="partners.html"${activePage('partners.html')}>Wamiliki wa hoteli</a>
            <a href="contact.html"${activePage('contact.html')}>Msaada</a>
        </nav>
        <a class="header-action" href="${hotelProfile ? '#search-panel' : './#search-panel'}">Tafuta malazi</a>
    </div>`;
siteFooter.innerHTML = `
    <div class="wrap footer-directory">
        <div class="footer-search"><a class="brand" href="./">Safari <span>Tanzania</span></a>
            <p>Hoteli, lodge na mapumziko Tanzania.</p>
            <form action="./#malazi" method="get" aria-label="Tafuta kwa jina la hoteli">
                <label>Jina la hoteli au lodge<input name="q" type="search" required maxlength="100" placeholder="Mfano: Meru Canopy Lodge"></label>
                <button type="submit">Tafuta</button>
            </form>
        </div>
        <nav aria-label="Maeneo ya malazi"><strong>Maeneo</strong>${[...regionCatalog.keys()].slice(0,5).map(name =>
            `<a href="${regionHref(name)}">${escapeAdminText(name)}</a>`).join('')}
            <a href="destinations.html">Maeneo yote</a>
        </nav>
        <nav aria-label="Hoteli kwa jina"><strong>Hoteli na lodge</strong>${visibleCatalog.slice(0,5).map(stay =>
            `<a href="${hotelHref(stay.id)}">${escapeAdminText(stay.name)}</a>`).join('')}
            <a href="./#malazi">Malazi yote</a>
        </nav>
        <nav aria-label="Msaada na washirika"><strong>Msaada na washirika</strong>
            <a href="contact.html">Mawasiliano na msaada</a><a href="contact.html#maswali">Maswali ya booking</a>
            <a href="about.html">Kuhusu Sisi</a><a href="partners.html#sajili">Sajili hoteli yako</a>
            <a href="manage.html">Usimamizi</a>
        </nav>
    </div>`;
const destinations = document.querySelector('#destination-list');
if (destinations) destinations.innerHTML = [...regionCatalog.entries()].sort(([a],[b]) => a.localeCompare(b, 'sw')).map(([name, entries]) => `
    <a class="destination-card" href="${regionHref(name)}">
        <img src="assets/${escapeAdminText(entries[0].image)}.jpg" alt="" loading="lazy">
        <span><strong>${escapeAdminText(name)}</strong><small>Malazi ${entries.length}</small></span>
    </a>`).join('') || '<p>Maeneo yataonekana hoteli zitakapowekwa.</p>';
for (const [selector, key] of [
    ['[data-home-headline]', 'headline'], ['[data-home-intro]', 'intro'],
    ['[data-about-text]', 'about'], ['[data-contact-text]', 'contact'],
]) {
    const element = document.querySelector(selector);
    if (element && siteSettings[key]) element.textContent = siteSettings[key];
}
const email = document.querySelector('#public-email');
if (email && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(siteSettings.email || '')) {
    email.href = 'mailto:' + encodeURIComponent(siteSettings.email);
    email.textContent = siteSettings.email;
    email.hidden = false;
}
const homeGallery = document.querySelector('#galeri');
if (homeGallery && !galleryEnabled) homeGallery.hidden = true;
const selectedGallery = demoAdminStore.read().gallery || publicGallery.map(([id]) => id);
const visiblePhotos = publicGallery.filter(([id]) => selectedGallery.includes(id));
for (const [selector, photos] of [
    ['#public-gallery', visiblePhotos], ['#home-gallery-photos', visiblePhotos.slice(0, 2)],
]) {
    const gallery = document.querySelector(selector);
    if (gallery) gallery.innerHTML = photos.map(([,file,label]) =>
        `<a href="assets/${file}"><img src="assets/${file}" alt="${label}" loading="lazy"><span>${label}</span></a>`).join('')
        || '<p>Hakuna picha zilizowekwa kwenye galeri.</p>';
}
const introVideo = document.querySelector('#intro-video');
if (introVideo && siteSettings.showVideo === false) {
    introVideo.hidden = true;
    document.querySelector('#video-control').hidden = true;
} else if (introVideo) {
    const control = document.querySelector('#video-control');
    const updateLabel = () => {
        control.textContent = introVideo.paused ? 'Cheza video' : 'Sitisha video';
    };
    control.addEventListener('click', () => {
        if (introVideo.paused) introVideo.play().catch(updateLabel);
        else introVideo.pause();
    });
    introVideo.addEventListener('play', updateLabel);
    introVideo.addEventListener('pause', updateLabel);
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    if (!motion.matches && !hotelProfile) introVideo.play().catch(updateLabel);
    motion.addEventListener('change', event => {
        if (event.matches) introVideo.pause();
    });
}
