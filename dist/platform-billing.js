'use strict';
// Browser-demo ledger. All amounts are whole Tanzanian shillings.
const platformBilling = {
    key: 'safari-platform-billing-v1',
    read() {
        const stored = JSON.parse(localStorage.getItem(this.key) || '{}');
        return { plans: {}, invoices: [], payouts: [], ...stored };
    },
    save(state) { localStorage.setItem(this.key, JSON.stringify(state)); },
    day() {
        return new Intl.DateTimeFormat('sv-SE', {timeZone:'Africa/Dar_es_Salaam',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
    },
    amount(value) {
        if (value === '' || value == null || !Number.isSafeInteger(Number(value)) || Number(value) < 0) {
            throw Error('Enter a valid whole TZS amount.');
        }
        return Number(value);
    },
    setPlan(propertyId, commission, monthly, mode) {
        if (!getManagedStays().some(h=>h.id===propertyId)) throw Error('Property not found.');
        if (!['hybrid','commission','subscription'].includes(mode)) throw Error('Choose a valid plan.');
        const state = this.read();
        state.plans[propertyId] = { commission:this.amount(commission), monthly:this.amount(monthly), mode, updated:this.day() };
        this.save(state);
    },
    feeSnapshot(booking) {
        if (!['marketplace','hotel_website'].includes(booking.source)) return null;
        const plan = this.read().plans[booking.stayId];
        if (!plan) return { status:'unconfigured', captured:this.day() };
        const fee = plan.mode === 'subscription' ? 0 : plan.commission;
        if (fee > booking.total) throw Error('The configured commission exceeds the booking total. Contact the platform administrator.');
        return { status:'calculated', gross:Number(booking.total), fee, net:Number(booking.total)-fee, captured:this.day(), mode:plan.mode };
    },
    createInvoice(propertyId, month) {
        const state=this.read(), plan=state.plans[propertyId];
        if (!plan || plan.mode==='commission' || plan.monthly===0) throw Error('This property has no monthly subscription fee.');
        if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw Error('Choose a valid billing month.');
        if (state.invoices.some(i=>i.propertyId===propertyId&&i.month===month)) throw Error('Invoice already exists for this property and month.');
        const invoice={id:crypto.randomUUID(),propertyId,month,amount:plan.monthly,paid:0,payments:[],created:this.day()};
        state.invoices.push(invoice);this.save(state);return invoice;
    },
    recordSubscriptionPayment(id, amount, method, reference) {
        const state=this.read(), invoice=state.invoices.find(i=>i.id===id);
        amount=this.amount(amount);
        if (!invoice || amount<=0 || amount>invoice.amount-invoice.paid) throw Error('Payment exceeds the invoice balance or invoice was not found.');
        if (!reference.trim()) throw Error('Enter a payment reference.');
        if (!['Cash','Mobile money','Bank transfer','Card'].includes(method)) throw Error('Choose a payment method.');
        if (invoice.payments.some(p=>p.reference===reference.trim())) throw Error('Reference already recorded on this invoice.');
        invoice.paid+=amount; invoice.payments.push({amount,method,reference:reference.trim(),date:this.day()});
        this.save(state);
    },
    eligibleBookings(propertyId) {
        return reservationStore.list().filter(b=>['marketplace','hotel_website'].includes(b.source)&&b.paymentMode==='demo'&&b.paymentStatus==='paid'&&b.status!=='cancelled'&&(!propertyId||b.stayId===propertyId));
    },
    settlementRows(propertyId) {
        const payouts=this.read().payouts;
        return this.eligibleBookings(propertyId).map(booking=>({
            booking, split: booking.platformSplit?.status==='calculated' ? booking.platformSplit : null,
            payout:payouts.find(p=>p.bookingId===booking.id)
        }));
    },
    recordPayout(id, reference) {
        const state=this.read();
        const row=this.settlementRows().find(r=>r.booking.id===id);
        if (!row?.split || row.payout) throw Error('Booking is not eligible for a new payout.');
        if (!reference.trim()) throw Error('Enter a demo settlement reference.');
        state.payouts.push({bookingId:id,propertyId:row.booking.stayId,amount:row.split.net,fee:row.split.fee,date:this.day(),reference:reference.trim()});
        this.save(state);
    },
    summary(propertyId) {
        const rows=this.settlementRows(propertyId), invoices=this.read().invoices.filter(i=>!propertyId||i.propertyId===propertyId);
        const calculated=rows.filter(r=>r.split);
        return {rows,invoices,gross:calculated.reduce((n,r)=>n+r.split.gross,0),fee:calculated.reduce((n,r)=>n+r.split.fee,0),
            pending:calculated.filter(r=>!r.payout).reduce((n,r)=>n+r.split.net,0),settled:calculated.filter(r=>r.payout).reduce((n,r)=>n+r.payout.amount,0),
            unconfigured:rows.filter(r=>!r.split).length,subscriptionPaid:invoices.reduce((n,i)=>n+i.paid,0),subscriptionDue:invoices.reduce((n,i)=>n+i.amount-i.paid,0)};
    }
};
