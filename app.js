let MENU=[],CART={},LOCATIONS=[],ACTIVE_CAT='All',VEG_ONLY=false,TIMINGS={},PLACING=false;
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const rs=n=>'₹'+Number(n||0).toLocaleString('en-IN');
const CAT_IMG={'All':'/img/hero-biryani.webp','Starters':'/img/chicken-65.webp','Curries':'/img/paneer-butter-masala.webp','Noodles':'/img/chicken-noodles.webp','Biryani':'/img/family-dum.webp','Fried Rice':'/img/special-fried-rice.webp'};
const IMG={
'Veg Manchuria':'veg-manchuria','Mushroom 65':'mushroom-65','Paneer 65':'paneer-65','Chicken 65':'chicken-65','Chilli Chicken':'chilli-chicken','Dragon Chicken':'dragon-chicken','Chicken Lollipop':'chicken-lollipop','Chicken Wings':'chicken-wings','Chicken Joint Full (4 pc)':'chicken-joint','Chicken Joint Half (2 pc)':'chicken-joint-half','Tandoori Chicken Full':'tandoori-chicken','Tandoori Chicken Half':'tandoori-half',
'Kadai Mushroom':'kadai-mushroom','Kaju Mushroom':'kaju-mushroom','Kaju Masala':'kaju-masala','Kaju Tamata':'kaju-tamata','Kaju Paneer':'kaju-paneer','Paneer Butter Masala':'paneer-butter-masala','Chicken Curry (Bone)':'chicken-curry-bone','Chicken Curry (Boneless)':'chicken-curry-boneless','Punjabi Chicken':'punjabi-chicken','Butter Chicken':'butter-chicken','Kaju Chicken':'kaju-chicken','Kadai Chicken':'kadai-chicken',
'Veg Noodles':'veg-noodles','Chicken Noodles':'chicken-noodles','Chicken Sehez Noodles':'schezwan-noodles',
'Paneer Biryani':'paneer-biryani','Kaju Paneer Biryani':'kaju-paneer-biryani','Mushroom Biryani':'mushroom-biryani','Kaju Mushroom Biryani':'kaju-mushroom-biryani','Kaju Biryani':'kaju-biryani','Egg Biryani':'egg-biryani','Chicken Dum Biryani':'hero-biryani','Chicken Fry Biryani':'chicken-fry-biryani','Roasted Biryani':'roasted-biryani','Lollipop Biryani':'lollipop-biryani','Wings Biryani':'wings-biryani','Moghalai Biryani':'moghalai-biryani','V9 Special Biryani':'biryani','Joint Biryani':'family-dum','Mutton Biryani':'mutton-biryani','Prawns Biryani':'prawns-biryani','Mixed Biryani':'mixed-biryani','Family Pack Dum':'family-dum','Family Pack Fry':'family-fry',
'Paneer Fried Rice':'paneer-fried-rice','Mushroom Fried Rice':'mushroom-fried-rice','Egg Fried Rice':'egg-fried-rice','Chicken Fried Rice':'chicken-fried-rice2','Special Chicken Fried Rice':'special-fried-rice'};
const POPULAR=['Chicken Dum Biryani','Chicken 65','V9 Special Biryani','Butter Chicken','Chicken Noodles','Paneer Butter Masala','Special Chicken Fried Rice','Family Pack Dum'];
const isVeg=n=>!/chicken|egg|mutton|prawn|fish|mixed/i.test(n);
const dishImg=m=>'/img/'+(IMG[m.name]||'hero-biryani')+'.webp';
let toastTimer;
function toast(msg){const t=$('toast');t.textContent=msg;t.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.classList.remove('show'),1400);}
function toggleVeg(){VEG_ONLY=!VEG_ONLY;$('vegToggle').classList.toggle('active',VEG_ONLY);renderMenu();}
function toggleCheck(){const c=$('checkCard');c.hidden=!c.hidden;if(!c.hidden)c.scrollIntoView({behavior:'smooth'});}
function openCheckout(){renderCart();$('checkout').hidden=false;document.body.style.overflow='hidden';}
function closeCheckout(){$('checkout').hidden=true;document.body.style.overflow='';}
$('checkout').addEventListener('click',e=>{if(e.target.id==='checkout')closeCheckout();});

async function loadMenu(){
 let d; try{ d=await(await fetch('/api/menu')).json(); }catch(e){ $('menu').innerHTML='<p class="empty">Could not load menu. Please refresh or call 7207552906.</p>'; return; }
 TIMINGS=d.timings||{};
 MENU=d.menu;LOCATIONS=d.locations||[];
 $('openStatus').textContent=d.open?'🟢 Open now':'🔴 Closed · '+d.timings.order;
 $('timings').textContent='Order '+d.timings.order+' · Token '+d.timings.token;
 $('payNumber').textContent=d.payNumber;$('payNumber').href='tel:+91'+d.payNumber;
 $('footTimings').innerHTML='Order '+esc(d.timings.order)+'<br>Token '+esc(d.timings.token)+'<br>Sunday orders: '+esc(d.timings.sunday);$('upiNote').textContent=d.upiNote||'Pay via UPI QR';
 const sel=$('college');
 for(const t of[...new Set(LOCATIONS.map(l=>l.type))]){
  const g=document.createElement('optgroup');g.label=t;
  for(const l of LOCATIONS.filter(x=>x.type===t)){const o=document.createElement('option');o.value=o.textContent=l.name;g.appendChild(o);}
  sel.appendChild(g);
 }
 renderCats();renderPopular();renderMenu();
}
function qtyBtn(m){
 const q=CART[m.id]||0;
 if(m.soldOut)return '<button class="addbtn" disabled>Sold out</button>';
 if(!q)return `<button class="addbtn" onclick="chg(${m.id},1)">ADD +</button>`;
 return `<div class="qty"><button onclick="chg(${m.id},-1)">−</button><span>${q}</span><button onclick="chg(${m.id},1)">+</button></div>`;
}
function card(m,cls=''){
 return `<article class="dish ${cls} ${m.soldOut?'soldout':''}">
  <div class="photo"><img src="${dishImg(m)}" alt="${esc(m.name)}" loading="lazy"></div>
  <div class="info"><div class="name-row"><span class="dot ${isVeg(m.name)?'veg':'nonveg'}"></span><b>${esc(m.name)}</b></div>
  <div class="price-row"><span class="pr">${rs(m.price)}</span>${qtyBtn(m)}</div></div></article>`;
}
function renderCats(){
 const cats=['All',...new Set(MENU.map(m=>m.category))];
 $('catTabs').innerHTML=cats.map(c=>`<button class="tab ${c===ACTIVE_CAT?'active':''}" onclick="setCat('${esc(c)}')">${esc(c)}</button>`).join('');
}
function setCat(c){ACTIVE_CAT=c;renderCats();renderMenu();$('menu').scrollIntoView({behavior:'smooth',block:'start'});}
function renderPopular(){
 $('popularRow').innerHTML=POPULAR.map(n=>MENU.find(m=>m.name===n)).filter(Boolean).map(m=>card(m,'pop')).join('');
}
function renderMenu(){
 const q=($('search').value||'').trim().toLowerCase();
 const cats=[...new Set(MENU.map(m=>m.category))].filter(c=>ACTIVE_CAT==='All'||c===ACTIVE_CAT);
 let html='';
 for(const c of cats){
  const items=MENU.filter(m=>m.category===c&&(!q||m.name.toLowerCase().includes(q))&&(!VEG_ONLY||isVeg(m.name)));
  if(items.length)html+=`<section class="menu-sec"><h2 class="sec-title">${esc(c)}</h2><div class="grid">${items.map(m=>card(m)).join('')}</div></section>`;
 }
 $('menu').innerHTML=html||'<p class="empty">No dish found</p>';
 renderCart();
}
function cartItems(){return Object.entries(CART).map(([id,qty])=>({id:Number(id),qty}));}
function cartTotal(){return cartItems().reduce((s,it)=>{const m=MENU.find(x=>x.id===it.id);return s+(m?m.price*it.qty:0);},0);}
function chg(id,d){
 CART[id]=Math.max(0,(CART[id]||0)+d);if(!CART[id])delete CART[id];
 renderPopular();renderMenu();
 const m=MENU.find(x=>x.id===id);
 if(d>0&&m)toast('✓ '+m.name+' · '+rs(cartTotal()));
}
function renderCart(){
 const items=cartItems(),count=items.reduce((s,i)=>s+i.qty,0);
 $('cartSummary').innerHTML=items.map(it=>{const m=MENU.find(x=>x.id===it.id);
  return `<div class="cart-line"><span>${esc(m.name)} × ${it.qty}</span><b>${rs(m.price*it.qty)}</b></div>`;}).join('')||'Cart is empty';
 $('total').textContent=rs(cartTotal());
 $('cartBar').classList.toggle('cart-hidden',!count);
 if(count)$('cartBarText').textContent=count+' item'+(count>1?'s':'')+' · '+rs(cartTotal());
 $('topCart').textContent=count?count+' · '+rs(cartTotal()):'Cart';
}
async function placeOrder(){
 if(PLACING)return;
 if(!cartItems().length){$('orderMsg').textContent='❌ Your cart is empty. Add a dish first.';return;}
 PLACING=true; $('orderMsg').textContent='Placing…';
 const body={name:$('name').value,phone:$('phone').value,college:$('college').value,hostel:$('hostel').value,utr:$('utr').value,items:cartItems()};
 let r,d; try{ r=await fetch('/api/orders',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}); d=await r.json(); }
 catch(e){ PLACING=false; $('orderMsg').textContent='❌ Network problem. Please try again or call 7207552906.'; return; }
 PLACING=false;
 if(!r.ok){$('orderMsg').textContent='❌ '+d.error;return;}
 $('orderMsg').textContent='✅ Order placed!';
 $('tokenBox').hidden=false;
 $('tokenBox').innerHTML='Your Token<b>'+d.token+'</b>'+esc(d.college)+' · '+rs(d.total)+'<br>Token time '+esc(TIMINGS.token||'6:00 PM to 6:30 PM');
 CART={};$('utr').value='';renderPopular();renderMenu();
}
async function checkOrder(){
 let d; try{ d=await(await fetch('/api/my-order?token='+encodeURIComponent($('checkToken').value)+'&phone='+encodeURIComponent($('checkPhone').value))).json(); }
 catch(e){ $('checkMsg').textContent='❌ Network problem. Please try again.'; return; }
 $('checkMsg').innerHTML=d.error?'❌ '+esc(d.error):
  `Token ${d.token} · ${esc(d.college)}<br>${d.items.map(i=>esc(i.name)+' × '+i.qty).join(', ')}<br><b>${rs(d.total)}</b> · ${d.paymentVerified?'✅ Paid verified':'⏳ Payment checking'} · ${esc(d.status)}`;
}
loadMenu();
