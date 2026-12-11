const reservationStore = {
    key: 'safari-reservations-v1',

    list() {
        return JSON.parse(localStorage.getItem(this.key) || '[]');
    },

    add(reservation) {
        const booking = { ...reservation, id: crypto.randomUUID(), status: 'pending' };
        localStorage.setItem(this.key, JSON.stringify([...this.list(), booking]));
        return booking;
    },

    update(id, status) {
        const transitions = {
            pending: ['confirmed', 'cancelled'],
            confirmed: ['checked-in', 'cancelled'],
            'checked-in': ['checked-out'],
        };
        const rows = this.list();
        const booking = rows.find(row => row.id === id);
        if (!transitions[booking?.status]?.includes(status)) return;
        booking.status = status;
        localStorage.setItem(this.key, JSON.stringify(rows));
    },

    peakReserved(stayId, start, end) {
        const changes = new Map();
        for (const row of this.list()) {
            if (row.stayId !== stayId || row.status === 'cancelled' || row.end <= start || row.start >= end) continue;
            const first = row.start < start ? start : row.start;
            const last = row.end > end ? end : row.end;
            changes.set(first, (changes.get(first) || 0) + 1);
            changes.set(last, (changes.get(last) || 0) - 1);
        }
        let current = 0;
        let peak = 0;
        for (const date of [...changes.keys()].sort()) {
            current += changes.get(date);
            peak = Math.max(peak, current);
        }
        return peak;
    },
};
