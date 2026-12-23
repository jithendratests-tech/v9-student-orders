let MENU=[], CART={}, LOCATIONS=[], ownerToken=sessionStorage.getItem('ownerToken')||'';
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const rs=n=>'₹'+Number(n||0).toLocaleString('en-IN');

function showView(v){
  $('viewOrder').hidden=v!=='order'; $('viewOwner').hidden=v!=='owner';
  $('tabOrder').classList.toggle('active',v==='order');
  $('tabOwner').classList.toggle('active',v==='owner');
  if(v==='owner' && ownerToken) loadOwner();
}

async function loadMenu(){
  const r=await fetch('/api/menu'); const d=await r.json();
  MENU=d.menu; LOCATIONS=d.locations||[];
  $('timings').textContent='Order: '+d.timings.order+'  |  Token: '+d.timings.token+'  |  Sunday: '+d.timings.sunday;
  $('openStatus').textContent=d.open?'✅ Orders OPEN':'🔴 Orders CLOSED now';
  $('payNumber').textContent=d.payNumber;
  $('upiNote').textContent=d.upiNote||'';
  // location select grouped by type
  const sel=$('college'); sel.innerHTML='<option value="">-- Select college / area --</option>';
  const types=[...new Set(LOCATIONS.map(l=>l.type))];
  for(const t of types){
    const g=document.createElement('optgroup'); g.label=t;
    for(const l of LOCATIONS.filter(x=>x.type===t)){
      const o=document.createElement('option'); o.value=l.name; o.textContent=l.name; g.appendChild(o);
    }
    sel.appendChild(g);
  }
  const f=$('filterCollege'); const cur=f.value;
  f.innerHTML='<option value="">All locations</option>'+LOCATIONS.map(l=>`<option value="${esc(l.name)}">${esc(l.name)} (${esc(l.type)})</option>`).join('');
  f.value=cur;
  renderMenu();
}
const CAT_IMG={'Starters':'/img/starters.webp','Curries':'/img/curries.webp','Noodles':'/img/noodles.webp','Biryani':'/img/biryani.webp','Fried Rice':'/img/fried-rice.webp'};
function renderMenu(){
  const cats=[...new Set(MENU.map(m=>m.category))];
  $('menu').innerHTML=cats.map(c=>(CAT_IMG[c]
    ?`<div class="cat-banner"><img src="${CAT_IMG[c]}" alt="${esc(c)}" loading="lazy"><div class="cat-title">${esc(c)}</div></div>`
    :`<div class="cat">${esc(c)}</div>`)+
    MENU.filter(m=>m.category===c).map(m=>`
    <div class="item ${m.soldOut?'soldout':''}">
      <div class="nm">${esc(m.name)}${m.soldOut?' <b>(Sold out)</b>':''}</div>
      <div class="pr">${rs(m.price)}</div>
      <div class="qty">
        <button ${m.soldOut?'disabled':''} onclick="chg(${m.id},-1)">−</button>
        <span>${CART[m.id]||0}</span>
        <button class="add" ${m.soldOut?'disabled':''} onclick="chg(${m.id},1)">+</button>
      </div>
    </div>`).join('')).join('');
  renderCart();
}
function chg(id,d){ CART[id]=Math.max(0,(CART[id]||0)+d); if(!CART[id]) delete CART[id]; renderMenu(); }
function cartItems(){ return Object.entries(CART).map(([id,qty])=>({id:Number(id),qty})); }
function cartTotal(){ return cartItems().reduce((s,it)=>{const m=MENU.find(x=>x.id===it.id);return s+(m?m.price*it.qty:0);},0); }
function renderCart(){
  const items=cartItems();
  $('cartSummary').innerHTML=items.length?items.map(it=>{const m=MENU.find(x=>x.id===it.id);
    return `${esc(m.name)} × ${it.qty} = <b>${rs(m.price*it.qty)}</b>`;}).join('<br>'):'No items selected.';
  $('total').textContent=rs(cartTotal());
  const count=items.reduce((s,i)=>s+i.qty,0);
  $('cartBar').hidden=!count;
  if(count) $('cartBarText').textContent=count+' item'+(count>1?'s':'')+' · '+rs(cartTotal());
}
async function placeOrder(){
  $('orderMsg').textContent='Placing order...';
  const body={name:$('name').value,phone:$('phone').value,college:$('college').value,
    hostel:$('hostel').value,utr:$('utr').value,items:cartItems()};
  const r=await fetch('/api/orders',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  const d=await r.json();
  if(!r.ok){ $('orderMsg').textContent='❌ '+d.error; return; }
  $('orderMsg').textContent='✅ '+d.message;
  $('tokenBox').hidden=false;
  $('tokenBox').innerHTML='Your Token<b>'+d.token+'</b>'+esc(d.college)+' &middot; Total '+rs(d.total)+
    '<br>Payment verification pending. Token time: 6:00 PM to 6:30 PM';
  CART={}; $('utr').value=''; renderMenu();
}
async function checkOrder(){
  const r=await fetch('/api/my-order?token='+$('checkToken').value+'&phone='+$('checkPhone').value);
  const d=await r.json();
  $('checkMsg').innerHTML=r.ok?
    `Token ${d.token} — ${esc(d.name)}, ${esc(d.college)}${d.hostel?' / '+esc(d.hostel):''}<br>`+
    d.items.map(i=>esc(i.name)+' × '+i.qty).join(', ')+`<br>Total ${rs(d.total)} &middot; `+
    (d.paymentVerified?'✅ Payment verified':'⏳ Payment verification pending')+` &middot; Status: ${esc(d.status)}`
    :'❌ '+d.error;
}

// ---------- Owner ----------
async function ownerLogin(){
  const r=await fetch('/api/owner/login',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({pin:$('pin').value})});
  const d=await r.json();
  if(!r.ok){ $('loginMsg').textContent='❌ '+d.error; return; }
  ownerToken=d.token; sessionStorage.setItem('ownerToken',ownerToken);
  $('loginMsg').textContent='✅ Logged in'; loadOwner();
}
async function ownerFetch(path,opts={}){
  opts.headers={...(opts.headers||{}),'x-owner-token':ownerToken,'Content-Type':'application/json'};
  const r=await fetch(path,opts); const d=await r.json();
  if(r.status===401){ $('ownerPanel').hidden=true; $('loginCard').hidden=false; }
  return {r,d};
}
async function loadOwner(){
  const college=$('filterCollege').value;
  const {r,d}=await ownerFetch('/api/owner/orders'+(college?'?college='+encodeURIComponent(college):''));
  if(!r.ok) return;
  $('loginCard').hidden=true; $('ownerPanel').hidden=false;
  const s=d.summary;
  $('summary').innerHTML=
    `<div>Orders<b>${s.orders}</b></div><div>Total<b>${rs(s.total)}</b></div>`+
    `<div>Verified collection<b>${rs(s.verified)}</b></div><div>Pending verify<b>${rs(s.pending)} (${s.unpaidCount})</b></div>`+
    Object.entries(s.byCollege).map(([loc,v])=>`<div>${esc(loc)}<b>${v.orders} orders</b>${rs(v.total)}</div>`).join('');
  const kTable=k=>Object.keys(k).length?'<table>'+Object.entries(k).sort((a,b)=>b[1]-a[1])
    .map(([n,q])=>`<tr><td>${esc(n)}</td><td><b>× ${q}</b></td></tr>`).join('')+'</table>':'No orders yet.';
  $('kitchen').innerHTML=kTable(s.kitchen);
  $('kitchenByCollege').innerHTML=Object.keys(s.kitchenByCollege).length?
    Object.entries(s.kitchenByCollege).map(([loc,k])=>`<h4>${esc(loc)}</h4>`+kTable(k)).join(''):'No orders yet.';
  $('orders').innerHTML=d.orders.length?d.orders.map(o=>`
    <div class="order">
      <div class="head"><b>Token ${o.token} — ${esc(o.name)}</b><b>${rs(o.total)}</b></div>
      <span class="badge loc">${esc(o.locationType||'')} : ${esc(o.college)}</span>
      ${o.hostel?`<span class="badge">${esc(o.hostel)}</span>`:''}
      <span class="badge">${esc(o.status)}</span>
      <span class="badge">${o.paymentVerified?'✅ Paid verified':'⏳ Verify payment'}</span>
      <div>${o.items.map(i=>esc(i.name)+' × '+i.qty).join(', ')}</div>
      <div>Phone: ${esc(o.phone)} &middot; UTR: ${esc(o.utr)}</div>
      <div class="actions">
        ${o.paymentVerified?`<button onclick="orderAction('${o.id}','unverify')">Unverify</button>`
          :`<button class="primary" onclick="orderAction('${o.id}','verify')">✅ Verify payment</button>`}
        <button onclick="orderAction('${o.id}','ready')">Ready</button>
        <button onclick="orderAction('${o.id}','collected')">Collected</button>
        <button onclick="orderAction('${o.id}','cancelled')">Cancel</button>
      </div>
    </div>`).join(''):'No orders for this filter.';
  // settings form
  $('mode').value=d.settings.mode;
  $('tOrder').value=d.settings.timings.order; $('tToken').value=d.settings.timings.token; $('tSunday').value=d.settings.timings.sunday;
  $('sPayNumber').value=d.settings.payNumber; $('sUpiNote').value=d.settings.upiNote||'';
  renderLocEdit(d.settings.locations);
  renderMenuEdit();
}
async function orderAction(id,action){
  await ownerFetch('/api/owner/order',{method:'POST',body:JSON.stringify({id,action})});
  loadOwner();
}
function renderLocEdit(locs){
  $('locEdit').innerHTML=locs.map((l,i)=>`
    <div class="editrow">
      <select id="locType${i}">${['College','Village area','Hostel','Other'].map(t=>`<option ${t===l.type?'selected':''}>${t}</option>`).join('')}</select>
      <input id="locName${i}" value="${esc(l.name)}">
      <button onclick="deleteLocation(${i})">Delete</button>
    </div>`).join('');
  window._locCount=locs.length;
}
function collectLocations(){
  const out=[];
  for(let i=0;i<(window._locCount||0);i++){
    const n=$('locName'+i); if(!n) continue;
    if(n.value.trim()) out.push({type:$('locType'+i).value,name:n.value.trim()});
  }
  return out;
}
async function addLocation(){
  const name=$('newLocName').value.trim(); if(!name) return;
  const locs=collectLocations(); locs.push({type:$('newLocType').value,name});
  await saveSettings(locs); $('newLocName').value='';
}
async function deleteLocation(i){
  const locs=collectLocations(); locs.splice(i,1);
  await saveSettings(locs);
}
async function saveSettings(locations){
  const body={mode:$('mode').value,
    timings:{order:$('tOrder').value,token:$('tToken').value,sunday:$('tSunday').value},
    payNumber:$('sPayNumber').value,upiNote:$('sUpiNote').value,
    locations:locations||collectLocations()};
  const {r,d}=await ownerFetch('/api/owner/settings',{method:'POST',body:JSON.stringify(body)});
  $('settingsMsg').textContent=r.ok?'✅ Settings saved. Orders now: '+(d.open?'OPEN':'CLOSED'):'❌ '+d.error;
  await loadMenu(); loadOwner();
}
function renderMenuEdit(){
  $('menuEdit').innerHTML=MENU.map(m=>`
    <div class="editrow">
      <input id="miCat${m.id}" value="${esc(m.category)}" style="max-width:130px">
      <input id="miName${m.id}" value="${esc(m.name)}">
      <input id="miPrice${m.id}" class="price" type="number" value="${m.price}">
      <label style="margin:0"><input type="checkbox" id="miSold${m.id}" ${m.soldOut?'checked':''} style="width:auto"> Sold out</label>
      <button onclick="saveItem(${m.id})">Save</button>
      <button onclick="deleteItem(${m.id})">Delete</button>
    </div>`).join('');
}
async function saveItem(id){
  const {d}=await ownerFetch('/api/owner/menu',{method:'POST',body:JSON.stringify({id,
    category:$('miCat'+id).value,name:$('miName'+id).value,
    price:$('miPrice'+id).value,soldOut:$('miSold'+id).checked})});
  if(d.menu) MENU=d.menu; await loadMenu(); renderMenuEdit();
}
async function deleteItem(id){
  if(!confirm('Delete this menu item?')) return;
  const {d}=await ownerFetch('/api/owner/menu',{method:'POST',body:JSON.stringify({id,action:'delete'})});
  if(d.menu) MENU=d.menu; await loadMenu(); renderMenuEdit();
}
async function addItem(){
  const {r,d}=await ownerFetch('/api/owner/menu',{method:'POST',body:JSON.stringify({action:'add',
    name:$('newItemName').value,category:$('newItemCat').value||'Other',price:$('newItemPrice').value})});
  if(!r.ok){ alert(d.error); return; }
  $('newItemName').value='';$('newItemCat').value='';$('newItemPrice').value='';
  if(d.menu) MENU=d.menu; await loadMenu(); renderMenuEdit();
}
loadMenu();
