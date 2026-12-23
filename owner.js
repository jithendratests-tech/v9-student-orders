let MENU=[], LOCATIONS=[], ownerToken=sessionStorage.getItem('ownerToken')||'';
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const rs=n=>'₹'+Number(n||0).toLocaleString('en-IN');

async function loadMenu(){
  const r=await fetch('/api/menu'); const d=await r.json();
  MENU=d.menu; LOCATIONS=d.locations||[];
  const f=$('filterCollege'); const cur=f.value;
  f.innerHTML='<option value="">All locations</option>'+LOCATIONS.map(l=>`<option value="${esc(l.name)}">${esc(l.name)} (${esc(l.type)})</option>`).join('');
  f.value=cur;
}
async function ownerLogin(){
  if(!$('pin').value.trim()){ $('loginMsg').textContent='❌ Enter PIN.'; return; }
  let r,d; try{ r=await fetch('/api/owner/login',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({pin:$('pin').value})}); d=await r.json(); }
  catch(e){ $('loginMsg').textContent='❌ Network problem. Try again.'; return; }
  if(!r.ok){ $('loginMsg').textContent='❌ '+d.error; return; }
  ownerToken=d.token; sessionStorage.setItem('ownerToken',ownerToken);
  $('loginMsg').textContent='✅ Logged in'; loadOwner();
}
function ownerLogout(){
  ownerToken=''; sessionStorage.removeItem('ownerToken');
  $('ownerPanel').hidden=true; $('loginCard').hidden=false; $('pin').value='';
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
loadMenu().then(()=>{ if(ownerToken) loadOwner(); });
