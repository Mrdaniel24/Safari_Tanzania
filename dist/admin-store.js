const publicGallery = [
    ['safari','hero-bg.png','Safari'], ['coast','coast.jpg','Ufukweni'],
    ['room','room.jpg','Vyumba'], ['suite','suite.jpg','Suites'],
    ['dining','dining.jpg','Dining'], ['pool','pool.jpg','Mapumziko'],
];
const demoAdminStore = {
    key: 'safari-admin-content-v1',
    sessionKey: 'safari-admin-demo-session',
    defaults: {
        headline: 'Pata malazi Tanzania.',
        intro: 'Chagua eneo na tarehe, linganisha vyumba, kisha weka nafasi.',
        about: 'Tunajenga sehemu moja ya kutafuta malazi Tanzania, kuanzia hoteli za mjini hadi lodge za safari na mapumziko ya ufukweni.',
        contact: 'Kwa maswali kuhusu booking, angalia sehemu ya msaada hapa chini.',
        email: '',
        showGallery: true,
        showVideo: true,
    },
    read() {
        return JSON.parse(localStorage.getItem(this.key) || '{}');
    },
    update(section, value) {
        const state = this.read();
        localStorage.setItem(this.key, JSON.stringify({ ...state, [section]: value }));
    },
};
function escapeAdminText(value) {
    return String(value ?? '').replace(/[&<>"']/g, character =>
        ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
}
