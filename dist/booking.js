// Original checkout layout, backed by the same PMS database.
function openBookingCheckout(stay, room, dates, partySize, roomNumber) {
    const page = document.querySelector('#checkout-page');
    const hotelPage = document.querySelector('#hotel-page');
    const esc = escapeAdminText;
    const amount = value => 'TZS ' + money.format(value);
    const formatDate = date => new Intl.DateTimeFormat('en-GB', {
        day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
    }).format(new Date(date + 'T00:00:00Z'));
    const requestKey=crypto.randomUUID();
    const statusText={Pending:'Inasubiri uthibitisho',Confirmed:'Imethibitishwa',Expired:'Muda umeisha',Cancelled:'Imeghairiwa','Checked in':'Mgeni ameingia','Checked out':'Mgeni ametoka'};
    const timestamp=value=>value?new Intl.DateTimeFormat('en-GB',{timeZone:'Africa/Dar_es_Salaam',day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(value))+' EAT':'—';
    const state = {
        step: 0, guest: '', email: '', phone: '', processing: false, booking: null, mode: 'unpaid', provider: 'M-Pesa',
    };
    const bookingDates = { ...dates };
    const headings = ['Taarifa za booking', 'Uthibitisho'];
    let statusTimer;

    async function leaveCheckout() {
        if (state.processing) return;
        clearInterval(statusTimer);
        page.hidden = true;
        page.innerHTML = '';
        hotelPage.hidden = false;
        document.body.classList.remove('checkout-view');
        await refreshLiveAvailability(bookingDates);
        renderResults(bookingDates);
        openProperty(stay.id);
        document.querySelector('#vyumba').scrollIntoView({ block: 'start' });
    }

    function summaryMarkup() {
        return `<aside class="order-summary" aria-labelledby="order-title">
            <details class="order-disclosure" ${state.booking || window.matchMedia('(min-width: 621px)').matches ? 'open' : ''}>
            <summary><span id="order-title">Muhtasari wa booking</span><strong>${amount(room.quotedTotal)}</strong></summary>
            <div class="order-property">
                <div class="order-room-image"><img src="assets/${room.image}.jpg" class="order-photo" alt="Picha ya mfano ya ${esc(room.name)}"><small>Mfano</small></div>
                <div><strong>${esc(stay.name)}</strong><span>${esc(stay.area)}, ${esc(stay.region)}</span></div>
            </div>
            <dl class="order-details">
                <div><dt>Chumba</dt><dd>Room ${esc(roomNumber)} · ${esc(room.name)}</dd></div>
                <div><dt>Daraja</dt><dd>${esc(room.level)}</dd></div>
                <div><dt>Kuingia</dt><dd>${formatDate(bookingDates.start)} · ${esc(bookingDates.arrivalTime)}</dd></div>
                <div><dt>Kutoka</dt><dd>${formatDate(bookingDates.end)} · ${esc(bookingDates.arrivalTime)}</dd></div>
                <div><dt>Usiku</dt><dd>${bookingDates.nights}</dd></div>
                <div><dt>Wageni</dt><dd>${partySize}</dd></div>
            </dl>
            <div class="order-total"><span>Jumla ya malazi</span><strong>${amount(room.quotedTotal)}</strong></div>
            <p class="order-footnote">Kila usiku ni saa 24. Mapokezi yatathibitisha muda halisi wa kuingia na kutoka.</p>
            <span class="demo-label">${stay.training?"Hoteli ya mazoezi":"Bei kutoka PMS"}</span>
            </details>
        </aside>`;
    }

    function guestMarkup() {
        return `<form id="guest-form" class="checkout-card checkout-form">
            <h2>Taarifa za mgeni</h2>
            <p class="note">Jaza taarifa zako, kisha chagua namna unavyotaka kuweka nafasi.</p>
            <label>Jina kamili (lazima)
                <input name="guest" autocomplete="off" required maxlength="80" value="${esc(state.guest)}" placeholder="Mfano: Amani Mushi">
            </label>
            <label>Barua pepe (hiari)
                <input name="email" type="email" autocomplete="off" maxlength="100" value="${esc(state.email)}" placeholder="amani@example.com">
            </label>
            <label>Namba ya simu (lazima)
                <input name="phone" type="tel" required autocomplete="off" maxlength="25" value="${esc(state.phone)}" placeholder="+255 700 000 000">
            </label>
            <p class="note">${stay.training?"Tumia taarifa za mfano unapojaribu mfumo.":"Mapokezi yatatumia taarifa hizi kuthibitisha booking."}</p>
            <fieldset class="booking-choices">
                <legend>Chagua aina ya booking</legend>
                <label class="booking-choice">
                    <input type="radio" name="bookingMode" value="unpaid" checked>
                    <span><strong>Booking tu (bila kulipa)</strong><small>Nafasi itashikiliwa kwa dakika ${esc(stay.holdMinutes)} ikisubiri uthibitisho wa hoteli. Lipa baadaye.</small></span>
                    <b>TZS 0</b>
                </label>
                <label class="booking-choice ${stay.training?'':'choice-disabled'}">
                    <input type="radio" name="bookingMode" value="trial" ${stay.training?'':'disabled'}>
                    <span><strong>Booking na malipo ${stay.training?'(demo)':''}</strong><small>${stay.training?'Jaribu kulipa jumla na upate booking iliyothibitishwa. Hakuna fedha itakayokatwa.':'Malipo halisi bado hayajaunganishwa kwa hoteli hii.'}</small></span>
                    <b>${amount(room.quotedTotal)}</b>
                </label>
            </fieldset>
            <label id="provider-field" hidden>Njia ya malipo (demo)
                <select name="paymentProvider">
                    <option>M-Pesa</option><option>Airtel Money</option><option>Mixx by Yas</option><option>HaloPesa</option><option>Card</option>
                </select>
            </label>
            <div class="payment-due"><span>Unalipa sasa</span><strong id="payment-now">TZS 0</strong></div>
            <p id="checkout-error" class="checkout-error" role="alert"></p>
            <div class="checkout-actions"><button type="button" class="secondary-button" data-return-rooms>Rudi kwenye vyumba</button><button type="submit" id="reserve-button">Weka nafasi bila kulipa</button></div>
        </form>`;
    }

    function confirmationMarkup() {
        const booking = state.booking;
        const ref = booking.reference || booking.id.slice(0, 8).toUpperCase();
        const pending=booking.status==='Pending', released=['Expired','Cancelled'].includes(booking.status);
        return `<div class="checkout-card confirmation-card">
            <div class="confirmation-icon" aria-hidden="true">${released?'!':pending?'…':'✓'}</div>
            <h2>${esc(statusText[booking.status]||booking.status)}</h2>
            <p>Asante, ${esc(state.guest)}. ${released?'Nafasi hii imeachiwa.':pending?'Booking imefika kwenye mfumo wa hoteli. Wasiliana na mapokezi ili kuthibitisha nafasi.':'Taarifa za booking zimesasishwa na hoteli.'}</p>
            <div class="confirmation-reference"><span>Namba ya booking</span><strong>${esc(ref)}</strong></div>
            <dl class="order-details confirmation-details">
                <div><dt>Namba ya chumba</dt><dd>Room ${esc(booking.room)}</dd></div>
                <div><dt>Jumla ya malazi</dt><dd>${amount(booking.total)}</dd></div>
                <div><dt>Imelipwa${booking.training&&booking.paid>0?' (demo)':''}</dt><dd>${amount(booking.paid)}</dd></div>
                ${pending?`<div><dt>Thibitisha kabla ya</dt><dd>${esc(timestamp(booking.holdUntil))}</dd></div>`:''}
            </dl>
            <p class="note">${booking.training&&booking.paid>0?'Malipo haya ni majaribio tu. Hakuna fedha iliyokatwa. ':''}Hifadhi namba hii kwa ukaguzi wa booking.</p>
            <div class="checkout-actions"><button type="button" class="secondary-button" id="print-confirmation">Chapisha uthibitisho</button><button type="button" data-return-rooms>Rudi kwenye hoteli</button></div>
            <p><a href="my-bookings.html">Angalia booking zangu</a></p>
        </div>`;
    }

    function render() {
        page.innerHTML = `<div class="checkout-top"><button type="button" class="text-button" data-return-rooms>${state.booking ? 'Rudi kwenye hoteli' : 'Rudi kwenye vyumba'}</button><span>Safari Tanzania · Booking</span></div>
            <h1>${state.booking ? 'Uthibitisho wa booking' : 'Weka nafasi yako'}</h1>
            <ol class="checkout-steps" aria-label="Hatua za booking">${headings.map((heading, index) =>
                `<li class="${index === state.step ? 'current' : index < state.step ? 'complete' : ''}" ${index === state.step ? 'aria-current="step"' : ''}><span>${index < state.step ? '✓' : index + 1}</span><strong>${heading}</strong></li>`).join('')}</ol>
            <div class="checkout-layout">${state.booking ? confirmationMarkup() : guestMarkup()}${summaryMarkup()}</div>`;

        for (const button of page.querySelectorAll('[data-return-rooms]')) button.addEventListener('click', leaveCheckout);
        page.querySelector('#print-confirmation')?.addEventListener('click', () => window.print());

        const guestForm = page.querySelector('#guest-form');
        function updatePaymentChoice() {
            state.mode=stay.training&&guestForm.elements.bookingMode.value==='trial'?'trial':'unpaid';
            state.provider=guestForm.elements.paymentProvider.value;
            page.querySelector('#provider-field').hidden=state.mode!=='trial';
            page.querySelector('#payment-now').textContent=amount(state.mode==='trial'?room.quotedTotal:0);
            page.querySelector('#reserve-button').textContent=state.mode==='trial'?'Lipa na weka nafasi (demo)':'Weka nafasi bila kulipa';
        }
        guestForm?.addEventListener('change',updatePaymentChoice);
        guestForm?.addEventListener('submit', async event => {
            event.preventDefault();
            if (state.processing || state.booking || !stay.connected) return;
            state.guest = guestForm.elements.guest.value.trim();
            state.email = guestForm.elements.email.value.trim();
            state.phone = guestForm.elements.phone.value.trim();
            if (!state.guest || !state.phone) {
                page.querySelector('#checkout-error').textContent = 'Andika jina na namba ya simu ya mgeni.';
                return;
            }
            updatePaymentChoice();
            state.processing=true;
            const feedback=page.querySelector('#checkout-error');
            const reserveButton=page.querySelector('#reserve-button');
            const controls=page.querySelectorAll('button, input, select');
            controls.forEach(control=>control.disabled=true);
            feedback.textContent='';
            reserveButton.textContent='Inahifadhi booking…';
            try {
                const unit=room.units.find(u=>u.number===roomNumber);
                if(!unit?.id)throw new Error('Chumba hakijaunganishwa na PMS.');
                const result=await pmsBridge.request('bookings',{
                    name:state.guest,phone:state.phone,email:state.email,roomId:unit.id,
                    arrival:bookingDates.start,departure:bookingDates.end,time:bookingDates.arrivalTime,
                    guests:partySize,expectedTotal:room.quotedTotal,requestKey,paymentMode:state.mode,paymentProvider:state.mode==='trial'?state.provider:undefined,
                });
                state.booking=result.booking;
                state.step=1;
                render();
                statusTimer=setInterval(async ()=>{
                    try{
                        const result=await pmsBridge.request('my-bookings');
                        const live=result.bookings.find(b=>b.id===state.booking.id);
                        if(live&&JSON.stringify(live)!==JSON.stringify(state.booking)){state.booking=live;render();}
                    }catch{}
                },10000);
            } catch (error) {
                feedback.textContent=error.message || 'Booking haikuhifadhiwa. Jaribu tena.';
                if(error.status===401){
                    const link=document.createElement('a');link.href='/login.html?return_to='+encodeURIComponent(location.pathname+location.search);link.target='_top';link.textContent=' Ingia kwenye akaunti yako.';
                    feedback.append(link);
                }
            } finally {
                state.processing=false;
                controls.forEach(control=>control.disabled=false);
                if(!state.booking){
                    if(!stay.training)guestForm.querySelector('input[value="trial"]').disabled=true;
                    updatePaymentChoice();
                }
            }
        });
        page.scrollIntoView({ block: 'start', behavior: 'instant' });
        page.querySelector('h1').setAttribute('tabindex', '-1');
        page.querySelector('h1').focus({ preventScroll: true });
    }

    hotelPage.hidden = true;
    document.body.classList.add('checkout-view');
    page.hidden = false;
    render();
}
