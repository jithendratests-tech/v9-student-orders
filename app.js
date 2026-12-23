let MENU=[], CART={}, LOCATIONS=[], ACTIVE_CAT='All', VEG_ONLY=false, LAST_ADDED=null;
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const rs=n=>'₹'+Number(n||0).toLocaleString('en-IN');
const CAT_IMG={'Starters':'/img/starters.webp','Curries':'/img/curries.webp','Noodles':'/img/noodles.webp','Biryani':'/img/biryani.webp','Fried Rice':'/img/fried-rice.webp'};
const POPULAR=['Chicken Dum Biryani','V9 Special Biryani','Chicken 65','Paneer Butter Masala','Chicken Noodles','Special Chicken Fried Rice','Butter Chicken','Family Pack Dum'];
const isVeg=n=>!/chicken|egg|mutton|prawn|fish|mixed/i.test(n);
function dishImg(m){
  const n=m.name.toLowerCase();
  if(n.includes('lollipop')||n.includes('wings')) return '/img/chicken-lollipop.webp';
  if(n.includes('butter chicken')) return '/img/butter-chicken.webp';
  if(n.includes('paneer')&&n.includes('biryani')) return '/img/paneer-biryani.webp';
  if(n.includes('fried rice')) return '/img/chicken-fried-rice.webp';
  return CAT_IMG[m.category]||'/img/hero-biryani.webp';
}
function toggleVeg(){ VEG_ONLY=!VEG_ONLY; const b=$('vegToggle'); b.classList.toggle('active',VEG_ONLY); b.setAttribute('aria-pressed',VEG_ONLY); renderMenu(); }
let toastTimer;
function toast(msg){ const t=$('toast'); t.textContent=msg; t.classList.add('show'); clearTimeout(toastTimer); toastTimer=setTimeout(()=>t.classList.remove('show'),1600); }

async function loadMenu(){
  const r=await fetch('/api/menu'); const d=await r.json();
  MENU=d.menu; LOCATIONS=d.locations||[];
  $('timings').textContent='Order: '+d.timings.order+'  |  Token: '+d.timings.token+'  |  Sunday: '+d.timings.sunday;
  $('openStatus').textContent=d.open?'✅ Orders OPEN':'🔴 Orders CLOSED now';
  $('payNumber').textContent=d.payNumber;
  $('upiNote').textContent=d.upiNote||'';
  const sel=$('college'); const cur=sel.value;
  sel.innerHTML='<option value="">-- Select college / area --</option>';
  for(const t of [...new Set(LOCATIONS.map(l=>l.type))]){
    const g=document.createElement('optgroup'); g.label=t;
    for(const l of LOCATIONS.filter(x=>x.type===t)){
      const o=document.createElement('option'); o.value=l.name; o.textContent=l.name; g.appendChild(o);
    }
    sel.appendChild(g);
  }
  sel.value=cur;
  renderChips(); renderPopular(); renderMenu();
}
function qtyBtn(m){
  const q=CART[m.id]||0;
  if(m.soldOut) return '<button class="addbtn" disabled>Sold out</button>';
  if(!q) return `<button class="addbtn" onclick="chg(${m.id},1)">ADD +</button>`;
  return `<div class="qty"><button onclick="chg(${m.id},-1)">−</button><span>${q}</span><button class="add" onclick="chg(${m.id},1)">+</button></div>`;
}
function renderChips(){
  const cats=['All',...new Set(MENU.map(m=>m.category))];
  $('chips').innerHTML=cats.map(c=>`<button class="chip ${c===ACTIVE_CAT?'active':''}" onclick="setCat('${esc(c)}')">${esc(c)}</button>`).join('');
}
function setCat(c){ ACTIVE_CAT=c; renderChips(); renderMenu(); }
function renderPopular(){
  const items=POPULAR.map(n=>MENU.find(m=>m.name===n)).filter(Boolean);
  $('popularRow').innerHTML=items.map(m=>`
    <article class="pop-card">
      <img src="${dishImg(m)}" alt="${esc(m.name)}" loading="lazy"><span class="best-tag">★ Bestseller</span>
      <div class="pop-body"><span class="dot ${isVeg(m.name)?'veg':'nonveg'}"></span><b>${esc(m.name)}</b>
      <div class="pop-row"><span class="pr">${rs(m.price)}</span>${qtyBtn(m)}</div></div>
    </article>`).join('');
}
function renderMenu(){
  const q=($('search').value||'').trim().toLowerCase();
  const cats=[...new Set(MENU.map(m=>m.category))].filter(c=>ACTIVE_CAT==='All'||c===ACTIVE_CAT);
  let html='';
  for(const c of cats){
    const items=MENU.filter(m=>m.category===c && (!q||m.name.toLowerCase().includes(q)) && (!VEG_ONLY||isVeg(m.name)));
    if(!items.length) continue;
    html+=(CAT_IMG[c]
      ?`<div class="cat-banner"><img src="${CAT_IMG[c]}" alt="${esc(c)}" loading="lazy"><div class="cat-title">${esc(c)} <small>${items.length} items</small></div></div>`
      :`<div class="cat">${esc(c)}</div>`)
      +'<div class="menu-grid">'+items.map(m=>`
      <article class="dish ${m.soldOut?'soldout':''} ${m.id===LAST_ADDED?'just-added':''}">
        <img src="${dishImg(m)}" alt="${esc(m.name)}" loading="lazy">
        <div class="dish-body">
          <div class="nm"><span class="dot ${isVeg(m.name)?'veg':'nonveg'}"></span>${esc(m.name)}${m.soldOut?' <b>(Sold out)</b>':''}</div>
          <div class="dish-row"><span class="pr">${rs(m.price)}</span>${qtyBtn(m)}</div>
        </div>
      </article>`).join('')+'</div>';
  }
  $('menu').innerHTML=html||'<p class="sub">No items match your search.</p>';
  renderCart();
}
function chg(id,d){ CART[id]=Math.max(0,(CART[id]||0)+d); if(!CART[id]) delete CART[id];
  LAST_ADDED=d>0?id:null; renderPopular(); renderMenu();
  const m=MENU.find(x=>x.id===id);
  if(d>0&&m) toast('✓ '+m.name+' added · '+rs(cartTotal()));
  const bar=$('cartBar'); bar.classList.remove('bump'); void bar.offsetWidth; if(cartItems().length) bar.classList.add('bump');
}
function cartItems(){ return Object.entries(CART).map(([id,qty])=>({id:Number(id),qty})); }
function cartTotal(){ return cartItems().reduce((s,it)=>{const m=MENU.find(x=>x.id===it.id);return s+(m?m.price*it.qty:0);},0); }
function renderCart(){
  const items=cartItems();
  $('cartSummary').innerHTML=items.length?items.map(it=>{const m=MENU.find(x=>x.id===it.id);
    return `<div class="cart-line"><span>${esc(m.name)} × ${it.qty}</span><b>${rs(m.price*it.qty)}</b></div>`;}).join('')
    :'Your cart is empty. Add something tasty from the menu.';
  $('total').textContent=rs(cartTotal());
  const count=items.reduce((s,i)=>s+i.qty,0);
  $('cartBar').classList.toggle('cart-hidden',!count);
  $('navCart').textContent=count?count+' · '+rs(cartTotal()):'Cart';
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
  CART={}; $('utr').value=''; renderPopular(); renderMenu();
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
loadMenu();
