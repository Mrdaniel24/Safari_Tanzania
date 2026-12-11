const statuses = {
    pending: 'Inasubiri', confirmed: 'Imethibitishwa', 'checked-in': 'Ameingia',
    'checked-out': 'Ametoka', cancelled: 'Imeghairiwa',
};
const actions = {
    pending: [['confirmed', 'Thibitisha'], ['cancelled', 'Ghairi']],
    confirmed: [['checked-in', 'Ameingia'], ['cancelled', 'Ghairi']],
    'checked-in': [['checked-out', 'Ametoka']],
};
const format = new Intl.NumberFormat('en-TZ');
const rows = document.querySelector('#bookings');
const feedback = document.querySelector('#feedback');

function render() {
    const bookings = reservationStore.list();
    document.querySelector('#pending').textContent = bookings.filter(row => row.status === 'pending').length;
    document.querySelector('#arrived').textContent = bookings.filter(row => row.status === 'checked-in').length;
    const total = bookings.filter(row => ['confirmed', 'checked-in', 'checked-out'].includes(row.status))
        .reduce((sum, row) => sum + row.total, 0);
    document.querySelector('#total').textContent = 'TZS ' + format.format(total);
    rows.replaceChildren();
    feedback.textContent = bookings.length ? '' : 'Hakuna booking. Weka booking ya mfano kwenye tovuti ya wageni.';
    for (const booking of [...bookings].reverse()) {
        const row = rows.insertRow();
        for (const value of [booking.guest, booking.stay, booking.start, booking.end, 'TZS ' + format.format(booking.total), statuses[booking.status]]) {
            row.insertCell().textContent = value;
        }
        const buttons = row.insertCell();
        for (const [status, label] of actions[booking.status] || []) {
            const button = document.createElement('button');
            button.textContent = label;
            button.type = 'button';
            button.addEventListener('click', () => {
                reservationStore.update(booking.id, status);
                render();
                feedback.textContent = 'Hali ya booking imesasishwa.';
            });
            buttons.append(button);
        }
    }
}

render();
window.addEventListener('storage', event => {
    if (event.key === reservationStore.key) render();
});
