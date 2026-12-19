const baseCatalog = getManagedStays().filter(stay => stay.visible !== false);
let guestStays = [...baseCatalog];
let availabilitySequence = 0, availabilityError = false, liveRangeKey = "";
const dayMs = 86_400_000;
const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Africa/Dar_es_Salaam' }).format(new Date());
const dateAfter = (date, days) => new Date(Date.parse(date) + days * dayMs).toISOString().slice(0, 10);
const money = new Intl.NumberFormat('en-TZ');
const search = document.querySelector('#search');
const region = document.querySelector('#region');
const budget = document.querySelector('#budget');
const areaSearch = document.querySelector('#area-search');
const starFilter = document.querySelector('#hotel-stars');
starFilter.insertAdjacentHTML('beforeend', hotelStarOptions(-1));
const stayType = document.querySelector('#stay-type');
const guestCount = document.querySelector('#guest-count');
const resultSort = document.querySelector('#result-sort');
const nameSuggestions = document.querySelector('#hotel-search-options');
for (const name of [...new Set(guestStays.map(stay => stay.name))].sort()) nameSuggestions.append(new Option(name));
for (const type of [...new Set(guestStays.map(stay => stay.type))].sort()) stayType.add(new Option(type, type));
const nearbyButton = document.querySelector('#nearby-search');
const locationStatus = document.querySelector('#location-status');
const zoneClock = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Dar_es_Salaam', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const nearbyRadius = document.querySelector('#nearby-radius');
let nearbyPosition = null;
let locationRequest = 0;
const checkIn = document.querySelector('#check-in');
const checkOut = document.querySelector('#check-out');
const arrivalTime = document.querySelector('#arrival-time');
const dateError = document.querySelector('#date-error');
const results = document.querySelector('#results');
const count = document.querySelector('#count');
const property = document.querySelector('#property');
const params = new URLSearchParams(location.search);
let bookableOnly=params.get('bookable')==='1';
const bookingSource = params.get('hotel') && params.get('source') === 'hotel_website' ? 'hotel_website' : 'marketplace';
for (const name of [...new Set(guestStays.map(stay => stay.region))].sort()) region.add(new Option(name, name));
region.value = params.get('region') || '';
areaSearch.value = params.get('q') || '';
starFilter.value = params.get('stars') || '';
if (starFilter.selectedIndex < 0) starFilter.value = '';
stayType.value = params.get('type') || '';
guestCount.value = params.get('guests') || '1';
resultSort.value = params.get('sort') || '';
if (!guestCount.value) guestCount.value = '1';
budget.value = params.get('budget') || '';
checkIn.value = params.get('check-in') || '';
checkOut.value = params.get('check-out') || '';
arrivalTime.value = params.get('arrival-time') || (checkIn.value===today ? zoneClock.format(new Date()) : '14:00');
if ((params.has('hotel') || bookableOnly) && !checkIn.value && !checkOut.value) {
    checkIn.value=today;checkOut.value=dateAfter(today,1);arrivalTime.value=zoneClock.format(new Date());
}
checkIn.min = today;
const bookingFilterLink=document.createElement('a');
bookingFilterLink.href=bookableOnly?'./#malazi':'./?bookable=1#malazi';
bookingFilterLink.textContent=bookableOnly?'Onyesha hoteli zote':'Weka booking bila kulipa';
bookingFilterLink.id='booking-only-link';
document.querySelector('#search-mode').insertBefore(bookingFilterLink,locationStatus);
if (region.selectedIndex < 0) region.selectedIndex = 0;
if (budget.selectedIndex < 0) budget.selectedIndex = 0;

function getDates() {
    const start = checkIn.value;
    const end = checkOut.value;
    if (!start && !end) return { start, end, nights: 0 };
    if (!start || !end) return { error: 'Chagua tarehe zote mbili.' };
    if (start < today) return { error: 'Tarehe ya kuingia iwe leo au baadaye.' };
    if (end <= start) return { error: 'Tarehe ya kutoka iwe baada ya tarehe ya kuingia.' };
    if ((Date.parse(end)-Date.parse(start))/dayMs>30) return {error:'Chagua muda wa usiku 1 hadi 30.'};
    if (!arrivalTime.value) return {error:'Chagua muda wa kuingia.'};
    return { start, end, arrivalTime:arrivalTime.value, nights: (Date.parse(end) - Date.parse(start)) / dayMs };
}

function canBookArrival(stay, dates) {
    if (!dates.nights || dates.start !== today) return true;
    return stay.sameDay !== false && zoneClock.format(new Date()) < (stay.lastCheckIn || '23:00');
}

function distanceKm([latitude, longitude], [hotelLat, hotelLng]) {
    const rad = Math.PI / 180;
    const dy = (hotelLat - latitude) * rad;
    const dx = (hotelLng - longitude) * rad;
    const a = Math.sin(dy / 2) ** 2 + Math.cos(latitude * rad) * Math.cos(hotelLat * rad) * Math.sin(dx / 2) ** 2;
    return 12742 * Math.asin(Math.sqrt(Math.min(1, a)));
}

function roomTypes(stay, dates) {
    if (stay.connected) {
        const current = dates.nights ? liveRangeKey === JSON.stringify(pmsBridge.range(dates)) : Boolean(liveRangeKey);
        return stay.roomCatalog.map(room => {
            const units=room.units.map(unit=>({...unit,status:current&&!availabilityError?unit.status:'Unavailable'}));
            return {...room,units,available:units.filter(unit=>unit.status==='Available').length};
        }).sort((a,b)=>a.price-b.price);
    }
    // Catalogue examples are never offered as live room stock.
    return stay.roomCatalog.filter(room=>room.visible!==false).map(room=>({...room,units:[],available:0,quotedTotal:room.price*(dates.nights||1)})).sort((a,b)=>a.price-b.price);
}
async function refreshLiveAvailability(dates) {
    const seq=++availabilitySequence;
    const range=pmsBridge.range(dates), key=JSON.stringify(range);
    liveRangeKey='';
    let hotels;
    try { hotels=(await pmsBridge.request('availability?'+new URLSearchParams(range))).hotels; }
    catch { if(seq===availabilitySequence){availabilityError=true;liveRangeKey='';} return seq===availabilitySequence; }
    if(seq!==availabilitySequence)return false;
    availabilityError=false;liveRangeKey=key;
    guestStays=pmsBridge.merge(baseCatalog,hotels);
    for(const stay of guestStays){
        if(![...region.options].some(o=>o.value===stay.region))region.add(new Option(stay.region,stay.region));
        if(![...nameSuggestions.options].some(o=>o.value===stay.name))nameSuggestions.append(new Option(stay.name));
    }
    return true;
}

document.addEventListener('error', event => {
    const image = event.target;
    if (!image.dataset?.fallback) return;
    const fallback = image.dataset.fallback;
    delete image.dataset.fallback;
    image.src = fallback;
    image.alt = 'Picha ya mfano ya malazi';
    const holder = image.closest('.hotel-image-wrap');
    if (holder && !holder.querySelector('small')) {
        const label = document.createElement('small');
        label.textContent = 'Picha ya mfano';
        holder.append(label);
    }
}, true);

let activeDates = { nights: 0 };
function renderResults(dates) {
    activeDates = dates;
    const query = areaSearch.value.trim().toLocaleLowerCase('sw');
    const guests = Number(guestCount.value || 1);
    const matches = guestStays.filter(stay => (!bookableOnly || stay.connected) && (!region.value || stay.region === region.value) &&
        (!starFilter.value || stay.stars === Number(starFilter.value)) &&
        (!stayType.value || stay.type === stayType.value) &&
        (!query || [stay.name, stay.area, stay.region, stay.address].some(value => (value || '').toLocaleLowerCase('sw').includes(query))))
        .map(stay => ({
            stay,
            distance: nearbyPosition && stay.mapCenter ? distanceKm(nearbyPosition, stay.mapCenter) : null,
            rooms: roomTypes(stay, dates).filter(room => room.capacity >= guests && (!budget.value || room.price <= Number(budget.value))),
        }))
        .filter(result => result.rooms.length && (!nearbyPosition || (result.distance !== null && result.distance <= Number(nearbyRadius.value))))
        .sort((a, b) => {
            if (resultSort.value === 'low') return a.rooms[0].price - b.rooms[0].price;
            if (resultSort.value === 'high') return b.rooms[0].price - a.rooms[0].price;
            if (resultSort.value === 'name') return a.stay.name.localeCompare(b.stay.name, 'sw');
            return (a.distance ?? 0) - (b.distance ?? 0);
        });
    count.textContent = matches.length ? `${bookableOnly?'Hoteli zinazopokea booking':'Malazi yaliyopatikana'}: ${matches.length}` : nearbyPosition ?
        `Hakuna malazi yenye eneo la ramani ndani ya km ${nearbyRadius.value} kwa vigezo hivi.` : 'Hakuna malazi kwa vigezo hivi. Jaribu eneo au bei nyingine.';
    results.innerHTML = matches.map(({ stay, rooms, distance }) => `
        <article>
            <div class="hotel-image-wrap">${hotelImage(stay, 'hotel-photo')}${stay.photoUrl ? '' : '<small>Picha ya mfano</small>'}</div>
            <div class="card">
                <p class="region">${escapeAdminText(stay.region)} · ${stay.type}</p>
                <h3>${escapeAdminText(stay.name)}</h3>
                <span class="catalog-tag">${hotelStarLabel(stay.stars)}</span>
                ${distance !== null ? `<p class="hotel-distance"><strong>${distance < 0.1 ? 'Chini ya km 0.1' : `km ${distance.toFixed(1)}`}</strong> kutoka ulipo</p>` : ''}
                ${dates.start === today ? `<p>Check-in hadi ${escapeAdminText(stay.lastCheckIn || '23:00')}</p>` : ''}
                <p class="rate">${stay.connected?'Kuanzia':'Bei ya mfano'} <strong>TZS ${money.format(rooms[0].price)}</strong> / usiku</p>
                <p class="note">${stay.connected?(stay.training?'Hoteli ya mazoezi · PMS':'Nafasi kutoka PMS'):'Katalogi · nafasi halisi bado hazijathibitishwa'}</p>
                ${dates.nights && stay.connected ? `<p>Vyumba ${rooms.reduce((sum, room) => sum + room.available, 0)} · Usiku ${dates.nights}</p><p><strong>TZS ${money.format(rooms[0].quotedTotal)}</strong> jumla</p>` : ''}
                <button type="button" data-stay="${stay.id}" aria-label="${stay.connected?'Weka nafasi':'Angalia vyumba'} vya ${escapeAdminText(stay.name)}">${stay.connected?'Weka nafasi bila kulipa':'Angalia vyumba'}</button>
            </div>
        </article>`).join('');
}

let requestedRoomId = '';
let roomClassFilter = 'all';
let roomPriceSort = 'class';
let onlyAvailableRooms = false;
const guestRoomStatus = {Available:'Wazi', Held:'Inasubiri uthibitisho', Taken:'Kimechukuliwa', Occupied:'Kinatumika', Dirty:'Kinasubiri usafi', Cleaning:'Kinasafishwa', Maintenance:'Matengenezo', Unavailable:'Hakipatikani'};
function roomUnitMarkup(unit, room, capacityFits, dates) {
    const canChoose = unit.status === 'Available' && capacityFits;
    const status = guestRoomStatus[unit.status] || unit.status;
    return `<button type="button" class="room-unit unit-${unit.status.toLowerCase()}" data-unit-status="${unit.status}" ${canChoose ? `data-room-choice="${escapeAdminText(room.id)}" data-room-number="${escapeAdminText(unit.number)}"` : 'disabled'} aria-label="Room ${escapeAdminText(unit.number)}: ${status}${canChoose ? ', weka nafasi bila kulipa' : ''}"><strong>Room ${escapeAdminText(unit.number)}</strong><span><i></i>${status}</span>${canChoose ? '<small>Weka nafasi</small>' : ''}</button>`;
}

function openProperty(id) {
    const stay = guestStays.find(item => item.id === id);
    if (!stay) return;
    const rooms = roomTypes(stay, activeDates).sort((a, b) =>
        roomLevels.indexOf(a.level) - roomLevels.indexOf(b.level));
    const trialMatch=!stay.connected?guestStays.find(h=>h.connected&&h.training&&h.name.replace(/ — Trial$/,'').toLowerCase()===stay.name.toLowerCase()):null;
    const primaryRoomPhoto = rooms[0]?.image || 'room';
    const secondaryRoomPhoto = rooms[1]?.image || 'suite';
    const hotelEmail = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(stay.email || '') ? stay.email : '';

    const partySize = Number(guestCount.value || 1);
    const available = rooms.filter(room => room.available && room.capacity >= partySize);
    const classes = roomLevels.filter(level => rooms.some(room => room.level === level));
    if (!classes.includes(roomClassFilter)) roomClassFilter = 'all';
    const searchPanel = document.querySelector('#search-panel');

    const backQuery = new URLSearchParams(location.search);
    backQuery.delete('hotel');
    backQuery.delete('source');
    const [latitude, longitude] = stay.mapCenter || [];
    const mapUrl = new URL('https://www.openstreetmap.org/export/embed.html');
    mapUrl.searchParams.set('bbox', [
        longitude - 0.045, latitude - 0.03, longitude + 0.045, latitude + 0.03,
    ].join(','));
    mapUrl.searchParams.set('layer', 'mapnik');
    mapUrl.searchParams.set('marker', `${latitude},${longitude}`);
    const mapSource = mapUrl.href.replaceAll('&', '&amp;');
    const directions = stay.mapCenter ? 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(latitude + ',' + longitude) : stay.mapSearchUrl;
    const backUrl = './' + (backQuery.size ? '?' + backQuery : '') + '#malazi';
    property.innerHTML = `
        <div class="property-heading">
            <a class="back-link" href="${backUrl.replaceAll('&','&amp;')}">Malazi yote</a>
            <p class="region">${escapeAdminText(stay.type)} · ${escapeAdminText(stay.area)}, ${escapeAdminText(stay.region)}</p>
            <h1 id="property-name">${escapeAdminText(stay.name)}</h1>
            <div class="property-meta"><span>${escapeAdminText(stay.address || [stay.area, stay.region].join(', '))}</span>
            ${stay.reviewScore ? `<span class="property-rating">${escapeAdminText(stay.reviewScore)}/5 · Maoni ${escapeAdminText(stay.reviewCount)}</span>` : ''}</div>
        </div>
        <div class="property-gallery">
            <a href="#galeri-hoteli" aria-label="Tazama galeri">${hotelImage(stay, 'property-cover')}</a>
            <a href="#galeri-hoteli" aria-label="Tazama picha za vyumba"><img src="assets/${primaryRoomPhoto}.jpg" alt="Picha ya mfano ya chumba"></a>
            <a href="#galeri-hoteli" aria-label="Tazama picha za suite"><img src="assets/${secondaryRoomPhoto}.jpg" alt="Picha ya mfano ya suite"></a>
        </div>
        <nav class="property-nav" aria-label="Taarifa za hoteli">
            <a href="#vyumba">Vyumba</a><a href="#huduma-hoteli">Huduma</a><a href="#safari">Shughuli</a><a href="#masharti">Masharti</a><a href="#eneo">Eneo</a>
        </nav>
        <section class="stay-selection" aria-labelledby="vyumba">
            <div class="stay-search-heading"><div><h2 id="vyumba">Chagua chumba chako</h2>
                <p class="note">${stay.connected?'Chagua chumba kilicho wazi, weka nafasi bila kulipa.':'Linganisha madaraja ya vyumba, kisha chagua kinachokufaa.'}</p></div>
                <span class="demo-label">${stay.connected?(stay.training?"Hoteli ya mazoezi · PMS":"Imeunganishwa na PMS"):"Katalogi · nafasi hazijathibitishwa"}</span></div>
            <div id="hotel-date-slot"></div>
            <p id="booking-feedback" class="booking-feedback" role="status"></p>
            ${!stay.connected ? `<p class="booking-feedback">Hoteli hii bado haijaunganisha PMS yake. ${trialMatch?`<a href="?hotel=${encodeURIComponent(trialMatch.id)}#vyumba">Jaribu kuweka booking bila kulipa kwenye hoteli ya Trial.</a>`:'<a href="?bookable=1#malazi">Angalia hoteli zinazopokea booking.</a>'}</p>` : availabilityError ? '<p class="booking-feedback">Nafasi hazikuweza kuthibitishwa. Jaribu Angalia nafasi tena.</p>' : ''}
            <div class="room-results-heading"><h3>Vyumba na hali zake</h3><span id="room-class-count" aria-live="polite"></span></div>
            <div class="room-status-panel"><div class="room-status-period"><strong>${activeDates.nights ? `Kuingia ${escapeAdminText(activeDates.start)} ${escapeAdminText(activeDates.arrivalTime || '00:00')} · Kutoka ${escapeAdminText(activeDates.end)} ${escapeAdminText(activeDates.arrivalTime || '00:00')}` : 'Hali ya vyumba kwa leo'}</strong><span>${activeDates.nights ? 'Kila usiku ni saa 24. Muda halisi wa kutoka utawekwa mapokezi wakati wa check-in.' : 'Chagua tarehe ili kuthibitisha nafasi.'}</span></div><label class="room-open-filter"><input id="only-open-rooms" type="checkbox" ${onlyAvailableRooms ? 'checked' : ''}> Vilivyo wazi tu</label><div class="room-status-legend">${Object.entries(guestRoomStatus).map(([status,label])=>`<span class="legend-${status.toLowerCase()}"><i></i>${status} · ${label}</span>`).join('')}</div></div>
            <div class="room-class-toolbar"><div class="room-class-filters" role="group" aria-label="Daraja la chumba">
                <button type="button" data-room-class="all" aria-pressed="${roomClassFilter === 'all'}">Aina zote</button>
                ${classes.map(level => `<button type="button" data-room-class="${escapeAdminText(level)}" aria-pressed="${roomClassFilter === level}">${escapeAdminText(level)}</button>`).join('')}
            </div>
            <label class="room-sort-label">Panga vyumba<select id="room-price-sort">
                <option value="class" ${roomPriceSort === 'class' ? 'selected' : ''}>Kwa daraja</option>
                <option value="low" ${roomPriceSort === 'low' ? 'selected' : ''}>Bei ndogo kwanza</option>
                <option value="high" ${roomPriceSort === 'high' ? 'selected' : ''}>Bei kubwa kwanza</option>
            </select></label></div>
            ${stay.connected && activeDates.nights && !available.length ? '<div class="no-rooms" role="status"><strong>Hakuna nafasi kwa tarehe hizi</strong><p>Badili tarehe au idadi ya wageni, kisha angalia nafasi tena.</p></div>' : ''}
            <ul class="stay-rooms">${rooms.map(room => {
                const capacityFits = room.capacity >= partySize;
                const bookable = capacityFits && room.available > 0;
                return `<li class="stay-room ${bookable ? '' : 'room-unavailable'}" data-room-level="${escapeAdminText(room.level)}" data-room-price="${room.price}" data-room-order="${rooms.indexOf(room)}" data-open-count="${capacityFits ? room.available : 0}">
                    <div class="stay-room-photo"><a href="assets/${room.image}.jpg" target="_blank" rel="noopener" aria-label="Fungua picha ya mfano ya ${escapeAdminText(room.name)}"><img src="assets/${room.image}.jpg" alt="Mfano wa chumba cha ${escapeAdminText(room.name)}" loading="lazy"></a><small>Picha ya mfano</small></div>
                    <div class="stay-room-details"><span class="room-class-tag">${escapeAdminText(room.level)}</span><h4>${escapeAdminText(room.name)}</h4>
                        <div class="room-facts"><span>Wageni ${escapeAdminText(room.capacity)}</span>${room.size ? `<span>${escapeAdminText(room.size)} m²</span>` : ''}${room.beds ? `<span>${escapeAdminText(room.beds)}</span>` : ''}</div>
                        ${room.features ? `<p class="room-features">${escapeAdminText(room.features)}</p>` : ''}
                        <span class="availability ${bookable ? 'available' : 'unavailable'}">${!stay.connected?'Nafasi haijathibitishwa':capacityFits ? `${room.available} / ${room.units.length} vyumba vipo wazi` : 'Idadi ya wageni imezidi'}</span>
                    </div>
                    <div class="stay-room-price"><span>Kwa usiku</span><strong>TZS ${money.format(room.price)}</strong>
                        ${activeDates.nights ? `<span class="stay-room-total">Jumla kwa usiku ${activeDates.nights}<b>TZS ${money.format(room.quotedTotal)}</b></span>` : ''}
                        </div>
                    <div class="room-unit-section"><div class="room-unit-heading"><strong>${stay.connected?'Chagua namba ya chumba':'Aina ya chumba'}</strong><span>${stay.connected?room.units.length+' vyumba':'Katalogi'}</span></div>
                        ${room.units.length ? `<div class="room-unit-grid">${room.units.map(unit => roomUnitMarkup(unit,room,capacityFits,activeDates)).join('')}</div>` : '<p class="note">Namba za vyumba hazijathibitishwa.</p>'}
                    </div>
                </li>`;
            }).join('')}</ul>
        </section>

        <div class="property-sections">
            <section id="huduma-hoteli"><h3>Huduma na dining</h3><p>${escapeAdminText(stay.amenities)}</p>
                <details><summary>Milo na huduma za ziada</summary><p>Kifungua kinywa na milo mingine hutegemea chaguo la booking. Kwa majaribio, bei iliyoonyeshwa ni ya chumba pekee.</p></details>
                <details><summary>Mikutano na hafla</summary><p>Sehemu hii inaonyesha namna hoteli itakavyoweka taarifa za ukumbi na kupokea maombi ya hafla.</p></details>
            </section>
            <section id="safari"><h3>Shughuli za karibu</h3><p>${escapeAdminText(stay.experience)}</p><p class="note">Mfano wa shughuli inayoweza kupangwa kupitia hoteli.</p></section>
            <section id="masharti"><h3>Masharti ya malazi</h3><p>${escapeAdminText(stay.policy || 'Kuingia kuanzia 14:00 · Kutoka kabla ya 11:00.')}</p>
                <details><summary>Watoto na vitanda vya ziada</summary><p>Angalia uwezo wa kila chumba. Kitanda cha ziada kinategemea aina ya chumba.</p></details>
                <details><summary>Mabadiliko na kughairi</summary><p>Kwa booking zilizothibitishwa, wasiliana na hoteli kuhusu mabadiliko au kughairi.</p></details>
            </section>
            <section id="galeri-hoteli"><h3>Galeri ya mfano</h3><div class="gallery">
            ${rooms.map(room => `<a href="assets/${room.image}.jpg" target="_blank" rel="noopener"><img src="assets/${room.image}.jpg" alt="Picha ya mfano ya ${escapeAdminText(room.name)}" loading="lazy"><span>${escapeAdminText(room.name)}</span></a>`).join('')}</div></section>
            <section id="eneo"><h3>Eneo na mawasiliano</h3><p>${escapeAdminText(stay.address || [stay.area, stay.region, 'Tanzania'].join(', '))}</p>
            ${hotelEmail ? `<p><a href="mailto:${encodeURIComponent(hotelEmail)}">${escapeAdminText(hotelEmail)}</a></p>` : ''}
            ${stay.phone ? `<p>${escapeAdminText(stay.phone)}</p>` : ''}
            ${stay.reviewScore ? `<p>Tathmini ${escapeAdminText(stay.reviewScore)}/5 · Maoni ${escapeAdminText(stay.reviewCount)}</p>` : ''}
            ${stay.roomDetails ? `<p>Aina za vyumba zilizoorodheshwa: ${escapeAdminText(stay.roomDetails)}</p>` : ''}
            ${stay.website ? `<p><a href="${escapeAdminText(stay.website)}" target="_blank" rel="noopener">Tovuti ya hoteli</a></p>` : ''}
            ${stay.photoSource ? `<p><a href="${escapeAdminText(stay.photoSource)}" target="_blank" rel="noopener">Chanzo cha picha</a></p>` : ''}
            ${stay.mapCenter ? `<iframe class="property-map" src="${mapSource}" title="Ramani ya eneo la ${escapeAdminText(stay.area)}" loading="lazy" referrerpolicy="no-referrer"></iframe><p class="note">Angalia eneo la hoteli kwenye ramani.</p>` : ''}
            ${directions ? `<a href="${escapeAdminText(directions)}" rel="noopener" target="_blank">Angalia kwenye ramani</a>` : ''}</section>
        </div>`;
    property.querySelector('#hotel-date-slot').append(searchPanel);
    const roomList = property.querySelector('.stay-rooms');
    const roomCards = [...roomList.children];
    const classButtons = [...property.querySelectorAll('[data-room-class]')];
    function updateRoomChoices() {
        const ordered = [...roomCards].sort((a, b) => {
            const priceDifference = Number(a.dataset.roomPrice) - Number(b.dataset.roomPrice);
            if (roomPriceSort === 'low') return priceDifference;
            if (roomPriceSort === 'high') return -priceDifference;
            return Number(a.dataset.roomOrder) - Number(b.dataset.roomOrder);
        });
        for (const card of ordered) {
            card.hidden = (roomClassFilter !== 'all' && card.dataset.roomLevel !== roomClassFilter) || (onlyAvailableRooms && Number(card.dataset.openCount) === 0);
            for (const unit of card.querySelectorAll('[data-unit-status]')) unit.hidden = onlyAvailableRooms && unit.dataset.unitStatus !== 'Available';
            roomList.append(card);
        }
        for (const button of classButtons) {
            button.setAttribute('aria-pressed', String(button.dataset.roomClass === roomClassFilter));
        }
        const visible = ordered.filter(card => !card.hidden);
        const bookable = visible.reduce((sum,card)=>sum+Number(card.dataset.openCount),0);
        property.querySelector('#room-class-count').textContent = activeDates.nights
            ? `${visible.length} aina · ${bookable} vyumba wazi · Usiku ${activeDates.nights}`
            : `${visible.length} aina · ${bookable} vyumba wazi leo`;
    }
    for (const button of classButtons) button.addEventListener('click', () => {
        roomClassFilter = button.dataset.roomClass;
        updateRoomChoices();
    });
    property.querySelector('#room-price-sort').addEventListener('change', event => {
        roomPriceSort = event.target.value;
        updateRoomChoices();
    });
    property.querySelector('#only-open-rooms').addEventListener('change', event => {
        onlyAvailableRooms = event.target.checked;
        updateRoomChoices();
    });
    updateRoomChoices();
    for (const button of property.querySelectorAll('[data-room-choice]')) {
        button.addEventListener('click', () => {
            const dates = getDates();
            if (dates.error || !dates.nights || dates.start !== activeDates.start || dates.end !== activeDates.end || dates.arrivalTime !== activeDates.arrivalTime || Number(guestCount.value) !== partySize) {
                requestedRoomId = button.dataset.roomChoice;
                if (!dates.error && dates.nights) {
                    search.requestSubmit();
                    return;
                }
                const selected = rooms.find(item => item.id === requestedRoomId);
                property.querySelector('#booking-feedback').textContent = `Umechagua ${selected.name}. Weka tarehe za kuingia na kutoka ili kuendelea.`;
                searchPanel.scrollIntoView({ block: 'center' });
                (checkIn.value ? checkOut : checkIn).focus({ preventScroll: true });
                return;
            }
            const room = roomTypes(stay, dates).find(item => item.id === button.dataset.roomChoice);
            if (!room?.units.some(unit => unit.number === button.dataset.roomNumber && unit.status === 'Available') || room.capacity < partySize) {
                openProperty(id);
                property.querySelector('#booking-feedback').textContent = 'Chumba hiki hakipatikani tena. Chagua kingine au badili tarehe.';
                return;
            }
            openBookingCheckout(stay, room, dates, partySize, button.dataset.roomNumber);
        });
    }
}

function updateDateLimit() {
    checkOut.min = dateAfter(checkIn.value && checkIn.value >= today ? checkIn.value : today, 1);
}
function showInvalidPropertyDates(message) {
    dateError.hidden = false;
    dateError.textContent = message;
    for (const el of property.querySelectorAll('.room-status-panel, .room-class-toolbar, .stay-rooms, .no-rooms')) el.hidden = true;
    const count = property.querySelector('#room-class-count');
    if (count) count.textContent = 'Chagua tarehe sahihi';
}
async function refreshPropertyDates() {
    if (!hotelId || document.querySelector('#hotel-page').hidden) return;
    const dates = getDates();
    if (dates.error) {
        showInvalidPropertyDates(dates.error);
        return;
    }
    dateError.hidden = true;
    dateError.textContent = '';
    requestedRoomId = '';
    activeDates = dates;
    syncSearchUrl(dates);
    if(!(await refreshLiveAvailability(dates)))return;
    openProperty(hotelId);
}
checkIn.addEventListener('input', updateDateLimit);
checkIn.addEventListener('change', async () => {
    updateDateLimit();
    if (checkIn.value===today && arrivalTime.value<zoneClock.format(new Date())) arrivalTime.value=zoneClock.format(new Date());
    // If a new check-in reaches the old check-out, advance check-out by one night.
    if (checkIn.value && checkOut.value && checkOut.value <= checkIn.value) checkOut.value = dateAfter(checkIn.value,1);
    await refreshPropertyDates();
});
checkOut.addEventListener('change', refreshPropertyDates);
arrivalTime.addEventListener('change', refreshPropertyDates);
updateDateLimit();

function clearNearbySearch() {
    locationRequest += 1;
    nearbyPosition = null;
    nearbyButton.disabled = false;
    locationStatus.textContent = '';
}

function updateLocationStatus() {
    locationStatus.textContent = `Inaonyesha hoteli zenye eneo la ramani ndani ya km ${nearbyRadius.value}. Umbali umepimwa kwa mstari wa moja kwa moja.`;
}

nearbyButton.addEventListener('click', () => {
    if (!navigator.geolocation) {
        locationStatus.textContent = 'Fungua ukurasa huu kwenye Chrome ili kutumia eneo lako, au andika jina la eneo.';
        return;
    }
    const request = ++locationRequest;
    nearbyButton.disabled = true;
    locationStatus.textContent = 'Tunatafuta eneo lako…';
    navigator.geolocation.getCurrentPosition(({ coords }) => {
        if (request !== locationRequest) return;
        nearbyPosition = [coords.latitude, coords.longitude];
        region.value = '';
        areaSearch.value = '';
        resultSort.value = '';
        nearbyButton.disabled = false;
        updateLocationStatus();
        search.requestSubmit();
    }, error => {
        if (request !== locationRequest) return;
        nearbyButton.disabled = false;
        locationStatus.textContent = error.code === 1
            ? 'Ruhusu Location kwenye mipangilio ya Chrome au kifaa chako, kisha jaribu tena. Unaweza pia kuandika jina la eneo.'
            : 'Eneo lako halikupatikana. Washa Location kwenye kifaa chako na ujaribu tena, au andika jina la eneo.';
    }, { timeout: 10000, maximumAge: 60000 });
});

nearbyRadius.addEventListener('change', () => {
    if (!nearbyPosition) return;
    updateLocationStatus();
    renderResults(activeDates);
});

document.querySelector('#manual-search').addEventListener('click', event => {
    event.preventDefault();
    clearNearbySearch();
    renderResults(activeDates);
    areaSearch.focus();
});

for (const field of [areaSearch, region]) {
    field.addEventListener('input', () => {
        if (!nearbyPosition && !nearbyButton.disabled) return;
        clearNearbySearch();
        renderResults(activeDates);
    });
}

function syncSearchUrl(dates) {
    const filtered = new URLSearchParams();
    if (hotelId) filtered.set('hotel', hotelId);
    if (bookableOnly) filtered.set('bookable','1');
    if (hotelId && bookingSource === 'hotel_website') filtered.set('source', bookingSource);
    if (region.value) filtered.set('region', region.value);
    if (areaSearch.value.trim()) filtered.set('q', areaSearch.value.trim());
    if (budget.value) filtered.set('budget', budget.value);
    if (starFilter.value) filtered.set('stars', starFilter.value);
    if (stayType.value) filtered.set('type', stayType.value);
    if (guestCount.value !== '1') filtered.set('guests', guestCount.value);
    if (resultSort.value) filtered.set('sort', resultSort.value);
    if (dates.nights) {
        filtered.set('check-in', dates.start);
        filtered.set('check-out', dates.end);
        filtered.set('arrival-time', dates.arrivalTime);
    }
    history.replaceState(null, '', `${location.pathname}${filtered.size ? '?' + filtered : ''}${hotelId ? '#vyumba' : '#malazi'}`);
}

for (const filter of [stayType, starFilter, guestCount, resultSort]) {
    filter.addEventListener('change', () => {
        if (hotelId && filter === guestCount) { refreshPropertyDates(); return; }
        syncSearchUrl(activeDates);
        renderResults(activeDates);
    });
}
document.querySelector('#clear-filters').addEventListener('click', async () => {
    clearNearbySearch();
    bookableOnly=false;bookingFilterLink.href='./?bookable=1#malazi';bookingFilterLink.textContent='Weka booking bila kulipa';
    areaSearch.value = region.value = budget.value = stayType.value = starFilter.value = resultSort.value = checkIn.value = checkOut.value = '';
    guestCount.value = '1';
    arrivalTime.value = '14:00';
    dateError.hidden = true;
    updateDateLimit();
    const dates = { nights: 0 };
    syncSearchUrl(dates);
    if(await refreshLiveAvailability(dates))renderResults(dates);
});

search.addEventListener('submit', async event => {
    event.preventDefault();
    const dates = getDates();
    if (hotelId && !dates.nights && !dates.error) dates.error = 'Chagua tarehe ya kuingia na ya kutoka ili kuweka nafasi.';
    dateError.hidden = !dates.error;
    dateError.textContent = dates.error || '';
    if (dates.error) {
        if (hotelId) { showInvalidPropertyDates(dates.error); (checkIn.value && !checkOut.value ? checkOut : checkIn).focus(); }
        return;
    }
    syncSearchUrl(dates);
    count.textContent='Inathibitisha nafasi…';
    if(!(await refreshLiveAvailability(dates)))return;
    renderResults(dates);
    if (hotelId) {
        const preferredRoom = requestedRoomId;
        requestedRoomId = '';
        openProperty(hotelId);
        if (preferredRoom) {
            const selected = roomTypes(guestStays.find(stay=>stay.id===hotelId),dates).find(room=>room.id===preferredRoom);
            const filter = [...property.querySelectorAll('[data-room-class]')].find(button=>button.dataset.roomClass===selected?.level);
            if (filter && selected.available) filter.click();
            else property.querySelector('[data-room-class="all"]').click();
            property.querySelector('#booking-feedback').textContent = selected?.available ? 'Chagua namba ya chumba kilicho wazi kwa tarehe hizi.' : 'Daraja ulilotaka halina nafasi kwa tarehe hizi. Chagua kingine au badili tarehe.';
        }
        document.querySelector('.room-results-heading').scrollIntoView({ block: 'start' });
        return;
    }
    document.querySelector('#malazi').scrollIntoView();
});

results.addEventListener('click', event => {
    const button = event.target.closest('[data-stay]');
    if (!button) return;
    const query = new URLSearchParams(location.search);
    query.set('hotel', button.dataset.stay);
    location.href = '?' + query;

});
const initialDates = getDates();
dateError.hidden = !initialDates.error;
dateError.textContent = initialDates.error || '';
let hotelId = params.get('hotel') || '';
async function initializeStorefront(){
    const dates=initialDates.error?{nights:0}:initialDates;
    // Render the restored home layout immediately; then hydrate actual inventory.
    if(!hotelId) renderResults(dates);
    if(hotelId){document.querySelector('.hero').hidden=true;document.querySelector('#malazi').hidden=true;document.querySelector('#galeri').hidden=true;document.querySelector('#hotel-page').hidden=false;property.innerHTML='<p class="note">Inathibitisha taarifa za hoteli…</p>';}
    await refreshLiveAvailability(dates);
    renderResults(dates);
    if(hotelId&&!guestStays.some(stay=>stay.id===hotelId)){
        property.innerHTML='<p class="note">Hoteli hii haijapatikana. <a href="./">Rudi kwenye malazi</a></p>';
        return;
    }
    if (hotelId) {
    const panel = document.querySelector('#hotel-page');
    panel.hidden = false;
    document.body.classList.add('property-view');
    document.querySelector('#malazi').hidden = true;
    document.querySelector('#galeri').hidden = true;
    document.querySelector('.hero').hidden = true;
    document.querySelector('#search-panel').classList.add('search-on-page');
    document.querySelector('#search-mode').hidden = true;
    search.noValidate = true;
    const submit = search.querySelector('button');
    submit.textContent = 'Angalia nafasi';
    search.insertBefore(guestCount.closest('label'), submit);
    search.classList.add('property-search');
    for (const label of search.querySelectorAll('[data-catalog-filter]')) label.hidden = true;
    document.title = guestStays.find(stay => stay.id === hotelId).name + ' | Safari Tanzania';
    openProperty(hotelId);
    if (initialDates.error) showInvalidPropertyDates(initialDates.error);
    if(location.hash==='#vyumba')document.querySelector('#vyumba').scrollIntoView({block:'start'});
    }
}
if(location.hash==='#bookings'&&!hotelId)location.replace('/my-bookings.html');
else initializeStorefront();

function hotelImage(stay, className) {
    const fallback = 'assets/' + stay.image + '.jpg';
    const source = /^https:\/\//i.test(stay.photoUrl || '') ? stay.photoUrl : fallback;
    return `<img class="${className}" src="${escapeAdminText(source)}" data-fallback="${escapeAdminText(fallback)}" alt="${escapeAdminText(source === fallback ? 'Picha ya mfano ya malazi' : stay.name)}" loading="lazy" referrerpolicy="no-referrer">`;
}

// Refresh server inventory without replacing the public layout or interrupting checkout.
setInterval(async ()=>{
    if(!hotelId || document.hidden || document.querySelector('#hotel-page').hidden || !document.querySelector('#checkout-page').hidden)return;
    const dates=getDates();
    if(dates.error)return;
    const old=guestStays.find(s=>s.id===hotelId);
    if(!old?.connected)return;
    const before=JSON.stringify(old.roomCatalog);
    if(await refreshLiveAvailability(dates)){
      const next=guestStays.find(s=>s.id===hotelId);
      if(next&&(availabilityError||JSON.stringify(next.roomCatalog)!==before))openProperty(hotelId);
    }
},15000);
