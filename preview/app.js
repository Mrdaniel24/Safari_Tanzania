const stays = [
    { id: 'arusha', name: 'Meru View Lodge', region: 'Arusha', price: 145000, type: 'Lodge', amenities: 'Wi-Fi, kifungua kinywa, maegesho', description: 'Malazi tulivu karibu na jiji la Arusha, yenye bustani na sehemu ya kupumzika.' },
    { id: 'serengeti', name: 'Savanna Trail Camp', region: 'Serengeti', price: 320000, type: 'Safari camp', amenities: 'Chakula, sehemu ya kupumzika, usafiri kwa mpangilio', description: 'Malazi ya kambi kwa wasafiri wanaopanga safari ya Serengeti.' },
    { id: 'zanzibar', name: 'Pwani Breeze Retreat', region: 'Zanzibar', price: 235000, type: 'Hoteli', amenities: 'Wi-Fi, bwawa, kifungua kinywa', description: 'Malazi ya ufukweni kwa likizo Zanzibar.' },
    { id: 'dar', name: 'Bahari City Stay', region: 'Dar es Salaam', price: 120000, type: 'Hoteli', amenities: 'Wi-Fi, kiyoyozi, maegesho', description: 'Malazi ya mjini kwa safari za kazi na mapumziko.' }
];
const demoInventory = new Map([
    ['arusha', { rooms: 3, blocked: [1, 3] }],
    ['serengeti', { rooms: 2, blocked: [3, 6] }],
    ['zanzibar', { rooms: 4, blocked: [2, 5] }],
    ['dar', { rooms: 5, blocked: [6, 8] }],
]);
const dayMs = 86_400_000;
const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Africa/Dar_es_Salaam' }).format(new Date());
const dateAfter = (date, days) => new Date(Date.parse(date) + days * dayMs).toISOString().slice(0, 10);
const money = new Intl.NumberFormat('en-TZ');
const search = document.querySelector('#search');
const region = document.querySelector('#region');
const budget = document.querySelector('#budget');
const checkIn = document.querySelector('#check-in');
const checkOut = document.querySelector('#check-out');
const dateError = document.querySelector('#date-error');
const results = document.querySelector('#results');
const count = document.querySelector('#count');
const dialog = document.querySelector('#details');
const property = document.querySelector('#property');
const params = new URLSearchParams(location.search);
region.value = params.get('region') || '';
budget.value = params.get('budget') || '';
checkIn.value = params.get('check-in') || '';
checkOut.value = params.get('check-out') || '';
checkIn.min = today;
if (region.selectedIndex < 0) region.selectedIndex = 0;
if (budget.selectedIndex < 0) budget.selectedIndex = 0;

function getDates() {
    const start = checkIn.value;
    const end = checkOut.value;
    if (!start && !end) return { start, end, nights: 0 };
    if (!start || !end) return { error: 'Chagua tarehe zote mbili.' };
    if (start < today) return { error: 'Tarehe ya kuingia iwe leo au baadaye.' };
    if (end <= start) return { error: 'Tarehe ya kutoka iwe baada ya tarehe ya kuingia.' };
    return { start, end, nights: (Date.parse(end) - Date.parse(start)) / dayMs };
}

function availableRooms(stay, dates) {
    const { rooms, blocked } = demoInventory.get(stay.id);
    const blockedStart = dateAfter(today, blocked[0]);
    const blockedEnd = dateAfter(today, blocked[1]);
    if (dates.start < blockedEnd && blockedStart < dates.end) return 0;
    return Math.max(0, rooms - reservationStore.peakReserved(stay.id, dates.start, dates.end));
}

let activeDates = { nights: 0 };
function renderResults(dates) {
    activeDates = dates;
    const matches = stays.filter(stay =>
        (!region.value || stay.region === region.value) &&
        (!budget.value || stay.price <= Number(budget.value)) &&
        (!dates.nights || availableRooms(stay, dates) > 0)
    );
    count.textContent = matches.length ? `Malazi yaliyopatikana: ${matches.length}` : 'Hakuna malazi kwa vigezo hivi. Jaribu eneo au bei nyingine.';
    results.innerHTML = matches.map(stay => `
        <article>
            <div class="card">
                <p class="region">${stay.region} · ${stay.type}</p>
                <h3>${stay.name}</h3>
                <p><strong>TZS ${money.format(stay.price)}</strong> / usiku</p>
                ${dates.nights ? `<p>Vyumba ${availableRooms(stay, dates)} · Usiku ${dates.nights}</p><p><strong>TZS ${money.format(stay.price * dates.nights)}</strong> jumla</p>` : ''}
                <button type="button" data-stay="${stay.id}" aria-label="Angalia ${stay.name}">Angalia malazi</button>
            </div>
        </article>`).join('');
}

function openProperty(id) {
    const stay = stays.find(item => item.id === id);
    if (!stay) return;
    property.innerHTML = `
        <p class="region">${stay.region} · ${stay.type}</p>
        <h2 id="property-name">${stay.name}</h2>
        <p>${stay.description}</p>
        <p><strong>TZS ${money.format(stay.price)}</strong> / usiku</p>
        ${activeDates.nights ? `<p>Vyumba ${availableRooms(stay, activeDates)} · Usiku ${activeDates.nights}</p><p><strong>TZS ${money.format(stay.price * activeDates.nights)}</strong> jumla</p>` : ''}
        <p><strong>Huduma</strong><br>${stay.amenities}</p>
        ${activeDates.nights ? `<form class="booking-form" id="booking-form">
            <label>Jina la mfano la mgeni<input id="guest-name" maxlength="80" required autocomplete="off"></label>
            <button type="submit">Hifadhi booking ya majaribio</button>
        </form>` : '<p>Chagua tarehe kwenye utafutaji ili kujaribu booking.</p>'}
        <p id="booking-feedback" role="status"></p>`;
    const form = property.querySelector('#booking-form');
    form?.addEventListener('submit', event => {
        event.preventDefault();
        const feedback = property.querySelector('#booking-feedback');
        const guest = form.querySelector('#guest-name').value.trim();
        if (!guest) {
            feedback.textContent = 'Andika jina la mfano la mgeni.';
            return;
        }
        try {
            if (!availableRooms(stay, activeDates)) {
                feedback.textContent = 'Vyumba vimejaa kwa tarehe hizi.';
                renderResults(activeDates);
                return;
            }
            const booking = reservationStore.add({
                guest, stayId: stay.id, stay: stay.name, start: activeDates.start,
                end: activeDates.end, total: stay.price * activeDates.nights,
            });
            form.hidden = true;
            feedback.textContent = 'Booking ya majaribio imehifadhiwa. Namba yake ni ' + booking.id.slice(0, 8).toUpperCase() + '.';
            renderResults(activeDates);
        } catch {
            feedback.textContent = 'Booking haikuhifadhiwa. Angalia ruhusa za hifadhi kwenye kivinjari.';
        }
    });
    if (!dialog.open) dialog.showModal();
}

function updateDateLimit() {
    checkOut.min = dateAfter(checkIn.value && checkIn.value >= today ? checkIn.value : today, 1);
}
checkIn.addEventListener('input', updateDateLimit);
updateDateLimit();

search.addEventListener('submit', event => {
    event.preventDefault();
    const dates = getDates();
    dateError.hidden = !dates.error;
    dateError.textContent = dates.error || '';
    if (dates.error) return;
    const filtered = new URLSearchParams();
    if (region.value) filtered.set('region', region.value);
    if (budget.value) filtered.set('budget', budget.value);
    if (dates.nights) {
        filtered.set('check-in', dates.start);
        filtered.set('check-out', dates.end);
    }
    history.replaceState(null, '', `${location.pathname}${filtered.size ? '?' + filtered : ''}#malazi`);
    renderResults(dates);
    document.querySelector('#malazi').scrollIntoView();
});

results.addEventListener('click', event => {
    const button = event.target.closest('[data-stay]');
    if (button) openProperty(button.dataset.stay);
});
const initialDates = getDates();
dateError.hidden = !initialDates.error;
dateError.textContent = initialDates.error || '';
renderResults(initialDates.error ? { nights: 0 } : initialDates);
