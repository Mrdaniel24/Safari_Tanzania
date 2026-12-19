'use strict';
if (sessionStorage.getItem(demoAdminStore.sessionKey)!=='active') {
    location.replace('admin-login.html');
} else {
    mountBilling();
}
function mountBilling() {
    const esc=escapeAdminText, money=n=>'TZS '+Number(n||0).toLocaleString('en-TZ');
    const content=document.querySelector('#content'), message=document.querySelector('#message');
    const properties=getManagedStays();
    const names=Object.fromEntries(properties.map(p=>[p.id,p.name]));
    const sections={overview:'Revenue overview',plans:'Property plans',subscriptions:'Subscription invoices',settlements:'Booking settlements'};
    let selectedProperty=properties[0]?.id;
    const panel=(label,html)=>'<section class="admin-panel"><h2>'+label+'</h2>'+html+'</section>';
    const select=(name,options,value)=>'<select name="'+name+'" required>'+options.map(([id,label])=>'<option value="'+esc(id)+'"'+(id===value?' selected':'')+'>'+esc(label)+'</option>').join('')+'</select>';
    const field=(label,html)=>'<label>'+label+html+'</label>';
    const form=(kind,fields,label)=>'<form class="admin-fields" data-kind="'+kind+'">'+fields.join('')+'<button>'+label+'</button></form>';
    const table=(headers,rows)=>rows.length?'<div class="table-wrap"><table><thead><tr>'+headers.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(c=>'<td>'+c+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>':'<p class="note">No records yet.</p>';
    const metrics=pairs=>'<div class="admin-metrics">'+pairs.map(([label,value,detail])=>'<div class="metric"><span class="metric-label">'+label+'</span><strong>'+value+'</strong><small>'+detail+'</small></div>').join('')+'</div>';
    const propertyOptions=properties.map(p=>[p.id,p.name]);
    const badge=(label,style='Available')=>'<span class="state '+style+'">'+esc(label)+'</span>';
    const invoiceStatus=i=>i.paid===i.amount?badge('Paid'):i.paid?badge('Part paid','Open'):badge('Unpaid','unpaid');
    function render() {
        const state=platformBilling.read(), summary=platformBilling.summary();
        const route=Object.hasOwn(sections,location.hash.slice(1))?location.hash.slice(1):'overview';
        document.querySelector('#title').textContent=sections[route];
        document.querySelector('#breadcrumb').textContent=sections[route];
        document.querySelectorAll('#billing-nav a').forEach(a=>a.toggleAttribute('aria-current',a.hash==='#'+route));
        if(route==='overview') {
            content.innerHTML=metrics([
                ['Booking commissions',money(summary.fee),'Calculated fixed fees'],
                ['Subscriptions received',money(summary.subscriptionPaid),'Recorded subscription payments'],
                ['Pending hotel payouts',money(summary.pending),'Net amount awaiting settlement'],
                ['Hotel payouts recorded',money(summary.settled),'Demo payout ledger']
            ])+panel('Account reconciliation',table(['Metric','Amount / count'],[
                ['Processed gross booking payments',money(summary.gross)],
                ['Platform revenue recorded / calculated',money(summary.fee+summary.subscriptionPaid)],
                ['Subscription outstanding',money(summary.subscriptionDue)],
                ['Properties with pricing configured',Object.keys(state.plans).length+' / '+properties.length],
                ['Legacy or unconfigured paid bookings',summary.unconfigured]
            ]))+panel('Revenue by property',table(['Property','Plan','Gross calculated','Commission','Net pending','Subscription paid'],properties.map(p=>{const s=platformBilling.summary(p.id);return [esc(p.name),esc(state.plans[p.id]?.mode||'Not configured'),money(s.gross),money(s.fee),money(s.pending),money(s.subscriptionPaid)];})));
        }
        if(route==='plans') {
            const plan=state.plans[selectedProperty];
            content.innerHTML=panel('Configure property pricing','<p class="panel-subtitle">Choose subscription, fixed fee, or both. Amounts must be set by platform administration. New online payments capture the fee at payment time; existing paid bookings retain their original split.</p>'+
                form('plan',[field('Property',select('propertyId',propertyOptions,selectedProperty)),field('Business model',select('mode',[['hybrid','Hybrid: monthly + fixed booking fee'],['commission','Fixed booking fee only'],['subscription','Monthly subscription only']],plan?.mode||'hybrid')),
                    field('Fixed fee per online booking (TZS)','<input name="commission" type="number" min="0" required value="'+(plan?.commission??'')+'">'),
                    field('Monthly subscription (TZS)','<input name="monthly" type="number" min="0" required value="'+(plan?.monthly??'')+'">')],'Save pricing'))+
                panel('Property pricing register',table(['Property','Model','Fixed online fee','Monthly rate','Updated'],properties.map(p=>{const l=state.plans[p.id];return [esc(p.name),esc(l?.mode||'Not configured'),l?money(l.commission):'—',l?money(l.monthly):'—',esc(l?.updated||'—')];})));
        }
        if(route==='subscriptions') {
            content.innerHTML=metrics([['Total invoiced',money(summary.invoices.reduce((n,i)=>n+i.amount,0)),'All billing periods'],['Received',money(summary.subscriptionPaid),'Recorded payments'],['Balance due',money(summary.subscriptionDue),'Unpaid invoices'],['Invoices',summary.invoices.length,'Monthly billing records']])+
                panel('Generate monthly invoice',form('invoice',[field('Property',select('propertyId',propertyOptions,selectedProperty)),field('Billing month','<input type="month" name="month" required value="'+platformBilling.day().slice(0,7)+'">')],'Generate invoice'))+
                panel('Subscription invoice ledger',table(['Property','Billing month','Amount','Paid','Balance','Status','Action'],state.invoices.map(i=>[esc(names[i.propertyId]||i.propertyId),esc(i.month),money(i.amount),money(i.paid),money(i.amount-i.paid),invoiceStatus(i),i.paid<i.amount?'<button data-invoice="'+esc(i.id)+'">Record payment</button>':'—'])))+
                '<div id="invoice-payment"></div>'+panel('Payment history',table(['Property','Month','Date','Method','Reference','Amount'],state.invoices.flatMap(i=>i.payments.map(p=>[esc(names[i.propertyId]),esc(i.month),esc(p.date),esc(p.method),esc(p.reference),money(p.amount)]))));
        }
        if(route==='settlements') {
            content.innerHTML=metrics([['Gross processed',money(summary.gross),'Bookings with a fee snapshot'],['Platform fee',money(summary.fee),'Fixed per eligible payment'],['Hotel net pending',money(summary.pending),'Awaiting settlement'],['Hotel net settled',money(summary.settled),'Recorded demo payouts']])+
                panel('Booking settlement register','<p class="panel-subtitle">Safari online payments from the marketplace and hotel booking links qualify. Reception cash is handled within the hotel. Older or unconfigured bookings remain unallocated.</p>'+table(['Property','Booking','Channel','Gross','Fixed fee','Hotel net','Status','Action'],summary.rows.map(({booking:b,split:s,payout:p})=>[esc(names[b.stayId]||b.stay),esc(b.id.slice(0,8).toUpperCase()),esc(b.source),money(b.total),s?money(s.fee):'—',s?money(s.net):'—',p?badge('Recorded'):s?badge('Pending','Open'):badge('Needs review','unpaid'),s&&!p?'<button data-payout="'+esc(b.id)+'">Record payout</button>':'—'])))+
                '<div id="payout-record"></div>'+panel('Payout history',table(['Property','Booking','Date','Reference','Hotel amount','Platform fee'],state.payouts.map(p=>[esc(names[p.propertyId]),esc(p.bookingId.slice(0,8).toUpperCase()),esc(p.date),esc(p.reference),money(p.amount),money(p.fee)])));
        }
    }
    content.addEventListener('change',e=>{if(e.target.name==='propertyId'&&e.target.form?.dataset.kind==='plan'){selectedProperty=e.target.value;render();}});
    content.addEventListener('submit',e=>{
        e.preventDefault();const formEl=e.target, data=Object.fromEntries(new FormData(formEl));
        try {
            if(formEl.dataset.kind==='plan'){platformBilling.setPlan(data.propertyId,data.commission,data.monthly,data.mode);selectedProperty=data.propertyId;}
            if(formEl.dataset.kind==='invoice')platformBilling.createInvoice(data.propertyId,data.month);
            if(formEl.dataset.kind==='invoice-payment')platformBilling.recordSubscriptionPayment(data.id,data.amount,data.method,data.reference);
            if(formEl.dataset.kind==='payout')platformBilling.recordPayout(data.id,data.reference);
            render();message.textContent='Demo record saved.';
        } catch(error){message.textContent=error.message;}
    });
    content.addEventListener('click',e=>{
        const invoiceButton=e.target.closest('[data-invoice]'), payoutButton=e.target.closest('[data-payout]');
        if(invoiceButton){const invoice=platformBilling.read().invoices.find(i=>i.id===invoiceButton.dataset.invoice);if(!invoice)return;const target=document.querySelector('#invoice-payment');
            target.innerHTML=panel('Record subscription payment',form('invoice-payment',['<input type="hidden" name="id" value="'+esc(invoice.id)+'">',field('Amount (TZS)','<input name="amount" type="number" min="1" max="'+(invoice.amount-invoice.paid)+'" value="'+(invoice.amount-invoice.paid)+'" required>'),field('Payment method',select('method',['Cash','Mobile money','Bank transfer','Card'].map(m=>[m,m]))),field('Demo reference','<input name="reference" required maxlength="80">')],'Record payment'));target.scrollIntoView({block:'nearest'});}
        if(payoutButton){const row=platformBilling.settlementRows().find(r=>r.booking.id===payoutButton.dataset.payout);if(!row?.split||row.payout)return;const target=document.querySelector('#payout-record');
            target.innerHTML=panel('Record hotel payout','<p class="panel-subtitle">Hotel net: '+money(row.split.net)+' · Platform fee: '+money(row.split.fee)+'</p>'+form('payout',['<input type="hidden" name="id" value="'+esc(row.booking.id)+'">',field('Demo settlement reference','<input name="reference" required maxlength="80">')],'Record payout'));target.scrollIntoView({block:'nearest'});}
    });
    document.querySelector('#mobile-menu').addEventListener('click',()=>document.body.classList.toggle('menu-open'));
    document.querySelector('#billing-nav').addEventListener('click',()=>document.body.classList.remove('menu-open'));
    window.addEventListener('hashchange',()=>{message.textContent='';render();});window.addEventListener('storage',render);render();
}
