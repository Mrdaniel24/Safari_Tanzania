if (sessionStorage.getItem(demoAdminStore.sessionKey) !== 'active') {
    location.replace('admin-login.html');
} else {
    startAdmin();
}

function startAdmin() {
    const titles = { dashboard: 'Dashboard', hoteli: 'Hoteli', maombi: 'Maombi ya Hoteli', vyumba: 'Vyumba', booking: 'Booking', malipo: 'Malipo', ripoti: 'Ripoti', connections: 'Miunganisho', galeri: 'Galeri', tovuti: 'Mipangilio ya Tovuti' };
    const introductions = {
        dashboard: 'Muhtasari wa hoteli, booking na malipo.',
        hoteli: 'Ongeza hoteli na dhibiti taarifa zinazoonekana kwa wageni.',
        maombi: 'Pitia maombi ya wamiliki kabla ya kuweka malazi kwenye katalogi.',
        vyumba: 'Simamia bei, idadi na huduma za kila aina ya chumba.',
        booking: 'Fuatilia booking na rekodi za mgeni kuingia au kutoka.',
        malipo: 'Angalia rekodi za malipo ya majaribio.',
        ripoti: 'Muhtasari wa maeneo, malazi na chanzo cha booking.',
        connections: 'Link za booking za website za hoteli na hali ya miunganisho.',
        galeri: 'Dhibiti picha zinazoonekana kwenye Galeri ya tovuti.',
        tovuti: 'Dhibiti maandishi na Galeri kwenye tovuti ya wageni.',
    };
    const statuses = { pending: 'Inasubiri', expired: 'Muda umeisha', confirmed: 'Imethibitishwa', 'checked-in': 'Ameingia', 'checked-out': 'Ametoka', cancelled: 'Imeghairiwa' };
    const actions = {
        pending: [['confirmed','Thibitisha'],['cancelled','Ghairi']],
        confirmed: [['cancelled','Ghairi']],
    };
    const page = document.querySelector('#admin-page');
    const feedback = document.querySelector('#admin-feedback');
    const money = new Intl.NumberFormat('en-TZ');
    const amount = value => 'TZS ' + money.format(Number(value || 0));
    const esc = escapeAdminText;
    const photoChoices = ['garden', 'cabin', 'coast', 'urban', 'pool', 'resort', 'lounge'];

    function table(headers, rows) {
        if (!rows.length) return '<p class="note">Hakuna rekodi bado.</p>';
        return `<div class="table-wrap"><table><thead><tr>${headers.map(header => `<th>${header}</th>`).join('')}</tr></thead>
            <tbody>${rows.map(row => `<tr>${row.map(cell => `<td>${cell}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    }

    function bookingTable(rows, allowActions) {
        return table(['Mgeni', 'Hoteli / Chumba', 'Kuingia', 'Kutoka', 'Jumla', 'Chanzo', 'Hali', ...(allowActions ? ['Kitendo'] : [])],
            rows.map(row => [
                esc(row.guest), esc([row.stay, row.room].filter(Boolean).join(' · ')), esc(row.start), esc(row.end),
                amount(row.total), row.source === 'hotel_website' ? 'Website ya hoteli' : row.source === 'marketplace' ? 'Safari Tanzania' : row.source === 'reception' ? 'Reception' : '—', esc(statuses[row.status]),
                ...(allowActions ? [(actions[row.status] || []).map(([next,label]) =>
                    `<button type="button" data-booking="${esc(row.id)}" data-next="${next}">${label}</button>`).join(' ')] : []),
            ]));
    }

    function render() {
        const route = location.hash.slice(1);
        const current = Object.hasOwn(titles, route) ? route : 'dashboard';
        document.querySelector('#admin-title').textContent = titles[current];
        document.querySelector('#admin-path').textContent = titles[current];
        document.querySelector('#admin-intro').textContent = introductions[current];
        for (const link of document.querySelectorAll('.admin-sidebar nav a')) {
            if (link.hash === '#' + current) link.setAttribute('aria-current', 'page');
            else link.removeAttribute('aria-current');
        }
        const catalog = getManagedStays();
        const bookings = reservationStore.list().reverse();
        const paid = bookings.filter(row => row.paymentStatus === 'paid');
        const settings = { ...demoAdminStore.defaults, ...demoAdminStore.read().settings };

        if (current === 'dashboard') {
            const visibleHotels = catalog.filter(hotel => hotel.visible !== false);
            const visibleRooms = visibleHotels.flatMap(hotel => hotel.roomCatalog.filter(room => room.visible !== false));
            const countStatus = status => bookings.filter(row => row.status === status).length;
            const featured = [
                ['Hoteli zilizo wazi', visibleHotels.length],
                ['Aina za vyumba', visibleRooms.length],
                ['Booking zilizothibitishwa', countStatus('confirmed')],
                ['Malipo yaliyofanikiwa', amount(paid.reduce((sum,row) => sum + row.total, 0))],
            ];
            const details = [
                ['Hoteli zilizofichwa', catalog.length - visibleHotels.length],
                ['Vyumba kwenye katalogi', visibleRooms.reduce((total,room) => total + room.stock, 0)],
                ['Booking zote', bookings.length],
                ['Zinazosubiri', countStatus('pending')],
                ['Wageni waliowasili', countStatus('checked-in')],
                ['Wageni waliotoka', countStatus('checked-out')],
                ['Zilizoghairiwa', countStatus('cancelled')],
                ['Idadi ya malipo ya demo', paid.length],
            ];
            page.innerHTML = `<section class="admin-metrics" aria-label="Takwimu za msingi">
                ${featured.map(([label,value]) => `<div class="metric"><span class="metric-label">${label}</span><strong>${value}</strong></div>`).join('')}
                </section>
                <section class="admin-panel"><div class="panel-heading"><h2>Booking za karibuni</h2><a href="#booking">Booking zote</a></div>${bookingTable(bookings.slice(0,5), false)}</section>
                <details class="admin-panel stats-details"><summary>Takwimu zaidi</summary><dl>
                ${details.map(([label,value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`).join('')}
                </dl></details>`;
        } else if (current === 'maombi') {
            const requests = demoAdminStore.read().hotelRequests || [];
            const reviewStates = { pending: 'Linasubiri', approved: 'Limeidhinishwa', declined: 'Limekataliwa' };
            page.innerHTML = `<section class="admin-panel"><h2>Maombi ya usajili</h2>
                <p>Ombi likiidhinishwa, unaweza kuweka taarifa kamili kupitia menyu ya Hoteli.</p>
                <div class="admin-list">${requests.length ? requests.slice().reverse().map(row => `<details>
                    <summary>${esc(row.name)} · ${esc(row.region)} · ${reviewStates[row.status]}</summary>
                    <p>${esc(row.type)} · ${esc(row.area)}</p><p>${esc(row.description)}</p>
                    <p>${esc(row.contact)} · ${esc(row.phone)} · ${esc(row.email)}</p>
                    ${row.website ? `<p>Website: ${esc(row.website)}</p>` : ''}
                    ${row.photos?.length ? `<div class="application-gallery">${row.photos.filter(photo =>
                        /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(photo.src)).map(photo => `<figure>
                        <img src="${esc(photo.src)}" alt="${esc(photo.description)}" loading="lazy">
                        <figcaption><strong>${esc(photo.category)}</strong><br>${esc(photo.description)}</figcaption>
                    </figure>`).join('')}</div>` : ''}
                    ${row.status === 'pending' ? `<form data-kind="review-hotel" data-key="${esc(row.id)}">
                        <button name="decision" value="approved">Idhinisha</button>
                        <button name="decision" value="declined">Kataa</button>
                    </form>` : ''}
                </details>`).join('') : '<p>Hakuna maombi bado.</p>'}</div></section>`;
        } else if (current === 'hoteli') {
            page.innerHTML = `<section class="admin-panel"><h2>Katalogi ya hoteli</h2><div class="admin-list">
            <details><summary>Ongeza hoteli</summary><form class="admin-fields" data-kind="new-hotel">
                <label>Jina <input name="name" maxlength="100" required></label>
                <label>Mkoa <input name="region" maxlength="70" required></label>
                <label>Nyota za hoteli <select name="stars">${hotelStarOptions()}</select></label>
                <label>Eneo <input name="area" maxlength="70" required></label>
                <label>Picha <select name="image">${photoChoices.map(photo=>`<option value="${photo}">${photo}</option>`).join('')}</select></label>
                <label>Latitude <input name="lat" type="number" min="-90" max="90" step="any" required></label>
                <label>Longitude <input name="lng" type="number" min="-180" max="180" step="any" required></label>
                <label>Maelezo <textarea name="description" maxlength="500" rows="3" required></textarea></label>
                <button type="submit">Ongeza hoteli</button>
            </form></details>
            ${catalog.map(hotel => `<details><summary>${esc(hotel.name)} · ${esc(hotel.region)} · ${hotel.visible === false ? 'Imefichwa' : 'Inaonekana'}</summary>
                <form class="admin-fields" data-kind="hotels" data-key="${hotel.id}">
                    <label>Jina <input name="name" value="${esc(hotel.name)}" maxlength="100" required></label>
                    <label>Mkoa <input name="region" value="${esc(hotel.region)}" maxlength="70" required></label>
                    <label>Nyota za hoteli <select name="stars">${hotelStarOptions(hotel.stars)}</select></label>
                    <label>Eneo <input name="area" value="${esc(hotel.area)}" maxlength="70" required></label>
                    <label>Latitude <input name="lat" type="number" min="-90" max="90" step="any" value="${hotel.mapCenter?.[0] ?? ''}"></label>
                    <label>Longitude <input name="lng" type="number" min="-180" max="180" step="any" value="${hotel.mapCenter?.[1] ?? ''}"></label>
                    <label>Huduma <textarea name="amenities" maxlength="500" rows="3">${esc(hotel.amenities)}</textarea></label>
                    <label>Shughuli za karibu <textarea name="experience" maxlength="500" rows="3">${esc(hotel.experience)}</textarea></label>
                    <label>Masharti ya malazi <textarea name="policy" maxlength="500" rows="3">${esc(hotel.policy || 'Kuingia kuanzia 14:00 · Kutoka kabla ya 11:00.')}</textarea></label>
                    <label>Barua pepe ya hoteli <input name="email" type="email" maxlength="150" value="${esc(hotel.email)}"></label>
                    <label>Picha <select name="image">${photoChoices.map(photo => `<option value="${photo}" ${hotel.image === photo ? 'selected' : ''}>${photo}</option>`).join('')}</select></label>
                    <label>Maelezo <textarea name="description" maxlength="500" rows="3" required>${esc(hotel.description)}</textarea></label>
                    <label>Mwisho wa booking ya leo <input type="time" name="lastCheckIn" value="${esc(hotel.lastCheckIn || '23:00')}" required></label>
                    <label class="check"><input type="checkbox" name="sameDay" ${hotel.sameDay === false ? '' : 'checked'}> Ruhusu kuingia siku hiyo</label>
                    <label class="check"><input type="checkbox" name="visible" ${hotel.visible === false ? '' : 'checked'}> Onyesha kwenye tovuti</label>
                    <button type="submit">Hifadhi hoteli</button>
                    <a href="./?hotel=${esc(hotel.id)}">Tazama ukurasa wa hoteli</a>
                </form></details>`).join('')}</div></section>`;
        } else if (current === 'vyumba') {
            page.innerHTML = `<section class="admin-panel"><h2>Aina za vyumba kwa kila hoteli</h2><div class="admin-list">
                ${catalog.map(hotel => `<details><summary>${esc(hotel.name)}</summary>
                    <details><summary>Ongeza aina ya chumba</summary><form class="admin-fields" data-kind="new-room" data-key="${hotel.id}">
                        <label>Jina <input name="name" maxlength="100" required></label>
                        <label>Daraja la chumba <select name="level">${roomLevelOptions()}</select></label>
                        <label>Bei kwa usiku <input name="price" type="number" min="0" max="100000000" required></label>
                        <label>Idadi ya vyumba <input name="stock" type="number" min="0" max="1000" required></label>
                        <label>Uwezo wa wageni <input name="capacity" type="number" min="1" max="30" required></label>
                        <label>Ukubwa (m²) <input name="size" type="number" min="1" max="1000" required></label>
                        <label>Vitanda <input name="beds" maxlength="100" required></label>
                        <label>Picha ya chumba <select name="image">${roomPhotoOptions()}</select></label>
                        <label>Huduma <input name="features" maxlength="180"></label>
                        <button type="submit">Ongeza aina</button>
                    </form></details>
                    ${hotel.roomCatalog.map(room => `<form class="admin-fields" data-kind="rooms" data-key="${hotel.id}:${room.id}">
                        <label>Jina la chumba <input name="name" value="${esc(room.name)}" maxlength="100" required></label>
                        <label>Daraja la chumba <select name="level">${roomLevelOptions(room.level)}</select></label>
                        <label>Bei kwa usiku (TZS) <input type="number" name="price" min="0" max="100000000" value="${room.price}" required></label>
                        <label>Idadi ya vyumba <input type="number" name="stock" min="0" max="1000" value="${room.stock}" required></label>
                        <label>Uwezo wa wageni <input type="number" name="capacity" min="1" max="30" value="${room.capacity}" required></label>
                        <label>Ukubwa (m²) <input name="size" type="number" min="1" max="1000" value="${room.size}" required></label>
                        <label>Vitanda <input name="beds" value="${esc(room.beds)}" maxlength="100" required></label>
                        <label>Picha <select name="image">${roomPhotoOptions(room.image)}</select></label>
                        <label>Huduma <input name="features" maxlength="180" value="${esc(room.features)}"></label>
                        <label class="check"><input type="checkbox" name="visible" ${room.visible === false ? '' : 'checked'}> Onyesha chumba</label>
                        <button type="submit">Hifadhi chumba</button>
                    </form>`).join('')}
                </details>`).join('')}</div></section>`;
        } else if (current === 'booking') {
            page.innerHTML = `<section class="admin-panel"><h2>Booking zote</h2>${bookingTable(bookings, true)}</section>`;
        } else if (current === 'malipo') {
            page.innerHTML = `<section class="admin-panel"><h2>Malipo yaliyofanikiwa</h2>${table(['Booking', 'Mgeni', 'Njia', 'Kiasi', 'Hali'], paid.map(row =>
                [esc(row.id.slice(0,8).toUpperCase()), esc(row.guest), row.paymentMethod === 'card' ? 'Kadi' : row.paymentMethod === 'cash' ? 'Cash' : 'Mobile Money', amount(row.total), 'Imelipwa (demo)']))}</section>`;
        } else if (current === 'ripoti') {
            const regions = [...new Set(catalog.map(stay => stay.region))].sort();
            const channels = [['marketplace','Safari Tanzania'], ['hotel_website','Website ya hoteli'], ['unknown','Chanzo hakijaandikwa']];
            page.innerHTML = `
                <section class="admin-panel"><h2>Malazi kwa mkoa</h2>
                ${table(['Mkoa','Hoteli zote','Zinazoonekana','Aina za vyumba'], regions.map(region => {
                    const stays = catalog.filter(stay => stay.region === region);
                    return [esc(region), stays.length, stays.filter(stay => stay.visible !== false).length,
                        stays.reduce((count,stay) => count + stay.roomCatalog.length, 0)];
                }))}</section>
                <section class="admin-panel"><h2>Booking kwa chanzo</h2>
                ${table(['Chanzo','Booking zote','Zilizolipwa','Malipo ya demo'], channels.map(([id,label]) => {
                    const rows = bookings.filter(row => (row.source || 'unknown') === id);
                    const paidRows = rows.filter(row => row.paymentStatus === 'paid');
                    return [label, rows.length, paidRows.length, amount(paidRows.reduce((sum,row) => sum + row.total, 0))];
                }))}</section>`;
        } else if (current === 'connections') {
            const enabled = catalog.filter(hotel => hotel.visible !== false);
            page.innerHTML = `<section class="admin-panel"><div class="panel-heading"><h2>Booking za moja kwa moja</h2></div>
                <p>Weka link ya hoteli kwenye kitufe cha Book Now. Link inafungua vyumba vya hoteli hiyo kwenye Safari Tanzania.</p>
                ${table(['Hoteli','Chanzo','Link'], enabled.map(hotel => {
                    const link = new URL('./', location.href);
                    link.searchParams.set('hotel', hotel.id);
                    link.searchParams.set('source', 'hotel_website');
                    link.hash = 'vyumba';
                    return [esc(hotel.name), 'Website ya hoteli', `<a href="${esc(link.href)}" target="_blank" rel="noopener">Fungua link</a>
                        <button type="button" data-copy-link="${esc(link.href)}">Nakili link</button>`];
                }))}
            </section>
            <section class="admin-panel"><h2>PMS na channel managers</h2><p>Hakuna PMS ya nje iliyounganishwa kwenye demo hii. Link za moja kwa moja zinatumia data ya kivinjari kilekile.</p></section>`;
        } else if (current === 'galeri') {
            const selected = demoAdminStore.read().gallery || publicGallery.map(([id]) => id);
            page.innerHTML = `<section class="admin-panel"><div class="panel-heading"><h2>Picha kwenye Galeri</h2><a href="gallery.html">Tazama Galeri</a></div>
                <form data-kind="gallery"><div class="admin-gallery">
                    ${publicGallery.map(([id,file,label]) => `<label><img src="assets/${file}" alt="" loading="lazy">
                        <span><input type="checkbox" name="${id}" ${selected.includes(id) ? 'checked' : ''}> ${label}</span></label>`).join('')}
                </div><button class="admin-quick" type="submit">Hifadhi Galeri</button></form></section>`;
        } else {
            page.innerHTML = `<section class="admin-panel"><h2>Maudhui ya tovuti ya wageni</h2>
            <form class="admin-fields" data-kind="settings">
                <label>Kichwa cha homepage <input name="headline" value="${esc(settings.headline)}" maxlength="90" required></label>
                <label>Utangulizi wa homepage <input name="intro" value="${esc(settings.intro)}" maxlength="180" required></label>
                <label>Kuhusu Sisi <textarea name="about" maxlength="500" rows="3" required>${esc(settings.about)}</textarea></label>
                <label>Mawasiliano <textarea name="contact" maxlength="500" rows="3" required>${esc(settings.contact)}</textarea></label>
                <label>Barua pepe ya mawasiliano <input name="email" type="email" value="${esc(settings.email)}" maxlength="150"></label>
                <label class="check"><input type="checkbox" name="showGallery" ${settings.showGallery ? 'checked' : ''}> Onyesha Galeri kwenye menyu na homepage</label>
                <label class="check"><input type="checkbox" name="showVideo" ${settings.showVideo !== false ? 'checked' : ''}> Cheza video ya homepage</label>
                <button type="submit">Hifadhi mipangilio</button>
            </form></section>`;
        }
    }

    page.addEventListener('submit', event => {
        const form = event.target;
        const kind = form.dataset.kind;
        if (!kind) return;
        event.preventDefault();
        const fields = new FormData(form);
        const value = Object.fromEntries([...fields].map(([key, val]) => [key, val.trim()]));
        try {
            if (kind === 'review-hotel') {
                const decision = event.submitter?.value;
                if (!['approved', 'declined'].includes(decision)) return;
                const requests = demoAdminStore.read().hotelRequests || [];
                const request = requests.find(row => row.id === form.dataset.key && row.status === 'pending');
                if (!request) return;
                demoAdminStore.update('hotelRequests', requests.map(row =>
                    row === request ? { ...row, status: decision } : row));
                feedback.textContent = 'Uamuzi umehifadhiwa.';
                render();
                return;
            }
            if (kind === 'hotels' || kind === 'new-hotel') {
                value.stars = Number(value.stars);
                if (!Number.isInteger(value.stars) || value.stars < 0 || value.stars > 5) return;
            }
            if (kind === 'rooms' || kind === 'new-room') {
                if (!roomLevels.includes(value.level) || !Object.hasOwn(roomPhotoChoices, value.image)) return;
            }
            if (kind === 'gallery') {
                demoAdminStore.update(kind, publicGallery.filter(([id]) => fields.has(id)).map(([id]) => id));
            } else if (kind === 'settings') {
                demoAdminStore.update(kind, { ...value, showGallery: fields.has('showGallery'), showVideo: fields.has('showVideo') });
            } else if (kind === 'new-hotel') {
                const id = crypto.randomUUID();
                const { lat, lng, ...hotel } = value;
                demoAdminStore.update('addedHotels', { ...demoAdminStore.read().addedHotels, [id]: {
                    ...hotel, id, type: 'Hoteli', mapCenter: [Number(lat), Number(lng)], roomCatalog: [],
                    blocked: [0, 0], amenities: '', experience: 'Uliza hoteli kuhusu shughuli za karibu',
                }});
            } else if (kind === 'new-room') {
                for (const key of ['price', 'stock', 'capacity', 'size']) value[key] = Number(value[key]);
                const groups = demoAdminStore.read().addedRooms || {};
                const hotelId = form.dataset.key;
                const room = { ...value, id: crypto.randomUUID() };
                demoAdminStore.update('addedRooms', { ...groups, [hotelId]: [...(groups[hotelId] || []), room] });
            } else {
                value.visible = fields.has('visible');
                if (kind === 'rooms') {
                    for (const key of ['price', 'stock', 'capacity', 'size']) value[key] = Number(value[key]);
                }
                if (kind === 'hotels') {
                    if (!photoChoices.includes(value.image) || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value.lastCheckIn)) return;
                    value.sameDay = fields.has('sameDay');
                    value.mapCenter = value.lat !== '' && value.lng !== '' ? [Number(value.lat), Number(value.lng)] : null;
                    delete value.lat;
                    delete value.lng;
                }
                demoAdminStore.update(kind, { ...demoAdminStore.read()[kind], [form.dataset.key]: value });
            }
            feedback.textContent = 'Mabadiliko yamehifadhiwa. Yataonekana kwenye tovuti ukifungua upya ukurasa wa wageni.';
            render();
        } catch {
            feedback.textContent = 'Mabadiliko hayajahifadhiwa.';
        }
    });

    page.addEventListener('click', async event => {
        const copy = event.target.closest('[data-copy-link]');
        if (copy) {
            try {
                await navigator.clipboard.writeText(copy.dataset.copyLink);
                feedback.textContent = 'Link imenakiliwa.';
            } catch {
                feedback.textContent = 'Fungua link kisha unakili anwani kutoka kwenye kivinjari.';
            }
            return;
        }
        const button = event.target.closest('[data-booking]');
        if (!button) return;
        if (button.dataset.next === 'cancelled' && !confirm('Ughairi booking hii ya majaribio?')) return;
        const updated = reservationStore.update(button.dataset.booking, button.dataset.next);
        feedback.textContent = updated ? 'Hali ya booking imesasishwa.' : 'Booking haijabadilishwa. Booking iliyolipiwa inahitaji refund review.';
        render();
    });
    const sidebarToggle = document.querySelector('#toggle-sidebar');
    sidebarToggle.addEventListener('click', () => {
        const collapsed = document.querySelector('#admin-layout').classList.toggle('sidebar-collapsed');
        sidebarToggle.setAttribute('aria-expanded', String(!collapsed));
    });
    document.querySelector('#logout').addEventListener('click', () => {
        sessionStorage.removeItem(demoAdminStore.sessionKey);
        location.replace('admin-login.html');
    });
    window.addEventListener('hashchange', () => { feedback.textContent = ''; render(); });
    window.addEventListener('storage', event => {
        if ([reservationStore.key, demoAdminStore.key].includes(event.key)) render();
    });
    document.querySelector('#admin-layout').hidden = false;
    render();
}
