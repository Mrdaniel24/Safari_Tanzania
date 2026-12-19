const roomLevels = ['Standard', 'Superior', 'Deluxe', 'Business', 'Executive', 'Junior Suite', 'Suite', 'Presidential', 'Nyingine'];
const roomPhotoChoices = {
    room: 'Standard double', 'room-twin': 'Superior twin', 'room-deluxe': 'Deluxe king',
    'room-executive': 'Executive', suite: 'Suite', 'room-vip': 'VIP suite',
};

function roomPhotoOptions(selected = 'room') {
    return Object.entries(roomPhotoChoices).map(([id, name]) =>
        `<option value="${id}"${id === selected ? ' selected' : ''}>${name}</option>`).join('');
}

function hotelStarLabel(stars) {
    return stars ? `★ Nyota ${stars}` : 'Nyota hazijawekwa';
}

function roomLevelOptions(selected = 'Standard') {
    return roomLevels.map(level => `<option${level === selected ? ' selected' : ''}>${level}</option>`).join('');
}

function hotelStarOptions(selected = 0) {
    return [0, 1, 2, 3, 4, 5].map(stars =>
        `<option value="${stars}"${stars === selected ? ' selected' : ''}>${hotelStarLabel(stars)}</option>`).join('');
}

const mapCenters = {
    arusha: [-3.3869, 36.6830],
    serengeti: [-2.3333, 34.8333],
    zanzibar: [-6.1659, 39.2026],
    dar: [-6.7470, 39.2800],
    morogoro: [-7.4077, 36.9666],
    pwani: [-6.4422, 38.9042],
    moshi: [-3.3349, 37.3404],
    mwanza: [-2.5164, 32.9175],
    dodoma: [-6.1630, 35.7516],
    iringa: [-7.5000, 34.7500],
};

const stays = [
    ['arusha','Meru Canopy Lodge','Arusha','Arusha Mjini',145000,'Lodge','garden','Ziara ya Hifadhi ya Arusha','Garden Room','Meru View Suite'],
    ['serengeti','Nyota Plains Camp','Mara','Serengeti',320000,'Safari camp','cabin','Game drive ya Serengeti','Savanna Tent','Family Safari Tent'],
    ['zanzibar','Pwani Breeze Retreat','Zanzibar','Unguja',235000,'Resort','coast','Ziara ya Stone Town','Garden Bungalow','Ocean View Suite'],
    ['dar','Bahari City Stay','Dar es Salaam','Masaki',120000,'Hoteli','urban','Ziara ya Dar es Salaam','City King','Bay View Suite'],
    ['morogoro','Mikumi Acacia Lodge','Morogoro','Mikumi',155000,'Lodge','cabin','Game drive ya Mikumi','Acacia Room','Family Cottage'],
    ['pwani','Bagamoyo Tides Hotel','Pwani','Bagamoyo',130000,'Hoteli','pool','Ziara ya Bagamoyo ya kihistoria','Courtyard Twin','Coastal Suite'],
    ['moshi','Kibo Garden Inn','Kilimanjaro','Moshi',115000,'Hoteli','garden','Ziara ya Materuni','Garden Twin','Kibo Family Room'],
    ['mwanza','Victoria Granite Suites','Mwanza','Mwanza Mjini',165000,'Hoteli','resort','Ziara ya Ziwa Victoria','City Double','Lake View Suite'],
    ['dodoma','Savanna Capital Hotel','Dodoma','Dodoma Mjini',140000,'Hoteli','lounge','Ziara ya Dodoma','Executive King','Capital Suite'],
    ['iringa','Ruaha Fig Tree Camp','Iringa','Ruaha',250000,'Safari camp','cabin','Game drive ya Ruaha','Riverside Tent','Family Safari Suite'],
].map(([id,name,region,area,price,type,image,experience,standard,deluxe], index) => ({
    id,name,region,area,price,type,image,experience,standard,deluxe,
    stars: [3, 0, 5, 5, 3, 4, 2, 4, 4, 0][index],
    mapCenter: mapCenters[id],
    amenities: type === 'Safari camp' ? 'Milo, sehemu ya kupumzika na usafiri kwa ombi' : 'Wi-Fi, kifungua kinywa na maegesho',
    description: `Malazi ya mfano katika eneo la ${area}, ${region}.`,
    roomCatalog: [
        { id: 'standard', name: standard, level: id === 'dodoma' ? 'Executive' : 'Standard', image: 'room', size: 28, beds: 'King au Twin',
            capacity: 2, price, stock: [2,1,3,4][index % 4], features: 'Bafu binafsi · Wi-Fi' },
        { id: 'deluxe', name: deluxe, level: deluxe.includes('Suite') ? 'Suite' : 'Deluxe', image: 'suite', size: 48, beds: 'King na kitanda cha ziada',
            capacity: 3, price: price + 45000, stock: 1, features: 'Bafu binafsi · Sehemu ya kukaa · Wi-Fi' },
        ...(id === 'dar' ? [
            { id: 'business-king', name: 'Business King', level: 'Business', image: 'room', size: 36, beds: 'King',
                capacity: 2, price: 195000, stock: 3, features: 'Dawati la kazi · Wi-Fi · Bafu binafsi' },
            { id: 'executive-suite', name: 'Executive Suite', level: 'Executive', image: 'suite', size: 64, beds: 'King',
                capacity: 2, price: 320000, stock: 2, features: 'Sebule binafsi · Dawati la kazi · Wi-Fi' },
            { id: 'presidential-suite', name: 'Presidential Suite', level: 'Presidential', image: 'suite', size: 110, beds: 'King na Twin',
                capacity: 4, price: 550000, stock: 1, features: 'Vyumba viwili vya kulala · Sebule · Eneo la kulia' },
        ] : []),
    ],
}));

// The directory is a training catalogue. Room names, rates and stock below
// model distinct room classes for practice; a hotel's real inventory is set in its PMS.
function directoryRoomCatalog(hotel) {
    const base = hotel.demo_nightly_tzs;
    const stock = hotel.demo_rooms;
    const rate = multiplier => Math.max(base + 5000, Math.round(base * multiplier / 5000) * 5000);
    const extraStock = divisor => stock > 0 ? Math.max(1, Math.ceil(stock / divisor)) : 0;
    const standard = {
        id: 'standard', name: 'Standard Room', level: 'Standard', image: 'room', size: 22,
        beds: 'Kitanda cha double', capacity: 2, price: base, stock,
        features: 'Bafu binafsi · Wi-Fi', demoRoom: true,
    };
    const twin = {
        id: 'superior-twin', name: 'Superior Twin', level: 'Superior', image: 'room-twin', size: 28,
        beds: 'Vitanda 2 vya single', capacity: 2, price: rate(1.2), stock: extraStock(2),
        features: 'Bafu binafsi · AC · TV · Wi-Fi', demoRoom: true,
    };
    const deluxe = {
        id: 'deluxe-king', name: 'Deluxe King', level: 'Deluxe', image: 'room-deluxe', size: 34,
        beds: 'Kitanda cha king', capacity: 2, price: rate(1.45), stock: extraStock(3),
        features: 'AC · TV · Bafu binafsi · Sehemu ya kukaa', demoRoom: true,
    };
    const executive = {
        id: 'executive-king', name: 'Executive King', level: 'Executive', image: 'room-executive', size: 42,
        beds: 'Kitanda cha king', capacity: 2, price: rate(1.8), stock: extraStock(4),
        features: 'AC · Dawati la kazi · Wi-Fi · Sehemu ya kukaa', demoRoom: true,
    };
    const suite = {
        id: 'premium-suite', name: 'Premium Suite', level: 'Suite', image: 'room-vip', size: 62,
        beds: 'King na kitanda cha ziada', capacity: 4, price: rate(2.35), stock: extraStock(5),
        features: 'AC · Sebule · Bafu binafsi · Wi-Fi', demoRoom: true,
    };
    if (hotel.id === 'hotel-002') {
        // These room names are recorded in the hotel's directory entry. The
        // example prices, quantities, amenities and photographs remain demo data.
        return [
            { ...standard, name: 'Standard', image: 'room-twin', beds: 'Vitanda 2 vya single' },
            { ...twin, id: 'double-bed', name: 'Double Bed', image: 'room', beds: 'Kitanda cha double' },
            { ...twin, id: 'balcony', name: 'Balcony', image: 'suite', size: 30, price: rate(1.3),
                beds: 'Kitanda cha double', features: 'Balcony · Bafu binafsi · Wi-Fi' },
            { ...deluxe, name: 'Deluxe AC' },
            { ...executive, name: 'Premium AC' },
            { ...suite, name: 'VIP' },
        ];
    }
    return [standard, twin, deluxe, executive, suite];
}

const directoryStays = directoryHotels.map(hotel => ({
    id: hotel.id,
    name: hotel.name,
    region: hotel.region,
    area: hotel.city,
    type: /lodge/i.test(hotel.category) ? 'Lodge' : /resort/i.test(hotel.category) ? 'Resort' : 'Hoteli',
    image: /lodge/i.test(hotel.category) ? 'garden' : /resort/i.test(hotel.category) ? 'resort' : 'urban',
    photoUrl: hotel.photo_url,
    photoSource: hotel.photo_source,
    stars: 0,
    reviewScore: hotel.rating,
    reviewCount: hotel.reviews,
    mapCenter: hotel.coordinates ?? null,
    mapSearchUrl: hotel.map_search_url,
    email: hotel.email,
    phone: hotel.phone,
    website: hotel.website,
    referenceUrl: hotel.source_url,
    address: hotel.address,
    roomDetails: hotel.room_details,
    amenities: hotel.facilities || 'Wasiliana na hoteli kuthibitisha huduma zilizopo.',
    description: hotel.address,
    experience: 'Angalia eneo la malazi kwenye ramani.',
    policy: 'Thibitisha masharti ya malazi moja kwa moja na hoteli.',
    directoryDemo: true,
    roomCatalog: directoryRoomCatalog(hotel),
}));

// Populate the newly added demo classes in previously initialized, unchanged
// training inventories. Existing allocations, room IDs, statuses and custom
// inventories are preserved. This one-time upgrade never applies to owner-added hotels.
function upgradeLegacyDemoInventory(catalog, editedRooms, addedRooms) {
    const key = 'safari-hotel-pms-v1';
    const stored = JSON.parse(localStorage.getItem(key) || '{}');
    let changed = false;
    for (const stay of catalog.filter(item => item.directoryDemo)) {
        const state = stored[stay.id];
        if (!Array.isArray(state?.rooms) || state.directoryCatalogVersion === 2) continue;
        const baseline = directoryHotels.find(item => item.id === stay.id);
        const custom = Object.keys(editedRooms).some(key => key.startsWith(stay.id + ':')) || (addedRooms[stay.id] || []).length;
        const matchesBaseline = state.rooms.length === baseline.demo_rooms &&
            state.rooms.every((room, index) => room.type === 'standard' && room.number === String(101 + index));
        if (!custom && matchesBaseline) {
            let number = 101 + state.rooms.length;
            for (const type of stay.roomCatalog.filter(room => room.id !== 'standard' && room.demoRoom)) {
                for (let index = 0; index < type.stock; index++) {
                    state.rooms.push({ number: String(number++), type: type.id, status: 'Available' });
                }
            }
        }
        state.directoryCatalogVersion = 2;
        changed = true;
    }
    if (changed) localStorage.setItem(key, JSON.stringify(stored));
}

function getManagedStays() {
    const { hotels = {}, rooms = {}, addedHotels = {}, addedRooms = {} } = demoAdminStore.read();
    const catalog = [...stays, ...directoryStays, ...Object.values(addedHotels)].map(stay => {
        const updated = { ...stay, ...hotels[stay.id] };
        return {
            ...updated,
            stars: Number.isInteger(updated.stars) && updated.stars >= 1 && updated.stars <= 5 ? updated.stars : 0,
            roomCatalog: [...stay.roomCatalog, ...(addedRooms[stay.id] || [])]
                .map(room => {
                    const updatedRoom = { ...room, ...rooms[stay.id + ':' + room.id] };
                    return { ...updatedRoom, level: roomLevels.includes(updatedRoom.level) ? updatedRoom.level : 'Nyingine' };
                }),
        };
    });
    upgradeLegacyDemoInventory(catalog, rooms, addedRooms);
    return catalog;
}
