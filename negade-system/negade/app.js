const KEY='negade-v1',$=s=>document.querySelector(s);
let db=[];try{db=JSON.parse(localStorage.getItem(KEY))||[]}catch(e){}
const T={open:'የነበረ ክምችት',pc:'ግዢ በካሽ',pr:'ግዢ በብድር',sc:'ሽያጭ በካሽ',sr:'ሽያጭ በብድር',sample:'ሳምፕል',rent:'የሱቅ/መጋዘን ኪራይ',salary:'የሰራተኛ ደሞዝ',other:'ሌላ ወጪ'};
const M=['መስከረም','ጥቅምት','ኅዳር','ታኅሣሥ','ጥር','የካቲት','መጋቢት','ሚያዝያ','ግንቦት','ሰኔ','ሐምሌ','ነሐሴ','ጳጉሜን'];
const fmt=new Intl.DateTimeFormat('en-u-ca-ethiopic',{year:'numeric',month:'numeric',day:'numeric',timeZone:'UTC'});
const et=d=>{const p={};fmt.formatToParts(new Date(d)).forEach(x=>p[x.type]=parseInt(x.value));return p};
const dt=d=>{const p=et(d);return `${p.day} ${M[p.month-1]} ${p.year}`};
const today=()=>{const d=new Date();return new Date(d-d.getTimezoneOffset()*6e4).toISOString().slice(0,10)};
const br=n=>n.toLocaleString('en',{maximumFractionDigits:2})+' ብር';
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const isSale=t=>t=='sc'||t=='sr',isBuy=t=>['open','pc','pr'].includes(t),isExp=t=>['rent','salary','other'].includes(t);
const order=t=>isBuy(t)?0:1;
/* አማካይ ዋጋን በቀን ቅደም ተከተል ያሰላል */
function calc(list){
 const stock={},rows=[];let error='';
 [...list].sort((a,b)=>a.date.localeCompare(b.date)||order(a.type)-order(b.type)).forEach(r=>{
  const x={...r,total:r.qty*r.price,cost:0};
  if(!isExp(r.type)){
   const s=stock[r.item]||={qty:0,val:0,last:'',first:r.date};
   if(isBuy(r.type)){s.qty+=r.qty;s.val+=x.total}
   else{
    if(r.qty>s.qty+1e-9)error=`«${r.item}» በ${dt(r.date)} ክምችት ውስጥ ${s.qty} ብቻ ነበር`;
    x.cost=s.qty?s.val/s.qty*r.qty:0;s.qty-=r.qty;s.val-=x.cost;
    if(isSale(r.type))s.last=r.date;
   }
  }
  rows.push(x)});
 return{rows,stock,error}}
function sum(rows){const o={sales:0,cogs:0,exp:0,sample:0,buy:0};
 rows.forEach(r=>{if(isSale(r.type)){o.sales+=r.total;o.cogs+=r.cost}else if(isExp(r.type))o.exp+=r.total;else if(r.type=='sample')o.sample+=r.cost;else if(r.type!='open')o.buy+=r.total});
 o.net=o.sales-o.cogs-o.exp-o.sample;return o}
const table=(h,b)=>b.length?`<div class="scroll"><table><tr>${h.map(x=>`<th>${x}</th>`).join('')}</tr>${b.map(r=>`<tr>${r.map(c=>`<td>${c}</td>`).join('')}</tr>`).join('')}</table></div>`:'<p class="box">ገና ምንም መረጃ የለም። ከ«መመዝገቢያ» ይጀምሩ።</p>';
const card=(n,v,bad)=>`<div class="box">${n}<b class="${bad?'bad':''}">${br(v)}</b></div>`;
let tab=0,mode='day';
const tabs=['ማጠቃለያ','መመዝገቢያ','ክምችት','ሪፖርት','ሳምፕል','ምክር'];
function draw(){
 const {rows,stock}=calc(db),now=et(today()).year;
 const years=[...new Set([now,...rows.map(r=>et(r.date).year)])].sort((a,b)=>b-a);
 const y=+$('#year').value||now;$('#year').innerHTML=years.map(v=>`<option ${v==y?'selected':''}>${v}</option>`).join('');
 const yr=rows.filter(r=>et(r.date).year==y),s=sum(yr);
 $('#nav').innerHTML=tabs.map((t,i)=>`<button class="${i==tab?'on':''}" onclick="tab=${i};draw()">${t}</button>`).join('');
 let h='';
 if(tab==0){
  const owed=t=>rows.filter(r=>r.type==t&&!r.paid).reduce((a,r)=>a+r.total,0);
  h=`<div class="grid">${card('ጠቅላላ ሽያጭ (ገቢ)',s.sales)}${card('የተሸጠው እቃ መግዣ',s.cogs)}${card('የእቃ ግዢ',s.buy)}${card('ኪራይ፣ ደሞዝ፣ ሌላ ወጪ',s.exp)}${card('የሳምፕል ዋጋ',s.sample)}${card(s.net<0?'ኪሳራ':'የተጣራ ትርፍ',Math.abs(s.net),s.net<0)}${card('ከደንበኞች የሚሰበሰብ',owed('sr'))}${card('ለአቅራቢዎች የሚከፈል',owed('pr'))}</div>
  <button onclick="backup()">መረጃ አስቀምጥ (backup)</button> <label>መልስ: <input type="file" accept=".json" onchange="restore(this.files[0])"></label>`;
 }
 if(tab==1){
  h=`<form onsubmit="add(event)"><label>አይነት<select name="type">${Object.entries(T).map(([k,v])=>`<option value="${k}">${v}</option>`).join('')}</select></label>
  <label>ቀን (በፈረንጅ)<input type="date" name="date" value="${today()}" required></label>
  <label>የእቃው ስም<input name="item" list="items"></label><datalist id="items">${Object.keys(stock).map(i=>`<option value="${esc(i)}">`).join('')}</datalist>
  <label>ብዛት<input type="number" name="qty" min="0.01" step="any" value="1" required></label>
  <label>የአንዱ ዋጋ / የወጪ መጠን (ብር)<input type="number" name="price" min="0" step="any"></label>
  <label>ስም (ደንበኛ፣ ሳምፕል የወሰደ...)<input name="who"></label><label>ስልክ<input name="phone" type="tel"></label><button class="on">መዝግብ</button></form>`+
  table(['ቀን','አይነት','እቃ','ብዛት','ብር','ስም','ክፍያ',''],[...yr].reverse().map(r=>[dt(r.date),T[r.type],esc(r.item),r.qty,br(r.type=='sample'?r.cost:r.total),esc(r.who),r.type=='sr'||r.type=='pr'?`<button onclick="pay('${r.id}')">${r.paid?'ተከፍሏል ✓':'አልተከፈለም'}</button>`:'',`<button onclick="del('${r.id}')">ሰርዝ</button>`]));
 }
 if(tab==2)h=table(['እቃ','ያልተሸጠ ብዛት','በብር','መጨረሻ የተሸጠበት'],Object.entries(stock).map(([n,v])=>[esc(n),v.qty,br(v.val),v.last?dt(v.last):'አልተሸጠም']));
 if(tab==3){
  const key=r=>{const p=et(r.date);return mode=='day'?dt(r.date):mode=='month'?`${M[p.month-1]} ${p.year}`:`${p.year} ዓ.ም`};
  const g={},it={};
  [...yr].reverse().forEach(r=>{(g[key(r)]||=[]).push(r);if(isSale(r.type)){const o=it[key(r)+'|'+r.item]||={k:key(r),n:r.item,q:0,s:0,p:0};o.q+=r.qty;o.s+=r.total;o.p+=r.total-r.cost}});
  h=Object.entries({day:'በቀን',month:'በወር',year:'በዓመት'}).map(([k,v])=>`<button class="${k==mode?'on':''}" onclick="mode='${k}';draw()">${v}</button>`).join(' ')+
  '<h3>ትርፍና ኪሳራ</h3>'+table(['ጊዜ','ሽያጭ','ወጪ+ሳምፕል','ትርፍ','ኪሳራ'],Object.entries(g).map(([k,v])=>{const o=sum(v);return[k,br(o.sales),br(o.exp+o.sample),br(Math.max(o.net,0)),`<span class="bad">${br(Math.max(-o.net,0))}</span>`]}))+
  '<h3>የእቃ ሽያጭና ትርፍ</h3>'+table(['ጊዜ','እቃ','ብዛት','ሽያጭ','የእቃ ትርፍ'],Object.values(it).map(o=>[o.k,esc(o.n),o.q,br(o.s),br(o.p)]));
 }
 if(tab==4)h=table(['ቀን','እቃ','ብዛት','የወሰደው','ስልክ','በብር'],yr.filter(r=>r.type=='sample').map(r=>[dt(r.date),esc(r.item),r.qty,esc(r.who),esc(r.phone),br(r.cost)]));
 if(tab==5){
  const a=[],gross=s.sales-s.cogs;
  if(s.net<0)a.push('ኪሳራ ላይ ነዎት። ወጪ ይቀንሱ፣ የመሸጫ ዋጋዎን ይከልሱ፣ ትርፋማ እቃዎችን በብዛት ይሽጡ።');
  if(s.exp>gross)a.push('ኪራይ፣ ደሞዝና ሌላ ወጪ ከሽያጭ ትርፍ በልጧል። ወጪዎቹን አንድ በአንድ ይመርምሩ።');
  const low=[...new Set(yr.filter(r=>isSale(r.type)&&r.total<r.cost).map(r=>esc(r.item)))];
  if(low.length)a.push('ከመግዣ ዋጋ በታች የተሸጡ፦ '+low.join('፣ ')+'። ዋጋቸውን ያስተካክሉ።');
  Object.entries(stock).forEach(([n,v])=>{if(v.qty>0&&(new Date(today())-new Date(v.last||v.first))/864e5>30)a.push(`«${esc(n)}» ከ30 ቀን በላይ አልተሸጠም። ቅናሽ ያድርጉ ወይም ግዢ ያቁሙ።`);if(v.qty==0)a.push(`«${esc(n)}» አልቋል። ተፈላጊ ከሆነ ይዘዙ።`)});
  if(rows.some(r=>r.type=='sr'&&!r.paid))a.push('ያልተሰበሰበ ብድር አለ። ደንበኞችን ያስታውሱ፣ የብድር ገደብ ያስቀምጡ።');
  if(s.sample>s.sales*.05)a.push('የሳምፕል ወጪ ከሽያጭ 5% በልጧል። ሳምፕል የወሰዱትን ደውለው ይከታተሉ።');
  h=(a.length?a:['እስካሁን አሳሳቢ ችግር አልታየም። መዝገብዎን በየቀኑ ይሙሉ።']).map(t=>`<p class="box">${t}</p>`).join('');
 }
 $('#main').innerHTML=h}
function save(next){const e=calc(next).error;if(e){alert(e);return false}try{localStorage.setItem(KEY,JSON.stringify(next))}catch(x){alert('መረጃውን ማስቀመጥ አልተቻለም')}db=next;draw();return true}
function add(e){e.preventDefault();const r=Object.fromEntries(new FormData(e.target));
 r.id=String(Date.now());r.item=r.item.trim();r.qty=+r.qty;r.price=+r.price;
 if(isExp(r.type)){r.qty=1;r.item=''}else if(!r.item)return alert('የእቃውን ስም ያስገቡ');
 if(r.type!='sample'&&!(r.price>0))return alert('ዋጋ ያስገቡ');
 if(r.type=='sample'&&!r.who)return alert('ሳምፕል የወሰደውን ስም ያስገቡ');
 save([...db,r])}
function del(id){if(confirm('ይሰረዝ?'))save(db.filter(r=>r.id!=id))}
function pay(id){save(db.map(r=>r.id==id?{...r,paid:!r.paid}:r))}
function backup(){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(db)],{type:'application/json'}));a.download='negade-backup.json';a.click()}
async function restore(f){try{const d=JSON.parse(await f.text());if(!Array.isArray(d))throw 0;if(confirm('አሁን ያለው መረጃ ይተካ?'))save(d)}catch(e){alert('ትክክለኛ backup ፋይል አይደለም')}}
$('#year').onchange=draw;draw();
