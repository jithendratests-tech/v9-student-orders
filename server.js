// V9 Eat N Joy - Student Food Orders
// Single Node server, no dependencies, JSON file database.
// Env: PORT (default 3000), OWNER_PIN (default 1234 - CHANGE before live), DATA_FILE (default ./data.json)
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 3000;
const OWNER_PIN = String(process.env.OWNER_PIN || '1234');
const DATA_FILE = process.env.DATA_FILE || path.join(__dirname, 'data.json');
const PUBLIC_DIR = fs.existsSync(path.join(__dirname, 'public', 'index.html')) ? path.join(__dirname, 'public') : __dirname;

// Exact menu from V9 student food menu image
const DEFAULT_MENU = [
  ['Starters','Veg Manchuria',150],['Starters','Mushroom 65',220],['Starters','Paneer 65',220],
  ['Starters','Chicken 65',250],['Starters','Chilli Chicken',250],['Starters','Dragon Chicken',290],
  ['Starters','Chicken Lollipop',300],['Starters','Chicken Wings',300],['Starters','Chicken Joint Full (4 pc)',400],
  ['Starters','Chicken Joint Half (2 pc)',220],['Starters','Tandoori Chicken Full',490],['Starters','Tandoori Chicken Half',290],
  ['Curries','Kadai Mushroom',220],['Curries','Kaju Mushroom',270],['Curries','Kaju Masala',290],
  ['Curries','Kaju Tamata',250],['Curries','Kaju Paneer',270],['Curries','Paneer Butter Masala',270],
  ['Curries','Chicken Curry (Bone)',230],['Curries','Chicken Curry (Boneless)',260],['Curries','Punjabi Chicken',280],
  ['Curries','Butter Chicken',290],['Curries','Kaju Chicken',290],['Curries','Kadai Chicken',290],
  ['Noodles','Veg Noodles',120],['Noodles','Chicken Noodles',180],['Noodles','Chicken Sehez Noodles',200],
  ['Biryani','Paneer Biryani',220],['Biryani','Kaju Paneer Biryani',250],['Biryani','Mushroom Biryani',220],
  ['Biryani','Kaju Mushroom Biryani',250],['Biryani','Kaju Biryani',260],['Biryani','Egg Biryani',180],
  ['Biryani','Chicken Dum Biryani',200],['Biryani','Chicken Fry Biryani',200],['Biryani','Roasted Biryani',220],
  ['Biryani','Lollipop Biryani',230],['Biryani','Wings Biryani',230],['Biryani','Moghalai Biryani',240],
  ['Biryani','V9 Special Biryani',270],['Biryani','Joint Biryani',290],['Biryani','Mutton Biryani',340],
  ['Biryani','Prawns Biryani',340],['Biryani','Mixed Biryani',380],['Biryani','Family Pack Dum',430],['Biryani','Family Pack Fry',460],
  ['Fried Rice','Paneer Fried Rice',190],['Fried Rice','Mushroom Fried Rice',190],['Fried Rice','Egg Fried Rice',150],
  ['Fried Rice','Chicken Fried Rice',180],['Fried Rice','Special Chicken Fried Rice',230],
].map(([category,name,price],i)=>({id:i+1,category,name,price,soldOut:false}));

function defaultData(){
  return {
    menu: JSON.parse(JSON.stringify(DEFAULT_MENU)),
    orders: [],
    settings: {
      // mode: 'auto' = follow timings, 'open' = force open, 'closed' = force closed
      mode: 'auto',
      // locations: colleges + small village areas students order from. Owner can add/edit/delete.
      locations: [
        {type:'College', name:'Aditya University'},
        {type:'College', name:'Pragati University'},
        {type:'Village area', name:'Ramesampeta'},
        {type:'Village area', name:'Peddapuram'},
      ],
      payNumber: '7207552906',
      upiNote: 'Pay only via this QR code',
      timings: {order:'4:30 PM to 5:30 PM', token:'6:00 PM to 6:30 PM', sunday:'Saturday 10:00 PM to Sunday 10:00 AM'},
    },
  };
}
let db;
try { db = JSON.parse(fs.readFileSync(DATA_FILE,'utf8')); if(!db.menu||!db.orders||!db.settings) db=defaultData(); }
catch { db = defaultData(); }
if(!Array.isArray(db.settings.locations) || !db.settings.locations.length) db.settings.locations = defaultData().settings.locations;
if(!db.settings.timings) db.settings.timings = defaultData().settings.timings;
if(db.settings.upiNote===undefined) db.settings.upiNote = defaultData().settings.upiNote;

let saveTimer=null;
function save(){
  clearTimeout(saveTimer);
  saveTimer=setTimeout(()=>{
    const tmp=DATA_FILE+'.tmp';
    fs.writeFileSync(tmp, JSON.stringify(db,null,2));
    fs.renameSync(tmp, DATA_FILE);
  },50);
}

// IST helpers (Asia/Kolkata, UTC+5:30, no DST)
function istNow(){
  const now=new Date();
  const ist=new Date(now.getTime() + (5.5*60 + now.getTimezoneOffset())*60000);
  return ist;
}
function istDateStr(d=istNow()){
  return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
}
function autoOpen(d=istNow()){
  const day=d.getDay(); // 0 Sun ... 6 Sat
  const mins=d.getHours()*60+d.getMinutes();
  // Daily order window 4:30 PM - 5:30 PM
  if(mins>=16*60+30 && mins<17*60+30) return true;
  // Sunday afternoon orders: Saturday 10 PM - Sunday 10 AM
  if(day===6 && mins>=22*60) return true;
  if(day===0 && mins<10*60) return true;
  return false;
}
function ordersOpen(){
  if(db.settings.mode==='open') return true;
  if(db.settings.mode==='closed') return false;
  return autoOpen();
}

const sessions=new Set();
function isOwner(req){
  const t=req.headers['x-owner-token'] || (req.headers.cookie||'').split(';').map(s=>s.trim()).find(s=>s.startsWith('owner='))?.slice(6);
  return t && sessions.has(t);
}

function send(res,code,obj){
  const body=JSON.stringify(obj);
  res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store'});
  res.end(body);
}
function readBody(req){
  return new Promise((resolve,reject)=>{
    let data=''; req.on('data',c=>{data+=c; if(data.length>200000){req.destroy(); reject(new Error('too large'));}});
    req.on('end',()=>{ try{resolve(data?JSON.parse(data):{});}catch{reject(new Error('bad json'));} });
    req.on('error',reject);
  });
}

const MIME={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.svg':'image/svg+xml','.ico':'image/x-icon'};

const server=http.createServer(async(req,res)=>{
  const url=new URL(req.url,'http://x');
  const p=url.pathname;
  try{
    // ---------- Public API ----------
    if(p==='/api/menu' && req.method==='GET'){
      return send(res,200,{menu:db.menu, open:ordersOpen(), mode:db.settings.mode,
        locations:db.settings.locations, colleges:db.settings.locations.map(l=>l.name),
        payNumber:db.settings.payNumber, upiNote:db.settings.upiNote, timings:db.settings.timings});
    }
    if(p==='/api/orders' && req.method==='POST'){
      if(!ordersOpen()) return send(res,403,{error:'Orders are closed now. Order timings: 4:30 PM to 5:30 PM.'});
      const b=await readBody(req);
      const name=String(b.name||'').trim().slice(0,60);
      const phone=String(b.phone||'').replace(/\D/g,'').slice(-10);
      const college=String(b.college||'').trim().slice(0,80);
      const hostel=String(b.hostel||'').trim().slice(0,80);
      const utr=String(b.utr||'').trim().toUpperCase().replace(/\s/g,'');
      if(!name) return send(res,400,{error:'Please enter your name.'});
      if(phone.length!==10) return send(res,400,{error:'Please enter correct 10-digit phone number.'});
      const loc=db.settings.locations.find(l=>l.name===college);
      if(!loc) return send(res,400,{error:'Please select your college / area.'});
      if(!/^[A-Z0-9]{6,30}$/.test(utr)) return send(res,400,{error:'Please enter correct UPI UTR / reference number.'});
      if(db.orders.some(o=>o.utr===utr && o.status!=='cancelled'))
        return send(res,409,{error:'This UTR is already used for another order. Check and enter correct UTR.'});
      if(!Array.isArray(b.items)||!b.items.length) return send(res,400,{error:'Please select at least one item.'});
      const items=[]; let total=0;
      for(const it of b.items){
        const m=db.menu.find(x=>x.id===Number(it.id));
        const qty=Math.min(50,Math.max(0,parseInt(it.qty)||0));
        if(!m||!qty) continue;
        if(m.soldOut) return send(res,400,{error:m.name+' is sold out. Please remove it.'});
        items.push({id:m.id,name:m.name,price:m.price,qty,amount:m.price*qty});
        total+=m.price*qty;
      }
      if(!items.length) return send(res,400,{error:'Please select at least one item.'});
      const date=istDateStr();
      const token=db.orders.filter(o=>o.date===date).length+1;
      const order={id:crypto.randomUUID(),date,token,name,phone,college,locationType:loc.type,hostel,items,total,utr,
        paymentVerified:false,status:'placed',createdAt:new Date().toISOString()};
      db.orders.push(order); save();
      return send(res,201,{token,total,date,college,
        message:'Order placed. Show token '+token+' at token time 6:00 PM to 6:30 PM. Payment will be verified by restaurant.'});
    }
    // Student checks own order by token + phone
    if(p==='/api/my-order' && req.method==='GET'){
      const token=parseInt(url.searchParams.get('token'));
      const phone=String(url.searchParams.get('phone')||'').replace(/\D/g,'').slice(-10);
      const o=db.orders.find(o=>o.date===istDateStr() && o.token===token && o.phone===phone);
      if(!o) return send(res,404,{error:'Order not found for today. Check token and phone.'});
      return send(res,200,{token:o.token,name:o.name,college:o.college,hostel:o.hostel,items:o.items,total:o.total,
        paymentVerified:o.paymentVerified,status:o.status});
    }

    // ---------- Owner API ----------
    if(p==='/api/owner/login' && req.method==='POST'){
      const b=await readBody(req);
      if(String(b.pin||'')!==OWNER_PIN) return send(res,401,{error:'Wrong PIN.'});
      const t=crypto.randomBytes(24).toString('hex'); sessions.add(t);
      res.setHeader('Set-Cookie','owner='+t+'; HttpOnly; Path=/; SameSite=Lax; Max-Age=86400');
      return send(res,200,{ok:true,token:t});
    }
    if(p.startsWith('/api/owner/')){
      if(!isOwner(req)) return send(res,401,{error:'Owner login needed.'});
      if(p==='/api/owner/orders' && req.method==='GET'){
        const date=url.searchParams.get('date')||istDateStr();
        const college=url.searchParams.get('college')||'';
        let orders=db.orders.filter(o=>o.date===date);
        const all=orders;
        if(college) orders=orders.filter(o=>o.college===college);
        const active=all.filter(o=>o.status!=='cancelled');
        const kitchen={}; const kitchenByCollege={};
        for(const o of active){
          kitchenByCollege[o.college]=kitchenByCollege[o.college]||{};
          for(const it of o.items){
            kitchen[it.name]=(kitchen[it.name]||0)+it.qty;
            kitchenByCollege[o.college][it.name]=(kitchenByCollege[o.college][it.name]||0)+it.qty;
          }
        }
        const byCollege={};
        for(const o of active){
          byCollege[o.college]=byCollege[o.college]||{orders:0,total:0,verified:0};
          byCollege[o.college].orders++; byCollege[o.college].total+=o.total;
          if(o.paymentVerified) byCollege[o.college].verified+=o.total;
        }
        return send(res,200,{date,orders:[...orders].reverse(),settings:db.settings,open:ordersOpen(),
          summary:{orders:active.length,
            total:active.reduce((s,o)=>s+o.total,0),
            verified:active.filter(o=>o.paymentVerified).reduce((s,o)=>s+o.total,0),
            pending:active.filter(o=>!o.paymentVerified).reduce((s,o)=>s+o.total,0),
            unpaidCount:active.filter(o=>!o.paymentVerified).length,
            kitchen,kitchenByCollege,byCollege}});
      }
      if(p==='/api/owner/order' && req.method==='POST'){
        const b=await readBody(req);
        const o=db.orders.find(x=>x.id===b.id);
        if(!o) return send(res,404,{error:'Order not found.'});
        if(b.action==='verify') o.paymentVerified=true;
        else if(b.action==='unverify') o.paymentVerified=false;
        else if(['ready','collected','cancelled','placed'].includes(b.action)) o.status=b.action;
        else return send(res,400,{error:'Unknown action.'});
        save(); return send(res,200,{ok:true,order:o});
      }
      if(p==='/api/owner/settings' && req.method==='POST'){
        const b=await readBody(req);
        if(['auto','open','closed'].includes(b.mode)) db.settings.mode=b.mode;
        if(Array.isArray(b.locations)){
          const locs=b.locations.map(l=>({type:String(l.type||'College').trim().slice(0,30)||'College',
            name:String(l.name||'').trim().slice(0,80)})).filter(l=>l.name).slice(0,30);
          if(locs.length) db.settings.locations=locs;
        }
        if(Array.isArray(b.colleges)){ // backward compat
          const cols=b.colleges.map(c=>String(c).trim().slice(0,80)).filter(Boolean).slice(0,10);
          if(cols.length) db.settings.locations=cols.map(name=>({type:'College',name}));
        }
        if(b.payNumber) db.settings.payNumber=String(b.payNumber).replace(/\D/g,'').slice(-10);
        if(b.upiNote!==undefined) db.settings.upiNote=String(b.upiNote).slice(0,120);
        if(b.timings && typeof b.timings==='object'){
          for(const k of ['order','token','sunday']) if(b.timings[k]!==undefined) db.settings.timings[k]=String(b.timings[k]).slice(0,80);
        }
        save(); return send(res,200,{ok:true,settings:db.settings,open:ordersOpen()});
      }
      if(p==='/api/owner/menu' && req.method==='POST'){
        const b=await readBody(req);
        if(b.action==='add'){
          const name=String(b.name||'').trim().slice(0,80);
          const category=String(b.category||'Other').trim().slice(0,40)||'Other';
          const price=parseInt(b.price);
          if(!name || !(price>=0&&price<=100000)) return send(res,400,{error:'Enter item name and price.'});
          const item={id:Math.max(0,...db.menu.map(x=>x.id))+1,category,name,price,soldOut:false};
          db.menu.push(item); save(); return send(res,201,{ok:true,item,menu:db.menu});
        }
        const m=db.menu.find(x=>x.id===Number(b.id));
        if(!m) return send(res,404,{error:'Item not found.'});
        if(b.action==='delete'){ db.menu=db.menu.filter(x=>x.id!==m.id); save(); return send(res,200,{ok:true,menu:db.menu}); }
        if(b.price!==undefined){ const pr=parseInt(b.price); if(pr>=0&&pr<=100000) m.price=pr; }
        if(b.soldOut!==undefined) m.soldOut=!!b.soldOut;
        if(b.name) m.name=String(b.name).trim().slice(0,80);
        if(b.category) m.category=String(b.category).trim().slice(0,40);
        save(); return send(res,200,{ok:true,item:m,menu:db.menu});
      }
      return send(res,404,{error:'Not found.'});
    }

    // ---------- Static ----------
    let file=p==='/'?'/index.html':(p==='/owner'||p==='/owner-login'||p==='/owner/')?'/owner.html':p;
    let fp=path.normalize(path.join(PUBLIC_DIR,file)); if(!fs.existsSync(fp)) fp=path.join(__dirname,path.basename(file));
    const ext=path.extname(fp).toLowerCase();
    if(!MIME[ext] || ['server.js','data.json','package.json'].includes(path.basename(fp)) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()){
      res.writeHead(404,{'Content-Type':'text/plain'}); return res.end('Not found');
    }
    res.writeHead(200,{'Content-Type':MIME[path.extname(fp)]||'application/octet-stream',
      'Cache-Control':file.endsWith('.html')?'no-store':'public, max-age=86400'});
    fs.createReadStream(fp).pipe(res);
  }catch(e){
    send(res,500,{error:'Server error. Please try again.'});
  }
});
server.listen(PORT,()=>console.log('V9 orders website running on port '+PORT));
