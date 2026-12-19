// The original storefront consumes authoritative PMS availability and saves reservations to D1.
const pmsBridge = (() => {
    async function request(path, body) {
        const response = await fetch('/api/public/' + path, body === undefined
            ? { cache: 'no-store', signal: AbortSignal.timeout(12000) }
            : { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify(body) });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) {
            const error = new Error(result.error || 'Huduma haipatikani kwa sasa. Jaribu tena.');
            error.status = response.status;
            throw error;
        }
        return result;
    }
    const formatDay = () => new Intl.DateTimeFormat('sv-SE',{timeZone:'Africa/Dar_es_Salaam'}).format(new Date());
    const formatTime = () => new Intl.DateTimeFormat('en-GB',{timeZone:'Africa/Dar_es_Salaam',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date());
    const range = dates => ({arrival:dates.start || formatDay(), departure:dates.end || new Date(Date.parse(formatDay())+86400000).toISOString().slice(0,10), time:dates.arrivalTime || formatTime()});
    function toStay(h, original) {
        const group = new Map();
        for (const unit of h.rooms) {
            const key = JSON.stringify([unit.type,unit.capacity,unit.total,unit.rate]);
            if (!group.has(key)) group.set(key,{id:unit.id,name:unit.type,level:roomLevels.find(level=>unit.type.toLowerCase().includes(level.toLowerCase()))||'Nyingine',capacity:unit.capacity,price:unit.rate,quotedTotal:unit.total,image:/suite/i.test(unit.type)?'suite':/deluxe/i.test(unit.type)?'room-deluxe':'room',units:[]});
            group.get(key).units.push({id:unit.id,number:unit.number,status:unit.status});
        }
        return {...original,id:h.id,name:h.name,region:h.region,area:h.neighbourhood||h.district||h.region,
            type:original?.type||'Hoteli',image:original?.image||'urban',stars:original?.stars||0,
            address:[h.landmark,h.neighbourhood,h.district,h.region].filter(Boolean).join(', '),
            mapCenter:h.latitude!=null&&h.longitude!=null?[h.latitude,h.longitude]:null,
            amenities:original?.amenities||'Wasiliana na hoteli kuthibitisha huduma zinazopatikana.',
            experience:original?.experience||'Uliza mapokezi kuhusu shughuli za karibu.',
            policy:original?.policy||'Kila usiku ni saa 24. Mapokezi yatathibitisha muda wa kuingia.',
            roomCatalog:[...group.values()],connected:true,training:Boolean(h.training),holdMinutes:h.hold_minutes,
        };
    }
    function merge(catalog, hotels) {
        const matches = new Set();
        const live = hotels.map(h=>{
            const match=catalog.find(s=>s.name.trim().toLowerCase()===h.name.trim().toLowerCase()&&s.region.trim().toLowerCase()===h.region.trim().toLowerCase());
            if(match)matches.add(match.id);
            return toStay(h,match);
        });
        return [...catalog.filter(s=>!matches.has(s.id)),...live];
    }
    return {request,range,merge};
})();
