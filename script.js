(function(){
'use strict';
const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=n=>'$'+(+n).toFixed(2).replace(/\.00$/,'');
const db={get(k,f){try{const v=localStorage.getItem('cloth2_'+k);return v?JSON.parse(v):f}catch(e){return f}},
 set(k,v){try{localStorage.setItem('cloth2_'+k,JSON.stringify(v));return true}catch(e){toast('Storage is full. Use a smaller image.');return false}}};
async function hash(t){try{const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(t));return[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('')}catch(e){return btoa(unescape(encodeURIComponent(t)))}}
let tt;function toast(t){const e=$('toast');e.textContent=t;e.hidden=false;clearTimeout(tt);tt=setTimeout(()=>e.hidden=true,2400)}

// ---- state (demo: stored in this browser only) ----
let users=db.get('users',{}),session=db.get('session',null),orders=db.get('orders',[]),custom=db.get('custom',[]),hidden=db.get('hidden',[]),msgs=db.get('msgs',[]),pending=null,filter='all',q='';
const seed=[...document.querySelectorAll('#products .card')].map((c,i)=>({id:'s'+i,name:c.dataset.name,price:+c.dataset.price,cat:c.dataset.cat,desc:c.querySelector('.desc').textContent,img:c.querySelector('img').src,seller:'Cloth',status:'live'}));
const grid=document.querySelector('#products .grid');
const allProducts=()=>seed.filter(p=>!hidden.includes(p.id)).concat(custom);
const me=()=>session&&users[session]?{email:session,role:users[session].role}:null;
hash('admin123').then(h=>{if(!users['admin@cloth.com']){users['admin@cloth.com']={h,role:'admin'};db.set('users',users)}});

// ---- shop ----
function renderShop(){
 grid.innerHTML=allProducts().filter(p=>p.status==='live'&&(filter==='all'||p.cat===filter)&&(!q||(p.name+' '+p.desc+' '+p.cat).toLowerCase().includes(q))).map(p=>`<article class="card"><div class="photo"><img src="${esc(p.img)}" alt="${esc(p.name)}" loading="lazy"></div><div class="info"><h3>${esc(p.name)}</h3><p class="desc">${esc(p.desc)}</p><div class="row"><p class="price">${money(p.price)}</p><button class="login order" data-id="${p.id}">Order</button></div></div></article>`).join('')||'<p>No products match your search.</p>';
}
document.querySelectorAll('.chip').forEach(c=>c.onclick=()=>{filter=c.dataset.filter;document.querySelectorAll('.chip').forEach(x=>x.classList.toggle('active',x===c));renderShop()});
$('search').addEventListener('input',e=>{q=e.target.value.trim().toLowerCase();renderShop()});
function placeOrder(id){const p=allProducts().find(x=>x.id===id);if(!p)return;
 orders.push({id:Date.now(),user:session,item:p.name,price:p.price,seller:p.seller,date:new Date().toLocaleDateString(),status:'Processing'});db.set('orders',orders);toast(p.name+' ordered');route()}
grid.addEventListener('click',e=>{const b=e.target.closest('.order');if(!b)return;
 const u=me();if(!u){pending=b.dataset.id;openModal('Log in or create an account to order.');return}
 if(u.role!=='customer'){toast('Only customer accounts can order. Register a customer account.');return}
 placeOrder(b.dataset.id)});

// ---- nav / modal ----
$('burger').onclick=()=>{const o=$('menu').classList.toggle('open');$('burger').setAttribute('aria-expanded',o)};
$('menu').onclick=e=>{if(e.target.closest('a,button'))$('menu').classList.remove('open')};
const modal=$('modal'),msg=$('msg'),say=(t,ok)=>{msg.textContent=t;msg.className=ok?'ok':''};
function openModal(t){say(t||'');modal.hidden=false;$('email').focus()}
function closeModal(){modal.hidden=true;pending=null}
$('openLogin').onclick=()=>openModal();$('closeLogin').onclick=closeModal;
modal.onclick=e=>{if(e.target===modal)closeModal()};
document.onkeydown=e=>{if(e.key==='Escape'&&!modal.hidden)closeModal()};
async function creds(){const email=$('email').value.trim().toLowerCase(),p=$('pass').value;if(!email||p.length<4){say('Enter an email and a password of at least 4 characters.');return null}return{email,h:await hash(p)}}
function signIn(email){session=email;db.set('session',email);$('loginForm').reset();modal.hidden=true;toast('Welcome, '+email.split('@')[0]);
 if(pending&&users[email].role==='customer'){placeOrder(pending);pending=null}
 if(location.hash==='#dashboard')route();else location.hash='#dashboard'}
$('loginForm').onsubmit=async e=>{e.preventDefault();const c=await creds();if(!c)return;
 if(!users[c.email])return say('No account for this email. Choose "Create account".');
 if(users[c.email].h!==c.h)return say('Wrong password. Try again.');signIn(c.email)};
$('registerBtn').onclick=async()=>{const c=await creds();if(!c)return;
 if(users[c.email])return say('This email already has an account. Log in instead.');
 users[c.email]={h:c.h,role:$('role').value};db.set('users',users);signIn(c.email)};
$('logoutBtn').onclick=()=>{session=null;db.set('session',null);location.hash='#home';route();toast('Logged out')};
$('contactForm').onsubmit=e=>{e.preventDefault();msgs.push({id:Date.now(),name:$('cName').value,email:$('cEmail').value,text:$('cText').value,date:new Date().toLocaleDateString()});db.set('msgs',msgs);e.target.reset();toast('Message sent. We will reply by email.')};

// ---- dashboards (one separate view per role) ----
const STATUS=['Processing','Shipped','Delivered','Cancelled'];
const stats=a=>'<div class="stats">'+a.map(([v,l])=>`<div class="stat"><span>${v}</span><small>${l}</small></div>`).join('')+'</div>';
const table=(head,rows,empty)=>rows.length?`<div class="table-wrap"><table><thead><tr>${head.map(h=>`<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map(c=>`<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`:`<p class="hint">${empty}</p>`;
const statusSel=o=>`<select data-oid="${o.id}">${STATUS.map(s=>`<option${s===o.status?' selected':''}>${s}</option>`).join('')}</select>`;
const pform=`<form class="pform" id="pform"><input name="name" placeholder="Product name" required><input name="price" type="number" min="1" step="0.5" placeholder="Price ($)" required><select name="cat"><option value="tops">Tops</option><option value="hoodies">Hoodies &amp; knits</option><option value="bottoms">Pants</option></select><input name="desc" class="wide" placeholder="Short description" required><input name="img" type="file" accept="image/*" class="wide" required><button class="login wide">Add product</button></form>`;
const prodRows=list=>list.map(p=>[`<img class="thumb" src="${esc(p.img)}" alt="">`,esc(p.name),money(p.price),esc(p.seller),p.status==='live'?'Live':'Pending approval',
 (p.status!=='live'?`<button class="mini" data-act="approve" data-id="${p.id}">Approve</button>`:'')+`<button class="mini" data-act="del" data-id="${p.id}">Delete</button>`]);

function customerView(u){const mine=orders.filter(o=>o.user===u.email);
 return `<h2>Hi, ${esc(u.email.split('@')[0])}<span class="role-tag">Customer</span></h2>`+stats([[mine.length,'Orders'],[money(mine.filter(o=>o.status!=='Cancelled').reduce((s,o)=>s+o.price,0)),'Total spent']])+
 '<section><h3>My orders</h3>'+table(['#','Item','Price','Date','Status',''],mine.map((o,i)=>[i+1,esc(o.item),money(o.price),o.date,o.status,o.status==='Processing'?`<button class="mini" data-act="cancel" data-id="${o.id}">Cancel</button>`:'']),'You have no orders yet. Go to the shop and pick an item.')+'</section>'}
function sellerView(u){const mine=allProducts().filter(p=>p.seller===u.email),sales=orders.filter(o=>o.seller===u.email&&o.status!=='Cancelled');
 return `<h2>Seller dashboard<span class="role-tag">Seller</span></h2>`+stats([[mine.length,'My products'],[sales.length,'Sales'],[money(sales.reduce((s,o)=>s+o.price,0)),'Revenue']])+
 '<section><h3>Add a product</h3><p class="hint">New listings go live after the admin approves them.</p>'+pform+'</section><section><h3>My products</h3>'+table(['','Name','Price','Seller','Status',''],prodRows(mine),'You have not added products yet.')+
 '</section><section><h3>Orders for my products</h3>'+table(['Item','Customer','Price','Date','Status'],orders.filter(o=>o.seller===u.email).map(o=>[esc(o.item),esc(o.user),money(o.price),o.date,statusSel(o)]),'No orders yet.')+'</section>'}
function adminView(){const rev=orders.filter(o=>o.status!=='Cancelled').reduce((s,o)=>s+o.price,0),ps=allProducts();
 return `<h2>Admin dashboard<span class="role-tag">Admin</span></h2>`+stats([[ps.length,'Products'],[orders.length,'Orders'],[money(rev),'Revenue'],[Object.keys(users).length,'Accounts']])+
 '<section><h3>Add a product</h3>'+pform+'</section><section><h3>All products</h3>'+table(['','Name','Price','Seller','Status',''],prodRows(ps),'No products.')+
 '</section><section><h3>All orders</h3>'+table(['Item','Customer','Seller','Price','Date','Status'],orders.map(o=>[esc(o.item),esc(o.user),esc(o.seller),money(o.price),o.date,statusSel(o)]),'No orders yet.')+
 '</section><section><h3>Accounts</h3>'+table(['Email','Role'],Object.entries(users).map(([e,v])=>[esc(e),v.role]),'')+
 '</section><section><h3>Messages</h3>'+table(['From','Email','Message','Date'],msgs.map(m=>[esc(m.name),esc(m.email),esc(m.text),m.date]),'No messages yet.')+'</section>'}

const body=$('dashBody');
body.addEventListener('submit',e=>{if(e.target.id!=='pform')return;e.preventDefault();const f=e.target,u=me(),file=f.img.files[0];if(!file)return;
 const r=new FileReader();r.onload=()=>{const im=new Image();im.onload=()=>{const s=Math.min(1,520/im.width),c=document.createElement('canvas');c.width=im.width*s;c.height=im.height*s;c.getContext('2d').drawImage(im,0,0,c.width,c.height);
  custom.push({id:'c'+Date.now(),name:f.name.value.trim(),price:+f.price.value,cat:f.cat.value,desc:f.desc.value.trim(),img:c.toDataURL('image/jpeg',.8),seller:u.role==='admin'?'Cloth':u.email,status:u.role==='admin'?'live':'pending'});
  if(db.set('custom',custom)){toast(u.role==='admin'?'Product added to the shop':'Product sent for approval');route()}else custom.pop()};im.src=r.result};r.readAsDataURL(file)});
body.addEventListener('change',e=>{const s=e.target.closest('select[data-oid]');if(!s)return;const o=orders.find(x=>String(x.id)===s.dataset.oid);o.status=s.value;db.set('orders',orders);toast('Order marked '+s.value)});
body.addEventListener('click',e=>{const b=e.target.closest('[data-act]');if(!b)return;const id=b.dataset.id,a=b.dataset.act;
 if(a==='cancel'){orders.find(o=>String(o.id)===id).status='Cancelled';db.set('orders',orders)}
 if(a==='approve'){custom.find(p=>p.id===id).status='live';db.set('custom',custom)}
 if(a==='del'){if(id[0]==='s'){hidden.push(id);db.set('hidden',hidden)}else{custom=custom.filter(p=>p.id!==id);db.set('custom',custom)}}
 route()});

// ---- scroll button: down when at the top, back up when scrolled ----
const sb=$('scrollBtn');let atTop=true;
function sbUpdate(){atTop=scrollY<200;sb.textContent=atTop?'\u2193':'\u2191';sb.setAttribute('aria-label',atTop?'Scroll down':'Scroll to top')}
sb.onclick=()=>scrollTo({top:atTop?document.documentElement.scrollHeight:0,behavior:'smooth'});
addEventListener('scroll',sbUpdate,{passive:true});sbUpdate();
// ---- router ----
function route(){const u=me(),dash=location.hash==='#dashboard'&&u;
 $('guestItem').hidden=!!u;$('userItem').hidden=!u;$('logoutItem').hidden=!u;if(u)$('dashLink').textContent=u.role[0].toUpperCase()+u.role.slice(1)+' dashboard';
 $('storefront').hidden=!!dash;$('dashboard').hidden=!dash;renderShop();
 if(dash){body.innerHTML=u.role==='admin'?adminView():u.role==='seller'?sellerView(u):customerView(u)}
 else if(location.hash.length>1){const t=document.querySelector(location.hash);t&&t.scrollIntoView()}}
addEventListener('hashchange',()=>{route();if(location.hash==='#dashboard')scrollTo(0,0)});
if(location.hash==='#dashboard'&&!me())location.hash='#home';
route();
})();
