const stays = [
    { id: 'arusha', name: 'Meru View Lodge', region: 'Arusha', price: 145000, type: 'Lodge', amenities: 'Wi-Fi, kifungua kinywa, maegesho', description: 'Malazi tulivu karibu na jiji la Arusha, yenye bustani na sehemu ya kupumzika.' },
    { id: 'serengeti', name: 'Savanna Trail Camp', region: 'Serengeti', price: 320000, type: 'Safari camp', amenities: 'Chakula, sehemu ya kupumzika, usafiri kwa mpangilio', description: 'Malazi ya kambi kwa wasafiri wanaopanga safari ya Serengeti.' },
    { id: 'zanzibar', name: 'Pwani Breeze Retreat', region: 'Zanzibar', price: 235000, type: 'Hoteli', amenities: 'Wi-Fi, bwawa, kifungua kinywa', description: 'Malazi ya ufukweni kwa likizo Zanzibar.' },
    { id: 'dar', name: 'Bahari City Stay', region: 'Dar es Salaam', price: 120000, type: 'Hoteli', amenities: 'Wi-Fi, kiyoyozi, maegesho', description: 'Malazi ya mjini kwa safari za kazi na mapumziko.' }
];
const money = new Intl.NumberFormat('en-TZ');
const search = document.querySelector('#search');
const region = document.querySelector('#region');
const budget = document.querySelector('#budget');
const results = document.querySelector('#results');
const count = document.querySelector('#count');
const dialog = document.querySelector('#details');
const property = document.querySelector('#property');
const params = new URLSearchParams(location.search);
region.value = params.get('region') || '';
budget.value = params.get('budget') || '';
if (region.selectedIndex < 0) region.selectedIndex = 0;
if (budget.selectedIndex < 0) budget.selectedIndex = 0;

function renderResults() {
    const matches = stays.filter(stay =>
        (!region.value || stay.region === region.value) &&
        (!budget.value || stay.price <= Number(budget.value))
    );
    count.textContent = matches.length ? `Malazi yaliyopatikana: ${matches.length}` : 'Hakuna malazi kwa vigezo hivi. Jaribu eneo au bei nyingine.';
    results.innerHTML = matches.map(stay => `
        <article>
            <div class="card">
                <p class="region">${stay.region} · ${stay.type}</p>
                <h3>${stay.name}</h3>
                <p><strong>TZS ${money.format(stay.price)}</strong> / usiku</p>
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
        <p><strong>Huduma</strong><br>${stay.amenities}</p>
        <p class="note">Malazi ya mfano. Booking itapatikana toleo la majaribio litakapounganishwa na database.</p>`;
    if (!dialog.open) dialog.showModal();
}

search.addEventListener('submit', event => {
    event.preventDefault();
    const filtered = new URLSearchParams();
    if (region.value) filtered.set('region', region.value);
    if (budget.value) filtered.set('budget', budget.value);
    history.replaceState(null, '', `${location.pathname}${filtered.size ? '?' + filtered : ''}#malazi`);
    renderResults();
    document.querySelector('#malazi').scrollIntoView();
});

results.addEventListener('click', event => {
    const button = event.target.closest('[data-stay]');
    if (button) openProperty(button.dataset.stay);
});
renderResults();
