// ══ CONSTANTS ══
const P={
  'XCSR V2':550000,'XCSR V3':775000,'XCSR TURBO':1750000,'XCSR SUPERFAST':3850000,
  'ECOPOWER':1750000,'ECOTURBO':2780000,'ULTRABOOST':1850000,'EV':3150000,
  'EV POWER':5250000,'XCS 5':2595000,'XCS 7':3990000,'TWIN TURBO':5775000,
  'SUPERFAST':9555000,'COMPETITION':15750000,'SPRING BUFFER':2750000,
  'SPRING BUFFER 1 SET':1375000,'SUPER GROUND WIRE':2500000
};
// Fallback roster (used only until Firebase config/teams loads) — keep in sync with reality
let TM={
  'Christ A':{m:['Arfin','Erica','Nathan'],c:'#3b9eff',bg:'#0d1e30',e:''},
  'Christ B':{m:['Rico','yuri','wati'],c:'#7b6fff',bg:'#150d30',e:''},
  'Livia':   {m:['Syifa','FANI','Tokopedia','Live tiktok','Esia','Bilqis'],c:'#cc44cc',bg:'#2a1230',e:''},
  'Valen':   {m:['Melda','Maryam','Amel','Shopee live','Shopee','ammar','caroline'],c:'#f5c518',bg:'#1a1400',e:''},
  'Agung':   {m:['Agung','Koko','Luthfi','Ayu'],c:'#2eccc8',bg:'#0d2020',e:''},
  'Ivan':    {m:['Ivan','Hendri','Eli'],c:'#ff6b1a',bg:'#2a1200',e:''},
  'Stanley': {m:['Stanley','Yora'],c:'#2ecc71',bg:'#0d2015',e:''},
  'REI':     {m:['Rei Shopee','Alif'],c:'#ff4d6d',bg:'#2a0d18',e:''},
};
// Keep a backup of default teams for recovery
const TM_DEFAULT=JSON.parse(JSON.stringify(TM));

// Urutan tampil team (Salespeople, ranking, pilihan Team di form input).
// Team yang tidak tercantum ditaruh paling akhir.
const _TEAM_ORDER=['Christ A','Christ B','Livia','Valen','Agung','Ivan','Stanley','REI'];

// ══ TEAM LEAD YANG TIDAK LAGI BERJUALAN ══
// Tetap di roster — kartu Salespeople, Watchlist, Monthly Recap dan total tim
// tetap menampilkan omzetnya — tetapi tidak wajib lapor apa pun: tidak muncul
// di dropdown input penjualan maupun laporan chat/call/follow-up, tidak masuk
// daftar "belum laporan", dan tidak dinilai di halaman Warning.
const _LEADERS=['Agung'];
function _isLeader(sp){
  const n=String(sp==null?'':sp).trim().toLowerCase();
  return _LEADERS.some(x=>x.toLowerCase()===n);
}
let TC=160,TR=70000000;
// Load saved targets on startup
try{
  const _savedCfg=JSON.parse(localStorage.getItem('hxcs_config')||'{}');
  if(_savedCfg.chatTarget)TC=_savedCfg.chatTarget;
  if(_savedCfg.revTarget)TR=_savedCfg.revTarget;
}catch(e){}

// ══ STATE (must be before window.onload) ══
let vOff=0,allData={},allActs={};

// ══ INIT — wait for DOM + Firebase ══
window.onload = function(){
  try {
    firebase.initializeApp({
      apiKey:"AIzaSyDfWkhwB3flykNloLRKaXwkNWfxbY22H2g",
      authDomain:"hurricane-scorecard.firebaseapp.com",
      databaseURL:"https://hurricane-scorecard-default-rtdb.firebaseio.com",
      projectId:"hurricane-scorecard",
      storageBucket:"hurricane-scorecard.firebasestorage.app",
      messagingSenderId:"13981949757",
      appId:"1:13981949759:web:356458e60883bf36ab3d8a"
    });
    window.db = firebase.database();
    // config (roster, products, form settings) first: the server answers listens in order,
    // so the small config node arrives before the full sales history
    if(typeof loadGlobalConfig==='function')loadGlobalConfig();

    // lubang di array hari itu (record dihapus per indeks lewat REST/console) atau baris
    // tanpa objek dibuang di sini — dulu satu lubang membuat renderAll berhenti di tengah
    const _rowsOf=v=>(Array.isArray(v)?v:Object.values(v||{})).filter(e=>e&&typeof e==='object');
    db.ref('scores').on('value', snap=>{
      const data=snap.val()||{};
      allData={};
      Object.keys(data).forEach(k=>{
        allData[k]=_rowsOf(data[k]);
      });
      renderAll();
      _refreshOpenPage();
      if(adminUnlocked&&document.getElementById('page-admin')&&document.getElementById('page-admin').classList.contains('active')){
        if(typeof renderEditRecords==='function')renderEditRecords();
      }
    });
    db.ref('activities').on('value', snap=>{
      const data=snap.val()||{};
      allActs={};
      Object.keys(data).forEach(k=>{
        allActs[k]=_rowsOf(data[k]);
      });
      renderAll();
      _refreshOpenPage();
      if(adminUnlocked&&document.getElementById('page-admin')&&document.getElementById('page-admin').classList.contains('active')){
        if(typeof renderEditRecords==='function')renderEditRecords();
      }
    });
  } catch(err){
    console.warn('Firebase failed, using localStorage fallback:', err);
    // Fallback to localStorage if Firebase blocked
    try {
      const saved = JSON.parse(localStorage.getItem('hxcs')||'{}');
      allData = saved.s||{};
      allActs = saved.a||{};
    } catch(e){}
    // Override sE/sA to use localStorage
    window.sE = function(arr){ allData[gvk()]=arr; try{localStorage.setItem('hxcs',JSON.stringify({s:allData,a:allActs}));}catch(e){} };
    window.sA = function(arr){ allActs[gvk()]=arr; try{localStorage.setItem('hxcs',JSON.stringify({s:allData,a:allActs}));}catch(e){} };
    renderAll();
  }

  // FORCE populate SP dropdowns multiple times to be safe
  updateSPList();
  updateActSP();
  setTimeout(()=>{updateSPList();updateActSP();},50);
  setTimeout(()=>{updateSPList();updateActSP();},500);
  setTimeout(()=>{updateSPList();updateActSP();},1500);
  initActDate();
  document.getElementById('monthLabel').textContent=fMonthName(mYear,mMonth);
  renderAll();
  if(typeof loadGlobalConfig==='function')loadGlobalConfig();
  if(typeof updateGoalCardText==='function')updateGoalCardText(TC,TR);

  // ══ MIDNIGHT AUTO-REFRESH ══
  // Schedule first refresh at next 00:00, then every 24 hours
  setupMidnightRefresh();
};

let _lastDayKey=dk(new Date()),_midnightT=null;
function setupMidnightRefresh(){
  // setTimeout ke tengah malam BERIKUTNYA setiap kali (bukan setInterval 24 jam yang
  // bergeser kalau HP tidur), plus cek saat tab kembali terlihat
  const now=new Date();
  const tomorrow=new Date(now.getFullYear(),now.getMonth(),now.getDate()+1,0,0,0,500);
  clearTimeout(_midnightT);
  _midnightT=setTimeout(()=>{midnightRefresh();setupMidnightRefresh();},tomorrow.getTime()-now.getTime());
  if(!window.__hxDayWatch){
    window.__hxDayWatch=true;
    document.addEventListener('visibilitychange',()=>{if(!document.hidden&&dk(new Date())!==_lastDayKey){midnightRefresh();setupMidnightRefresh();}});
  }
}

function midnightRefresh(){
  const nowKey=dk(new Date());
  if(nowKey===_lastDayKey)return;
  // sedang melihat hari lampau → tetap di tanggal yang sama (vOff relatif terhadap hari ini)
  const passed=Math.round((new Date(nowKey+'T00:00:00')-new Date(_lastDayKey+'T00:00:00'))/864e5);
  if(vOff!==0)vOff=Math.max(-365,vOff-passed);
  _lastDayKey=nowKey;
  // Update active date keys
  if(typeof initActDate==='function')initActDate();
  // Re-render everything for new day (labels too)
  if(typeof updateDayUI==='function')updateDayUI();else renderAll();
  if(typeof renderNotReported==='function')renderNotReported();
  // Show a friendly toast
  if(typeof showToast==='function'){
    const today=new Date().toLocaleDateString('id-ID',{weekday:'long',day:'numeric',month:'long'});
    showToast('Hari baru! '+today,'info');
  }
}

// ══ SAVE ══
function sE(arr){
  allData[gvk()]=arr;
  if(window.db){if(!arr.length)window.db.ref('scores/'+gvk()).remove();else window.db.ref('scores/'+gvk()).set(arr);}
  else try{localStorage.setItem('hxcs',JSON.stringify({s:allData,a:allActs}));}catch(e){}
}
function sA(arr){
  allActs[gvk()]=arr;
  if(window.db){if(!arr.length)window.db.ref('activities/'+gvk()).remove();else window.db.ref('activities/'+gvk()).set(arr);}
  else try{localStorage.setItem('hxcs',JSON.stringify({s:allData,a:allActs}));}catch(e){}
}

// ══ DATE ══
function dk(d){
  // Use LOCAL timezone, not UTC — fixes Indonesia timezone date bug
  const y=d.getFullYear();
  const m=String(d.getMonth()+1).padStart(2,'0');
  const day=String(d.getDate()).padStart(2,'0');
  return y+'-'+m+'-'+day;
}
function od(n){const d=new Date();d.setDate(d.getDate()+n);return d;}
function gvk(){return dk(od(vOff));}
function isT(){return vOff===0;}
function gE(){return allData[gvk()]||[];}
function gA(){return allActs[gvk()]||[];}
function fShort(d){return d.toLocaleDateString('en-US',{month:'short',day:'numeric'});}
function fDay(d){return d.toLocaleDateString('en-US',{weekday:'short'}).toUpperCase();}
function fFull(n){return'Rp '+n.toLocaleString('id-ID');}
// ══ FORMAT UANG SINGKAT (satu format untuk semua tile / tabel / grafik) ══
//   850rb · 189,73jt · 5jt · 2,95M (M = MILIAR) · di bawah 1.000 apa adanya.
// Dulu juta ditulis 'M' ('189.73M') padahal watchlist memakai 'M' untuk
// miliar — huruf yang sama untuk nilai yang bedanya 1000x. Sekarang seragam,
// dan bentuk lengkap tetap fFull ('Rp 5.775.000'). Dibulatkan dengan bilangan
// bulat, bukan toFixed (5.775.000 → 5,78jt; toFixed memberi 5,77). Batas
// satuan ikut pembulatan: 999.600 → 1jt, bukan '1000rb'.
// js/motion.js (KINDS.short / KINDS.rp) membaca format ini — ubah bersama.
function _fDec(c){const w=Math.floor(c/100),f=c%100;return f?w+','+String(f).padStart(2,'0'):String(w);}
function fRp(n){
  n=+n||0;
  const a=Math.abs(n),sg=n<0?'-':'';
  if(a>=999995000)return sg+_fDec(Math.round(a/1e7))+'M';
  if(a>=999500)return sg+_fDec(Math.round(a/1e4))+'jt';
  if(a>=1000)return sg+Math.round(a/1e3)+'rb';
  return String(n);
}
function rc(r){return r>=10?'great':r>=7?'good':'low';}
// ══ NOMOR PERINGKAT ══ '01' '02' '03' … (angka tabular). Medali emoji sudah
// lama dibuang dan tidak ada gantinya — #1-#3 tampil kosong di beberapa
// tempat. #1 kuning logo, #2 putih, #3 abu terang, sisanya abu (tanpa
// perunggu). Warna lewat kelas hx-rk* (gaya dasar di _hxCoreCss) supaya
// css/fx-*.css bebas menimpanya.
function md(i){return String(i+1).padStart(2,'0');}
function mc(i){return['#ffd426','#f5f5f7','#c7c7cc'][i]||'#8e8e93';}
// has===false (baris tanpa omzet, mis. jam 03:00 belum ada order): angka tetap
// '01', tapi abu biasa — Rp 0 bukan juara, jadi tidak dapat kuning/putih podium.
function rcl(i,has){return 'hx-rk '+(has===false?'hx-rkX':(['hx-rk1','hx-rk2','hx-rk3'][i]||'hx-rkX'));}

// ══ MONOGRAM TIM ══
// config/teams/*/e berisi emoji (singa, api, salib, …). Emoji TIDAK PERNAH
// dirender lagi; gantinya chip monogram satu warna di samping nama tim.
// Hanya tampilan: TM[..].e sengaja tidak diubah, karena saveTeamsToFirebase
// menulis roster utuh — mengosongkannya di memori bisa ikut terkirim.
const _TEAM_MONO={'Christ A':'CA','Christ B':'CB','Livia':'LV','Valen':'VL','Agung':'AG','Ivan':'IV','Stanley':'ST','REI':'RE'};
function teamMono(t){
  t=String(t==null?'':t).trim();
  if(_TEAM_MONO[t])return _TEAM_MONO[t];
  // tim baru: huruf depan dua kata pertama, atau dua huruf pertama
  const keep=ch=>/[0-9]/.test(ch)||ch.toLowerCase()!==ch.toUpperCase();
  const w=t.split(/\s+/).map(x=>Array.from(x).filter(keep)).filter(a=>a.length);
  if(!w.length)return '';
  return (w.length>1?w[0][0]+w[1][0]:w[0].slice(0,2).join('')).toUpperCase();
}
// chip kecil sebaris teks ("[CA] Team Christ A")
function teamChip(t){const m=teamMono(t);return m?'<span class="hx-mono" aria-hidden="true">'+_htmlEsc(m)+'</span>':'';}
// kotak avatar tim di tabel; garis kiri tipis = warna tim (tetap bermakna)
function _safeColor(c){c=String(c==null?'':c).trim();return /^#[0-9a-f]{3,8}$/i.test(c)?c:'';}
function teamTav(t,tc){
  const c=_safeColor(tc&&tc.c);
  return '<div class="tav hx-tmono"'+(c?' style="--tc:'+c+'"':'')+' aria-hidden="true">'+_htmlEsc(teamMono(t))+'</div>';
}

// ══ KAPAN ORDER TERAKHIR (Top Performers) ══
// Hanya ts yang jatuh di tanggal itu sendiri: record yang ditambahkan admin
// untuk tanggal lampau membawa ts saat diketik, bukan saat ordernya.
function _lastSaleTs(entries,sp,team,dayKey){
  let t=0;
  (entries||[]).forEach(e=>{
    if(e&&e.sp===sp&&e.team===team&&+e.ts>t&&dk(new Date(+e.ts))===dayKey)t=+e.ts;
  });
  return t;
}
function _hhmm(ts){const d=new Date(ts);return String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0');}
function _agoTxt(ts,live){
  if(!ts)return '—';
  if(!live)return 'terakhir '+_hhmm(ts);
  const m=(Date.now()-ts)/60000;
  if(m<2)return 'baru saja';
  if(m<60)return Math.floor(m)+' mnt lalu';
  return 'terakhir '+_hhmm(ts);
}
// "baru saja" / "12 mnt lalu" ikut menua tanpa menunggu data baru: SATU timer
// ke perubahan teks berikutnya saja (tidak ada loop; berhenti sendiri begitu
// semua label sudah "terakhir HH:MM").
let _agoT=0;
function _agoRefresh(){
  clearTimeout(_agoT);_agoT=0;
  const els=document.querySelectorAll('#lb [data-ago]');
  if(!els.length)return;
  const now=Date.now();let next=Infinity;
  els.forEach(n=>{
    const ts=+n.getAttribute('data-ago'),txt=_agoTxt(ts,true);
    if(n.textContent!==txt)n.textContent=txt;
    const age=now-ts;
    if(age<2*60000)next=Math.min(next,2*60000-age);
    else if(age<60*60000)next=Math.min(next,60000-(age%60000));
  });
  if(next<Infinity)_agoT=setTimeout(_agoRefresh,next+250);
}

// ══ GAYA DASAR untuk markup di atas ══ Disisipkan PALING AWAL di <head>,
// jadi semua stylesheet lain (termasuk css/fx-*.css) menang bila ingin
// menimpanya. Hanya warna / huruf — tanpa animasi.
(function _hxCoreCss(){
  try{
    if(document.getElementById('hx-core-css'))return;
    const mono="'Space Mono',ui-monospace,SFMono-Regular,Menlo,monospace";
    const st=document.createElement('style');
    st.id='hx-core-css';
    st.textContent=[
      '.rnk.hx-rk,.lbr.hx-rk,.ins-lb-rank.hx-rk,.med.hx-rk{font-family:'+mono+';font-weight:700;font-variant-numeric:tabular-nums;font-feature-settings:"tnum" 1;letter-spacing:.02em}',
      '.hx-rk.hx-rk1{color:#ffd426;text-shadow:0 0 14px rgba(255,212,38,.28)}',
      '.hx-rk.hx-rk2{color:#f5f5f7;text-shadow:none}',
      '.hx-rk.hx-rk3{color:#c7c7cc;text-shadow:none}',
      '.hx-rk.hx-rkX{color:#8e8e93;text-shadow:none}',
      '.hx-mono{display:inline-flex;align-items:center;justify-content:center;box-sizing:border-box;min-width:2.7em;height:1.75em;padding:0 .5em;margin-right:.6em;border-radius:.5em;'+
        'font-family:'+mono+';font-size:.74em;font-size:max(9px,.74em);font-weight:700;font-style:normal;line-height:1;letter-spacing:.06em;text-transform:uppercase;'+
        'color:#e5e5ea;background:rgba(255,255,255,.075);box-shadow:inset 0 0 0 1px rgba(255,255,255,.13),inset 0 1px 0 rgba(255,255,255,.10);text-shadow:none;vertical-align:middle;position:relative;top:-.08em}',
      '.tav.hx-tmono{background:linear-gradient(180deg,rgba(255,255,255,.10),rgba(255,255,255,.035));color:#f2f2f7;font-family:'+mono+';font-size:11px;font-weight:700;letter-spacing:.04em;text-shadow:none;'+
        'box-shadow:inset 0 0 0 1px rgba(255,255,255,.11),inset 0 1px 0 rgba(255,255,255,.16),inset 2px 0 0 var(--tc,transparent)}'
    ].join('\n');
    const h=document.head||document.getElementsByTagName('head')[0];
    if(h)h.insertBefore(st,h.firstChild);
  }catch(e){}
})();

// ══ CALENDAR PICKER — iOS STYLE ══
let calYear=new Date().getFullYear();
let calMonth=new Date().getMonth();
let calMode='days'; // 'days' | 'yearmonth'

const MONTHS=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const MONTHS_FULL=['January','February','March','April','May','June','July','August','September','October','November','December'];

function openCal(){
  const vd=od(vOff);
  calYear=vd.getFullYear();
  calMonth=vd.getMonth();
  calMode='days';
  renderCal();
  document.getElementById('calOverlay').style.display='flex';
}
function closeCal(){
  document.getElementById('calOverlay').style.display='none';
  calMode='days';
}
function handleCalOverlayClick(e){
  if(e.target===document.getElementById('calOverlay'))closeCal();
}

function toggleYearMonthPicker(){
  calMode=calMode==='days'?'yearmonth':'days';
  renderCal();
}

function renderCal(){
  const now=new Date();
  const topLabel=document.getElementById('calTopLabel');
  const topText=document.getElementById('calTopText');
  topText.textContent=MONTHS_FULL[calMonth].toUpperCase()+' '+calYear;
  topLabel.className='cal-topbar-label'+(calMode==='yearmonth'?' open':'');

  const yearPicker=document.getElementById('calYearPicker');
  const monthPicker=document.getElementById('calMonthPicker');
  const monthNav=document.getElementById('calMonthNav');
  const dayView=document.getElementById('calDayView');

  if(calMode==='yearmonth'){
    yearPicker.className='cal-year-picker show';
    monthPicker.className='cal-month-picker show';
    monthNav.style.display='none';
    dayView.style.display='none';

    // Build year list: from 2024 to current year
    const startYear=2024;
    let yearHtml='';
    for(let y=startYear;y<=now.getFullYear();y++){
      yearHtml+=`<div class="cal-year-item${y===calYear?' active':''}" onclick="selectYear(${y})">${y}</div>`;
    }
    document.getElementById('calYearList').innerHTML=yearHtml;

    // Scroll selected year into view
    setTimeout(()=>{
      const active=document.querySelector('.cal-year-item.active');
      if(active)active.scrollIntoView({inline:'center',behavior:'smooth'});
    },50);

    // Build month grid
    let monthHtml='';
    MONTHS.forEach((m,i)=>{
      const isFuture=calYear===now.getFullYear()&&i>now.getMonth();
      monthHtml+=`<div class="cal-month-item${i===calMonth?' active':''}${isFuture?' future':''}" 
        onclick="${isFuture?'':` selectMonth(${i})`}">${m}</div>`;
    });
    monthPicker.innerHTML=monthHtml;

  } else {
    yearPicker.className='cal-year-picker';
    monthPicker.className='cal-month-picker';
    monthNav.style.display='flex';
    dayView.style.display='block';
    renderDays();
  }

  document.getElementById('calMonthDisplay').textContent=MONTHS_FULL[calMonth]+' '+calYear;
}

function selectYear(y){
  calYear=y;
  const now=new Date();
  // If selected year+month is in future, clamp to current month
  if(calYear===now.getFullYear()&&calMonth>now.getMonth())calMonth=now.getMonth();
  renderCal();
}

function selectMonth(m){
  calMonth=m;
  calMode='days';
  renderCal();
}

function calPrevMonth(){
  calMonth--;
  if(calMonth<0){calMonth=11;calYear--;}
  renderCal();
}
function calNextMonth(){
  const now=new Date();
  if(calYear===now.getFullYear()&&calMonth>=now.getMonth())return;
  calMonth++;
  if(calMonth>11){calMonth=0;calYear++;}
  renderCal();
}

function renderDays(){
  const today=new Date();today.setHours(0,0,0,0);
  const todayKey=dk(today);
  const selectedKey=dk(od(vOff));
  const firstDay=new Date(calYear,calMonth,1).getDay();
  const daysInMonth=new Date(calYear,calMonth+1,0).getDate();

  let html='';
  for(let i=0;i<firstDay;i++) html+=`<div class="cal-day empty"></div>`;
  for(let d=1;d<=daysInMonth;d++){
    const date=new Date(calYear,calMonth,d);date.setHours(0,0,0,0);
    const key=dk(date);
    const hasData=(allData[key]&&allData[key].length>0)||(allActs[key]&&allActs[key].length>0);
    const isToday_=key===todayKey;
    const isSelected=key===selectedKey;
    const isFuture=date>today;
    let cls='cal-day';
    if(hasData)cls+=' has-data';
    if(isToday_)cls+=' today';
    if(isSelected)cls+=' selected';
    if(isFuture)cls+=' future';
    const onclick=isFuture?'':` onclick="pickDate('${key}')"`;
    html+=`<div class="${cls}"${onclick}>${d}<span class="dot"></span></div>`;
  }
  document.getElementById('calDays').innerHTML=html;
}

function pickDate(key){
  const today=new Date();today.setHours(0,0,0,0);
  const picked=new Date(key+'T00:00:00');picked.setHours(0,0,0,0);
  vOff=Math.round((picked-today)/(1000*60*60*24));
  updateDayUI();
  closeCal();
}
function jumpToToday(){
  vOff=0;calYear=new Date().getFullYear();calMonth=new Date().getMonth();
  updateDayUI();closeCal();
}

// halaman yang tidak ikut renderAll() digambar ulang saat data baru masuk
// (tidak saat sedang mengetik di halaman itu)
function _refreshOpenPage(){
  const a=document.querySelector('.page.active');if(!a)return;
  const f=document.activeElement;if(f&&a.contains(f)&&/^(INPUT|TEXTAREA|SELECT)$/.test(f.tagName))return;
  try{
    if(a.id==='page-insights')renderInsights();
    else if(a.id==='page-warning')renderWarning();
    else if(a.id==='page-mysales')renderMySales();
  }catch(e){console.warn('[refresh]',e);}
}
// ══ PAGES ══
function showPage(p,el){
  document.querySelectorAll('.page').forEach(x=>x.classList.remove('active'));
  document.querySelectorAll('.nav-tab').forEach(x=>x.classList.remove('active'));
  document.getElementById('page-'+p).classList.add('active');
  el.classList.add('active');
  if(p==='monthly')renderMonthly();
  else if(p==='insights')renderInsights();
  else if(p==='warning')renderWarning();
  else if(p==='activity'){renderAll();renderNotReported();}
  else if(p==='omset')initOmset();
  else if(p==='admin'){if(adminUnlocked){loadAdminSettings();renderEditRecords();}if(window.HXClosing&&HXClosing.repaintAdmin)HXClosing.repaintAdmin();}
  else if(p==='mysales'){populateMsSPSelect();renderMySales();}
  else renderAll();
}

// ══ SALE TYPE — multiple allowed ══
const activeSaleTypes=new Set();
function toggleSaleType(type){
  if(activeSaleTypes.has(type)) activeSaleTypes.delete(type);
  else activeSaleTypes.add(type);
  ['upsell','cross','repeat','testdrive','complete'].forEach(t=>{
    const btn=document.getElementById('stb_'+t);
    if(btn) btn.className='sale-type-btn'+(activeSaleTypes.has(t)?' active-'+t:'');
  });
}

// ══ ENTRY DATE ══
let entryDateKey=dk(new Date());
let entryCalYear=new Date().getFullYear();
let entryCalMonth=new Date().getMonth();
let entryCalMode='days';

function getEntryDateKey(){return entryDateKey;}

function updateEntryDateLabel(){
  const sel=document.getElementById('inDateSel').value;
  if(sel==='today'){entryDateKey=dk(new Date());}
  else{const d=new Date();d.setDate(d.getDate()-1);entryDateKey=dk(d);}
  const d=new Date(entryDateKey+'T00:00:00');
  const label=document.getElementById('entryDateLabel');
  if(label)label.textContent=d.toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'});
}

function openEntryCal(){
  const d=new Date(entryDateKey+'T00:00:00');
  entryCalYear=d.getFullYear();entryCalMonth=d.getMonth();entryCalMode='days';
  renderEntryCal();
  document.getElementById('entryCalOverlay').style.display='flex';
}
function toggleEntryYearMonth(){entryCalMode=entryCalMode==='days'?'yearmonth':'days';renderEntryCal();}
function entryCalPrevMonth(){entryCalMonth--;if(entryCalMonth<0){entryCalMonth=11;entryCalYear--;}renderEntryCal();}
function entryCalNextMonth(){const n=new Date();if(entryCalYear===n.getFullYear()&&entryCalMonth>=n.getMonth())return;entryCalMonth++;if(entryCalMonth>11){entryCalMonth=0;entryCalYear++;}renderEntryCal();}
function entryJumpToday(){entryDateKey=dk(new Date());document.getElementById('entryCalOverlay').style.display='none';const l=document.getElementById('entryDateLabel');if(l)l.textContent='Today';}

function renderEntryCal(){
  document.getElementById('entryCalTopText').textContent=MONTHS_FULL[entryCalMonth].toUpperCase()+' '+entryCalYear;
  const lbl=document.getElementById('entryCalTopLabel');
  lbl.className='cal-topbar-label'+(entryCalMode==='yearmonth'?' open':'');
  const yp=document.getElementById('entryCalYearPicker');
  const mp=document.getElementById('entryCalMonthPicker');
  const mn=document.getElementById('entryCalMonthNav');
  const now=new Date();
  if(entryCalMode==='yearmonth'){
    yp.className='cal-year-picker show';mp.className='cal-month-picker show';mn.style.display='none';
    let yh='';for(let y=2024;y<=now.getFullYear();y++)yh+=`<div class="cal-year-item${y===entryCalYear?' active':''}" onclick="entrySelYear(${y})">${y}</div>`;
    document.getElementById('entryCalYearList').innerHTML=yh;
    setTimeout(()=>{const a=document.querySelector('#entryCalYearList .active');if(a)a.scrollIntoView({inline:'center',behavior:'smooth'});},50);
    let mh='';MONTHS.forEach((m,i)=>{const f=entryCalYear===now.getFullYear()&&i>now.getMonth();mh+=`<div class="cal-month-item${i===entryCalMonth?' active':''}${f?' future':''}" onclick="${f?'':` entrySelMonth(${i})`}">${m}</div>`;});
    mp.innerHTML=mh;
  } else {
    yp.className='cal-year-picker';mp.className='cal-month-picker';mn.style.display='flex';
    document.getElementById('entryCalMonthDisplay').textContent=MONTHS_FULL[entryCalMonth]+' '+entryCalYear;
    const today=new Date();today.setHours(0,0,0,0);
    const firstDay=new Date(entryCalYear,entryCalMonth,1).getDay();
    const daysInMonth=new Date(entryCalYear,entryCalMonth+1,0).getDate();
    let html='';
    for(let i=0;i<firstDay;i++)html+=`<div class="cal-day empty"></div>`;
    for(let d=1;d<=daysInMonth;d++){
      const date=new Date(entryCalYear,entryCalMonth,d);date.setHours(0,0,0,0);
      const key=dk(date);
      const isT=key===dk(today);
      const isSel=key===entryDateKey;
      const isFuture=date>today;
      let cls='cal-day';
      if(isT)cls+=' today';if(isSel)cls+=' selected';if(isFuture)cls+=' future';
      const onclick=isFuture?'':` onclick="entryPickDate('${key}')"`;
      html+=`<div class="${cls}"${onclick}>${d}<span class="dot"></span></div>`;
    }
    document.getElementById('entryCalDays').innerHTML=html;
  }
}
function entrySelYear(y){entryCalYear=y;const n=new Date();if(entryCalYear===n.getFullYear()&&entryCalMonth>n.getMonth())entryCalMonth=n.getMonth();renderEntryCal();}
function entrySelMonth(m){entryCalMonth=m;entryCalMode='days';renderEntryCal();}
function entryPickDate(key){
  entryDateKey=key;
  const d=new Date(key+'T00:00:00');
  const l=document.getElementById('entryDateLabel');
  if(l)l.textContent=d.toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'});
  document.getElementById('entryCalOverlay').style.display='none';
}
function prevDay(){if(vOff>-365)vOff--;updateDayUI();}
function nextDay(){if(vOff<0)vOff++;updateDayUI();}
function updateDayUI(){
  const isT_=isT();const vd=od(vOff);
  document.getElementById('dayLabel').textContent=isT_?'TODAY':fShort(vd);
  const badge=document.getElementById('liveBadge');
  badge.className=isT_?'live-badge':'past-badge';
  badge.innerHTML=isT_?'<span class="live-dot"></span>LIVE':'PAST';
  document.getElementById('roBanner').style.display=isT_?'none':'block';
  document.getElementById('roDate').textContent=vd.toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric'});
  document.getElementById('inputArea').style.opacity=isT_?'1':'0.4';
  document.getElementById('inputArea').style.pointerEvents=isT_?'auto':'none';
  document.getElementById('goalTitle').textContent=isT_?"Today's Target":fShort(vd);
  renderAll();
}

// ══ HISTORY ══
function renderHist(){
  const strip=document.getElementById('histStrip');strip.innerHTML='';
  for(let i=-29;i<=0;i++){
    const d=od(i),k=dk(d);
    const entries=allData[k]||[];
    const rev=entries.reduce((a,e)=>a+e.revenue,0);
    const hasD=entries.length>0,isT_=i===0,isAct=i===vOff;
    const div=document.createElement('div');
    div.className='hday'+(isAct?' active-day':'')+(hasD?' has-data':'')+(isT_?' today-day':'');
    div.dataset.dateKey=k;
    div.onclick=(()=>{const off=i;return()=>{vOff=off;updateDayUI();};})();
    div.innerHTML=`<div class="hd-date">${fShort(d)}</div><div class="hd-day">${fDay(d)}</div><div class="hd-dot ${hasD?'g':''}${isT_&&!hasD?' b':''}"></div><div class="hd-rev">${hasD?fRp(rev):'—'}</div>`;
    strip.appendChild(div);
  }
}

// ══ DROPDOWNS ══
// Config dibaca live (.on), jadi daftar nama bisa dibangun ulang KAPAN SAJA —
// termasuk saat seseorang sedang mengisi form input. Kalau pilihan yang sedang
// aktif tidak dikembalikan, select melompat ke opsi pertama dan penjualannya
// tercatat atas nama orang lain (biasanya team lead) tanpa tanda apa pun di
// layar. Dua fungsi lain di callback yang sama (refreshProductDropdown,
// populateMsSPSelect) memang sudah menjaga pilihannya; dua ini belum.
// Pilihan "Team" di form input penjualan & aktivitas dulu di-hardcode di
// index.html, jadi menambah atau me-rename team (REI; Noah -> Stanley) butuh
// deploy kode dulu — sebelum itu anggotanya tidak bisa memilih timnya sendiri.
// Sekarang dibangun dari roster, urut _TEAM_ORDER, pilihan aktif dipertahankan.
function refreshTeamSelects(){
  const names=Object.keys(TM).sort((a,b)=>{
    const ai=_TEAM_ORDER.indexOf(a),bi=_TEAM_ORDER.indexOf(b);
    return ((ai===-1?99:ai)-(bi===-1?99:bi))||a.localeCompare(b);
  });
  const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;');
  // pasangan: select team -> select nama sales milik team itu
  [['inTeam','inSP'],['aTeam','aSP'],['adminAddTeam','adminAddSP']].forEach(([id,spId])=>{
    const sel=document.getElementById(id);
    if(!sel)return;
    // placeholder '— pilih team —' tidak dihitung sebagai team
    const hadPh=sel.value===''&&[...sel.options].some(o=>o.value==='');
    // form aktivitas: tim yang semua anggotanya tidak lapor aktivitas (TEAM TIKTOK LIVE) tidak ditawarkan
    const mine=id==='aTeam'&&typeof _isActExcluded==='function'?names.filter(n=>((TM[n]||{}).m||[]).some(x=>!_isActExcluded(x))):names;
    const cur=[...sel.options].map(o=>o.value).filter(v=>v!=='');
    if(cur.length===mine.length&&cur.every((v,i)=>v===mine[i]))return;
    const prev=sel.value;
    sel.innerHTML=mine.map(n=>'<option>'+esc(n)+'</option>').join('');
    if(hadPh){
      // Masih menunggu dipilih ulang. Tanpa ini, event roster berikutnya
      // diam-diam memilih team pertama dan anggota pertamanya.
      sel.insertAdjacentHTML('afterbegin','<option value="">— pilih team —</option>');
      sel.value='';
      if(id==='adminAddTeam'&&typeof adminAddUpdateSP==='function')adminAddUpdateSP();
      return;
    }
    if(!prev||mine.includes(prev)){_restoreSel(sel,prev);return;}
    // Team yang sedang dipilih hilang dari roster (di-rename atau dihapus).
    // Jangan diam-diam pindah ke opsi pertama: form yang sedang diisi akan
    // tersimpan atas nama orang lain (Noah -> Christ A / Arfin). Cari team yang
    // SEKARANG berisi nama sales yang sedang dipilih; kalau tidak ada, paksa
    // pilih ulang — addEntry/addActivity menolak team kosong.
    const spEl=document.getElementById(spId);
    const who=spEl?spEl.value:'';
    const home=who?mine.find(n=>((TM[n]||{}).m||[]).includes(who)):null;
    if(home){sel.value=home;}
    else{
      sel.insertAdjacentHTML('afterbegin','<option value="">— pilih team —</option>');
      sel.value='';
      if(typeof showToast==='function')showToast('Team "'+prev+'" sudah tidak ada — pilih team lagi','error');
    }
    if(id==='adminAddTeam'&&typeof adminAddUpdateSP==='function')adminAddUpdateSP();
  });
}
function _restoreSel(sel,prev){
  if(!sel||!prev)return;
  for(let i=0;i<sel.options.length;i++){
    if(sel.options[i].value===prev){sel.value=prev;return;}
  }
}
function updateSPList(){
  const teamSel=document.getElementById('inTeam');
  const spSel=document.getElementById('inSP');
  if(!teamSel||!spSel)return;
  const prev=spSel.value;
  // team lead yang tidak lagi berjualan tidak perlu input penjualan
  const saleM=(m)=>m.filter(x=>!_isLeader(x));
  const t=teamSel.value;
  if(!t){spSel.innerHTML='<option value="">— pilih team dulu —</option>';return;}
  // If team doesn't exist in TM, default to first team
  if(!TM[t]||!TM[t].m||TM[t].m.length===0){
    // Find first team that has members
    const firstValid=Object.keys(TM).find(k=>TM[k]&&TM[k].m&&TM[k].m.length>0);
    if(firstValid){
      teamSel.value=firstValid;
      spSel.innerHTML=saleM(TM[firstValid].m).map(x=>`<option>${x}</option>`).join('');
    } else {
      spSel.innerHTML='<option value="">No salespeople — add in Admin</option>';
    }
    _restoreSel(spSel,prev);
    return;
  }
  spSel.innerHTML=saleM(TM[t].m).map(x=>`<option>${x}</option>`).join('');
  _restoreSel(spSel,prev);
}
function updateActSP(){
  const teamSel=document.getElementById('aTeam');
  const spSel=document.getElementById('aSP');
  if(!teamSel||!spSel)return;
  const prev=spSel.value;
  const t=teamSel.value;
  if(!t){spSel.innerHTML='<option value="">— pilih team dulu —</option>';return;}
  const actM=(m)=>m.filter(x=>typeof _isActExcluded!=='function'||!_isActExcluded(x));
  if(!TM[t]||!TM[t].m||TM[t].m.length===0){
    const firstValid=Object.keys(TM).find(k=>TM[k]&&TM[k].m&&TM[k].m.length>0);
    if(firstValid){
      teamSel.value=firstValid;
      spSel.innerHTML=actM(TM[firstValid].m).map(x=>`<option>${x}</option>`).join('');
    } else {
      spSel.innerHTML='<option value="">No salespeople — add in Admin</option>';
    }
    _restoreSel(spSel,prev);
    return;
  }
  spSel.innerHTML=actM(TM[t].m).map(x=>`<option>${x}</option>`).join('');
  _restoreSel(spSel,prev);
}

function getActDateKey(){
  const sel=document.getElementById('aDateSel');
  const mode=sel?sel.value:'yesterday';
  if(mode==='today'){return dk(new Date());}
  const d=new Date();d.setDate(d.getDate()-1);return dk(d);
}

function updateActDateLabel(){
  const lbl=document.getElementById('aDateLabel');
  if(!lbl)return;
  const key=getActDateKey();
  const d=new Date(key+'T00:00:00');
  lbl.textContent=d.toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric',year:'numeric'});
}

function initActDate(){
  updateActDateLabel();
}
// ══ PRICE MODE ══
let currentPriceMode='normal';

function updatePriceMode(){
  const prod=document.getElementById('inProd').value;
  const section=document.getElementById('priceSection');
  if(!section)return;
  if(!prod){section.style.display='none';return;}
  section.style.display='block';
  currentPriceMode='normal';
  setPriceMode('normal');
}

function setPriceMode(mode){
  currentPriceMode=mode;
  const prod=document.getElementById('inProd').value;
  const normalDisplay=document.getElementById('normalPriceDisplay');
  const customInput=document.getElementById('customPriceInput');
  const btnNormal=document.getElementById('ptb_normal');
  const btnCustom=document.getElementById('ptb_custom');
  if(!normalDisplay)return;
  if(mode==='normal'){
    normalDisplay.style.display='flex';customInput.style.display='none';
    if(btnNormal)btnNormal.className='price-toggle-btn active-normal';
    if(btnCustom)btnCustom.className='price-toggle-btn';
    if(prod&&P[prod])document.getElementById('normalPriceVal').textContent=fFull(P[prod]);
  } else {
    normalDisplay.style.display='none';customInput.style.display='block';
    if(btnNormal)btnNormal.className='price-toggle-btn';
    if(btnCustom)btnCustom.className='price-toggle-btn active-custom';
    const ci=document.getElementById('inCustom');if(ci)ci.focus();
  }
}

function updateCustomPreview(){
  const custom=parseFloat((document.getElementById('inCustom')||{}).value)||0;
  const units=parseInt((document.getElementById('inUnits')||{}).value)||1;
  const preview=document.getElementById('customPreview');
  if(preview)preview.textContent=custom>0?'Total: '+fFull(custom*units):'';
}

function updatePP(){updatePriceMode();}

// ══ ADD ENTRY ══
function addEntry(){
  try{
    if(window.db&&!window._cfgTeamsLoaded){showToast('Data tim belum dimuat — tunggu sebentar lalu ulangi.','error');return;}
    const team=document.getElementById('inTeam').value;
    const sp=document.getElementById('inSP').value;
    if(!team||!sp){showToast('Pilih team & nama sales dulu!','error');return;}
    const prod=document.getElementById('inProd').value;
    const units=parseInt(document.getElementById('inUnits').value)||1;
    const notes=document.getElementById('inNotes')?document.getElementById('inNotes').value.trim():'';
    const saleType=[...activeSaleTypes];
    const targetKey=getEntryDateKey();

    if(!prod){showToast('Pilih produk dulu!','error');return;}
    if(saleType.length===0){showToast('Pilih status order dulu: Order Complete / Test Drive / Upselling / Cross / Repeat','error');return;}

    // Get price based on mode
    let price=0;
    if(currentPriceMode==='normal'){
      price=P[prod]||0;
    } else {
      price=parseFloat((document.getElementById('inCustom')||{}).value)||0;
      if(!price){showToast('Masukkan custom price!','error');return;}
    }

    const newEntry={team,sp,prod,chats:0,units,price,revenue:price*units,saleType,notes,priceMode:currentPriceMode,ts:Date.now()};
    const existing=allData[targetKey]||[];
    existing.push(newEntry);
    allData[targetKey]=existing;

    // Save to Firebase with feedback (atomic append — never rewrites the whole day)
    if(window.db){
      showToast('Saving...','info');
      _txnAppend('scores',targetKey,newEntry).then(()=>{
        showToast(''+prod+(units>1?' ×'+units:'')+' saved for '+sp+'!','success');
      }).catch(err=>{
        showToast('Save failed — check internet: '+(err.message||''),'error');
        console.error('addEntry Firebase error:',err);
      });
    } else {
      try{localStorage.setItem('hxcs',JSON.stringify({s:allData,a:allActs}));}catch(e){}
      showToast('Saved offline — Firebase not connected','info');
    }

    // Reset form immediately (optimistic UI)
    document.getElementById('inUnits').value='1';
    document.getElementById('inProd').value='';
    if(document.getElementById('inCustom'))document.getElementById('inCustom').value='';
    if(document.getElementById('inNotes'))document.getElementById('inNotes').value='';
    if(document.getElementById('priceSection'))document.getElementById('priceSection').style.display='none';
    if(document.getElementById('customPreview'))document.getElementById('customPreview').textContent='';
    currentPriceMode='normal';
    activeSaleTypes.clear();
    ['upsell','cross','repeat','testdrive','complete'].forEach(t=>{const b=document.getElementById('stb_'+t);if(b)b.className='sale-type-btn';});
    renderAll();
  }catch(err){
    console.error('addEntry error:',err);
    showToast('Error: '+(err.message||'something went wrong'),'error');
  }
}
async function removeEntry(i){
  if(!isT())return;
  const e=gE()[i];
  if(!e)return;
  const what=`${e.sp} — ${e.prod?e.units+'× '+e.prod:(e.chats||0)+' chats'}${e.revenue?' ('+fFull(e.revenue)+')':''}`;
  const ok=await showConfirm('Delete Entry','Delete '+what+'? This cannot be undone.','Delete',true);
  if(!ok)return;
  if(window.db&&e.ts){
    _txnDeleteByTs('scores',gvk(),e.ts).then(()=>{
      allData[gvk()]=(allData[gvk()]||[]).filter(x=>!(x&&x.ts===e.ts));
      renderAll();
      showToast('Entry deleted','success');
    }).catch(()=>showToast('Delete failed — check internet','error'));
  }else{
    const arr=gE();const idx=e.ts?arr.findIndex(x=>x&&x.ts===e.ts):i;
    if(idx>=0){arr.splice(idx,1);sE(arr);}
    renderAll();
  }
}
async function clearToday(){
  if(!isT())return;
  const okClr=await showConfirm('Clear Entries','Clear ALL entries for today?','Clear',true);if(!okClr)return;
  sE([]);sA([]);renderAll();
}

// ══ ATOMIC PER-RECORD WRITES ══
// Adds/deletes merge with SERVER state via transactions, so a stale phone can
// never wipe or resurrect other people's records by rewriting the whole day.
function _txnAppend(node,dateKey,entry){
  return window.db.ref(node+'/'+dateKey).transaction(curr=>{
    if(!curr)return[entry];
    if(Array.isArray(curr)){if(!curr.some(e=>e&&e.ts===entry.ts))curr.push(entry);return curr;}
    curr['k'+entry.ts]=entry;return curr;
  });
}
function _txnDeleteByTs(node,dateKey,ts){
  return window.db.ref(node+'/'+dateKey).transaction(curr=>{
    if(!curr)return curr;
    if(Array.isArray(curr)){const out=curr.filter(e=>!(e&&e.ts===ts));return out.length?out:null;}
    Object.keys(curr).forEach(k=>{if(curr[k]&&curr[k].ts===ts)curr[k]=null;});
    return curr;
  });
}

// ══ SAVE TO SPECIFIC KEY ══
function sE2(key,arr){
  allData[key]=arr;
  if(window.db){
    if(!arr.length)window.db.ref('scores/'+key).remove();
    else window.db.ref('scores/'+key).set(arr).catch(err=>{
      console.error('sE2 save error:',err);
      showToast('Save error — check internet','error');
    });
  } else {
    try{localStorage.setItem('hxcs',JSON.stringify({s:allData,a:allActs}));}catch(e){}
  }
}

// ══ ADD ACTIVITY ══
function addActivity(){
  try{
    const teamEl=document.getElementById('aTeam');
    const spEl=document.getElementById('aSP');
    const chatsEl=document.getElementById('aChats');
    const callsEl=document.getElementById('aCalls');
    const ansEl=document.getElementById('aAns');
    const fupsEl=document.getElementById('aFups');
    const notesEl=document.getElementById('aNotes');

    if(window.db&&!window._cfgTeamsLoaded){showToast('Data tim belum dimuat — tunggu sebentar lalu ulangi.','error');return;}
    if(!teamEl||!spEl||!callsEl||!fupsEl){
      showToast('Form not loaded — please refresh','error');return;
    }

    const team=teamEl.value;
    const sp=spEl.value;

    if(!team||!sp){
      showToast('Please select team and salesperson','error');return;
    }

    // Robust number parsing — strip whitespace and commas
    const parseNum=v=>{const n=parseInt(String(v||'').replace(/[^0-9-]/g,''));return isNaN(n)?0:n;};
    const chats=parseNum((chatsEl||{}).value);
    const calls=parseNum(callsEl.value);
    const ansRaw=String((ansEl||{}).value||'').trim();
    const answered=parseNum(ansRaw);
    const fups=parseNum(fupsEl.value);
    const notes=((notesEl||{}).value||'').trim();

    if(!chats&&!calls&&!fups){
      showToast('Enter at least one: chats, calls, or follow ups','error');return;
    }

    const targetKey=getActDateKey();
    const now=new Date();
    const hour=now.getHours();
    const minute=now.getMinutes();
    const isLate=(hour>14)||(hour===14&&minute>0); // after 2:00 PM

    const arr=allActs[targetKey]||[];
    // call yang diangkat wajib diisi kalau ada call (0 kalau tidak ada yang mengangkat), tidak boleh > call dibuat
    if(ansEl&&ansRaw!==''&&!/^\d+$/.test(ansRaw)){showToast('Calls Answered harus angka (0 kalau tidak ada yang angkat).','error');try{ansEl.focus();}catch(e){}return;}
    if(ansEl&&calls>0&&ansRaw===''){showToast('Isi Calls Answered: berapa call yang diangkat (0 kalau tidak ada).','error');try{ansEl.focus();}catch(e){}return;}
    if(answered<0||answered>calls){showToast('Calls Answered ('+answered+') tidak boleh lebih dari Calls Made ('+calls+').','error');try{ansEl&&ansEl.focus();}catch(e){}return;}
    const newAct={team,sp,chats,calls,answered,fups,notes,ts:Date.now(),isLate};
    if(!ansEl)delete newAct.answered;
    arr.push(newAct);

    allActs[targetKey]=arr;
    if(window.db){
      showToast('Saving...','info');
      _txnAppend('activities',targetKey,newAct).then(()=>{
        const dateLbl=new Date(targetKey+'T00:00:00').toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric'});
        showToast(isLate?'Logged for '+dateLbl+' — LATE (after 2 PM)':'Logged for '+dateLbl,isLate?'info':'success');
      }).catch(err=>{
        showToast('Save failed — check internet: '+(err.message||''),'error');
      });
    } else {
      try{localStorage.setItem('hxcs',JSON.stringify({s:allData,a:allActs}));
        showToast('Saved offline only — Firebase not connected','error');
      }catch(e){
        showToast('Cannot save — storage blocked','error');
      }
    }

    if(chatsEl)chatsEl.value='';
    callsEl.value='';
    if(ansEl)ansEl.value='';
    fupsEl.value='';
    if(notesEl)notesEl.value='';
    renderAll();
  }catch(err){
    console.error('addActivity error:',err);
    showToast('Error: '+(err.message||'something went wrong'),'error');
  }
}
async function removeActivityByDate(dateKey,ts){
  const a=(allActs[dateKey]||[]).find(x=>x&&x.ts===ts);
  const what=a?`${a.sp}'s report (${a.chats||0} chats · ${a.calls||0} calls${typeof a.answered==='number'?' ('+a.answered+' diangkat)':''} · ${a.fups||0} f/up)`:'this activity log';
  const ok=await showConfirm('Delete Activity Log','Delete '+what+'? This cannot be undone.','Delete',true);
  if(!ok)return;
  if(window.db){
    _txnDeleteByTs('activities',dateKey,ts).then(()=>{
      allActs[dateKey]=(allActs[dateKey]||[]).filter(x=>!(x&&x.ts===ts));
      renderAll();
      showToast('Activity log deleted','success');
    }).catch(()=>showToast('Delete failed — check internet','error'));
  }else{
    allActs[dateKey]=(allActs[dateKey]||[]).filter(x=>!(x&&x.ts===ts));
    try{localStorage.setItem('hxcs',JSON.stringify({s:allData,a:allActs}));}catch(e){}
    renderAll();
  }
}
async function removeActivity(i){
  if(!isT())return;
  const a=gA()[i];
  if(!a)return;
  const ok=await showConfirm('Delete Activity Log','Delete this activity log? This cannot be undone.','Delete',true);
  if(!ok)return;
  if(window.db&&a.ts){
    _txnDeleteByTs('activities',gvk(),a.ts).then(()=>{
      allActs[gvk()]=(allActs[gvk()]||[]).filter(x=>!(x&&x.ts===a.ts));
      renderAll();
    }).catch(()=>showToast('Delete failed — check internet','error'));
  }else{
    const arr=gA();const idx=a.ts?arr.findIndex(x=>x&&x.ts===a.ts):i;
    if(idx>=0){arr.splice(idx,1);sA(arr);}
    renderAll();
  }
}

// close rate yang bisa dipercaya: tanpa chat, channel tanpa laporan, atau closing > chat tercatat → "—"
function _rateOk(sp,closes,chats){
  if(!(chats>0)||closes>chats)return false;
  if(typeof _isActExcluded==='function'&&_isActExcluded(sp))return false;
  return true;
}
// ══ AGGREGATORS ══
// tim record yang sudah tidak ada di roster (mis. nama tim lama) → tim sales itu sekarang,
// supaya tabel tim tetap berjumlah sama dengan total di atasnya
function _teamFor(sp,team){
  if(TM[team])return team;
  const k=(typeof rosterKey==='function')?rosterKey(sp,team):null;
  return k?k.slice(k.indexOf('|')+1):team;
}
function aggTeams(entries,acts){
  const t={};
  Object.keys(TM).forEach(k=>t[k]={chats:0,closes:0,revenue:0,calls:0,fups:0});
  entries.forEach(e=>{const tk=_teamFor(e.sp,e.team);if(t[tk]){t[tk].chats+=e.chats||0;t[tk].closes+=e.units||0;t[tk].revenue+=e.revenue||0;}});
  acts.forEach(a=>{const tk=_teamFor(a.sp,a.team);if(t[tk]){t[tk].calls+=a.calls||0;t[tk].fups+=a.fups||0;t[tk].chats+=a.chats||0;_ansAdd(t[tk],a);}});
  return Object.entries(t).map(([n,d])=>({n,...d,rate:d.chats>0?d.closes/d.chats*100:0})).sort((a,b)=>b.revenue-a.revenue);
}
function aggSP(entries,acts){
  const s={};
  // Pre-fill with ALL salespeople from all teams
  Object.entries(TM).forEach(([team,tc])=>{
    tc.m.forEach(sp=>{
      const k=sp+'|'+team;
      s[k]={sp,team,chats:0,closes:0,revenue:0,calls:0,fups:0,prods:{}};
    });
  });
  entries.forEach(e=>{
    const k=e.sp+'|'+e.team;
    if(!s[k])s[k]={sp:e.sp,team:e.team,chats:0,closes:0,revenue:0,calls:0,fups:0,prods:{}};
    s[k].chats+=e.chats;s[k].closes+=e.units;s[k].revenue+=e.revenue;
    if(e.prod){const pp=s[k].prods[e.prod]||(s[k].prods[e.prod]={u:0,r:0});pp.u+=e.units||0;pp.r+=e.revenue||0;}
  });
  acts.forEach(a=>{
    const k=a.sp+'|'+a.team;
    if(!s[k])s[k]={sp:a.sp,team:a.team,chats:0,closes:0,revenue:0,calls:0,fups:0,prods:{}};
    s[k].calls+=a.calls;s[k].fups+=a.fups;s[k].chats+=a.chats;_ansAdd(s[k],a);
  });
  return Object.values(s).filter(d=>!_isHiddenSP(d.sp,d.team,d.revenue)).map(d=>({...d,rate:d.chats>0?d.closes/d.chats*100:0})).sort((a,b)=>b.revenue-a.revenue||b.chats-a.chats);
}
function aggProds(entries){
  const p={};Object.keys(P).forEach(k=>p[k]={count:0,revenue:0});
  entries.forEach(e=>{if(e.prod){if(!p[e.prod])p[e.prod]={count:0,revenue:0};p[e.prod].count+=e.units;p[e.prod].revenue+=e.revenue;}});
  return p;
}
// ══ CALL DIANGKAT (sejak 19 Nov 2026) ══
// Laporan aktivitas punya 2 angka call: calls = call yang DIBUAT, answered = yang DIANGKAT.
// Laporan lama tidak punya "answered" → tidak dihitung ke jumlah/persentase diangkat ("—").
function _ansAdd(g,a){
  if(g&&a&&typeof a.answered==='number'){g.ans=(g.ans||0)+a.answered;g.ansCalls=(g.ansCalls||0)+(a.calls||0);g.ansN=(g.ansN||0)+1;}
  return g;
}
function _ansPct(g){return g&&g.ansN&&g.ansCalls>0?Math.round(g.ans/g.ansCalls*100):null;}
function _ansTxt(g,pct){if(!g||!g.ansN)return '—';const p=_ansPct(g);return pct&&p!=null?g.ans+' ('+p+'%)':String(g.ans);}
function tots(entries,acts){
  const e=entries.reduce((a,x)=>({chats:a.chats+x.chats,closes:a.closes+x.units,revenue:a.revenue+x.revenue}),{chats:0,closes:0,revenue:0});
  const a=acts.reduce((a,x)=>({calls:a.calls+x.calls,fups:a.fups+x.fups}),{calls:0,fups:0});
  const an=acts.reduce((g,x)=>_ansAdd(g,x),{ans:0,ansCalls:0,ansN:0});
  return{...e,...a,...an};
}

// Total revenue across all logged entries in the same calendar month as `vd`
function monthRev(vd){
  const y=vd.getFullYear(),m=vd.getMonth()+1;
  let rev=0;
  Object.keys(allData).forEach(k=>{
    const p=k.split('-');
    if(+p[0]===y&&+p[1]===m)(allData[k]||[]).forEach(e=>{rev+=e.revenue||0;});
  });
  return rev;
}

// ══ ROSTER RESOLVER ══
// RECORD menyimpan tim SAAT ITU; config/teams adalah roster SEKARANG. Orang
// yang pindah tim (kasus nyata: Agatha Agung → REI — omzet Agustus tercatat di
// 'Agung' padahal rosternya 'REI') tidak akan ketemu kalau dicocokkan sp|team
// mentah, jadi kartunya menampilkan Rp 0. Watchlist dan halaman Warning sudah
// punya penyelesaian sendiri; ini versi yang dipakai bersama.
let _rosterIdx=null,_rosterSig='';
function _rosterIndex(){
  const sig=Object.keys(TM).map(t=>t+':'+((TM[t]||{}).m||[]).join(',')).join(';');
  if(_rosterIdx&&_rosterSig===sig)return _rosterIdx;
  const n=s=>String(s==null?'':s).trim().toLowerCase();
  const byKey={},byName={},meta={};
  Object.keys(TM).forEach(t=>((TM[t]||{}).m||[]).forEach(sp=>{
    const k=sp+'|'+t;
    byKey[n(sp)+'|'+n(t)]=k;
    meta[k]={sp,team:t};
    // nama yang dipakai dua tim tidak boleh ditebak → null
    byName[n(sp)]=(byName[n(sp)]===undefined)?k:null;
  }));
  _rosterSig=sig;_rosterIdx={n,byKey,byName,meta};
  return _rosterIdx;
}
// → 'Nama|Tim' menurut roster sekarang, atau null kalau sudah bukan anggota.
// null itu disengaja: Ivan & Rico memang dikeluarkan dari dashboard, jadi
// record lama mereka tetap ada di database tapi tidak berkartu.
function rosterKey(sp,team){
  const ix=_rosterIndex();
  return ix.byKey[ix.n(sp)+'|'+ix.n(team)]||ix.byName[ix.n(sp)]||null;
}
// Agregasi harian per sales, record dipetakan lewat rosterKey.
function aggSPByRoster(entries,acts){
  const ix=_rosterIndex(),out={};
  const put=k=>out[k]||(out[k]={sp:ix.meta[k].sp,team:ix.meta[k].team,
    chats:0,closes:0,revenue:0,calls:0,fups:0,prods:{}});
  Object.keys(ix.meta).forEach(put);
  (entries||[]).forEach(e=>{
    if(!e||typeof e!=='object')return;
    const k=rosterKey(e.sp,e.team); if(!k)return;
    const g=put(k);
    g.chats+=e.chats||0;g.closes+=e.units||0;g.revenue+=e.revenue||0;
    if(e.prod){const p=g.prods[e.prod]||(g.prods[e.prod]={u:0,r:0});
      p.u+=e.units||0;p.r+=e.revenue||0;}
  });
  (acts||[]).forEach(a=>{
    if(!a||typeof a!=='object')return;
    const k=rosterKey(a.sp,a.team); if(!k)return;
    const g=put(k);
    g.calls+=a.calls||0;g.fups+=a.fups||0;g.chats+=a.chats||0;_ansAdd(g,a);
  });
  return out;
}
// Nama sales masuk ke atribut onclick sebagai string JS ber-kutip-satu, jadi
// apostrof pada nama ("O'Brien") akan mematahkan handler-nya kalau tidak di-escape.
function _js(s){
  return String(s==null?'':s).replace(/\\/g,'\\\\').replace(/'/g,"\\'")
    .replace(/"/g,'&quot;').replace(/</g,'&lt;');
}

// ══ SALES YANG SUDAH TIDAK JUALAN ══
// Sudah keluar dari roster DAN tidak ada omzet di periode itu → tidak tampil di
// ranking / daftar sales. Datanya TIDAK dihapus: total tim tetap dihitung dari
// record, dan bulan saat mereka masih ada omzet tetap tampil (riwayat penjualan
// asli jangan sampai hilang dari ranking). Masuk roster lagi = tampil lagi.
//
// wati & rizal resign September 2026. Keduanya TIDAK perlu tanggal khusus:
// aturan "ada omzet = tetap tampil" sudah menahan mereka di bulan-bulan yang
// ada penjualannya (wati Jul/Agu/Sep, rizal Sep) dan melepas mereka begitu
// masuk Oktober karena omzetnya 0. Nama di sini juga jadi pengaman kalau ada
// HP yang rosternya masih basi lalu mengirim laporan aktivitas atas nama
// mereka di bulan berikutnya.
// Koko resign September 2026 (omzet Mei-Sep, tidak ada bulan omzet 0) — sama
// seperti wati & rizal: bulan yang ada penjualannya tetap tampil, hilang mulai Oktober.
const _HIDDEN_SP=['Ivan','gina','elvia','wati','rizal','Koko'];
function _isHiddenSP(sp,team,revenue){
  if((revenue||0)>0)return false;
  const n=String(sp==null?'':sp).trim().toLowerCase();
  if(!_HIDDEN_SP.some(x=>x.toLowerCase()===n))return false;
  return !rosterKey(sp,team);
}

// Aktivitas (chat/call/follow-up) sebulan penuh per sales, untuk rata-rata harian.
function monthActBySP(vd){
  const y=vd.getFullYear(),m=vd.getMonth()+1;
  const map={};
  Object.keys(allActs).forEach(k=>{
    const p=k.split('-');
    if(+p[0]!==y||+p[1]!==m)return;
    (allActs[k]||[]).forEach(a=>{
      if(!a||typeof a!=='object')return;
      const key=rosterKey(a.sp,a.team);
      if(!key)return;
      const g=map[key]||(map[key]={chats:0,calls:0,fups:0});
      g.chats+=a.chats||0;g.calls+=a.calls||0;g.fups+=a.fups||0;_ansAdd(g,a);
      if(typeof a.answered==='number')g.ansFrom=Math.min(g.ansFrom||99,+p[2]);   // "diangkat" baru dicatat sejak 19 Nov 2026
    });
  });
  return map;
}
// Pembagi rata-rata: tanggal 1 s/d HARI INI untuk bulan berjalan (hari tanpa
// laporan tetap dihitung sebagai 0 — itu gunanya, biar kelihatan yang bolong),
// atau seluruh hari bulan itu kalau melihat bulan lampau.
function monthDaysElapsed(vd){
  const now=new Date();
  if(vd.getFullYear()===now.getFullYear()&&vd.getMonth()===now.getMonth())return now.getDate();
  return new Date(vd.getFullYear(),vd.getMonth()+1,0).getDate();
}

// Omset LIVE per sales untuk bulan yang sedang dilihat (bukan per hari).
// Dipakai halaman Salespeople: kartu menampilkan total bulan berjalan.
function monthRevBySP(vd){
  const y=vd.getFullYear(),m=vd.getMonth()+1;
  const map={};
  Object.keys(allData).forEach(k=>{
    const p=k.split('-');
    if(+p[0]!==y||+p[1]!==m)return;
    (allData[k]||[]).forEach(e=>{
      if(!e||typeof e!=='object')return;
      const key=rosterKey(e.sp,e.team);
      if(!key)return;
      map[key]=(map[key]||0)+(e.revenue||0);
    });
  });
  return map;
}

// ══ RENDER ALL ══
function renderAll(){
  const entries=gE(),acts=gA();
  const T=tots(entries,acts);
  const rate=T.chats>0?(T.closes/T.chats*100).toFixed(1):0;
  const spCnt=new Set(entries.map(e=>e.sp+'|'+e.team)).size||1;

  // KPIs — Closes | Revenue (calls/fups/rate removed from main dashboard)
  document.getElementById('K1').textContent=T.closes;
  document.getElementById('K2').textContent=fRp(T.revenue);
  document.getElementById('K1c').textContent=T.closes+' unit'+(T.closes!==1?'s':'')+' sold';
  document.getElementById('K2c').textContent=fFull(T.revenue);

  // Goal
  // % ASLI di teks (Rp189,7jt dari target Rp150jt = 126%, bukan 100%);
  // hanya lebar batangnya yang mentok di 100%.
  // Belum tembus target tidak pernah tampil 100% (99,6% → 99%): event 'goal'
  // 100% di fx-core baru menyala saat omzet benar-benar >= target.
  const pct=TR>0?(T.revenue<TR?Math.min(99,Math.round(T.revenue/TR*100)):Math.round(T.revenue/TR*100)):0;
  document.getElementById('goalFill').style.width=Math.min(100,pct)+'%';
  document.getElementById('goalPct').textContent=pct+'%';
  document.getElementById('totalRev').textContent=fFull(T.revenue);

  // GIANT LIVE OMSET — total revenue for the viewed month, live
  const vd=od(vOff);
  const mRev=monthRev(vd);
  const lo=document.getElementById('liveOmsetBig');
  if(lo)lo.textContent=fFull(mRev);
  const los=document.getElementById('liveOmsetSub');
  if(los)los.textContent=vd.toLocaleDateString('en-US',{month:'long',year:'numeric'})+' · live total omset';

  // History
  renderHist();

  // TEAM TABLE
  const teams=aggTeams(entries,acts);
  document.getElementById('tTeam').innerHTML=teams.length===0
    ?'<tr class="erow"><td colspan="6">No data yet — log entries below </td></tr>'
    :teams.map((t,i)=>{
      const tc=TM[t.n]||{c:'#888',bg:'#111',e:'',m:[]};
      return`<tr data-k="team:${_htmlEsc(t.n)}">
        <td><span class="rnk ${rcl(i,t.revenue>0)}">${md(i)}</span></td>
        <td><div class="tcell">${teamTav(t.n,tc)}<div class="tn">${t.n}</div></div></td>
        <td><span style="font-size:9px;color:#6060a0;font-family:'DM Mono',monospace">${tc.m.join(' · ')}</span></td>
        <td><span class="nb">${t.chats}</span></td>
        <td><span class="nb">${t.closes}</span></td>
        <td><span class="rc">${fFull(t.revenue)}</span></td>
      </tr>`;
    }).join('');

  // SP TABLE — show all SPs always (sorted by revenue)
  const sps=aggSP(entries,acts);
  document.getElementById('tSP').innerHTML=sps.length===0
    ?'<tr class="erow"><td colspan="5">No salespeople configured</td></tr>'
    :sps.map((s,i)=>{
      const tc=TM[s.team]||{c:'#888'};
      const isEmpty=s.chats===0&&s.closes===0&&s.calls===0&&s.fups===0;
      return`<tr data-k="${_htmlEsc(s.sp+'|'+s.team)}" onclick="openSPModal('${_js(s.sp)}','${_js(s.team)}')" style="${isEmpty?'opacity:0.5':''}">
        <td><span class="rnk ${rcl(i,s.revenue>0)}">${md(i)}</span></td>
        <td><div class="tcell"><div class="tav" style="background:rgba(0,0,0,0.4);color:${tc.c};font-size:13px">${String(s.sp||'?')[0].toUpperCase()}</div><div><div class="tn">${s.sp}</div><div class="tm">Team ${s.team}</div></div></div></td>
        <td><span class="nb">${s.chats}</span></td>
        <td><span class="nb">${s.closes}</span></td>
        <td><span class="rc">${fFull(s.revenue)}</span></td>
      </tr>`;
    }).join('');

  // PRODUCT GRID
  const prods=aggProds(entries);
  document.getElementById('prodGrid').innerHTML=Object.entries(prods).map(([name,d])=>`
    <div class="pi ${d.count>0?'hs':''}">
      <div class="pi-n">${name}</div>
      <div class="pi-c">${d.count}</div>
      <div class="pi-r">${d.revenue>0?fFull(d.revenue):'—'}</div>
    </div>`).join('');

  // ENTRY LOG
  const log=document.getElementById('entryLog');
  if(!entries.length){log.innerHTML='<div style="color:#333350;font-size:11px;font-family:\'DM Mono\',monospace;padding:5px 0;">No entries yet.</div>';}
  else{log.innerHTML=[...entries].reverse().map((e,ri)=>{
    const i=entries.length-1-ri;
    const tc=TM[e.team]||{c:'#888'};
    return`<div class="ei">
      <span class="en" style="color:${tc.c}">${e.sp}</span>
      <span class="et">${e.team}</span>
      ${e.chats?`<span class="et" style="color:#448aff">${e.chats}</span>`:''}
      ${e.prod?`<span class="et" style="color:#00e676">${e.units}×${e.prod}</span>`:''}
      ${e.priceMode==='custom'?'<span class="et" style="color:#ff6b1a">Custom</span>':''}
      ${e.customer?`<span class="et" style="color:#e8e8f8">${String(e.customer).replace(/&/g,'&amp;').replace(/</g,'&lt;')}${e.spv&&e.spv!=='Tanpa SPV'?' · SPV '+String(e.spv).replace(/&/g,'&amp;').replace(/</g,'&lt;'):''}</span>`:''}
      ${(Array.isArray(e.saleType)?e.saleType:e.saleType?[e.saleType]:[]).map(t=>t==='upsell'?'<span class="sale-type-tag tag-upsell">Upsell</span>':t==='cross'?'<span class="sale-type-tag tag-cross">Cross</span>':t==='repeat'?'<span class="sale-type-tag tag-repeat">Repeat</span>':t==='testdrive'?'<span class="sale-type-tag tag-testdrive">Test Drive</span>':t==='complete'?'<span class="sale-type-tag tag-complete">'+(e.src==='closing'?'Langsung Order':'Complete')+'</span>':'').join('')}
      ${e.revenue?`<span class="et" style="color:#f5c518">${fFull(e.revenue)}</span>`:''}
      ${isT()?`<span class="ed" onclick="removeEntry(${i})">✕</span>`:''}
    </div>`;
  }).join('');}

  // LEADERBOARD
  // "N chats · X% rate" hanya kalau laporan aktivitas hari itu sudah ada.
  // Aktivitas baru dilaporkan BESOKNYA, jadi sepanjang hari ini isinya selalu
  // "0 chats · 0.0% rate". Tanpa laporan → kapan order terakhirnya hari itu:
  // "baru saja" / "12 mnt lalu" / "terakhir 09:41".
  const top6=aggSP(entries,acts).slice(0,6);
  const _actK=new Set(acts.filter(a=>a&&typeof a==='object').map(a=>a.sp+'|'+a.team));
  const _dayK=gvk(),_live=isT();
  document.getElementById('lb').innerHTML=top6.length===0
    ?'<div style="color:#333350;font-size:11px;font-family:\'DM Mono\',monospace;">Log entries to see rankings.</div>'
    :top6.map((s,i)=>{
      const k=s.sp+'|'+s.team;
      let sub,right;
      if(_actK.has(k)||s.chats>0){
        sub=`Team ${s.team} · ${s.closes}x · ${s.chats} chats`;
        right=`<div class="lbr2">${!_rateOk(s.sp,s.closes,s.chats)?'— rate':s.rate.toFixed(1)+'% rate'}</div>`;
      }else{
        const ts=_lastSaleTs(entries,s.sp,s.team,_dayK);
        sub=`Team ${s.team} · ${s.closes}x`;
        right=`<div class="lbr2"${ts&&_live?' data-ago="'+ts+'"':''}>${_agoTxt(ts,_live)}</div>`;
      }
      return`
      <div class="lbi" data-k="${_htmlEsc(k)}" onclick="openSPModal('${_js(s.sp)}','${_js(s.team)}')">
        <div class="lbr ${rcl(i,s.revenue>0)}">${md(i)}</div>
        <div class="lbin">
          <div class="lbn">${s.sp}</div>
          <div class="lbt">${sub}</div>
        </div>
        <div>
          <div class="lbs">${fFull(s.revenue)}</div>
          ${right}
        </div>
      </div>`;}).join('');
  _agoRefresh();

  // ACTIVITY LOG
  renderActLog(acts);

  // SP GRID
  renderSPGrid(entries,acts);

  // NOT REPORTED (if on activity page)
  renderNotReported();

  // modal yang sedang terbuka ikut diperbarui, jangan dibiarkan basi
  if(typeof _spMoRepaint==='function')_spMoRepaint();
}

// ══ ACTIVITY LOG ══
function renderActLog(acts){
  const log=document.getElementById('actLog');

  // Gather last 7 days of activity for display
  const allActEntries=[];
  for(let i=-6;i<=0;i++){
    const k=dk(od(i));
    const dayActs=allActs[k]||[];
    dayActs.forEach(a=>allActEntries.push({...a,dateKey:k}));
  }

  if(!allActEntries.length){
    log.innerHTML='<div style="color:#333350;font-size:11px;font-family:\'DM Mono\',monospace;padding:16px;text-align:center;">No activity in last 7 days.</div>';
    return;
  }

  // Group by date (newest first), then by team (alphabetical)
  const byDate={};
  allActEntries.forEach(a=>{
    if(!byDate[a.dateKey])byDate[a.dateKey]={};
    if(!byDate[a.dateKey][a.team])byDate[a.dateKey][a.team]=[];
    byDate[a.dateKey][a.team].push(a);
  });

  const sortedDates=Object.keys(byDate).sort().reverse();
  // Define team order matching navigation
  const teamOrder=_TEAM_ORDER;

  log.innerHTML=sortedDates.map(dateKey=>{
    const dateD=new Date(dateKey+'T00:00:00');
    const dateStr=dateD.toLocaleDateString('en-US',{weekday:'long',month:'short',day:'numeric',year:'numeric'});
    const teams=byDate[dateKey];
    // Get teams present, sort by team order
    const teamsPresent=Object.keys(teams).sort((a,b)=>{
      const ai=teamOrder.indexOf(a);const bi=teamOrder.indexOf(b);
      return (ai===-1?99:ai)-(bi===-1?99:bi);
    });
    // Daily totals
    const dayEntries=teamsPresent.flatMap(t=>teams[t]);
    const dayTotals={
      chats:dayEntries.reduce((s,a)=>s+(a.chats||0),0),
      calls:dayEntries.reduce((s,a)=>s+(a.calls||0),0),
      fups:dayEntries.reduce((s,a)=>s+(a.fups||0),0),
    };

    const dateHeader=`<div class="alog-date-hdr">
      <div class="alog-date-lbl">${dateStr}</div>
      <div class="alog-date-tot">
        <span style="color:#f5c518">${dayTotals.chats}</span>
        <span style="color:#448aff">${dayTotals.calls}</span>
        <span style="color:#5ac8fa" title="call diangkat">${_ansTxt(dayEntries.reduce((g,x)=>_ansAdd(g,x),{}))}</span>
        <span style="color:#ff6b1a">${dayTotals.fups}</span>
      </div>
    </div>`;

    const teamSections=teamsPresent.map(team=>{
      const tc=TM[team]||{c:'#888',bg:'#161624',e:''};
      const entries=teams[team].slice().sort((a,b)=>b.ts-a.ts);
      const teamTotals={
        chats:entries.reduce((s,a)=>s+(a.chats||0),0),
        calls:entries.reduce((s,a)=>s+(a.calls||0),0),
        fups:entries.reduce((s,a)=>s+(a.fups||0),0),
      };
      const teamHeader=`<div class="alog-team-hdr" style="border-left:3px solid ${tc.c}">
        <div class="alog-team-name" style="color:${tc.c}">${teamChip(team)}${team}</div>
        <div class="alog-team-tot">
          <span style="color:#f5c518">${teamTotals.chats}c</span> ·
          <span style="color:#448aff">${teamTotals.calls} calls</span> ·
          <span style="color:#5ac8fa">${_ansTxt(entries.reduce((g,x)=>_ansAdd(g,x),{}))} angkat</span> ·
          <span style="color:#ff6b1a">${teamTotals.fups}f</span>
        </div>
      </div>`;
      const rows=entries.map(a=>{
        const lateBadge=a.isLate?'<span style="font-family:\'DM Mono\',monospace;font-size:9px;background:rgba(255,107,26,0.15);color:#ff6b1a;border:1px solid rgba(255,107,26,0.3);padding:1px 5px;border-radius:4px;letter-spacing:1px;flex-shrink:0">LATE</span>':'';
        return `<div class="ar" style="grid-template-columns:1fr .5fr .5fr .5fr .5fr 1fr auto">
          <div><span class="asn" style="color:${tc.c}">${a.sp}</span></div>
          <div class="av" style="color:#f5c518">${a.chats||0}</div>
          <div class="av" style="color:#448aff">${a.calls}</div>
          <div class="av av-ans${typeof a.answered==='number'?' has':''}" style="color:#5ac8fa">${typeof a.answered==='number'?a.answered:'—'}</div>
          <div class="av" style="color:#ff6b1a">${a.fups}</div>
          <div style="font-size:10px;color:#6060a0;font-family:'Space Mono',monospace;display:flex;align-items:center;gap:4px;">${_htmlEsc(a.notes||'—')} ${lateBadge}</div>
          <div><span class="ed" onclick="removeActivityByDate('${a.dateKey}',${a.ts})">✕</span></div>
        </div>`;
      }).join('');
      return teamHeader+rows;
    }).join('');

    return dateHeader+teamSections;
  }).join('');
}

// ══ SP GRID — Grouped by team ══
function renderSPGrid(entries,acts){
  // lewat rosterKey, supaya yang pindah tim tidak kehilangan angkanya
  const spMap=aggSPByRoster(entries,acts);

  // OMSET LIVE BULAN INI per sales (kartu pakai ini, bukan omset harian)
  const _vd=od(vOff);
  const moRev=monthRevBySP(_vd);
  const moAct=monthActBySP(_vd);
  const moDays=monthDaysElapsed(_vd);
  const moLbl='OMSET '+_vd.toLocaleDateString('id-ID',{month:'long'}).toUpperCase();
  const avg=n=>moDays>0?(n/moDays).toFixed(1):'0.0';
  const _lblHari=vOff===0?'hari ini':_vd.toLocaleDateString('id-ID',{day:'numeric',month:'short'});
  const note=document.getElementById('spGridNote');
  if(note)note.textContent='Rata-rata harian dihitung 1–'+moDays+' '+
    _vd.toLocaleDateString('id-ID',{month:'long'})+' ('+moDays+' hari) · omset = total bulan berjalan';

  const teamOrder=_TEAM_ORDER;
  const teams=Object.keys(TM).sort((a,b)=>{
    const ai=teamOrder.indexOf(a);const bi=teamOrder.indexOf(b);
    return (ai===-1?99:ai)-(bi===-1?99:bi);
  });

  const html=teams.map(tn=>{
    const tc=TM[tn];
    if(!tc||!tc.m||tc.m.length===0)return '';

    // Team totals
    const teamTotals={chats:0,calls:0,fups:0,closes:0,revenue:0,moRevenue:0,moChats:0,moCalls:0,moFups:0};
    tc.m.forEach(sp=>{
      const s=spMap[sp+'|'+tn]||{};
      teamTotals.chats+=s.chats||0;
      teamTotals.calls+=s.calls||0;
      teamTotals.fups+=s.fups||0;
      teamTotals.closes+=s.closes||0;
      teamTotals.revenue+=s.revenue||0;
      teamTotals.moRevenue+=moRev[sp+'|'+tn]||0;
      const ma=moAct[sp+'|'+tn];
      if(ma){teamTotals.moChats+=ma.chats;teamTotals.moCalls+=ma.calls;teamTotals.moFups+=ma.fups;}
    });

    const teamHeader=`<div class="spg-team-hdr" style="border-left:4px solid ${tc.c}">
      <div class="spg-team-name" style="color:${tc.c}">${teamChip(tn)}Team ${tn}</div>
      <div class="spg-team-stats">
        <span style="color:#f5c518">${avg(teamTotals.moChats)}/hari</span>
        <span style="color:#448aff">${avg(teamTotals.moCalls)}/hari</span>
        <span style="color:#ff6b1a">${avg(teamTotals.moFups)}/hari</span>
        <span style="color:#6060a0;font-size:9px;letter-spacing:1px;align-self:center">${moLbl}</span>
        <span style="color:white;font-weight:800">${fFull(teamTotals.moRevenue)}</span>
      </div>
    </div>`;

    const cards=tc.m.map(sp=>{
      const s=spMap[sp+'|'+tn]||{chats:0,closes:0,revenue:0,calls:0,fups:0};
      return`<div class="spc" data-k="${_htmlEsc(sp+'|'+tn)}" onclick="openSPMonth('${_js(sp)}','${_js(tn)}')">
        <div class="spc-bar" style="background:${tc.c}"></div>
        <div class="spc-av" style="background:${tc.bg};color:${tc.c}">${sp[0].toUpperCase()}</div>
        <div class="spc-name">${sp}</div>
        <div class="spc-team">${teamChip(tn)}Team ${tn}</div>
        ${(()=>{
          const ma=moAct[sp+'|'+tn]||{chats:0,calls:0,fups:0};
          // channel marketplace tidak wajib lapor call/FU → tampilkan "—", bukan 0.0
          const v=n=>_isActExcluded(sp)?'—':avg(n);
          return `<div class="spc-row"><span class="spc-rl">Chat / hari</span><span class="spc-rv">${v(ma.chats)}</span></div>
        <div class="spc-row"><span class="spc-rl">Call / hari</span><span class="spc-rv">${v(ma.calls)}</span></div>
        <div class="spc-row"><span class="spc-rl">Diangkat / hari</span><span class="spc-rv" style="color:#5ac8fa">${(typeof _isActExcluded==='function'&&_isActExcluded(sp))||!ma.ansN?'—':(moDays>0?(ma.ans/Math.max(1,moDays-(ma.ansFrom||1)+1)).toFixed(1):'0.0')+(_ansPct(ma)!=null?' ('+_ansPct(ma)+'%)':'')}</span></div>
        <div class="spc-row"><span class="spc-rl">Follow Up / hari</span><span class="spc-rv">${v(ma.fups)}</span></div>`;
        })()}
        <div class="spc-rev-lbl"><span class="live-dot"></span>${moLbl}</div>
        <div class="spc-rev">${fFull(moRev[sp+'|'+tn]||0)}</div>
        <div class="spc-rev-sub">${_lblHari} ${fFull(s.revenue)}</div>
      </div>`;
    }).join('');

    return teamHeader+`<div class="sp-grid">${cards}</div>`;
  }).join('');

  document.getElementById('spGrid').innerHTML=html;
}

// ══ SP MODAL ══
// Modal yang sama dipakai dua halaman dengan CAKUPAN WAKTU BERBEDA:
//   • Dashboard (tabel SP & leaderboard) → angka SATU HARI yang sedang dilihat
//   • Salespeople (kartu)                → angka SATU BULAN berjalan
// Dulu dua-duanya membaca gE()/gA() alias data satu hari, padahal kartu
// Salespeople menampilkan total bulan — jadi omset di modal ≠ omset di kartu,
// dan chat/call/FU tampil 0 kalau laporan hari itu belum masuk. Sekarang tiap
// pemanggil membawa cakupannya sendiri, dan judul modal SELALU menyebut
// periodenya supaya angkanya tidak pernah ambigu.

/* Closing + produk sebulan per sales. Sengaja disusun dari allData dengan pola
   yang sama seperti monthRevBySP, supaya modal dan kartu tidak mungkin beda. */
function monthProdBySP(vd){
  const y=vd.getFullYear(),m=vd.getMonth()+1;
  const map={};
  Object.keys(allData).forEach(k=>{
    const p=k.split('-');
    if(+p[0]!==y||+p[1]!==m)return;
    (allData[k]||[]).forEach(e=>{
      if(!e||typeof e!=='object')return;
      const key=rosterKey(e.sp,e.team);
      if(!key)return;
      const g=map[key]||(map[key]={closes:0,prods:{}});
      g.closes+=e.units||0;
      if(e.prod){const pp=g.prods[e.prod]||(g.prods[e.prod]={u:0,r:0});pp.u+=e.units||0;pp.r+=e.revenue||0;}
    });
  });
  return map;
}

/* Menggambar isi modal dari data yang sudah dinormalkan pemanggilnya. */
function _spModalPaint(sp,team,d,reopen){
  // Modal yang terbuka dulu membeku: data baru masuk dari Firebase, kartu di
  // belakangnya ikut berubah, isi modal tidak. Simpan cara menggambar ulangnya.
  window._spMoReopen=reopen||null;
  const tc=TM[team]||{c:'#888',bg:'#111',e:'',m:[]};
  const av=document.getElementById('mAv');
  av.textContent=String(sp||'?')[0].toUpperCase();
  av.style.background=tc.bg;av.style.color=tc.c;
  document.getElementById('mName').textContent=sp;
  document.getElementById('mTeam').innerHTML=teamChip(team)+_htmlEsc('Team '+team+' · '+d.period);

  // channel marketplace tidak wajib lapor chat/call/FU → tampilkan "—", bukan 0 palsu
  const excl=(typeof _isActExcluded==='function')&&_isActExcluded(sp);
  const n=v=>excl?'—':String(v);
  const s=t=>t?'<div class="mksub">'+t+'</div>':'';
  // tanpa chat, close rate tidak punya penyebut — "0%" itu menyesatkan
  const rate=(!excl&&_rateOk(sp,d.closes,d.chats))?(d.closes/d.chats*100).toFixed(1)+'%':'—';

  document.getElementById('mKPIs').innerHTML=
    '<div class="mk"><div class="mkl">Omset / Revenue</div><div class="mkv go" style="font-size:20px">'+fFull(d.revenue)+'</div>'+s(d.sub.rev)+'</div>'+
    '<div class="mk"><div class="mkl">Chat Masuk</div><div class="mkv">'+n(d.chats)+'</div>'+s(excl?'':d.sub.chat)+'</div>'+
    '<div class="mk"><div class="mkl">Calls / Telepon</div><div class="mkv bl">'+n(d.calls)+'</div>'+s(excl?'':[d.ansN?'<span style="color:#5ac8fa">'+d.ans+' diangkat'+(_ansPct(d)!=null?' ('+_ansPct(d)+'%)':'')+'</span>':'',d.sub.call].filter(Boolean).join(' · '))+'</div>'+
    '<div class="mk"><div class="mkl">Follow Up</div><div class="mkv or">'+n(d.fups)+'</div>'+s(excl?'':d.sub.fup)+'</div>'+
    '<div class="mk"><div class="mkl">Closes</div><div class="mkv gr">'+(d.closes||0)+'</div>'+s(d.sub.close)+'</div>'+
    '<div class="mk"><div class="mkl">Close Rate</div><div class="mkv">'+rate+'</div>'+s(d.sub.rate)+'</div>';

  const prods=Object.entries(d.prods||{}).sort((a,b)=>b[1].r-a[1].r);
  document.getElementById('mProds').innerHTML=prods.length===0
    ?'<div style="color:#333350;font-size:11px;font-family:\'DM Mono\',monospace;padding:6px 0;">'+d.empty+'</div>'
    :prods.map(([prod,x])=>
      '<div class="mpr">'+
        '<div><div class="mpn">'+prod+'</div><div class="mpd">'+x.u+' unit × Rp '+fRp(x.u?Math.round(x.r/x.u):0)+'</div></div>'+
        '<div class="mpr-r">'+fFull(x.r)+'</div>'+
      '</div>').join('');

  document.getElementById('spMo').style.display='flex';
  // buka selalu dari atas — kalau tidak, modal berikutnya muncul ter-scroll
  // melewati nama orangnya dan terbaca seperti data orang lain
  const box=document.querySelector('#spMo .mbox');
  if(box)box.scrollTop=0;
}

/* Gambar ulang modal yang sedang terbuka setelah data live berubah. */
function _spMoRepaint(){
  const mo=document.getElementById('spMo');
  if(!mo||mo.style.display!=='flex')return;
  if(typeof window._spMoReopen==='function')window._spMoReopen();
}

/* Dashboard → angka HARI yang sedang dilihat. */
function openSPModal(sp,team){
  const vd=od(vOff);
  // Baris tabel SP & leaderboard Dashboard dibangun oleh aggSP yang kuncinya
  // MENTAH (sp|team sesuai record). Modal ini sempat mencari di aggSPByRoster
  // yang kuncinya roster SEKARANG dan membuang record orang non-roster, jadi
  // kuncinya tidak ketemu: barisnya ada angkanya, modalnya Rp 0 (mis. wati
  // 5 Sep: baris Rp 2.750.000, modal Rp 0). Untuk orang yang pindah tim, dua
  // barisnya malah tertukar (Agatha 13 Agu: baris Agung Rp 1.750.000 -> modal
  // Rp 0, baris REI Rp 0 -> modal Rp 1.750.000).
  // Tampilan HARI kini memakai kunci mentah dari ujung ke ujung, jadi baris
  // dan modal tidak mungkin berbeda. Penyelesaian roster tetap dipakai di
  // tampilan BULAN (kartu Salespeople & ranking Monthly Recap) yang memang
  // ber-kunci roster.
  const s=aggSP(gE(),gA()).find(x=>x.sp===sp&&x.team===team)
        ||{chats:0,closes:0,revenue:0,calls:0,fups:0,prods:{}};
  _spModalPaint(sp,team,{
    period:vd.toLocaleDateString('id-ID',{day:'numeric',month:'long',year:'numeric'}),
    revenue:s.revenue,chats:s.chats,calls:s.calls,ans:s.ans,ansCalls:s.ansCalls,ansN:s.ansN,fups:s.fups,closes:s.closes,prods:s.prods,
    sub:{rev:'',chat:'',call:'',fup:'',close:'',rate:'close ÷ chat'},
    empty:'Belum ada closing di tanggal ini.'
  },function(){openSPModal(sp,team);});
}

/* Salespeople → angka BULAN berjalan, sumbernya sama persis dengan kartunya. */
function openSPMonth(sp,team){
  const vd=od(vOff),key=sp+'|'+team;
  const rev=monthRevBySP(vd)[key]||0;
  const a=monthActBySP(vd)[key]||{chats:0,calls:0,fups:0};
  const p=monthProdBySP(vd)[key]||{closes:0,prods:{}};
  const hari=monthDaysElapsed(vd);
  const per=v=>hari>0?(v/hari).toFixed(1)+' / hari':'';
  const dayAgg=aggSPByRoster(gE(),gA())[key];
  const hariIni=(dayAgg&&dayAgg.revenue)||0;
  // vOff!==0 berarti sedang melihat hari lampau — jangan sebut "hari ini"
  const lblHari=vOff===0?'hari ini':vd.toLocaleDateString('id-ID',{day:'numeric',month:'short'});
  _spModalPaint(sp,team,{
    period:vd.toLocaleDateString('id-ID',{month:'long',year:'numeric'}),
    revenue:rev,chats:a.chats,calls:a.calls,ans:a.ans,ansCalls:a.ansCalls,ansN:a.ansN,fups:a.fups,closes:p.closes,prods:p.prods,
    sub:{rev:lblHari+' '+fFull(hariIni),chat:per(a.chats),call:per(a.calls),fup:per(a.fups),
         close:'dalam '+hari+' hari',rate:'close ÷ chat'},
    empty:'Belum ada closing bulan ini.'
  },function(){openSPMonth(sp,team);});
}
function closeSPMo(e){if(!e||e.target===document.getElementById('spMo'))document.getElementById('spMo').style.display='none';}

// ══ TABS ══
function switchTab(tab,el){
  document.querySelectorAll('.tab').forEach(t=>t.classList.remove('active'));
  el.classList.add('active');
  document.getElementById('vTeam').style.display=tab==='team'?'':'none';
  document.getElementById('vSP').style.display=tab==='sp'?'':'none';
  document.getElementById('vProd').style.display=tab==='product'?'':'none';
}

// ══ WHATSAPP ══
function buildWA(){
  const entries=gE(),acts=gA();
  const T=tots(entries,acts);
  const vd=od(vOff);
  const ds=vd.toLocaleDateString('id-ID',{weekday:'long',year:'numeric',month:'long',day:'numeric'});
  // Chat sekarang dilaporkan lewat activities (bukan di record order), jadi
  // dijumlah dari keduanya — sama seperti baris TEAM RANKING di bawah. Target
  // chat dari config (TC), bukan angka 160 lama.
  const chats=(+T.chats||0)+acts.reduce((s,a)=>s+((a&&+a.chats)||0),0);
  const rate=chats>0?(T.closes/chats*100).toFixed(1):0;
  // di bawah target tidak pernah tampil 100% (241/242 dibulatkan jadi 100%)
  const cp=TC>0?(chats<TC?Math.min(99,Math.round(chats/TC*100)):Math.round(chats/TC*100)):0;
  let txt='*HURRICANE XCS — DAILY REPORT*\n━━━━━━━━━━━━━━━━━━━━━━\n';
  txt+=`${ds}\n\n*SUMMARY*\n`;
  txt+=`Chats : ${chats}/${TC} (${cp}%)\nCloses : ${T.closes} units\nCalls : ${T.calls}${T.ansN?' (diangkat '+T.ans+')':''}\nFollow Up : ${T.fups}\nClose Rate : ${rate}%\nRevenue : ${fFull(T.revenue)}\n\n`;
  txt+='*TEAM RANKING*\n';
  const teams=aggTeams(entries,acts).filter(t=>t.chats>0||t.closes>0||t.calls>0);
  if(!teams.length)txt+='No data.\n';
  else teams.forEach((t,i)=>{txt+=`${i+1}. *${t.n}* — ${t.chats}c · ${t.calls} calls${t.ansN?' ('+t.ans+' angkat)':''} · ${t.closes}x · ${fFull(t.revenue)}\n`;});
  txt+='\n*TOP 5 SALESPEOPLE*\n';
  // seller tanpa order/aktivitas sama sekali tidak dicetak sebagai 'Top 5'
  const sps=aggSP(entries,acts).filter(s=>s.closes>0||s.revenue>0||s.chats>0||s.calls>0).slice(0,5);
  if(!sps.length)txt+='No data.\n';
  else sps.forEach((s,i)=>{txt+=`${i+1}. ${s.sp} (${s.team}) — ${s.closes}x · ${fFull(s.revenue)}\n`;});
  txt+='\n━━━━━━━━━━━━━━━━━━━━━━\n';
  txt+=chats>=TC?'TARGET REACHED! Great work team!':'Keep pushing — '+(TC-chats)+' chat'+(TC-chats===1?'':'s')+' to go!';
  txt+='\n_Hurricane XCS Performance System_';
  return txt;
}
function openWA(){document.getElementById('waPre').textContent=buildWA();document.getElementById('waMo').style.display='flex';}
function closeWAMo(e){if(!e||e.target===document.getElementById('waMo'))document.getElementById('waMo').style.display='none';}
function copyWAText(){
  const txt=buildWA();
  if(navigator.clipboard){navigator.clipboard.writeText(txt).then(()=>showToast('Copied!','success'));}
  else{const ta=document.createElement('textarea');ta.value=txt;document.body.appendChild(ta);ta.select();document.execCommand('copy');document.body.removeChild(ta);showToast('Copied!','success');}
}
function sendWA(){window.open('https://wa.me/?text='+encodeURIComponent(buildWA()),'_blank');}

// ══ MONTHLY RECAP ══
let mYear=new Date().getFullYear();
let mMonth=new Date().getMonth(); // 0-indexed

function prevMonth(){
  mMonth--;
  if(mMonth<0){mMonth=11;mYear--;}
  renderMonthly();
}
function nextMonth(){
  const now=new Date();
  if(mYear>now.getFullYear()||(mYear===now.getFullYear()&&mMonth>=now.getMonth()))return;
  mMonth++;
  if(mMonth>11){mMonth=0;mYear++;}
  renderMonthly();
}

function getDaysInMonth(y,m){return new Date(y,m+1,0).getDate();}
function fMonthName(y,m){return new Date(y,m,1).toLocaleDateString('en-US',{month:'long',year:'numeric'});}
function fDateLabel(d){return new Date(d+'T00:00:00').toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric'});}

function renderMonthly(){
  document.getElementById('monthLabel').textContent=fMonthName(mYear,mMonth);

  // Build list of all days in month
  const days=getDaysInMonth(mYear,mMonth);
  const dayKeys=[];
  for(let d=1;d<=days;d++){
    const dt=new Date(mYear,mMonth,d);
    dayKeys.push(dk(dt));
  }

  // Aggregate all data for the month
  let totalChats=0,totalCloses=0,totalRev=0,totalCalls=0,totalFups=0;const mAns={};
  const teamTotals={};
  const spTotals={};
  const prodTotals={};
  const dayData=[];
  let bestRev=0,bestDate='';
  let activeDays=0;

  Object.keys(TM).forEach(k=>teamTotals[k]={chats:0,closes:0,revenue:0,calls:0,fups:0});
  Object.keys(P).forEach(k=>prodTotals[k]={count:0,revenue:0});
  // Keep the monthly ranking roster-complete, including salespeople with no logs or omset.
  Object.entries(TM).forEach(([team,config])=>{
    (config.m||[]).forEach(sp=>{
      const sk=sp+'|'+team;
      if(!spTotals[sk])spTotals[sk]={sp,team,chats:0,closes:0,revenue:0,calls:0,fups:0,prods:{}};
    });
  });

  dayKeys.forEach(k=>{
    const entries=allData[k]||[];
    const acts=allActs[k]||[];
    if(!entries.length&&!acts.length){dayData.push({k,chats:0,closes:0,rev:0,topSP:'—'});return;}

    activeDays++;
    let dayChats=0,dayCloses=0,dayRev=0;
    const daySPMap={};

    entries.forEach(e=>{
      dayChats+=e.chats; dayCloses+=e.units; dayRev+=e.revenue;
      totalChats+=e.chats; totalCloses+=e.units; totalRev+=e.revenue;
      {const tk=_teamFor(e.sp,e.team);if(teamTotals[tk]){teamTotals[tk].chats+=e.chats||0;teamTotals[tk].closes+=e.units||0;teamTotals[tk].revenue+=e.revenue||0;}}
      const sk=e.sp+'|'+e.team;
      if(!spTotals[sk])spTotals[sk]={sp:e.sp,team:e.team,chats:0,closes:0,revenue:0,calls:0,fups:0,prods:{}};
      spTotals[sk].chats+=e.chats;spTotals[sk].closes+=e.units;spTotals[sk].revenue+=e.revenue;
      if(e.prod){if(!prodTotals[e.prod])prodTotals[e.prod]={count:0,revenue:0};prodTotals[e.prod].count+=e.units;prodTotals[e.prod].revenue+=e.revenue;
        // rincian produk PER SALES — dipakai daftar "Products Sold" di modal
        // Monthly Recap. Sebelumnya hanya prodTotals (total halaman) yang diisi,
        // jadi modal selalu bilang "Belum ada closing bulan ini" walau closing ada.
        const _pp=spTotals[sk].prods[e.prod]||(spTotals[sk].prods[e.prod]={u:0,r:0});
        _pp.u+=e.units||0;_pp.r+=e.revenue||0;}
      if(!daySPMap[sk])daySPMap[sk]={sp:e.sp,rev:0};
      daySPMap[sk].rev+=e.revenue;
    });
    acts.forEach(a=>{
      totalCalls+=a.calls;totalFups+=a.fups;totalChats+=a.chats;_ansAdd(mAns,a);
      dayChats+=a.chats;
      {const tk=_teamFor(a.sp,a.team);if(teamTotals[tk]){teamTotals[tk].calls+=a.calls||0;teamTotals[tk].fups+=a.fups||0;teamTotals[tk].chats+=a.chats||0;_ansAdd(teamTotals[tk],a);}}
      const sk=a.sp+'|'+a.team;
      if(!spTotals[sk])spTotals[sk]={sp:a.sp,team:a.team,chats:0,closes:0,revenue:0,calls:0,fups:0,prods:{}};
      spTotals[sk].calls+=a.calls;spTotals[sk].fups+=a.fups;spTotals[sk].chats+=a.chats;_ansAdd(spTotals[sk],a);
    });

    if(dayRev>bestRev){bestRev=dayRev;bestDate=k;}
    const topSP=Object.values(daySPMap).sort((a,b)=>b.rev-a.rev)[0];
    dayData.push({k,chats:dayChats,closes:dayCloses,rev:dayRev,topSP:topSP?topSP.sp:'—'});
  });

  // KPIs
  const rate=totalChats>0?(totalCloses/totalChats*100).toFixed(1):0;
  document.getElementById('mK1').textContent=totalChats;
  document.getElementById('mK1c').textContent=Math.round(totalChats/Math.max(1,activeDays))+' avg/day';
  document.getElementById('mK2').textContent=totalCloses;
  document.getElementById('mK3').innerHTML=rate+'<span class="u">%</span>';
  document.getElementById('mK4').textContent=totalCalls;
  {const c4=document.getElementById('mK4c')||(document.getElementById('mK4')||{}).nextElementSibling;if(c4)c4.textContent=mAns.ansN?mAns.ans+' diangkat'+(_ansPct(mAns)!=null?' ('+_ansPct(mAns)+'%)':''):'—';}
  document.getElementById('mK5').textContent=fRp(totalRev);
  document.getElementById('mK5c').textContent=fFull(totalRev);
  const mob=document.getElementById('mOmsetBig');
  if(mob)mob.textContent=fFull(totalRev);
  const mos=document.getElementById('mOmsetSub');
  if(mos)mos.textContent=fMonthName(mYear,mMonth)+' · total omset';
  document.getElementById('mActiveDays').textContent=activeDays;
  document.getElementById('mAvgRev').textContent=fFull(activeDays>0?Math.round(totalRev/activeDays):0);
  document.getElementById('mBestDay').textContent=bestDate?fFull(bestRev):'Rp 0';
  document.getElementById('mBestDate').textContent=bestDate?fDateLabel(bestDate):'—';

  // Team table
  const sortedTeams=Object.entries(teamTotals).map(([n,d])=>({n,...d,rate:d.chats>0?d.closes/d.chats*100:0})).sort((a,b)=>b.revenue-a.revenue);
  const maxTeamRev=Math.max(1,...sortedTeams.map(t=>t.revenue));
  document.getElementById('mTeamBody').innerHTML=sortedTeams.every(t=>t.revenue===0)
    ?'<tr class="erow"><td colspan="10">No data for this month</td></tr>'
    :sortedTeams.map((t,i)=>{
      const tc=TM[t.n]||{c:'#888',bg:'#111',e:''};
      const barW=Math.round(t.revenue/maxTeamRev*100);
      return`<tr data-k="team:${_htmlEsc(t.n)}">
        <td><span class="rnk ${rcl(i,t.revenue>0)}">${md(i)}</span></td>
        <td><div class="tcell">${teamTav(t.n,tc)}<div class="tn">${t.n}</div></div></td>
        <td><span class="nb">${t.chats}</span></td>
        <td><span class="nb">${t.calls}</span></td>
        <td><span class="nb" style="color:#5ac8fa">${_ansTxt(t,true)}</span></td>
        <td><span class="nb">${t.fups}</span></td>
        <td><span class="nb">${t.closes}</span></td>
        <td><span class="rb ${rc(t.rate)}">${t.rate.toFixed(1)}%</span></td>
        <td><span class="rc">${fFull(t.revenue)}</span></td>
        <td><div style="display:flex;align-items:center;gap:6px"><div style="width:50px;height:4px;background:#1e1e32;border-radius:3px;overflow:hidden"><div style="width:${barW}%;height:100%;background:${tc.c};border-radius:3px"></div></div><span style="font-size:9px;color:#6060a0;font-family:'DM Mono',monospace">${barW}%</span></div></td>
      </tr>`;
    }).join('');

  // Expose spTotals globally for the lookup search box
  // Satu orang bisa terpecah jadi dua baris kalau timnya dipindah: sebagian
  // record memakai tim LAMA, sebagian tim BARU (kasus nyata: Agatha pindah
  // Agung -> REI, omzet Agustus tercatat di Agung sedangkan sebagian aktivitas
  // sudah di REI). Digabung jadi SATU baris per orang, memakai tim yang ada di
  // roster sekarang, supaya ranking tidak menampilkan nama yang sama dua kali.
  // Tabel TIM tetap dihitung dari record, jadi omzet tiap tim tidak berubah.
  (function mergeSPByName(){
    const rosterTeam={};
    Object.entries(TM).forEach(([team,c])=>(c.m||[]).forEach(sp=>{rosterTeam[sp]=team;}));
    const byName={};
    Object.entries(spTotals).forEach(([k,v])=>{(byName[v.sp]=byName[v.sp]||[]).push([k,v]);});
    Object.entries(byName).forEach(([nama,list])=>{
      if(list.length<2)return;
      // baris utama: tim sesuai roster, kalau tidak ada pakai yang omzetnya terbesar
      let main=list.find(([,v])=>v.team===rosterTeam[nama]);
      if(!main)main=list.slice().sort((a,b)=>b[1].revenue-a[1].revenue)[0];
      list.forEach(([k,v])=>{
        if(k===main[0])return;
        main[1].chats+=v.chats||0; main[1].closes+=v.closes||0;
        main[1].revenue+=v.revenue||0; main[1].calls+=v.calls||0; main[1].fups+=v.fups||0;
        main[1].ans=(main[1].ans||0)+(v.ans||0); main[1].ansCalls=(main[1].ansCalls||0)+(v.ansCalls||0); main[1].ansN=(main[1].ansN||0)+(v.ansN||0);
        if(v.prods)Object.entries(v.prods).forEach(([pr,d])=>{
          const pp=main[1].prods[pr]||(main[1].prods[pr]={u:0,r:0});
          pp.u+=d.u||0; pp.r+=d.r||0;
        });
        delete spTotals[k];
      });
    });
  })();
  // sales yang sudah tidak jualan tidak masuk ranking (lihat _isHiddenSP);
  // teamTotals di atas tidak disentuh, jadi total tim tetap utuh
  Object.keys(spTotals).forEach(k=>{
    const v=spTotals[k];
    if(_isHiddenSP(v.sp,v.team,v.revenue))delete spTotals[k];
  });
  window._monthSpTotals=spTotals;
  window._monthLabel=(document.getElementById('monthLabel')||{}).textContent||'';
  renderSpLookup();

  // SP table
  const sortedSPs=Object.values(spTotals).map(d=>({...d,rate:d.chats>0?d.closes/d.chats*100:0})).sort((a,b)=>b.revenue-a.revenue);
  document.getElementById('mSPBody').innerHTML=sortedSPs.length===0
    ?'<tr class="erow"><td colspan="8">No data for this month</td></tr>'
    :sortedSPs.map((s,i)=>{
      const tc=TM[s.team]||{c:'#888'};
      return`<tr data-k="${_htmlEsc(s.sp+'|'+s.team)}" onclick="openSPMonthly('${_js(s.sp)}','${_js(s.team)}')">
        <td><span class="rnk ${rcl(i,s.revenue>0)}">${md(i)}</span></td>
        <td><div class="tcell"><div class="tav" style="background:rgba(0,0,0,0.4);color:${tc.c};font-size:13px">${String(s.sp||'?')[0].toUpperCase()}</div><div><div class="tn">${s.sp}</div><div class="tm">Team ${s.team}</div></div></div></td>
        <td><span class="nb">${s.chats}</span></td>
        <td><span class="nb">${s.calls}</span></td>
        <td><span class="nb" style="color:#5ac8fa">${_ansTxt(s,true)}</span></td>
        <td><span class="nb">${s.closes}</span></td>
        <td>${!_rateOk(s.sp,s.closes,s.chats)?'<span class="nb">—</span>':`<span class="rb ${rc(s.rate)}">${s.rate.toFixed(1)}%</span>`}</td>
        <td><span class="rc">${fFull(s.revenue)}</span></td>
      </tr>`;
    }).join('');

  // Product grid
  document.getElementById('mProdGrid').innerHTML=Object.entries(prodTotals).map(([name,d])=>`
    <div class="pi ${d.count>0?'hs':''}">
      <div class="pi-n">${name}</div>
      <div class="pi-c">${d.count}</div>
      <div class="pi-r">${d.revenue>0?fFull(d.revenue):'—'}</div>
    </div>`).join('');

  // Day breakdown — only show days with data
  const activeDayData=dayData.filter(d=>d.chats>0||d.closes>0||d.rev>0);
  document.getElementById('mDayBody').innerHTML=activeDayData.length===0
    ?'<tr class="erow"><td colspan="6">No data recorded this month</td></tr>'
    :activeDayData.sort((a,b)=>b.rev-a.rev).map((d,i)=>{
      const dt=new Date(d.k+'T00:00:00');
      return`<tr>
        <td style="text-align:left"><span style="font-family:'DM Mono',monospace;font-size:11px;color:#6060a0">${d.k}</span></td>
        <td><span style="font-family:'Barlow Condensed',sans-serif;font-size:13px;font-weight:700;color:white">${dt.toLocaleDateString('en-US',{weekday:'short'}).toUpperCase()}</span></td>
        <td><span class="nb">${d.chats}</span></td>
        <td><span class="nb">${d.closes}</span></td>
        <td><span class="rc">${fFull(d.rev)}</span></td>
        <td><span style="font-family:'Barlow Condensed',sans-serif;font-size:13px;font-weight:700;color:#f5c518">${d.topSP}</span></td>
      </tr>`;
    }).join('');
}

// ══ MONTHLY SP LOOKUP SEARCH ══
function renderSpLookup(){
  const inputEl=document.getElementById('mSpSearch');
  const resultEl=document.getElementById('mSpLookupResult');
  if(!inputEl||!resultEl)return;
  const q=(inputEl.value||'').trim().toLowerCase();
  const spTotals=window._monthSpTotals||{};
  const monthLbl=window._monthLabel||'this month';

  if(!q){
    resultEl.innerHTML='<div class="sp-lookup-empty">Start typing to search. You can also click any name in the ranking table below to see their full monthly detail.</div>';
    return;
  }

  // Filter SPs by name (substring match)
  // Nama team kini sering sama dengan nama orang (Team Willy, Team Stanley,
  // Team Agung). Kalau nama team ikut dicocokkan, mencari "Willy" memunculkan
  // seluruh anggota timnya. Cocokkan nama orang dulu; nama team hanya dipakai
  // kalau tidak ada nama orang yang cocok.
  const _all=Object.values(spTotals);
  let matches=_all.filter(s=>(s.sp||'').toLowerCase().includes(q));
  if(!matches.length)matches=_all.filter(s=>(s.team||'').toLowerCase().includes(q));
  matches=matches.sort((a,b)=>(b.revenue||0)-(a.revenue||0));

  if(matches.length===0){
    resultEl.innerHTML=`<div class="sp-lookup-empty" style="color:#ff3b5c">No salesperson found matching "<strong>${q}</strong>" for ${monthLbl}.</div>`;
    return;
  }

  resultEl.innerHTML=matches.map(s=>{
    const tc=TM[s.team]||{c:'#888',bg:'#161624',e:''};
    const rate=_rateOk(s.sp,s.closes,s.chats)?(s.closes/s.chats*100).toFixed(1):'—';
    return `<div class="sp-lookup-card" style="border-left:4px solid ${tc.c}" onclick="openSPMonthly('${_js(s.sp)}','${_js(s.team)}')">
      <div class="sp-lookup-head">
        <div class="sp-lookup-av" style="background:${tc.bg};color:${tc.c}">${s.sp[0].toUpperCase()}</div>
        <div>
          <div class="sp-lookup-name">${s.sp}</div>
          <div class="sp-lookup-team" style="color:${tc.c}">${teamChip(s.team)}Team ${s.team}</div>
        </div>
        <div class="sp-lookup-rev">
          <div class="sp-lookup-rev-val">${fFull(s.revenue||0)}</div>
          <div class="sp-lookup-rev-lbl">${monthLbl} omset</div>
        </div>
      </div>
      <div class="sp-lookup-stats">
        <div class="sp-lookup-stat"><div class="sp-lookup-stat-lbl">Chats</div><div class="sp-lookup-stat-val" style="color:#f5c518">${s.chats||0}</div></div>
        <div class="sp-lookup-stat"><div class="sp-lookup-stat-lbl">Calls</div><div class="sp-lookup-stat-val" style="color:#448aff">${s.calls||0}</div>${s.ansN?'<div style="font-size:10px;color:#5ac8fa;margin-top:4px;font-weight:700">'+s.ans+' diangkat</div>':''}</div>
        <div class="sp-lookup-stat"><div class="sp-lookup-stat-lbl">Follow-ups</div><div class="sp-lookup-stat-val" style="color:#ff6b1a">${s.fups||0}</div></div>
        <div class="sp-lookup-stat"><div class="sp-lookup-stat-lbl">Closes</div><div class="sp-lookup-stat-val" style="color:#00e676">${s.closes||0}</div></div>
        <div class="sp-lookup-stat"><div class="sp-lookup-stat-lbl">Close Rate</div><div class="sp-lookup-stat-val" style="color:#7c4dff">${rate}${rate==='—'?'':'%'}</div></div>
      </div>
    </div>`;
  }).join('');
}

function openSPMonthly(sp,team){
  // Baris ranking Monthly Recap sudah DIGABUNG per nama oleh mergeSPByName
  // (satu orang yang pindah tim punya record di dua tim). Modal ini dulu
  // menghitung ulang dengan cocokan sp|team persis, jadi hasil gabungannya
  // hilang dan angkanya beda dengan baris yang barusan diklik. Sekarang modal
  // membaca snapshot yang SAMA dengan barisnya.
  const key=sp+'|'+team;
  let s=(window._monthSpTotals||{})[key];
  if(!s){
    // cadangan (mis. modal dibuka sebelum tabel sempat dirender)
    const days=getDaysInMonth(mYear,mMonth),dayKeys=[];
    for(let d=1;d<=days;d++) dayKeys.push(dk(new Date(mYear,mMonth,d)));
    // roster dulu (supaya orang yang pindah tim tetap tergabung), lalu kunci
    // mentah (supaya baris orang non-roster seperti wati tidak jadi Rp 0)
    const _ent=dayKeys.flatMap(k=>allData[k]||[]);
    const _act=dayKeys.flatMap(k=>allActs[k]||[]);
    s=aggSPByRoster(_ent,_act)[key]
      ||aggSP(_ent,_act).find(x=>x.sp===sp&&x.team===team);
  }
  s=s||{chats:0,closes:0,revenue:0,calls:0,fups:0,prods:{}};
  _spModalPaint(sp,team,{
    period:fMonthName(mYear,mMonth),
    revenue:s.revenue||0,chats:s.chats||0,calls:s.calls||0,ans:s.ans||0,ansCalls:s.ansCalls||0,ansN:s.ansN||0,fups:s.fups||0,
    closes:s.closes||0,prods:s.prods,
    sub:{rev:'',chat:'',call:'',fup:'',close:'',rate:'close ÷ chat'},
    empty:'Belum ada closing bulan ini.'
  },function(){openSPMonthly(sp,team);});
}

// ══ AI DAILY BRIEFING ══
function buildDataSummaryForAI(){
  // Gather yesterday + today + last 7 days data
  const yd=new Date();yd.setDate(yd.getDate()-1);
  const ydKey=dk(yd);
  const todayKey=dk(new Date());

  const last7Keys=[];
  for(let i=0;i<7;i++){const d=new Date();d.setDate(d.getDate()-i);last7Keys.push(dk(d));}

  const ydEntries=allData[ydKey]||[];
  const ydActs=allActs[ydKey]||[];
  const todayEntries=allData[todayKey]||[];

  // Yesterday totals
  const ydTots=totals(ydEntries,ydActs);
  const ydRate=ydTots.chats>0?(ydTots.closes/ydTots.chats*100).toFixed(1):0;

  // SP breakdown yesterday
  const ydSPs=aggSP(ydEntries,ydActs).slice(0,5);

  // Who hasn't reported calls yesterday
  const reportedYd=new Set((allActs[ydKey]||[]).map(a=>a.sp+'|'+a.team));
  const allSPsList=[];
  Object.entries(TM).forEach(([tn,tc])=>tc.m.forEach(sp=>{if(!_isActExcluded(sp))allSPsList.push({sp,team:tn});}));
  const notReported=allSPsList.filter(s=>!reportedYd.has(s.sp+'|'+s.team)).map(s=>s.sp);

  // 7-day trend
  const w7entries=last7Keys.flatMap(k=>allData[k]||[]);
  const w7acts=last7Keys.flatMap(k=>allActs[k]||[]);
  const w7tots=totals(w7entries,w7acts);

  // Best/worst team yesterday
  const ydTeams=aggTeams(ydEntries,ydActs).filter(t=>t.chats>0||t.closes>0);

  // Top product yesterday
  const ydProds=aggProds(ydEntries);
  const topProd=Object.entries(ydProds).sort((a,b)=>b[1].count-a[1].count).find(([,d])=>d.count>0);

  return{
    date:yd.toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric'}),
    yesterday:{
      chats:ydTots.chats,closes:ydTots.closes,revenue:ydTots.revenue,
      calls:ydTots.calls,answered:ydTots.ansN?ydTots.ans:null,followups:ydTots.fups,closeRate:ydRate,
      target:160,hitTarget:ydTots.chats>=160
    },
    todayChats:todayEntries.reduce((a,e)=>a+e.chats,0),
    topSPs:ydSPs.map(s=>({name:s.sp,team:s.team,chats:s.chats,closes:s.closes,revenue:s.revenue})),
    bestTeam:ydTeams[0]?{name:ydTeams[0].n,revenue:ydTeams[0].revenue,closes:ydTeams[0].closes}:null,
    worstTeam:ydTeams[ydTeams.length-1]&&ydTeams.length>1?{name:ydTeams[ydTeams.length-1].n,chats:ydTeams[ydTeams.length-1].chats}:null,
    notReportedCalls:notReported,
    topProduct:topProd?{name:topProd[0],units:topProd[1].count,revenue:topProd[1].revenue}:null,
    week7:{chats:w7tots.chats,closes:w7tots.closes,revenue:w7tots.revenue,avgDaily:Math.round(w7tots.chats/7)},
    totalSPs:allSPsList.length
  };
}

async function generateBriefing(){
  const btn=document.getElementById('aiBriefBtn');
  const body=document.getElementById('aiBriefBody');
  const footer=document.getElementById('aiBriefFooter');

  btn.disabled=true;
  btn.textContent='Generating...';
  body.innerHTML='<div class="ai-loading"><div class="ai-spinner"></div>AI sedang menganalisis data tim Hurricane kamu...</div>';
  footer.style.display='none';

  const data=buildDataSummaryForAI();
  const todayStr=new Date().toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric',year:'numeric'});
  document.getElementById('aiBriefDate').textContent=todayStr;

  const prompt=`Kamu adalah AI business analyst untuk Hurricane XCS, sebuah brand otomotif performa yang menjual voltage stabilizer (seri XCS). Kamu menganalisis performa sales team setiap hari dan memberikan briefing kepada owner (Jefferson, 20 tahun, entrepreneur).

Data performa tim kemarin (${data.date}):
- Total Chat Masuk: ${data.yesterday.chats} (target: ${data.yesterday.target}) ${data.yesterday.hitTarget?'TARGET TERCAPAI':'TIDAK MENCAPAI TARGET'}
- Total Closes: ${data.yesterday.closes} unit
- Total Revenue: Rp ${data.yesterday.revenue.toLocaleString('id-ID')}
- Close Rate: ${data.yesterday.closeRate}%
- Total Calls: ${data.yesterday.calls}${data.yesterday.answered!=null?' (diangkat: '+data.yesterday.answered+')':''}
- Total Follow Up: ${data.yesterday.followups}

Top 5 Salesperson kemarin:
${data.topSPs.map((s,i)=>`${i+1}. ${s.name} (Team ${s.team}): ${s.chats} chats, ${s.closes} closes, Rp ${s.revenue.toLocaleString('id-ID')}`).join('\n')||'Belum ada data'}

${data.bestTeam?`Tim terbaik: ${data.bestTeam.name} (${data.bestTeam.closes} closes, Rp ${data.bestTeam.revenue.toLocaleString('id-ID')})`:''}
${data.topProduct?`Produk terlaris: ${data.topProduct.name} (${data.topProduct.units} unit terjual)`:''}
${data.notReportedCalls.length>0?`SP yang BELUM laporan calls/followup: ${data.notReportedCalls.join(', ')}`:'Semua SP sudah laporan '}

Performa 7 hari terakhir:
- Total Chat: ${data.week7.chats} (rata-rata ${data.week7.avgDaily}/hari)
- Total Closes: ${data.week7.closes} unit
- Total Revenue: Rp ${data.week7.revenue.toLocaleString('id-ID')}

Buat briefing harian dalam Bahasa Indonesia yang:
1. Singkat, padat, dan actionable (tidak bertele-tele)
2. Highlight pencapaian yang bagus dengan pujian singkat
3. Identifikasi masalah yang perlu diperhatikan
4. Berikan 2-3 rekomendasi konkret untuk hari ini
5. Motivasi tim dengan gaya yang energetik tapi profesional
6. Format dengan sections yang jelas: Ringkasan, Highlight, Perhatian, Action Today

Gunakan data nyata di atas. Jangan terlalu panjang, maksimal 250 kata.`;

  try{
    const res=await fetch('https://api.anthropic.com/v1/messages',{
      method:'POST',
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify({
        model:'claude-sonnet-4-20250514',
        max_tokens:1000,
        messages:[{role:'user',content:prompt}]
      })
    });
    const json=await res.json();
    const text=(json.content&&json.content[0]&&json.content[0].text)||'Gagal generate briefing.';

    // Format the text nicely
    const formatted=text
      .replace(/[^\n]*/g,m=>`<div class="ai-section"><div class="ai-section-title">Ringkasan</div><div class="ai-section-body">${m.replace('','').replace(/\*\*(.*?)\*\*/g,'<span class="ai-highlight">$1</span>').trim()}`)
      .replace(/[^\n]*/g,m=>`</div></div><div class="ai-section"><div class="ai-section-title">Highlight</div><div class="ai-section-body">${m.replace('','').trim()}`)
      .replace(/[^\n]*/g,m=>`</div></div><div class="ai-section"><div class="ai-section-title">Perhatian</div><div class="ai-section-body">${m.replace('','').trim()}`)
      .replace(/[^\n]*/g,m=>`</div></div><div class="ai-section"><div class="ai-section-title">Action Today</div><div class="ai-section-body">${m.replace('','').trim()}</div></div>`);

    // Clean display
    const cleanText=text
      .replace(/\*\*(.*?)\*\*/g,'<strong>$1</strong>')
      .replace(/\n\n/g,'</p><p>')
      .replace(/\n/g,'<br>');

    body.innerHTML=`<div class="ai-content"><p>${cleanText}</p></div>`;
    footer.style.display='flex';

    const now=new Date();
    document.getElementById('aiBriefMeta').textContent=`Generated ${now.toLocaleTimeString('en-US',{hour:'2-digit',minute:'2-digit'})} · Powered by Claude AI`;

    // Save to Firebase so everyone sees the same briefing
    const briefKey=dk(new Date());
    if(window.db){
      window.db.ref('briefing/'+briefKey).set({
        text:text,
        generatedAt:Date.now(),
        generatedBy:'AI'
      });
    } else {
      try{localStorage.setItem('hxcs_brief',JSON.stringify({key:briefKey,text,ts:Date.now()}));}catch(e){}
    }

  }catch(err){
    body.innerHTML=`<div class="ai-empty" style="color:#ff3b5c">Gagal generate briefing. Pastikan koneksi internet aktif.<br><span style="font-size:10px;color:#6060a0">${err.message}</span></div>`;
  }

  btn.disabled=false;
  btn.textContent='Generate';
}

function loadExistingBriefing(){
  // Load today's briefing from Firebase if exists
  const todayKey=dk(new Date());
  if(window.db){
    window.db.ref('briefing/'+todayKey).once('value',snap=>{
      if(snap.exists()){
        const b=snap.val();
        const body=document.getElementById('aiBriefBody');
        const footer=document.getElementById('aiBriefFooter');
        const cleanText=b.text
          .replace(/\*\*(.*?)\*\*/g,'<strong>$1</strong>')
          .replace(/\n\n/g,'</p><p>')
          .replace(/\n/g,'<br>');
        body.innerHTML=`<div class="ai-content"><p>${cleanText}</p></div>`;
        footer.style.display='flex';
        const t=new Date(b.generatedAt);
        document.getElementById('aiBriefMeta').textContent=`Generated ${t.toLocaleTimeString('en-US',{hour:'2-digit',minute:'2-digit'})} · Powered by Claude AI`;
        document.getElementById('aiBriefDate').textContent=new Date().toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric',year:'numeric'});
      }
    });
  } else {
    try{
      const saved=JSON.parse(localStorage.getItem('hxcs_brief')||'{}');
      if(saved.key===dk(new Date())&&saved.text){
        const body=document.getElementById('aiBriefBody');
        const footer=document.getElementById('aiBriefFooter');
        const cleanText=saved.text.replace(/\*\*(.*?)\*\*/g,'<strong>$1</strong>').replace(/\n\n/g,'</p><p>').replace(/\n/g,'<br>');
        body.innerHTML=`<div class="ai-content"><p>${cleanText}</p></div>`;
        footer.style.display='flex';
        document.getElementById('aiBriefMeta').textContent='Loaded from cache · Powered by Claude AI';
      }
    }catch(e){}
  }
}
let _notReportedDateMode='yesterday'; // 'yesterday' | 'today'

function setNotReportedMode(mode){
  _notReportedDateMode=mode;
  renderNotReported();
}

function renderNotReported(){
  const panel=document.getElementById('notReportedPanel');
  if(!panel)return;

  // Determine which date to check
  const targetDate=new Date();
  if(_notReportedDateMode==='yesterday')targetDate.setDate(targetDate.getDate()-1);
  const tKey=dk(targetDate);
  const tLabel=targetDate.toLocaleDateString('en-US',{weekday:'long',month:'short',day:'numeric'});

  const reportedSPs=new Set();
  const lateSubmissions=new Set();
  (allActs[tKey]||[]).forEach(a=>{
    reportedSPs.add(a.sp+'|'+a.team);
    if(a.isLate)lateSubmissions.add(a.sp+'|'+a.team);
  });
  const allSPs=[];
  Object.entries(TM).forEach(([tn,tc])=>tc.m.forEach(sp=>{if(!_isActExcluded(sp))allSPs.push({sp,team:tn,tc});}));
  const missing=allSPs.filter(s=>!reportedSPs.has(s.sp+'|'+s.team));
  const done=allSPs.filter(s=>reportedSPs.has(s.sp+'|'+s.team));

  panel.innerHTML=`
    <div class="nr-panel">
      <div class="nr-header" style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;">
        <div>
          <div class="nr-title" style="color:${missing.length>0?'var(--red)':'var(--green)'}">
            ${missing.length>0?`${missing.length} SP belum laporan`:'Semua sudah laporan'}
            ${lateSubmissions.size>0?`<span style="margin-left:8px;font-size:11px;color:#ff6b1a">· ${lateSubmissions.size} LATE</span>`:''}
          </div>
          <div style="font-family:'Space Mono',monospace;font-size:9px;color:#6060a0;margin-top:2px;letter-spacing:1px;">Untuk ${tLabel}</div>
        </div>
        <div style="display:flex;align-items:center;gap:8px;">
          <div style="display:flex;background:#0e0e1a;border:1px solid #252540;border-radius:8px;padding:2px;">
            <button onclick="setNotReportedMode('yesterday')" style="background:${_notReportedDateMode==='yesterday'?'#f5c518':'transparent'};color:${_notReportedDateMode==='yesterday'?'#000':'#6060a0'};border:none;border-radius:6px;padding:5px 10px;font-family:'Space Grotesk',sans-serif;font-size:10px;font-weight:700;cursor:pointer;">Yesterday</button>
            <button onclick="setNotReportedMode('today')" style="background:${_notReportedDateMode==='today'?'#f5c518':'transparent'};color:${_notReportedDateMode==='today'?'#000':'#6060a0'};border:none;border-radius:6px;padding:5px 10px;font-family:'Space Grotesk',sans-serif;font-size:10px;font-weight:700;cursor:pointer;">Today</button>
          </div>
          <div class="nr-count" style="color:${missing.length>0?'var(--red)':'var(--green)'};font-family:'Space Mono',monospace;font-size:11px;letter-spacing:1px;">
            ${done.length}/${allSPs.length}
          </div>
        </div>
      </div>
      <div class="nr-grid">
        ${missing.map(s=>`
          <div class="nr-item missing">
            <div class="nr-av" style="background:${s.tc.bg};color:${s.tc.c}">${s.sp[0]}</div>
            <div style="flex:1;min-width:0">
              <div class="nr-name">${s.sp}</div>
              <div class="nr-team">${s.team}</div>
            </div>
            <div class="nr-status"></div>
          </div>`).join('')}
        ${done.map(s=>`
          <div class="nr-item done">
            <div class="nr-av" style="background:${s.tc.bg};color:${s.tc.c}">${s.sp[0]}</div>
            <div style="flex:1;min-width:0">
              <div class="nr-name">${s.sp}</div>
              <div class="nr-team">${s.team}</div>
            </div>
            <div class="nr-status">${lateSubmissions.has(s.sp+'|'+s.team)?'<span style="font-family:\'DM Mono\',monospace;font-size:8px;background:rgba(255,107,26,0.15);color:#ff6b1a;border:1px solid rgba(255,107,26,0.3);padding:1px 4px;border-radius:3px">LATE</span>':''}</div>
          </div>`).join('')}
      </div>
    </div>`;
}

// ══ SALES INSIGHTS ══
let _insightsPeriod='thisMonth'; // 'thisMonth' | 'last30' | 'all'

function setInsightsPeriod(p,btn){
  _insightsPeriod=p;
  document.querySelectorAll('#insPeriodTabs .ins-period-btn').forEach(b=>b.classList.remove('active'));
  if(btn)btn.classList.add('active');
  renderInsights();
}

function _insightsKeysForPeriod(){
  const allKeys=Object.keys(allData||{}).sort();
  if(_insightsPeriod==='all')return allKeys;
  const today=new Date();
  if(_insightsPeriod==='thisMonth'){
    const y=today.getFullYear(),m=today.getMonth();
    return allKeys.filter(k=>{
      const d=new Date(k+'T00:00:00');
      return d.getFullYear()===y&&d.getMonth()===m;
    });
  }
  // last30
  const cutoff=new Date(today);cutoff.setDate(cutoff.getDate()-30);
  return allKeys.filter(k=>new Date(k+'T00:00:00')>=cutoff);
}

function _hasTag(e,tag){
  return Array.isArray(e.saleType)&&e.saleType.includes(tag);
}

function _flatEntries(keys){
  const out=[];
  keys.forEach(k=>{
    const arr=allData[k]||[];
    arr.forEach(e=>{if(e&&typeof e==='object')out.push({...e,_date:k});});
  });
  return out;
}

function renderInsights(){
  _paintInsView();
  if(_insView==='spv'){renderSpvInsights();return;}
  const keys=_insightsKeysForPeriod();
  const entries=_flatEntries(keys);
  const totalOrders=entries.length;
  const totalRev=entries.reduce((s,e)=>s+(e.revenue||0),0);

  // Tag aggregates
  const upsell=entries.filter(e=>_hasTag(e,'upsell'));
  const cross=entries.filter(e=>_hasTag(e,'cross'));
  const repeat=entries.filter(e=>_hasTag(e,'repeat'));
  const tagged=entries.filter(e=>Array.isArray(e.saleType)&&e.saleType.length>0);
  const untagged=totalOrders-tagged.length;

  const upsellRev=upsell.reduce((s,e)=>s+(e.revenue||0),0);
  const crossRev=cross.reduce((s,e)=>s+(e.revenue||0),0);
  const repeatRev=repeat.reduce((s,e)=>s+(e.revenue||0),0);
  const taggedRev=tagged.reduce((s,e)=>s+(e.revenue||0),0);
  const untaggedRev=totalRev-taggedRev;

  // sejak Agustus setiap order wajib punya tipe (Test Drive / Langsung Order …) → "regular" = tanpa upsell/cross/repeat
  const regularEntries=entries.filter(e=>!['upsell','cross','repeat'].some(t=>_hasTag(e,t)));
  const regularRev=regularEntries.reduce((s,e)=>s+(e.revenue||0),0);

  const pct=(a,b)=>b>0?Math.round(a/b*1000)/10:0;
  const avg=(arr,key)=>arr.length>0?Math.round(arr.reduce((s,e)=>s+(e[key]||0),0)/arr.length):0;

  // KPI Row
  document.getElementById('insUpsellRate').innerHTML=pct(upsell.length,totalOrders)+'<span class="u">%</span>';
  document.getElementById('insUpsellSub').textContent=`${upsell.length} of ${totalOrders} orders`;
  document.getElementById('insCrossRate').innerHTML=pct(cross.length,totalOrders)+'<span class="u">%</span>';
  document.getElementById('insCrossSub').textContent=`${cross.length} of ${totalOrders} orders`;
  document.getElementById('insRepeatRate').innerHTML=pct(repeatRev,totalRev)+'<span class="u">%</span>';
  document.getElementById('insRepeatSub').textContent=`${fRp(repeatRev)} of ${fRp(totalRev)}`;
  const avgUpsell=avg(upsell,'revenue');
  const avgRegular=avg(regularEntries,'revenue');
  document.getElementById('insAvgUpsell').textContent=fRp(avgUpsell);
  document.getElementById('insAvgUpsellSub').textContent=`vs ${fRp(avgRegular)} regular`;
  document.getElementById('insCoverage').innerHTML=pct(totalOrders-regularEntries.length,totalOrders)+'<span class="u">%</span>';
  document.getElementById('insCoverageSub').textContent=`${totalOrders-regularEntries.length} of ${totalOrders} orders`+(untagged?` · ${untagged} untagged`:'');

  // Revenue Mix Stacked Bar
  // tiap order masuk SATU segmen (Upsell > Cross > Repeat > Regular) supaya totalnya = omzet periode ini
  const mixOf=e=>_hasTag(e,'upsell')?0:_hasTag(e,'cross')?1:_hasTag(e,'repeat')?2:3;
  const mixRev=[0,0,0,0];entries.forEach(e=>{mixRev[mixOf(e)]+=e.revenue||0;});
  const segs=[
    {label:'Upsell',val:mixRev[0],color:'#ff6b1a'},
    {label:'Cross',val:mixRev[1],color:'#7c4dff'},
    {label:'Repeat',val:mixRev[2],color:'#00e676'},
    {label:'Regular',val:mixRev[3],color:'#404065'},
  ];
  const segMax=totalRev||1;
  document.getElementById('insRevBar').innerHTML=segs.map(s=>{
    const w=Math.max(0,s.val/segMax*100);
    return w<0.5?'':`<div class="ins-stacked-seg" style="width:${w}%;background:${s.color}">${w>8?Math.round(w)+'%':''}</div>`;
  }).join('');
  document.getElementById('insRevLegend').innerHTML=segs.map(s=>{
    return `<div class="ins-legend-item"><span class="ins-legend-dot" style="background:${s.color}"></span>${s.label} · ${fRp(s.val)} (${pct(s.val,segMax)}%)</div>`;
  }).join('');

  // Avg Tickets
  const avgRows=[
    {label:'Upsell',val:avgUpsell,color:'#ff6b1a'},
    {label:'Cross',val:avg(cross,'revenue'),color:'#7c4dff'},
    {label:'Repeat',val:avg(repeat,'revenue'),color:'#00e676'},
    {label:'Regular',val:avgRegular,color:'#6060a0'},
  ];
  const aMax=Math.max(1,...avgRows.map(r=>r.val));
  document.getElementById('insAvgTickets').innerHTML=avgRows.map(r=>{
    const w=Math.round(r.val/aMax*100);
    return `<div class="ins-avg-row">
      <div class="ins-avg-lbl">${r.label}</div>
      <div class="ins-avg-bar-track"><div class="ins-avg-bar-fill" style="width:${w}%;background:${r.color}"></div></div>
      <div class="ins-avg-val">${fRp(r.val)}</div>
    </div>`;
  }).join('');

  // SP Leaderboards
  function spAgg(filterFn){
    const m={};
    entries.forEach(e=>{
      if(!filterFn(e))return;
      const k=e.sp+'|'+e.team;
      if(!m[k])m[k]={sp:e.sp,team:e.team,count:0,revenue:0};
      m[k].count++;m[k].revenue+=(e.revenue||0);
    });
    return Object.values(m).sort((a,b)=>b.count-a.count||b.revenue-a.revenue).slice(0,5);
  }
  const renderLB=(arr,emptyMsg,color)=>{
    if(!arr.length)return `<div class="ins-lb-empty">${emptyMsg}</div>`;
    return arr.map((s,i)=>`<div class="ins-lb-row">
      <div class="ins-lb-rank ${rcl(i)}">${md(i)}</div>
      <div><div class="ins-lb-name">${s.sp}</div><div class="ins-lb-team">${s.team}</div></div>
      <div><div class="ins-lb-stat" style="color:${color}">${s.count}×</div><div class="ins-lb-substat">${fRp(s.revenue)}</div></div>
    </div>`).join('');
  };
  document.getElementById('insTopUpsellers').innerHTML=renderLB(spAgg(e=>_hasTag(e,'upsell')),'No upsells in this period','#ff6b1a');
  document.getElementById('insTopCross').innerHTML=renderLB(spAgg(e=>_hasTag(e,'cross')),'No cross-sells in this period','#7c4dff');
  document.getElementById('insTopRepeat').innerHTML=renderLB(spAgg(e=>_hasTag(e,'repeat')),'No repeat orders in this period','#00e676');

  // Team Comparison
  const teamMap={};
  Object.keys(TM).forEach(t=>teamMap[t]={team:t,orders:0,upsell:0,cross:0,repeat:0,taggedRev:0,totalRev:0});
  entries.forEach(e=>{
    if(!teamMap[e.team])teamMap[e.team]={team:e.team,orders:0,upsell:0,cross:0,repeat:0,taggedRev:0,totalRev:0};
    const t=teamMap[e.team];
    t.orders++;t.totalRev+=(e.revenue||0);
    if(_hasTag(e,'upsell'))t.upsell++;
    if(_hasTag(e,'cross'))t.cross++;
    if(_hasTag(e,'repeat'))t.repeat++;
    if(Array.isArray(e.saleType)&&e.saleType.length>0)t.taggedRev+=(e.revenue||0);
  });
  const teamRows=Object.values(teamMap).filter(t=>t.orders>0).sort((a,b)=>b.totalRev-a.totalRev);
  document.getElementById('insTeamBody').innerHTML=teamRows.length===0?'<tr><td colspan="8" style="text-align:center;color:#404065;padding:20px;">No data in this period</td></tr>':teamRows.map((t,i)=>{
    const tc=TM[t.team]||{c:'#888',e:''};
    const avgTicket=t.orders>0?Math.round(t.totalRev/t.orders):0;
    return `<tr data-k="team:${_htmlEsc(t.team)}">
      <td><span class="med ${rcl(i)}">${md(i)}</span></td>
      <td><div class="tcell">${teamTav(t.team,tc)}<div class="tn">${t.team}</div></div></td>
      <td><span class="nb">${t.orders}</span></td>
      <td><span style="color:#ff6b1a;font-weight:700">${pct(t.upsell,t.orders)}%</span></td>
      <td><span style="color:#7c4dff;font-weight:700">${pct(t.cross,t.orders)}%</span></td>
      <td><span style="color:#00e676;font-weight:700">${pct(t.repeat,t.orders)}%</span></td>
      <td><span class="nb">${fRp(avgTicket)}</span></td>
      <td><span class="rc">${fRp(t.taggedRev)}</span></td>
    </tr>`;
  }).join('');

  // Product Insights
  function prodAgg(filterFn){
    const m={};
    entries.forEach(e=>{
      if(!filterFn(e)||!e.prod)return;
      if(!m[e.prod])m[e.prod]={prod:e.prod,count:0,revenue:0};
      m[e.prod].count++;m[e.prod].revenue+=(e.revenue||0);
    });
    return Object.values(m).sort((a,b)=>b.count-a.count).slice(0,5);
  }
  const renderProds=(arr,emptyMsg,color)=>{
    if(!arr.length)return `<div class="ins-lb-empty">${emptyMsg}</div>`;
    return arr.map((p,i)=>`<div class="ins-lb-row">
      <div class="ins-lb-rank ${rcl(i)}">${md(i)}</div>
      <div><div class="ins-lb-name">${p.prod}</div></div>
      <div><div class="ins-lb-stat" style="color:${color}">${p.count}×</div><div class="ins-lb-substat">${fRp(p.revenue)}</div></div>
    </div>`).join('');
  };
  document.getElementById('insProdUpsell').innerHTML=renderProds(prodAgg(e=>_hasTag(e,'upsell')),'No upsells','#ff6b1a');
  document.getElementById('insProdCross').innerHTML=renderProds(prodAgg(e=>_hasTag(e,'cross')),'No cross-sells','#7c4dff');
  document.getElementById('insProdRepeat').innerHTML=renderProds(prodAgg(e=>_hasTag(e,'repeat')),'No repeats','#00e676');

  // 6-Month Trend
  const trend=[];
  for(let i=5;i>=0;i--){
    const _n=new Date(),d=new Date(_n.getFullYear(),_n.getMonth()-i,1);   // tanggal 1: setMonth dari tgl 29–31 melompati bulan
    const y=d.getFullYear(),mo=d.getMonth();
    const monthEntries=Object.keys(allData||{}).filter(k=>{
      const dd=new Date(k+'T00:00:00');return dd.getFullYear()===y&&dd.getMonth()===mo;
    }).flatMap(k=>allData[k]||[]).filter(e=>e&&typeof e==='object');
    const total=monthEntries.length;
    trend.push({
      label:d.toLocaleDateString('en-US',{month:'short'}),
      upsellRate:total>0?Math.round(monthEntries.filter(e=>_hasTag(e,'upsell')).length/total*100):0,
      crossRate:total>0?Math.round(monthEntries.filter(e=>_hasTag(e,'cross')).length/total*100):0,
      repeatRate:total>0?Math.round(monthEntries.filter(e=>_hasTag(e,'repeat')).length/total*100):0,
      total:total,
    });
  }
  const trendMax=Math.max(1,...trend.flatMap(t=>[t.upsellRate,t.crossRate,t.repeatRate]));
  document.getElementById('insTrendChart').innerHTML=`<div class="ins-trend">${trend.map(t=>`
    <div class="ins-trend-col">
      <div class="ins-trend-bars">
        <div class="ins-trend-bar up" style="height:${t.upsellRate/trendMax*100}%" title="Upsell ${t.upsellRate}%"></div>
        <div class="ins-trend-bar cr" style="height:${t.crossRate/trendMax*100}%" title="Cross ${t.crossRate}%"></div>
        <div class="ins-trend-bar rp" style="height:${t.repeatRate/trendMax*100}%" title="Repeat ${t.repeatRate}%"></div>
      </div>
      <div class="ins-trend-month">${t.label}<br><span style="color:#404065;text-transform:none">${t.total} order</span></div>
    </div>
  `).join('')}</div>
  <div style="display:flex;gap:14px;justify-content:center;margin-top:10px;font-family:'Space Mono',monospace;font-size:9px;color:#6060a0;letter-spacing:0.5px;">
    <span><span class="ins-legend-dot" style="background:#ff6b1a;display:inline-block;vertical-align:middle;margin-right:5px;"></span>Upsell %</span>
    <span><span class="ins-legend-dot" style="background:#7c4dff;display:inline-block;vertical-align:middle;margin-right:5px;"></span>Cross %</span>
    <span><span class="ins-legend-dot" style="background:#00e676;display:inline-block;vertical-align:middle;margin-right:5px;"></span>Repeat %</span>
  </div>`;

  // Recent Tagged Sales (last 20)
  const recent=tagged.slice().sort((a,b)=>(b.ts||0)-(a.ts||0)).slice(0,20);
  document.getElementById('insRecentBody').innerHTML=recent.length===0?'<tr><td colspan="6" style="text-align:center;color:#404065;padding:20px;">No tagged sales in this period</td></tr>':recent.map(e=>{
    const tagsHTML=(e.saleType||[]).map(t=>{
      const lbl=t==='upsell'?'Upsell':t==='cross'?'Cross':t==='repeat'?'Repeat':t==='testdrive'?'Test Drive':t==='complete'?(e.src==='closing'?'Langsung Order':'Complete'):t;
      return `<span class="ins-tag ${t}">${lbl}</span>`;
    }).join('');
    const dateLbl=new Date(e._date+'T00:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric'});
    return `<tr>
      <td><span class="nb">${dateLbl}</span></td>
      <td><span class="nb" style="color:#e8e8f8">${e.sp||'—'}</span></td>
      <td><span class="nb" style="color:#6060a0">${e.team||'—'}</span></td>
      <td><span class="nb">${e.prod||'—'}</span></td>
      <td>${tagsHTML}</td>
      <td><span class="rc">${fRp(e.revenue||0)}</span></td>
    </tr>`;
  }).join('');
}

// ══ SALES INSIGHTS · SPV PER BULAN ══
// Sumber: baris Form Closing (src:'closing') dari SEMUA dashboard di _SPV_ORGS — Hurricane (root), Maria,
// Calvin, dan sejak 2026-12-10 Reagan/Samuel/William & Vivi — karena SPV yang sama ikut jalan dengan sales
// di semua tim (keputusan Jeff 25 Nov 2026: hitung semua tim, terlihat semua orang). Data tim lain HANYA DIBACA per bulan
// (once + cache + batas waktu), tidak pernah ditulis. 1 closing = 1 orderId (bisa beberapa baris produk).
// Akun channel (Shopee/Tokopedia/TikTok): closing TANPA SPV tidak dihitung (bukan pembanding yang adil);
// closing channel yang MEMBAWA SPV tetap dihitung ke SPV itu (10 closing Nov 2026, ±Rp73jt).
// Pembanding "± rata-rata" = closing TEST DRIVE tanpa SPV, karena closing bersama SPV hampir selalu
// test drive sedangkan "Tanpa SPV" kebanyakan langsung order (tiket lebih kecil) — membandingkan
// keduanya mengukur tipe order, bukan SPV. Baris form lama / Quick Add (tanpa src:'closing') tidak
// punya SPV → hanya disebut (jumlah + Rp) di catatan kaki.
let _insView='main';
try{if(localStorage.getItem('hx-ins-view')==='spv')_insView='spv';}catch(e){}
const _SPV_START='2026-11';                    // Form Closing (yang mencatat SPV) mulai 6 Nov 2026
const _SPV_TANPA='Tanpa SPV';
const _SPV_TD='__td';                          // grup turunan: closing test drive tanpa SPV (pembanding)
const _SPV_TIMEOUT=12000;                      // once() tidak pernah gagal saat offline — beri batas sendiri
// sama dengan DEF_SPV di js/closing.js (dipakai kalau config/closing/spv kosong) — ubah bersama
const _SPV_DEF=['Devin','Agunk','Dimas','Willy','Roma','Purwandi','Eko','Harris'];
// semua dashboard yang SPV-nya bisa ikut jalan (namespace Firebase = k; '' untuk Hurricane). Tambah dashboard baru di sini.
const _SPV_ORGS=[{k:'hurricane',n:'Hurricane',s:'H',c:'#f5c518'},{k:'maria',n:'Maria',s:'M',c:'#ff6fae'},{k:'calvin',n:'Calvin',s:'C',c:'#40c4ff'},
  {k:'reagan',n:'Reagan',s:'R',c:'#3b9eff'},{k:'samuel',n:'Samuel',s:'S',c:'#2ecc71'},{k:'williamvivi',n:'William & Vivi',s:'WV',c:'#f5a623'}];
const _spvOrgMap=()=>{const m={};_SPV_ORGS.forEach(o=>{m[o.k]={n:0,rev:0};});return m;};
const _SPV_MON=['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];
const _spvSt={month:'',org:'all',open:''};
const _spvCache={},_spvBusy={};
let _spvCfg={at:0,busy:false,lists:null},_spvRT=0,_spvFocusNext=null;

function setInsightsView(v){
  _insView=v==='spv'?'spv':'main';
  try{localStorage.setItem('hx-ins-view',_insView);}catch(e){}
  renderInsights();
}
function _paintInsView(){
  const spv=_insView==='spv',g=id=>document.getElementById(id);
  if(g('insMain'))g('insMain').style.display=spv?'none':'';
  if(g('insSpv'))g('insSpv').style.display=spv?'':'none';
  if(g('insPeriodTabs'))g('insPeriodTabs').style.display=spv?'none':'';
  if(g('insSubtitle'))g('insSubtitle').textContent=spv?'SPV per bulan · semua tim (Hurricane, Maria, Calvin, Reagan, Samuel, William & Vivi)':'Upsell · Cross-sell · Repeat order analytics';
  document.querySelectorAll('.ins-view-btn').forEach(b=>b.classList.toggle('active',b.dataset.iv===_insView));
}

function _spvYm(d){return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0');}
function _spvShift(ym,n){const a=ym.split('-').map(Number);return _spvYm(new Date(a[0],a[1]-1+n,1));}
function _spvLbl(ym,short){const a=ym.split('-');return _SPV_MON[+a[1]-1]+(short?" '"+a[0].slice(2):' '+a[0]);}
// bulan yang bisa dipilih: bulan pertama yang punya closing (≥ Nov 2026) s/d bulan ini — terbaru dulu
function _spvMonths(){
  const now=_spvYm(new Date());let first=now;
  Object.keys(allData||{}).forEach(k=>{
    const ym=k.slice(0,7);
    if(/^\d{4}-\d{2}$/.test(ym)&&ym>=_SPV_START&&ym<first&&(allData[k]||[]).some(e=>e&&e.src==='closing'))first=ym;
  });
  const out=[];for(let ym=now;ym>=first&&out.length<36;ym=_spvShift(ym,-1))out.push(ym);
  return out;
}
function _spvName(v){
  const s=String(v==null?'':v).replace(/\s+/g,' ').trim();
  return !s||s==='-'||s.toLowerCase()==='tanpa spv'?_SPV_TANPA:s;
}
function _spvIsChannel(sp){const s=String(sp||'').trim().toLowerCase();return _WARN_EXCLUDE.some(x=>x.toLowerCase()===s);}
function _spvNeed(org){return org==='all'?_SPV_ORGS.map(o=>o.k).filter(k=>k!=='hurricane'):org==='hurricane'?[]:[org];}
function _spvRerender(){
  clearTimeout(_spvRT);
  _spvRT=setTimeout(()=>{
    const pg=document.getElementById('page-insights');
    if(_insView==='spv'&&pg&&pg.classList.contains('active')){try{renderSpvInsights();}catch(e){console.warn('[spv]',e);}}
  },60);
}
// umur cache: bulan ini 5 mnt; bulan yang selesai > 8 hari lalu tidak berubah lagi (closing hanya bisa
// dicatat s/d 7 hari ke belakang) → disimpan selama halaman terbuka; selain itu 10 mnt.
function _spvTtl(ym){
  const now=new Date();
  if(ym===_spvYm(now))return 300e3;
  const a=ym.split('-').map(Number);
  return now-new Date(a[0],a[1],1)>8*864e5?Infinity:600e3;
}
// baca maria/ atau calvin/ scores untuk satu bulan (tidak pernah menulis). Gagal / tidak dijawab dalam
// 12 dtk → ditandai gagal (data lama tetap dipakai kalau ada); jawaban yang terlambat tetap disimpan.
function _spvFetch(org,ym,force){
  const key=org+'|'+ym,c=_spvCache[key],now=Date.now();
  if(!window.db||_spvBusy[key])return c;
  const ttl=c&&c.err?30e3:_spvTtl(ym);
  if(c&&!force&&now-c.at<ttl)return c;
  const me=_spvBusy[key]=now;
  const fail=()=>{_spvCache[key]={rows:c&&c.rows?c.rows:null,at:Date.now(),err:1};};
  const t=setTimeout(()=>{if(_spvBusy[key]===me){delete _spvBusy[key];fail();_spvRerender();}},_SPV_TIMEOUT);
  let q;
  try{q=window.db.ref(org+'/scores').orderByKey().startAt(ym+'-01').endAt(ym+'-31').once('value');}
  catch(e){q=Promise.reject(e);}
  q.then(snap=>{
    const v=snap.val()||{},rows=[];
    Object.keys(v).forEach(k=>{
      const day=v[k];
      (Array.isArray(day)?day:Object.values(day||{})).forEach(e=>{if(e&&typeof e==='object')rows.push(Object.assign({},e,{_date:k}));});
    });
    _spvCache[key]={rows,at:Date.now()};
  },err=>{
    console.warn('[spv] '+org+' '+ym,err);
    if(_spvBusy[key]===me)fail();
  }).then(()=>{clearTimeout(t);if(_spvBusy[key]===me)delete _spvBusy[key];_spvRerender();});
  return c;
}
// daftar SPV terdaftar per dashboard (untuk menampilkan SPV yang belum punya closing bulan ini)
function _spvCfgLoad(){
  if(!window.db||_spvCfg.busy||(_spvCfg.lists&&Date.now()-_spvCfg.at<600e3))return;
  _spvCfg.busy=true;
  const paths=_SPV_ORGS.map(o=>[o.k,(o.k==='hurricane'?'':o.k+'/')+'config/closing/spv']);
  const one=([o,p])=>new Promise(res=>{
    const t=setTimeout(()=>res([o,undefined]),_SPV_TIMEOUT);
    window.db.ref(p).once('value').then(s=>{clearTimeout(t);res([o,s.val()]);},()=>{clearTimeout(t);res([o,undefined]);});
  });
  Promise.all(paths.map(one)).then(res=>{
    const lists={};
    res.forEach(([o,v])=>{
      const arr=Array.isArray(v)?v:(v&&typeof v==='object'?Object.values(v):null);
      const clean=arr?arr.map(_spvName).filter(n=>n!==_SPV_TANPA):[];
      lists[o]=clean.length?clean:(v===undefined?[]:_SPV_DEF.slice());
    });
    _spvCfg={at:Date.now(),busy:false,lists};
    _spvRerender();
  });
}
// baris bulan ym untuk tim yang dipilih + status muat tim lain (yang tidak dipilih tidak dibaca)
function _spvCollect(ym,org){
  const rows=[],st={};
  if(org==='all'||org==='hurricane')Object.keys(allData||{}).forEach(k=>{
    if(k.slice(0,7)===ym)(allData[k]||[]).forEach(e=>{if(e&&typeof e==='object')rows.push(Object.assign({},e,{_date:k,_org:'hurricane'}));});
  });
  _spvNeed(org).forEach(o=>{
    const c=_spvFetch(o,ym);
    if(c&&c.rows){c.rows.forEach(e=>rows.push(Object.assign({},e,{_org:o})));st[o]=c.err?'stale':'ok';}
    else st[o]=!window.db?'off':(c&&c.err)?'err':'loading';
  });
  return {rows,st};
}
function _spvNewG(name){return {name,n:0,rev:0,units:0,up:0,cr:0,rp:0,ch:0,td:0,tdRev:0,tdUp:0,sp:{},org:_spvOrgMap(),prod:{},list:[]};}
function _spvAdd(g,o){
  g.n++;g.rev+=o.rev;g.units+=o.units;
  if(o.up)g.up++;if(o.cr)g.cr++;if(o.rp)g.rp++;if(o.ch)g.ch++;
  if(o.test==='ya'){g.td++;g.tdRev+=o.rev;if(o.up)g.tdUp++;}
  const sk=o.org+'|'+o.sp,s=g.sp[sk]||(g.sp[sk]={sp:o.sp,org:o.org,n:0,rev:0,ya:{n:0,rev:0},tidak:{n:0,rev:0}});
  s.n++;s.rev+=o.rev;const tk=o.test==='ya'?'ya':'tidak';s[tk].n++;s[tk].rev+=o.rev;
  g.org[o.org].n++;g.org[o.org].rev+=o.rev;
  o.prods.forEach(p=>{const q=g.prod[p.prod]||(g.prod[p.prod]={prod:p.prod,units:0,rev:0});q.units+=p.units;q.rev+=p.rev;});
  g.list.push(o);
}
function _spvAgg(rows,org){
  const orders={},chan={},legacy=_spvOrgMap();
  rows.forEach(e=>{
    if(org!=='all'&&e._org!==org)return;
    const isCh=_spvIsChannel(e.sp);
    if(e.src!=='closing'){if(!isCh){legacy[e._org].n++;legacy[e._org].rev+=+e.revenue||0;}return;}
    const id=e._org+'|'+(e.orderId||('?'+e._date+'|'+e.sp+'|'+(e.custKey||'')+'|'+(e.ts||'')));
    if(isCh&&_spvName(e.spv)===_SPV_TANPA){chan[id]=1;return;}   // channel tanpa SPV: bukan pembanding
    let o=orders[id];
    if(!o)o=orders[id]={id,org:e._org,date:e._date,sp:String(e.sp||'—'),team:e.team||'',spv:_spvName(e.spv),rev:0,units:0,prods:[],
      tested:Array.isArray(e.tested)?e.tested.filter(Boolean):[],test:'',up:false,cr:false,rp:false,ch:isCh,ts:+e.ts||0};
    const u=+e.units||1,r=+e.revenue||0;
    o.rev+=r;o.units+=u;o.prods.push({prod:e.prod||'—',units:u,rev:r,addon:!!e.addon});
    if(e.test==='ya')o.test='ya';else if(!o.test&&e.test)o.test=e.test;
    if(_hasTag(e,'upsell'))o.up=true;
    if(_hasTag(e,'cross'))o.cr=true;
    if(_hasTag(e,'repeat'))o.rp=true;
    if(+e.ts&&(!o.ts||+e.ts<o.ts))o.ts=+e.ts;
  });
  const by={};
  Object.values(orders).forEach(o=>{
    const k=o.spv.toLowerCase();
    _spvAdd(by[k]||(by[k]=_spvNewG(o.spv)),o);
    if(k==='tanpa spv'&&o.test==='ya')_spvAdd(by[_SPV_TD]||(by[_SPV_TD]=_spvNewG('Tanpa SPV · test drive')),o);
  });
  return {by,legacy,chan:Object.keys(chan).length,chSpv:Object.values(orders).filter(o=>o.ch).length};
}
// fokus keyboard bertahan setelah render ulang (innerHTML mengganti semua elemen)
function _spvFocusSel(box){
  const a=document.activeElement;if(!a||!box.contains(a)||!a.dataset)return null;
  const d=a.dataset,q=v=>window.CSS&&CSS.escape?CSS.escape(v):String(v).replace(/["\\]/g,'\\$&');
  if(d.spv!=null)return '[data-spv="'+q(d.spv)+'"]';
  if(d.spvM)return '[data-spv-m="'+q(d.spvM)+'"]';
  if(d.spvO)return '[data-spv-o="'+q(d.spvO)+'"]';
  if(d.spvRetry)return '[data-spv-retry]';
  if(d.spvX)return '[data-spv-x]';
  return null;
}
function _spvPaint(box,h,keep,fsel){
  box.innerHTML=h;
  box.querySelectorAll('[data-keep]').forEach(n=>{if(keep[n.dataset.keep])n.scrollLeft=keep[n.dataset.keep];});
  const sel=_spvFocusNext||fsel;_spvFocusNext=null;
  const n=sel&&box.querySelector(sel);
  if(n)try{n.focus({preventScroll:true});}catch(e){}
}

function renderSpvInsights(){
  const box=document.getElementById('insSpv');if(!box)return;
  _spvBind(box);_spvCfgLoad();
  const months=_spvMonths();
  if(!months.includes(_spvSt.month))_spvSt.month=months[0];
  const ym=_spvSt.month,org=_spvSt.org;
  const pct=(a,b)=>b>0?Math.round(a/b*100):0;
  const esc=_htmlEsc;
  const orgOf=k=>_SPV_ORGS.find(o=>o.k===k)||_SPV_ORGS[0];
  const orgLbl=org==='all'?'Semua tim':orgOf(org).n;
  // posisi gulir + fokus dipertahankan saat data baru masuk / render ulang
  const keep={};box.querySelectorAll('[data-keep]').forEach(n=>{keep[n.dataset.keep]=n.scrollLeft;});
  const fsel=_spvFocusSel(box);

  const cur=_spvCollect(ym,org);
  const need=_spvNeed(org);
  const loading=need.filter(o=>cur.st[o]==='loading');
  const failed=need.filter(o=>cur.st[o]==='err'||cur.st[o]==='off');

  let h='<div class="spv-ctl">'+
    '<div class="spv-chips" data-keep="m" role="group" aria-label="Bulan">'+months.map(m=>`<button type="button" class="spv-chip${m===ym?' on':''}" data-spv-m="${m}" aria-pressed="${m===ym}">${_spvLbl(m)}</button>`).join('')+'</div>'+
    '<div class="spv-chips" data-keep="o" role="group" aria-label="Tim">'+[{k:'all',n:'Semua tim'}].concat(_SPV_ORGS).map(o=>`<button type="button" class="spv-chip${o.k===org?' on':''}" data-spv-o="${o.k}" aria-pressed="${o.k===org}">${o.c?`<span class="spv-dot" style="background:${o.c}"></span>`:''}${o.n}</button>`).join('')+'</div>'+
  '</div>';

  if(loading.length){   // paling lama _SPV_TIMEOUT, lalu tampil dengan banner merah
    _spvPaint(box,h+`<div class="spv-loading">Memuat data ${loading.map(o=>orgOf(o).n).join(' & ')} — ${_spvLbl(ym)}…</div>`,keep,fsel);
    return;
  }
  if(failed.length){
    h+=`<div class="spv-banner">Data ${failed.map(o=>orgOf(o).n).join(' & ')} gagal dimuat — angka di bawah <b>belum termasuk</b> tim itu. <button type="button" class="spv-retry" data-spv-retry="1">Coba lagi</button></div>`;
  }

  const A=_spvAgg(cur.rows,org);
  const base=A.by['tanpa spv']||null,BT=A.by[_SPV_TD]||null;
  // SPV terdaftar di dashboard yang dipilih (ikut tampil walau belum ada closing)
  const reg=[];
  if(_spvCfg.lists)(org==='all'?_SPV_ORGS.map(o=>o.k):[org]).forEach(o=>(_spvCfg.lists[o]||[]).forEach(n=>{if(!reg.some(x=>x.toLowerCase()===n.toLowerCase()))reg.push(n);}));
  else _SPV_DEF.forEach(n=>reg.push(n));
  reg.forEach(n=>{
    const k=n.toLowerCase();
    if(k===_SPV_TD)return;
    if(!A.by[k])A.by[k]=Object.assign(_spvNewG(n),{_reg:1});
    else A.by[k].name=n;   // ejaan resmi dari daftar SPV
  });
  const spvs=Object.keys(A.by).filter(k=>k!=='tanpa spv'&&k!==_SPV_TD).map(k=>Object.assign({k},A.by[k]))
    .sort((a,b)=>b.rev-a.rev||b.n-a.n||a.name.localeCompare(b.name));
  const S=spvs.reduce((t,g)=>{t.n+=g.n;t.rev+=g.rev;t.up+=g.up;t.cr+=g.cr;t.rp+=g.rp;t.td+=g.td;t.tdRev+=g.tdRev;t.tdUp+=g.tdUp;return t;},{n:0,rev:0,up:0,cr:0,rp:0,td:0,tdRev:0,tdUp:0});
  const B=base||_spvNewG(_SPV_TANPA),T=BT||_spvNewG('');
  const totN=S.n+B.n,totRev=S.rev+B.rev;
  const avgT=T.n?T.rev/T.n:0;                       // pembanding: rata-rata closing test drive tanpa SPV
  const small=n=>n>0&&n<5?' spv-small':'';
  // ±% rata-rata closing test drive vs pembanding; pudar kalau salah satu sisi < 5 closing
  const delta=(a,an,b,bn)=>{
    if(!an||!bn||!a||!b)return '';
    const d=Math.round((a/b-1)*100);
    return `<span class="${d>=0?'spv-up':'spv-dn'}${an<5||bn<5?' spv-small':''}">${d>=0?'+':'−'}${Math.abs(d)}%</span>`;
  };
  const active=spvs.filter(g=>g.n>0);
  const tdAvgS=S.td?S.tdRev/S.td:0;

  // KPI
  h+='<div class="ins-kpi-row spv-kpis">'+
    `<div class="ins-kpi-card"><div class="ins-kpi-lbl">Closing dengan SPV</div><div class="ins-kpi-val">${S.n}</div><div class="ins-kpi-sub">${pct(S.n,totN)}% dari ${totN} closing Form Closing</div></div>`+
    `<div class="ins-kpi-card"><div class="ins-kpi-lbl">Omzet dengan SPV</div><div class="ins-kpi-val" style="font-size:22px">${fRp(S.rev)}</div><div class="ins-kpi-sub">${pct(S.rev,totRev)}% dari ${fRp(totRev)} omzet Form Closing</div></div>`+
    `<div class="ins-kpi-card"><div class="ins-kpi-lbl">Rata-rata closing test drive</div><div class="ins-kpi-val" style="font-size:22px">${S.td?fRp(Math.round(tdAvgS)):'—'}</div><div class="ins-kpi-sub">${T.n?`tanpa SPV ${fRp(Math.round(avgT))} (${T.n} closing) ${delta(tdAvgS,S.td,avgT,T.n)}`:'belum ada pembanding tanpa SPV'}</div></div>`+
    `<div class="ins-kpi-card"><div class="ins-kpi-lbl">Upsell rate (test drive)</div><div class="ins-kpi-val">${S.td?pct(S.tdUp,S.td)+'<span class="u">%</span>':'—'}</div><div class="ins-kpi-sub">${T.n?`<span class="${S.td<5||T.n<5?'spv-small':''}">tanpa SPV ${pct(T.up,T.n)}% (${T.n} closing)</span>`:'belum ada pembanding tanpa SPV'}</div></div>`+
    `<div class="ins-kpi-card"><div class="ins-kpi-lbl">SPV aktif</div><div class="ins-kpi-val">${active.length}<span class="u"> / ${spvs.length}</span></div><div class="ins-kpi-sub">${active.length?'teratas: '+esc(active[0].name):'belum ada closing'}</div></div>`+
  '</div>';

  // Tabel ranking
  const rate=(a,n)=>n?`${pct(a,n)}%<span class="spv-sub">${a} closing</span>`:'—';
  const teams=g=>_SPV_ORGS.filter(o=>g.org[o.k].n>0).map(o=>`<span class="spv-pill" style="color:${o.c}" title="${o.n}: ${g.org[o.k].n} closing · ${fFull(Math.round(g.org[o.k].rev))}">${o.s} ${g.org[o.k].n}</span>`).join('')||'—';
  const row=(g,i,cls)=>{
    const avg=g.n?g.rev/g.n:0,open=_spvSt.open===g.k,isBase=cls==='base';
    const sub=g.k===_SPV_TD?'pembanding untuk ± rata-rata':g.n?`${pct(g.td,g.n)}% test drive · ${g.units} unit${g.ch?` · ${g.ch} via channel`:''}`:'belum ada closing';
    const d=!isBase&&g.n?delta(g.td?g.tdRev/g.td:0,g.td,avgT,T.n):'';
    return `<tr class="${cls||''}${open?' on':''}" data-spv="${esc(g.k)}" tabindex="0" role="button" aria-expanded="${open}">
      <td>${i==null?'':`<span class="med ${rcl(i)}">${md(i)}</span>`}</td>
      <td><b class="spv-nm">${esc(g.name)}</b><span class="spv-sub${isBase?'':small(g.n)}">${sub}</span></td>
      <td><span class="nb">${g.n}</span></td>
      <td><span class="rc">${fRp(Math.round(g.rev))}</span>${g.k===_SPV_TD?'':`<span class="spv-sub">${pct(g.rev,totRev)}% dari total</span>`}</td>
      <td>${g.n?fRp(Math.round(avg)):'—'}${d?`<span class="spv-sub">${d} vs tanpa SPV</span>`:''}</td>
      <td class="spv-r${small(g.n)}" style="color:#ff6b1a">${rate(g.up,g.n)}</td>
      <td class="spv-r${small(g.n)}" style="color:#7c4dff">${rate(g.cr,g.n)}</td>
      <td class="spv-r${small(g.n)}" style="color:#00e676">${rate(g.rp,g.n)}</td>
      <td><span class="nb">${Object.keys(g.sp||{}).length||'—'}</span></td>
      <td>${teams(g)}</td>
    </tr>`;
  };
  let ri=0;
  const body=active.map(g=>row(g,ri++)).join('')+
    spvs.filter(g=>!g.n).map(g=>row(g,null,'zero')).join('')+
    (base?row(Object.assign({k:'tanpa spv'},base),null,'base'):'')+
    (BT?row(Object.assign({k:_SPV_TD},BT),null,'base'):'')+
    `<tr class="tot"><td></td><td><b>Total Form Closing</b><span class="spv-sub">${orgLbl} · ${_spvLbl(ym)}</span></td><td><span class="nb">${totN}</span></td><td><span class="rc">${fRp(Math.round(totRev))}</span></td><td>${totN?fRp(Math.round(totRev/totN)):'—'}</td>`+
    `<td class="spv-r" style="color:#ff6b1a">${rate(S.up+B.up,totN)}</td><td class="spv-r" style="color:#7c4dff">${rate(S.cr+B.cr,totN)}</td><td class="spv-r" style="color:#00e676">${rate(S.rp+B.rp,totN)}</td><td></td><td></td></tr>`;
  h+=`<div class="sl">Ranking SPV — ${_spvLbl(ym)} · ${orgLbl}</div>`+
    `<div class="spv-hint">Ketuk nama SPV untuk melihat sales yang didampingi, produk, dan daftar closing-nya.</div>`+
    `<div class="tw spv-tw" data-keep="t"><table class="spv-tbl"><thead><tr><th>#</th><th>SPV</th><th>Closing</th><th>Omzet</th><th>Rata-rata / closing</th><th>Upsell</th><th>Cross</th><th>Repeat</th><th>Sales</th><th>Tim</th></tr></thead><tbody>${totN||spvs.length?body:'<tr><td colspan="10" style="text-align:center;color:#404065;padding:20px;">Belum ada closing bulan ini</td></tr>'}</tbody></table></div>`;

  // Detail SPV yang dibuka
  const og=!_spvSt.open?null:_spvSt.open==='tanpa spv'?(base&&Object.assign({k:'tanpa spv'},base)):_spvSt.open===_SPV_TD?(BT&&Object.assign({k:_SPV_TD},BT)):spvs.find(g=>g.k===_spvSt.open);
  if(_spvSt.open&&!og)_spvSt.open='';
  if(og)h+=_spvDetail(og,ym,orgLbl,base,esc);

  // Tren per bulan (≤ 6 bulan sampai bulan terpilih)
  h+=_spvTrend(months,ym,org,esc);

  // Catatan kaki — apa yang dibandingkan dan apa yang TIDAK dihitung
  const lg=_SPV_ORGS.filter(o=>A.legacy[o.k].n>0).map(o=>`${o.n} ${A.legacy[o.k].n} penjualan (${fRp(Math.round(A.legacy[o.k].rev))})`);
  h+=`<div class="spv-foot">Dihitung dari Form Closing: 1 closing = 1 ID transaksi (bisa beberapa produk). `+
    `“± vs tanpa SPV” membandingkan rata-rata closing test drive bersama SPV dengan closing test drive tanpa SPV — closing langsung order hampir tidak pernah membawa SPV dan tiketnya lebih kecil, jadi tidak dipakai sebagai pembanding.`+
    (A.chan?` ${A.chan} closing akun channel (Shopee/Tokopedia/TikTok) tanpa SPV tidak dihitung.`:'')+
    (A.chSpv?` ${A.chSpv} closing akun channel yang membawa SPV dihitung ke SPV-nya.`:'')+
    (lg.length?` Penjualan lewat Quick Add / form lama tidak punya data SPV dan tidak dihitung: ${lg.join(' · ')}.`:'')+
    ` Angka dari kurang dari 5 closing ditampilkan pudar (sampel kecil).</div>`;

  _spvPaint(box,h,keep,fsel);
}

function _spvDetail(g,ym,orgLbl,base,esc){
  const orgOf=k=>_SPV_ORGS.find(o=>o.k===k)||_SPV_ORGS[0];
  const badge=k=>{const o=orgOf(k);return `<span class="spv-pill" style="color:${o.c}">${o.s}</span>`;};
  const sellers=Object.values(g.sp).sort((a,b)=>b.rev-a.rev||b.n-a.n);
  const prods=Object.values(g.prod).sort((a,b)=>b.rev-a.rev||b.units-a.units);
  // pembanding sales yang sama: tiap closing bersama SPV dibandingkan dengan closing TANPA SPV dari
  // sales yang sama DAN tipe order yang sama (test drive vs test drive, langsung vs langsung), min 2
  let cmp='';
  if(g.k!=='tanpa spv'&&g.k!==_SPV_TD){
    let a=0,b=0,c=0;const who={};
    g.list.forEach(o=>{
      const s=base&&base.sp[o.org+'|'+o.sp],t=s&&s[o.test==='ya'?'ya':'tidak'];
      if(t&&t.n>=2){a+=o.rev;b+=t.rev/t.n;c++;who[o.org+'|'+o.sp+'|'+(o.test==='ya'?'ya':'tidak')]=t.n;}
    });
    const bn=Object.values(who).reduce((x,y)=>x+y,0),ns=new Set(Object.keys(who).map(k=>k.split('|').slice(0,2).join('|'))).size;
    if(c){
      const d=Math.round((a/b-1)*100);
      cmp=`<div class="spv-fair${c<5?' spv-small':''}">Dibanding sales yang sama tanpa SPV (tipe order sama, ${ns} sales): ${c} closing bersama ${esc(g.name)} rata-rata <b>${fRp(Math.round(a/c))}</b> · ${bn} closing mereka tanpa SPV rata-rata <b>${fRp(Math.round(b/c))}</b> <span class="${d>=0?'spv-up':'spv-dn'}">${d>=0?'+':'−'}${Math.abs(d)}%</span></div>`;
    }else cmp=`<div class="spv-fair spv-small">Belum cukup data pembanding: belum ada sales yang punya ≥2 closing tanpa SPV dengan tipe order yang sama bulan ini.</div>`;
  }
  const list=g.list.slice().sort((a,b)=>b.date.localeCompare(a.date)||b.ts-a.ts);
  const CAP=60;
  const tag=(on,cls,l)=>on?`<span class="ins-tag ${cls}">${l}</span>`:'';
  const rowsH=list.slice(0,CAP).map(o=>{
    const closed=o.prods.map(p=>esc(p.prod)+(p.units>1?' ×'+p.units:'')).join(', ');
    const tested=o.test==='ya'?(o.tested.length?o.tested.map(esc).join(', '):'test drive'):'langsung order';
    const d=new Date(o.date+'T00:00:00');
    return `<tr><td><span class="nb">${d.getDate()} ${_SPV_MON[d.getMonth()]}</span></td><td>${badge(o.org)}</td><td><span class="nb" style="color:#e8e8f8">${esc(o.sp)}</span>${o.ch?'<span class="spv-sub">akun channel</span>':''}</td>`+
      `<td><span class="spv-sub" style="margin:0">${tested} →</span>${closed}</td><td>${tag(o.up,'upsell','Upsell')}${tag(o.cr,'cross','Cross')}${tag(o.rp,'repeat','Repeat')}</td><td><span class="rc">${fRp(Math.round(o.rev))}</span></td></tr>`;
  }).join('');
  const mini=(arr,f)=>arr.length?arr.map(f).join(''):'<div class="ins-lb-empty">—</div>';
  return `<div class="ins-panel spv-det" id="spvDetail">
    <div class="spv-det-hd"><div><div class="ins-pt">${esc(g.name)}</div><div class="spv-sub" style="margin-top:4px">${_spvLbl(ym)} · ${orgLbl} · ${g.n} closing · ${fRp(Math.round(g.rev))} · ${g.units} unit · ${g.n?Math.round(g.td/g.n*100):0}% test drive</div></div>
      <button type="button" class="spv-x" data-spv-x="1" aria-label="Tutup">✕</button></div>
    ${cmp}
    <div class="spv-det-grid">
      <div><div class="spv-det-t">Sales yang didampingi (${sellers.length})</div>${mini(sellers,s=>`<div class="spv-mini">${badge(s.org)}<span class="spv-mini-n">${esc(s.sp)}</span><span>${s.n}×</span><span class="rc">${fRp(Math.round(s.rev))}</span></div>`)}</div>
      <div><div class="spv-det-t">Produk closing (${prods.length})</div>${mini(prods,p=>`<div class="spv-mini"><span class="spv-mini-n">${esc(p.prod)}</span><span>${p.units} unit</span><span class="rc">${fRp(Math.round(p.rev))}</span></div>`)}</div>
    </div>
    <div class="spv-det-t" style="margin-top:14px">Daftar closing${list.length>CAP?` (${CAP} terbaru dari ${list.length})`:` (${list.length})`}</div>
    <div class="tw spv-tw" data-keep="d"><table class="spv-list"><thead><tr><th>Tgl</th><th>Tim</th><th>Sales</th><th>Test drive → Closing</th><th>Tag</th><th>Omzet</th></tr></thead><tbody>${rowsH||'<tr><td colspan="6" style="text-align:center;color:#404065;padding:16px;">Belum ada closing</td></tr>'}</tbody></table></div>
  </div>`;
}

function _spvTrend(months,ym,org,esc){
  const win=months.filter(m=>m<=ym).slice(0,6).reverse();   // lama → baru, maks 6
  if(win.length<2)return `<div class="sl">Tren per bulan</div><div class="spv-hint" style="margin-bottom:18px">Tren muncul setelah ada 2 bulan data SPV (data SPV mulai ${_spvLbl(months[months.length-1])}).</div>`;
  const per={},bad={};let wait=false;
  win.forEach(m=>{
    const c=_spvCollect(m,org);
    _spvNeed(org).forEach(o=>{if(c.st[o]==='loading')wait=true;else if(c.st[o]==='err'||c.st[o]==='off')bad[m]=1;});
    per[m]=_spvAgg(c.rows,org).by;
  });
  const names={};
  win.forEach(m=>Object.keys(per[m]).forEach(k=>{if(k!=='tanpa spv'&&k!==_SPV_TD&&per[m][k].n)names[k]=per[m][k].name;}));
  const sel=per[ym]||{};
  const keys=Object.keys(names).sort((a,b)=>((sel[b]||{}).rev||0)-((sel[a]||{}).rev||0)||a.localeCompare(b));
  const cell=g=>g&&g.n?`<span class="rc">${fRp(Math.round(g.rev))}</span><span class="spv-sub">${g.n} closing</span>`:'<span style="color:#404065">—</span>';
  const cc=m=>m===ym?' class="spv-cur"':'';
  const head=win.map(m=>`<th${cc(m)}>${_spvLbl(m,true)}${bad[m]?' *':''}</th>`).join('');
  const rows=keys.map(k=>`<tr><td><b class="spv-nm">${esc(names[k])}</b></td>${win.map(m=>`<td${cc(m)}>${cell(per[m][k])}</td>`).join('')}</tr>`).join('')+
    `<tr class="base"><td>Tanpa SPV</td>${win.map(m=>`<td${cc(m)}>${cell(per[m]['tanpa spv'])}</td>`).join('')}</tr>`;
  const badM=Object.keys(bad);
  return `<div class="sl">Tren per bulan${wait?' <span class="spv-sub" style="display:inline;margin-left:6px">memuat…</span>':''}</div>`+
    `<div class="tw spv-tw" data-keep="r" style="margin-bottom:${badM.length?6:12}px"><table class="spv-trend"><thead><tr><th>SPV</th>${head}</tr></thead><tbody>${rows}</tbody></table></div>`+
    (badM.length?`<div class="spv-hint" style="margin:0 2px 12px">* ${badM.map(m=>_spvLbl(m)).join(', ')}: data tim lain gagal dimuat — belum lengkap.</div>`:'');
}

function _spvBind(box){
  if(box.__spvB)return;box.__spvB=1;
  const act=t=>{
    let scroll=false;
    if(t.dataset.spvM){_spvSt.month=t.dataset.spvM;_spvSt.open='';}
    else if(t.dataset.spvO){_spvSt.org=t.dataset.spvO;}
    else if(t.dataset.spvX){const k=_spvSt.open;_spvSt.open='';if(k)_spvFocusNext='[data-spv="'+(window.CSS&&CSS.escape?CSS.escape(k):k)+'"]';}
    else if(t.dataset.spvRetry){_spvNeed(_spvSt.org).forEach(o=>_spvFetch(o,_spvSt.month,true));}
    else if(t.dataset.spv!=null){_spvSt.open=_spvSt.open===t.dataset.spv?'':t.dataset.spv;scroll=!!_spvSt.open;}
    renderSpvInsights();
    if(scroll){const d=document.getElementById('spvDetail');if(d&&d.scrollIntoView)d.scrollIntoView({block:'nearest',behavior:'smooth'});}
  };
  const pick=ev=>{const t=ev.target.closest('[data-spv-m],[data-spv-o],[data-spv-x],[data-spv-retry],[data-spv]');return t&&box.contains(t)?t:null;};
  box.addEventListener('click',ev=>{const t=pick(ev);if(t)act(t);});
  box.addEventListener('keydown',ev=>{if(ev.key!=='Enter'&&ev.key!==' ')return;const t=pick(ev);if(t&&t.tagName==='TR'){ev.preventDefault();act(t);}});
}

// ══ PERFORMANCE WARNING ══
let _warnThresh={rev:50000000,chats:7,calls:7,fups:15};
// Load saved thresholds
try{const s=JSON.parse(localStorage.getItem('hxcs_warn_thresh')||'null');if(s)Object.assign(_warnThresh,s);}catch(e){}

function toggleWarnThreshEdit(){
  const showing=document.getElementById('wtRevIn').style.display!=='none';
  if(showing){
    // Cancel edit
    document.getElementById('wtRev').style.display='';
    document.getElementById('wtRevIn').style.display='none';
    document.getElementById('wtChats').style.display='';
    document.getElementById('wtChatsIn').style.display='none';
    document.getElementById('wtCalls').style.display='';
    document.getElementById('wtCallsIn').style.display='none';
    document.getElementById('wtFups').style.display='';
    document.getElementById('wtFupsIn').style.display='none';
    document.getElementById('warnThreshSaveBtn').style.display='none';
  } else {
    document.getElementById('wtRevIn').value=_warnThresh.rev;
    document.getElementById('wtChatsIn').value=_warnThresh.chats;
    document.getElementById('wtCallsIn').value=_warnThresh.calls;
    document.getElementById('wtFupsIn').value=_warnThresh.fups;
    document.getElementById('wtRev').style.display='none';
    document.getElementById('wtRevIn').style.display='';
    document.getElementById('wtChats').style.display='none';
    document.getElementById('wtChatsIn').style.display='';
    document.getElementById('wtCalls').style.display='none';
    document.getElementById('wtCallsIn').style.display='';
    document.getElementById('wtFups').style.display='none';
    document.getElementById('wtFupsIn').style.display='';
    document.getElementById('warnThreshSaveBtn').style.display='';
  }
}

function saveWarnThresh(){
  const parseNum=v=>{const n=parseInt(String(v||'').replace(/[^0-9]/g,''));return isNaN(n)?0:n;};
  _warnThresh={
    rev:parseNum(document.getElementById('wtRevIn').value)||50000000,
    chats:parseNum(document.getElementById('wtChatsIn').value)||7,
    calls:parseNum(document.getElementById('wtCallsIn').value)||7,
    fups:parseNum(document.getElementById('wtFupsIn').value)||15,
  };
  try{localStorage.setItem('hxcs_warn_thresh',JSON.stringify(_warnThresh));}catch(e){}
  toggleWarnThreshEdit();
  showToast('Thresholds saved','success');
  renderWarning();
}

// Marketplace / channel accounts excluded from Warning page (not real reps)
const _WARN_EXCLUDE=['Tokopedia','Live tiktok','Shopee live','Shopee','TIKTOK'];
const _isWarnExcluded=(sp)=>_WARN_EXCLUDE.some(x=>x.toLowerCase()===String(sp||'').toLowerCase());
// Channels that do NOT need to log daily calls/follow-ups — hidden from the
// "belum laporan" tracker and the activity form (sales/omset unaffected)
const _ACT_EXCLUDE=['Live tiktok','Shopee live'];
// Tim yang anggotanya TIDAK lapor chat/call/follow-up (Jeff 2026-12-03: host TikTok live
// cukup input order). Dicocokkan lewat roster live — keluar dari tim ini = wajib lapor lagi.
// (sama dengan assistant/boot.js — ubah bersama)
const _ACT_EXCLUDE_TEAMS=['TEAM TIKTOK LIVE'];
const _inActExclTeam=(sp)=>{
  const n=String(sp||'').trim().toLowerCase();if(!n)return false;
  return Object.keys(TM||{}).some(t=>_ACT_EXCLUDE_TEAMS.some(x=>x.toLowerCase()===t.toLowerCase())&&((TM[t]||{}).m||[]).some(m=>String(m).trim().toLowerCase()===n));
};
const _isActExcluded=(sp)=>_ACT_EXCLUDE.some(x=>x.toLowerCase()===String(sp||'').toLowerCase())||_isLeader(sp)||_inActExclTeam(sp);   // team lead juga tidak lapor chat/call/follow-up

function renderWarning(){
  // Update threshold display labels
  document.getElementById('wtRev').textContent=fRp(_warnThresh.rev);
  document.getElementById('wtChats').textContent=_warnThresh.chats;
  document.getElementById('wtCalls').textContent=_warnThresh.calls;
  document.getElementById('wtFups').textContent=_warnThresh.fups;
  document.getElementById('wsRevThresh').textContent=fRp(_warnThresh.rev);
  document.getElementById('wsChatsThresh').textContent=_warnThresh.chats;
  document.getElementById('wsCallsThresh').textContent=_warnThresh.calls;
  document.getElementById('wsFupsThresh').textContent=_warnThresh.fups;

  // Build per-SP aggregates:
  // - revenue = TOTAL across all dates
  // - chats/calls/fups = MOST RECENT log entry's values (with date)
  // (marketplace/channel accounts are excluded entirely)
  // ROSTER IS THE ONLY SOURCE OF NAMES HERE. Old records must never re-add a
  // person: someone removed from config/teams (resigned, moved out) has to
  // disappear from Warning, even though their historical records stay.
  const spMap={};
  const _wKey={},_wName={};                      // lookup: exact sp|team, and name-only
  const _wNorm=s=>String(s||'').trim().toLowerCase();
  Object.entries(TM).forEach(([team,tc])=>{
    (tc.m||[]).forEach(sp=>{
      if(_isWarnExcluded(sp)||_isLeader(sp))return;
      const k=sp+'|'+team;
      const noAct=_isActExcluded(sp);   // mis. host TikTok live: hanya dinilai omzet
      spMap[k]={sp,team,revenue:0,chats:0,calls:0,fups:0,lastDate:null,lastDateLbl:noAct?'tidak lapor aktivitas':'Never logged',noAct};
      _wKey[_wNorm(sp)+'|'+_wNorm(team)]=k;
      const n=_wNorm(sp);
      _wName[n]=(_wName[n]===undefined)?k:null;  // null = name used by 2+ teams (ambiguous)
    });
  });
  // Map a record to a CURRENT roster member. Falls back to name-only so that a
  // rep who changed team keeps their old history; returns null for ex-members,
  // whose records are then ignored entirely.
  const _wResolve=(sp,team)=>{
    const ek=_wKey[_wNorm(sp)+'|'+_wNorm(team)];
    if(ek)return ek;
    return _wName[_wNorm(sp)]||null;
  };

  // Sum total revenue across ALL dates (ex-members skipped)
  Object.keys(allData||{}).forEach(k=>{
    (allData[k]||[]).forEach(e=>{
      if(!e||typeof e!=='object')return;
      const key=_wResolve(e.sp,e.team);
      if(!key||!spMap[key])return;
      spMap[key].revenue+=(e.revenue||0);
    });
  });

  // For each SP, find their MOST RECENT activity log entry (ex-members skipped)
  const actDates=Object.keys(allActs||{}).sort().reverse(); // newest first
  for(const date of actDates){
    const dayAgg={};
    (allActs[date]||[]).forEach(a=>{
      if(!a||typeof a!=='object')return;
      const key=_wResolve(a.sp,a.team);
      if(!key||!spMap[key]||spMap[key].lastDate||spMap[key].noAct)return;   // already has a newer log / doesn't report
      const g=dayAgg[key]||(dayAgg[key]={chats:0,calls:0,fups:0});
      g.chats+=(a.chats||0);g.calls+=(a.calls||0);g.fups+=(a.fups||0);
    });
    Object.keys(dayAgg).forEach(key=>{
      const s=spMap[key];
      s.chats=dayAgg[key].chats;s.calls=dayAgg[key].calls;s.fups=dayAgg[key].fups;
      s.lastDate=date;
      const d=new Date(date+'T00:00:00');
      s.lastDateLbl=d.toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric'});
    });
  }

  const sps=Object.values(spMap);

  // Categorize
  const failsRev=sps.filter(s=>s.revenue<_warnThresh.rev);
  const failsChats=sps.filter(s=>!s.noAct&&s.chats<_warnThresh.chats);
  const failsCalls=sps.filter(s=>!s.noAct&&s.calls<_warnThresh.calls);
  const failsFups=sps.filter(s=>!s.noAct&&s.fups<_warnThresh.fups);

  const issuesPerSP={};
  sps.forEach(s=>{
    const issues=[];
    if(s.revenue<_warnThresh.rev)issues.push({type:'rev',curr:s.revenue,thresh:_warnThresh.rev,gap:_warnThresh.rev-s.revenue});
    if(!s.noAct&&s.chats<_warnThresh.chats)issues.push({type:'chats',curr:s.chats,thresh:_warnThresh.chats,gap:_warnThresh.chats-s.chats,date:s.lastDateLbl});
    if(!s.noAct&&s.calls<_warnThresh.calls)issues.push({type:'calls',curr:s.calls,thresh:_warnThresh.calls,gap:_warnThresh.calls-s.calls,date:s.lastDateLbl});
    if(!s.noAct&&s.fups<_warnThresh.fups)issues.push({type:'fups',curr:s.fups,thresh:_warnThresh.fups,gap:_warnThresh.fups-s.fups,date:s.lastDateLbl});
    issuesPerSP[s.sp+'|'+s.team]={sp:s.sp,team:s.team,issues,lastDateLbl:s.lastDateLbl};
  });

  // ALL flagged SPs (1+ issues), sorted most severe first
  const allFlagged=Object.values(issuesPerSP).filter(x=>x.issues.length>=1).sort((a,b)=>b.issues.length-a.issues.length);
  const flaggedTotal=allFlagged.length;
  const goodSPs=sps.filter(s=>issuesPerSP[s.sp+'|'+s.team].issues.length===0);

  // Summary
  document.getElementById('warnTotalCount').textContent=flaggedTotal;
  const flbl=document.getElementById('warnFlaggedCountLbl');
  if(flbl)flbl.textContent='('+flaggedTotal+')';
  if(flaggedTotal===0){
    document.getElementById('warnSummaryText').textContent='All clear! Every SP meets all thresholds.';
  } else {
    document.getElementById('warnSummaryText').textContent=`${flaggedTotal} salespeople below thresholds`;
  }

  const tcGet=t=>TM[t]||{c:'#888',bg:'#161624',e:''};
  const issueLbl=(t)=>({rev:'LOW REV',chats:'LOW CHATS',calls:'LOW CALLS',fups:'LOW FUPS'}[t]||t);

  // Critical card
  const renderCriticalCard=x=>{
    const tc=tcGet(x.team);
    return `<div class="warn-crit-card">
      <div class="av" style="background:${tc.bg};color:${tc.c}">${x.sp[0]}</div>
      <div>
        <div class="warn-crit-name">${x.sp}</div>
        <div class="warn-crit-team">${teamChip(x.team)}Team ${x.team} · last log ${x.lastDateLbl}</div>
        <div class="warn-crit-issues">${x.issues.map(i=>`<span class="warn-crit-issue">${issueLbl(i.type)}</span>`).join('')}</div>
      </div>
      <div>
        <div class="warn-crit-count">${x.issues.length}</div>
        <div class="warn-crit-count-lbl">ISSUES</div>
      </div>
    </div>`;
  };
  // Team ordering helper
  const teamOrder=_TEAM_ORDER;
  const sortByTeam=(a,b)=>{
    const ai=teamOrder.indexOf(a.team);const bi=teamOrder.indexOf(b.team);
    return (ai===-1?99:ai)-(bi===-1?99:bi);
  };

  // Group array of {team,...} by team in nav order, return [{team,tc,items},...]
  const groupByTeam=arr=>{
    const m={};
    arr.forEach(x=>{
      if(!m[x.team])m[x.team]=[];
      m[x.team].push(x);
    });
    return Object.keys(m).sort((a,b)=>{
      const ai=teamOrder.indexOf(a);const bi=teamOrder.indexOf(b);
      return (ai===-1?99:ai)-(bi===-1?99:bi);
    }).map(team=>({team,tc:tcGet(team),items:m[team]}));
  };

  // ALL FLAGGED — grouped by team
  if(allFlagged.length===0){
    document.getElementById('warnCritical').innerHTML='<div class="warn-empty">All clear — every SP meets all thresholds</div>';
  } else {
    const grouped=groupByTeam(allFlagged);
    document.getElementById('warnCritical').innerHTML=grouped.map(g=>{
      const bg=g.tc.bg||'#161624';
      const header=`<div class="warn-team-hdr" style="border:1px solid ${g.tc.c}40;background:linear-gradient(135deg,${bg},transparent);">
        <div class="warn-team-name" style="color:${g.tc.c}">${teamChip(g.team)}Team ${g.team}</div>
        <div class="warn-team-tot">${g.items.length} flagged</div>
      </div>`;
      const cards=g.items.sort((a,b)=>b.issues.length-a.issues.length).map(renderCriticalCard).join('');
      return header+cards;
    }).join('');
  }

  // Per-category rows
  const renderRow=(s,issueType)=>{
    const tc=tcGet(s.team);
    const issue=issuesPerSP[s.sp+'|'+s.team].issues.find(i=>i.type===issueType);
    if(!issue)return '';
    let currTxt,gapTxt,subTxt='';
    if(issueType==='rev'){
      currTxt=fRp(issue.curr);
      gapTxt='-'+fRp(issue.gap);
      subTxt='total omset';
    } else {
      currTxt=issue.curr+' / '+issue.thresh;
      gapTxt='-'+issue.gap;
      subTxt=s.lastDate?'last: '+s.lastDateLbl:'NEVER LOGGED';
    }
    return `<div class="warn-row">
      <div class="av" style="background:${tc.bg};color:${tc.c}">${s.sp[0]}</div>
      <div><div class="nm">${s.sp}</div><div class="tm">${subTxt}</div></div>
      <div class="stat">${currTxt}</div>
      <div class="gap">${gapTxt}</div>
    </div>`;
  };
  const renderEmpty='<div class="warn-empty">All clear</div>';

  // Render category with team grouping
  const renderCategoryGrouped=(arr,issueType,sortFn)=>{
    if(arr.length===0)return renderEmpty;
    const grouped=groupByTeam(arr);
    return grouped.map(g=>{
      const header=`<div class="warn-team-subhdr" style="color:${g.tc.c}">${teamChip(g.team)}${g.team}</div>`;
      const rows=g.items.sort(sortFn).map(s=>renderRow(s,issueType)).join('');
      return header+rows;
    }).join('');
  };

  document.getElementById('warnRev').innerHTML=renderCategoryGrouped(failsRev,'rev',(a,b)=>a.revenue-b.revenue);
  document.getElementById('warnChats').innerHTML=renderCategoryGrouped(failsChats,'chats',(a,b)=>a.chats-b.chats);
  document.getElementById('warnCalls').innerHTML=renderCategoryGrouped(failsCalls,'calls',(a,b)=>a.calls-b.calls);
  document.getElementById('warnFups').innerHTML=renderCategoryGrouped(failsFups,'fups',(a,b)=>a.fups-b.fups);

  // Good performers
  const goodEl=document.getElementById('warnGood');
  if(goodSPs.length===0){
    goodEl.innerHTML='<div class="warn-empty">No SP currently meeting all thresholds</div>';
  } else {
    goodEl.innerHTML=goodSPs.sort((a,b)=>b.revenue-a.revenue).map(s=>{
      const tc=tcGet(s.team);
      return `<div class="warn-good-row">
        <div class="av" style="background:${tc.bg};color:${tc.c}">${s.sp[0]}</div>
        <div><div class="nm">${s.sp}</div><div class="tm">${s.team} · ${fRp(s.revenue)} omset · last log ${s.lastDateLbl}</div></div>
        <div class="badge">ALL OK</div>
      </div>`;
    }).join('');
  }
}

// ══ UPDATE OMSET ══
let omsetOffset=0;
let omsetCalYear=new Date().getFullYear();
let omsetCalMonth=new Date().getMonth();
let omsetCalMode='days';

const OMSET_FIELDS=[
  'christ_a','christ_b',
  'valen_meta','valen_shopee','maryam_meta',
  'livia_meta','livia_tokped','shifa_meta','live_tiktok',
  'stanley',
  'ivan_meta','hendri_meta',
  'agung','luthfi','rei','koko',
  'xcsr_tokped','xcsr_shopee','amel'
];

function getOmsetKey(){
  const d=new Date();d.setDate(d.getDate()+omsetOffset);return dk(d);
}

function omsetPrevDay(){omsetOffset--;updateOmsetUI();}
function omsetNextDay(){if(omsetOffset<0)omsetOffset++;updateOmsetUI();}

function updateOmsetUI(){
  const d=new Date();d.setDate(d.getDate()+omsetOffset);
  const isT=omsetOffset===0;
  document.getElementById('omsetDayLabel').textContent=isT?'TODAY':fShort(d);
  document.getElementById('omsetDateLabel').textContent=d.toLocaleDateString('id-ID',{weekday:'long',day:'numeric',month:'long',year:'numeric'});
  loadOmsetData();
}

function loadOmsetData(){
  const key=getOmsetKey();
  const load=()=>{
    const data=(window.db?null:JSON.parse(localStorage.getItem('hxcs_omset')||'{}'))||{};
    const dayData=data[key]||{};
    OMSET_FIELDS.forEach(f=>{
      const el=document.getElementById('o_'+f);
      if(el)el.value=dayData[f]||'';
    });
    recalcOmset();
  };

  if(window.db){
    window.db.ref('omset/'+key).once('value',snap=>{
      const dayData=snap.val()||{};
      OMSET_FIELDS.forEach(f=>{
        const el=document.getElementById('o_'+f);
        if(el)el.value=dayData[f]||'';
      });
      recalcOmset();
    });
  } else {
    load();
  }
}

function recalcOmset(){
  let total=0;
  OMSET_FIELDS.forEach(f=>{
    const el=document.getElementById('o_'+f);
    total+=parseFloat((el&&el.value)||0)||0;
  });
  const fmt=fFull(total);
  const el1=document.getElementById('omsetTotal');
  const el2=document.getElementById('omsetTotalBig');
  const el3=document.getElementById('omsetTotalSub');
  if(el1)el1.textContent=fmt;
  if(el2)el2.textContent=fmt;
  if(el3)el3.textContent=total>0?`${OMSET_FIELDS.filter(f=>parseFloat((document.getElementById('o_'+f)||{}).value||0)>0).length} channel diisi`:'Isi form di atas untuk melihat total';
}

function saveOmset(){
  const key=getOmsetKey();
  const data={};
  OMSET_FIELDS.forEach(f=>{
    const v=parseFloat((document.getElementById('o_'+f)||{}).value||0)||0;
    if(v>0)data[f]=v;
  });
  data.savedAt=Date.now();
  data.total=OMSET_FIELDS.reduce((a,f)=>a+(parseFloat((document.getElementById('o_'+f)||{}).value||0)||0),0);

  if(window.db){
    window.db.ref('omset/'+key).set(data).then(()=>{
      showOmsetSaved();
    }).catch(e=>showToast('Gagal simpan: '+e.message,'error'));
  } else {
    try{
      const all=JSON.parse(localStorage.getItem('hxcs_omset')||'{}');
      all[key]=data;
      localStorage.setItem('hxcs_omset',JSON.stringify(all));
      showOmsetSaved();
    }catch(e){showToast('Gagal simpan!','error');}
  }
}

function showOmsetSaved(){
  const btn=document.querySelector('#page-omset .btn.bg-gold');
  if(btn){
    const orig=btn.innerHTML;
    btn.innerHTML='Tersimpan!';
    btn.style.background='#00e676';
    setTimeout(()=>{btn.innerHTML=orig;btn.style.background='';},2000);
  }
}

// OMSET CALENDAR
function openOmsetCal(){
  const d=new Date();d.setDate(d.getDate()+omsetOffset);
  omsetCalYear=d.getFullYear();omsetCalMonth=d.getMonth();
  omsetCalMode='days';
  renderOmsetCal();
  document.getElementById('omsetCalOverlay').style.display='flex';
}
function handleOmsetCalClick(e){if(e.target===document.getElementById('omsetCalOverlay'))document.getElementById('omsetCalOverlay').style.display='none';}
function toggleOmsetYearMonth(){omsetCalMode=omsetCalMode==='days'?'yearmonth':'days';renderOmsetCal();}
function omsetCalPrevMonth(){omsetCalMonth--;if(omsetCalMonth<0){omsetCalMonth=11;omsetCalYear--;}renderOmsetCal();}
function omsetCalNextMonth(){const n=new Date();if(omsetCalYear===n.getFullYear()&&omsetCalMonth>=n.getMonth())return;omsetCalMonth++;if(omsetCalMonth>11){omsetCalMonth=0;omsetCalYear++;}renderOmsetCal();}
function omsetJumpToday(){omsetOffset=0;document.getElementById('omsetCalOverlay').style.display='none';updateOmsetUI();}

function renderOmsetCal(){
  const now=new Date();
  document.getElementById('omsetCalTopText').textContent=MONTHS_FULL[omsetCalMonth].toUpperCase()+' '+omsetCalYear;
  const lbl=document.getElementById('omsetCalTopLabel');
  lbl.className='cal-topbar-label'+(omsetCalMode==='yearmonth'?' open':'');

  const yp=document.getElementById('omsetCalYearPicker');
  const mp=document.getElementById('omsetCalMonthPicker');
  const mn=document.getElementById('omsetCalMonthNav');

  if(omsetCalMode==='yearmonth'){
    yp.className='cal-year-picker show';mp.className='cal-month-picker show';mn.style.display='none';
    let yh='';for(let y=2024;y<=now.getFullYear();y++)yh+=`<div class="cal-year-item${y===omsetCalYear?' active':''}" onclick="omsetSelYear(${y})">${y}</div>`;
    document.getElementById('omsetCalYearList').innerHTML=yh;
    setTimeout(()=>{const a=document.querySelector('#omsetCalYearList .active');if(a)a.scrollIntoView({inline:'center',behavior:'smooth'});},50);
    let mh='';MONTHS.forEach((m,i)=>{const f=omsetCalYear===now.getFullYear()&&i>now.getMonth();mh+=`<div class="cal-month-item${i===omsetCalMonth?' active':''}${f?' future':''}" onclick="${f?'':` omsetSelMonth(${i})`}">${m}</div>`;});
    mp.innerHTML=mh;
  } else {
    yp.className='cal-year-picker';mp.className='cal-month-picker';mn.style.display='flex';
    document.getElementById('omsetCalMonthDisplay').textContent=MONTHS_FULL[omsetCalMonth]+' '+omsetCalYear;
    renderOmsetDays();
  }
}

function omsetSelYear(y){omsetCalYear=y;const n=new Date();if(omsetCalYear===n.getFullYear()&&omsetCalMonth>n.getMonth())omsetCalMonth=n.getMonth();renderOmsetCal();}
function omsetSelMonth(m){omsetCalMonth=m;omsetCalMode='days';renderOmsetCal();}

function renderOmsetDays(){
  const today=new Date();today.setHours(0,0,0,0);
  const selD=new Date();selD.setDate(selD.getDate()+omsetOffset);selD.setHours(0,0,0,0);
  const selectedKey=dk(selD);
  const firstDay=new Date(omsetCalYear,omsetCalMonth,1).getDay();
  const daysInMonth=new Date(omsetCalYear,omsetCalMonth+1,0).getDate();
  let html='';
  for(let i=0;i<firstDay;i++)html+=`<div class="cal-day empty"></div>`;
  for(let d=1;d<=daysInMonth;d++){
    const date=new Date(omsetCalYear,omsetCalMonth,d);date.setHours(0,0,0,0);
    const key=dk(date);
    const isToday_=dk(today)===key;
    const isSelected=key===selectedKey;
    const isFuture=date>today;
    let cls='cal-day';
    if(isToday_)cls+=' today';
    if(isSelected)cls+=' selected';
    if(isFuture)cls+=' future';
    const onclick=isFuture?'':` onclick="omsetPickDate('${key}')"`;
    html+=`<div class="${cls}"${onclick}>${d}<span class="dot"></span></div>`;
  }
  document.getElementById('omsetCalDays').innerHTML=html;
}

function omsetPickDate(key){
  const today=new Date();today.setHours(0,0,0,0);
  const picked=new Date(key+'T00:00:00');picked.setHours(0,0,0,0);
  omsetOffset=Math.round((picked-today)/(86400000));
  document.getElementById('omsetCalOverlay').style.display='none';
  updateOmsetUI();
}

// Init omset page on load
function initOmset(){
  updateOmsetUI();
}

// ══ CUSTOM CONFIRM MODAL (mobile-safe replacement for confirm()) ══
let _confirmResolve=null;
function showConfirm(title, message, okText, isDanger){
  return new Promise(resolve=>{
    _confirmResolve=resolve;
    document.getElementById('confirmTitle').textContent=title||'Confirm';
    document.getElementById('confirmMessage').textContent=message||'';
    const btn=document.getElementById('confirmOkBtn');
    btn.textContent=okText||'Confirm';
    btn.style.background=isDanger===false?'#f5c518':'#ff3b5c';
    btn.style.color=isDanger===false?'#000':'white';
    document.getElementById('confirmMo').style.display='flex';
  });
}
function closeConfirmMo(result){
  document.getElementById('confirmMo').style.display='none';
  if(_confirmResolve){_confirmResolve(result);_confirmResolve=null;}
}


// ══════════════════════════════════════
// ══ ADMIN PANEL (window-scoped for safety) ══
// ══════════════════════════════════════
let adminUnlocked=false;
const DEFAULT_ADMIN_PWD='hurricane2026';

function getAdminPwd(){
  try{return localStorage.getItem('hxcs_admin_pwd')||window.__hxAdminPwd||DEFAULT_ADMIN_PWD;}catch(e){return window.__hxAdminPwd||DEFAULT_ADMIN_PWD;}
}

function checkAdminPwd(){
  const entered=document.getElementById('adminPwd').value;
  if(entered===getAdminPwd()){
    adminUnlocked=true;
    document.getElementById('adminLogin').style.display='none';
    document.getElementById('adminPanel').style.display='block';
    document.getElementById('adminPwdError').style.display='none';
    document.getElementById('adminPwd').value='';
    loadAdminSettings();
  } else {
    document.getElementById('adminPwdError').style.display='block';
    setTimeout(()=>document.getElementById('adminPwdError').style.display='none',3000);
  }
}

function adminLogout(){
  adminUnlocked=false;   // JANGAN pakai 'let': itu membuat variabel lokal baru
                         // sehingga status global tetap terbuka walau panel ditutup.
  document.getElementById('adminLogin').style.display='block';
  document.getElementById('adminPanel').style.display='none';
}

function loadAdminSettings(){
  // Load targets
  let cfg={};try{cfg=JSON.parse(localStorage.getItem('hxcs_config')||'{}');}catch(e){}
  document.getElementById('setChatTarget').value=cfg.chatTarget||TC;
  document.getElementById('setRevTarget').value=cfg.revTarget||TR;
  document.getElementById('setDeadline').value=cfg.deadlineHour||14;

  if(window.db){
    window.db.ref('config').once('value',snap=>{
      const c=snap.val()||{};
      if(c.chatTarget)document.getElementById('setChatTarget').value=c.chatTarget;
      if(c.revTarget)document.getElementById('setRevTarget').value=c.revTarget;
      if(c.deadlineHour)document.getElementById('setDeadline').value=c.deadlineHour;
    });
  }

  renderAdminProducts();
  renderAdminTeams();
  initEditRecords();
  initAdminQuickAdd();
}

// ══ EDIT RECORDS ══
function initEditRecords(){
  // Default to today
  document.getElementById('editFilterDate').value=dk(new Date());

  // Build SP filter dropdown
  const sel=document.getElementById('editFilterSP');
  sel.innerHTML='<option value="">All Salespeople</option>';
  Object.entries(TM).forEach(([team,tc])=>{
    tc.m.forEach(sp=>{
      sel.innerHTML+=`<option value="${sp}|${team}">${sp} (${team})</option>`;
    });
  });

  renderEditRecords();
}

function renderEditRecords(){
  const date=document.getElementById('editFilterDate').value;
  const spFilter=document.getElementById('editFilterSP').value;
  const typeFilter=document.getElementById('editFilterType').value;
  const list=document.getElementById('editRecordsList');
  const empty=document.getElementById('editRecordsEmpty');

  if(!date){
    list.innerHTML='';
    empty.style.display='block';
    empty.textContent='Pick a date to see records';
    return;
  }

  const entries=allData[date]||[];
  const acts=allActs[date]||[];

  let records=[];
  if(typeFilter!=='activity'){
    entries.forEach((e,i)=>records.push({...e,_type:'sale',_idx:i,_date:date}));
  }
  if(typeFilter!=='sales'){
    acts.forEach((a,i)=>records.push({...a,_type:'activity',_idx:i,_date:date}));
  }

  if(spFilter){
    const [sp,team]=spFilter.split('|');
    records=records.filter(r=>r.sp===sp&&r.team===team);
  }

  records.sort((a,b)=>(b.ts||0)-(a.ts||0));

  if(!records.length){
    list.innerHTML='';
    empty.style.display='block';
    empty.textContent='No records for this filter';
    return;
  }

  empty.style.display='none';
  list.innerHTML=records.map(r=>{
    const tc=TM[r.team]||{c:'#888',bg:'#161624'};
    const time=r.ts?new Date(r.ts).toLocaleTimeString('en-US',{hour:'2-digit',minute:'2-digit'}):'—';
    const lateBadge=r.isLate?'<span style="background:rgba(255,107,26,0.15);color:#ff6b1a;padding:2px 6px;border-radius:4px;font-size:8px;font-family:Space Mono,monospace;letter-spacing:1px;margin-left:6px;">LATE</span>':'';

    if(r._type==='sale'){
      return`<div style="background:#0e0e1a;border:1px solid #252540;border-radius:10px;padding:12px;">
        <div style="display:flex;align-items:center;gap:8px;margin-bottom:8px;flex-wrap:wrap;">
          <div style="width:24px;height:24px;border-radius:6px;background:${tc.bg};color:${tc.c};display:flex;align-items:center;justify-content:center;font-size:10px;font-weight:800;">${(r.sp||'?')[0]}</div>
          <div style="font-family:'Space Grotesk',sans-serif;font-size:13px;font-weight:700;color:white;">${r.sp}</div>
          <span style="font-family:'Space Mono',monospace;font-size:9px;color:#6060a0;">${r.team} · ${time}</span>
          <span style="margin-left:auto;background:rgba(0,230,118,0.1);color:#00e676;padding:3px 8px;border-radius:5px;font-size:9px;font-family:'Space Mono',monospace;letter-spacing:1px;">SALE</span>
        </div>
        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;font-size:11px;font-family:'Space Mono',monospace;color:#e8e8f8;margin-bottom:10px;">
          <div><span style="color:#6060a0;">Product:</span><br/><b style="color:#f5c518;">${r.prod||'—'}</b></div>
          <div><span style="color:#6060a0;">Units:</span><br/><b>${r.units||0}</b></div>
          <div><span style="color:#6060a0;">Revenue:</span><br/><b style="color:#f5c518;">${fFull(r.revenue||0)}</b></div>
        </div>
        <div style="display:flex;gap:6px;">
          <button onclick="openEditMo('sale','${r._date}',${r._idx})" class="btn" style="flex:1;background:rgba(245,197,24,0.1);border:1px solid rgba(245,197,24,0.3);color:#f5c518;height:32px;font-size:11px;">Edit</button>
          <button onclick="deleteRecord('sale','${r._date}',${r._idx})" class="btn" aria-label="Hapus" title="Hapus" style="background:rgba(255,59,92,0.1);border:1px solid rgba(255,59,92,0.3);color:#ff3b5c;height:32px;width:50px;font-size:14px;">✕</button>
        </div>
      </div>`;
    } else {
      return`<div style="background:#0e0e1a;border:1px solid #252540;border-radius:10px;padding:12px;">
        <div style="display:flex;align-items:center;gap:8px;margin-bottom:8px;flex-wrap:wrap;">
          <div style="width:24px;height:24px;border-radius:6px;background:${tc.bg};color:${tc.c};display:flex;align-items:center;justify-content:center;font-size:10px;font-weight:800;">${(r.sp||'?')[0]}</div>
          <div style="font-family:'Space Grotesk',sans-serif;font-size:13px;font-weight:700;color:white;">${r.sp}</div>
          <span style="font-family:'Space Mono',monospace;font-size:9px;color:#6060a0;">${r.team} · ${time}</span>${lateBadge}
          <span style="margin-left:auto;background:rgba(68,138,255,0.1);color:#448aff;padding:3px 8px;border-radius:5px;font-size:9px;font-family:'Space Mono',monospace;letter-spacing:1px;">ACTIVITY</span>
        </div>
        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;font-size:11px;font-family:'Space Mono',monospace;color:#e8e8f8;margin-bottom:10px;">
          <div><span style="color:#6060a0;">Chats:</span><br/><b style="color:#f5c518;">${r.chats||0}</b></div>
          <div><span style="color:#6060a0;">Calls:</span><br/><b style="color:#448aff;">${r.calls||0}</b>${typeof r.answered==='number'?' <span style="color:#5ac8fa">('+r.answered+' angkat)</span>':''}</div>
          <div><span style="color:#6060a0;">Followups:</span><br/><b style="color:#ff6b1a;">${r.fups||0}</b></div>
        </div>
        ${r.notes?`<div style="font-size:10px;color:#6060a0;font-family:'Space Mono',monospace;margin-bottom:10px;">${_htmlEsc(r.notes)}</div>`:''}
        <div style="display:flex;gap:6px;">
          <button onclick="openEditMo('activity','${r._date}',${r._idx})" class="btn" style="flex:1;background:rgba(245,197,24,0.1);border:1px solid rgba(245,197,24,0.3);color:#f5c518;height:32px;font-size:11px;">Edit</button>
          <button onclick="deleteRecord('activity','${r._date}',${r._idx})" class="btn" aria-label="Hapus" title="Hapus" style="background:rgba(255,59,92,0.1);border:1px solid rgba(255,59,92,0.3);color:#ff3b5c;height:32px;width:50px;font-size:14px;">✕</button>
        </div>
      </div>`;
    }
  }).join('');
}

// ══ EDIT RECORD MODAL ══
let _editMoCtx=null;
const _editMoTypes=new Set();

// Record yang diedit/dihapus dicari ulang DI SERVER saat simpan (transaction), dengan isi
// persis saat modal dibuka — indeks bisa bergeser kalau ada yang menghapus record lain
// di tanggal itu (Form Closing "Hapus", ✕ di log), dan dulu itu mengubah/menghapus
// penjualan orang lain.
function _recSig(r){try{return JSON.stringify(r,Object.keys(r).filter(k=>k.charAt(0)!=='_').sort());}catch(e){return '';}}
function _txnRecord(node,date,sig,fn){
  let found=false;
  return window.db.ref(node+'/'+date).transaction(curr=>{
    found=false;
    if(curr==null)return curr;               // cache kosong: biarkan server mengulang dengan data asli
    const isArr=Array.isArray(curr);
    const keys=isArr?curr.map((_,i)=>i):Object.keys(curr);
    for(const k of keys){
      const r=curr[k];
      if(r&&typeof r==='object'&&_recSig(r)===sig){
        found=true;
        const nv=fn(r);
        if(nv===null){
          if(isArr){curr.splice(k,1);return curr.length?curr:null;}
          curr[k]=null;return curr;
        }
        curr[k]=nv;return curr;
      }
    }
    return;                                  // tidak ketemu: batal, jangan sentuh apa pun
  }).then(res=>{if(!found||(res&&res.committed===false))throw new Error('changed');return res;});
}
function openEditMo(type,date,idx){
  const _src=type==='sale'?allData[date]:allActs[date];
  _editMoCtx={type,date,idx,sig:_recSig((_src||[])[idx]||{})};
  _editMoTypes.clear();

  if(type==='sale'){
    const r=allData[date][idx];
    const existingTypes=Array.isArray(r.saleType)?r.saleType:(r.saleType?[r.saleType]:[]);
    existingTypes.forEach(t=>_editMoTypes.add(t));
    document.getElementById('editMoTitle').textContent='Edit Sale — '+r.sp;
    document.getElementById('editMoFields').innerHTML=`
      <div class="ig" style="margin-bottom:10px;">
        <div class="igl">Product</div>
        <select id="erProd">
          ${Object.keys(P).map(p=>`<option value="${p}"${p===r.prod?' selected':''}>${p}</option>`).join('')}
        </select>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:10px;">
        <div class="ig"><div class="igl">Units</div><input type="number" id="erUnits" value="${r.units||1}" min="1"/></div>
        <div class="ig"><div class="igl">Price per unit (Rp)</div><input type="text" inputmode="numeric" id="erPrice" value="${r.price||0}"/></div>
      </div>
      <div class="ig" style="margin-bottom:10px;">
        <div class="igl">Sale Type</div>
        <div style="display:flex;gap:5px;flex-wrap:wrap;">
          <button class="sale-type-btn${existingTypes.includes('upsell')?' active-upsell':''}" id="ertb_upsell" onclick="editMoToggle('upsell')">Upselling</button>
          <button class="sale-type-btn${existingTypes.includes('cross')?' active-cross':''}" id="ertb_cross" onclick="editMoToggle('cross')">Cross Selling</button>
          <button class="sale-type-btn${existingTypes.includes('repeat')?' active-repeat':''}" id="ertb_repeat" onclick="editMoToggle('repeat')">Repeat Order</button>
        </div>
      </div>
      <div class="ig">
        <div class="igl">Notes (optional)</div>
        <input type="text" id="erNotes" value="${(r.notes||'').replace(/"/g,'&quot;')}"/>
      </div>`;
  } else {
    const r=allActs[date][idx];
    document.getElementById('editMoTitle').textContent='Edit Activity — '+r.sp;
    document.getElementById('editMoFields').innerHTML=`
      <div style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin-bottom:10px;align-items:end;">
        <div class="ig"><div class="igl">Chats</div><input type="text" inputmode="numeric" id="erChats" value="${r.chats||0}"/></div>
        <div class="ig"><div class="igl">Calls</div><input type="text" inputmode="numeric" id="erCalls" value="${r.calls||0}"/></div>
        <div class="ig"><div class="igl">Diangkat</div><input type="text" inputmode="numeric" id="erAns" value="${typeof r.answered==='number'?r.answered:''}" placeholder="—"/></div>
        <div class="ig"><div class="igl">Follow Ups</div><input type="text" inputmode="numeric" id="erFups" value="${r.fups||0}"/></div>
      </div>
      <div class="ig">
        <div class="igl">Notes (optional)</div>
        <input type="text" id="erNotes" value="${(r.notes||'').replace(/"/g,'&quot;')}"/>
      </div>`;
  }
  document.getElementById('editRecordMo').style.display='flex';
}

function editMoToggle(type){
  if(_editMoTypes.has(type))_editMoTypes.delete(type);
  else _editMoTypes.add(type);
  ['upsell','cross','repeat'].forEach(t=>{
    const btn=document.getElementById('ertb_'+t);
    if(btn)btn.className='sale-type-btn'+(_editMoTypes.has(t)?' active-'+t:'');
  });
}

function closeEditMo(){
  document.getElementById('editRecordMo').style.display='none';
  _editMoCtx=null;
}

function saveEditMo(){
  if(!_editMoCtx)return;
  const {type,date,idx,sig}=_editMoCtx;
  const _changed=err=>showToast(err&&err.message==='changed'?'Record ini sudah berubah / terhapus di HP lain — buka ulang Edit Records.':'Save failed: '+(err&&err.message),'error');
  if(type==='sale'){
    const prod=document.getElementById('erProd').value;
    const units=parseInt(document.getElementById('erUnits').value)||1;
    const price=parseInt(String(document.getElementById('erPrice').value||'').replace(/[^0-9]/g,''))||0;
    const notes=document.getElementById('erNotes').value.trim();
    // tipe lain (Test Drive / Langsung Order) dipertahankan DARI RECORD YANG DIEDIT (dicari di server);
    // tombol modal hanya mengatur upsell/cross/repeat
    const urc=[..._editMoTypes].filter(t=>['upsell','cross','repeat'].includes(t));
    const patch=r=>Object.assign(r,{prod,units,price,revenue:price*units,notes,
      saleType:(Array.isArray(r.saleType)?r.saleType:(r.saleType?[r.saleType]:[])).filter(t=>!['upsell','cross','repeat'].includes(t)).concat(urc),editedAt:Date.now()});
    if(window.db){
      showToast('Saving...','info');
      _txnRecord('scores',date,sig,patch).then(()=>{
        showToast('Sale updated!','success');
        renderEditRecords();renderAll();
      }).catch(_changed);
    } else {
      try{localStorage.setItem('hxcs',JSON.stringify({s:allData,a:allActs}));}catch(e){}
      showToast('Updated (local)','success');
      renderEditRecords();renderAll();
    }
  } else {
    const pn=v=>parseInt(String(v||'').replace(/[^0-9]/g,''))||0;
    const chats=pn(document.getElementById('erChats').value),calls=pn(document.getElementById('erCalls').value),fups=pn(document.getElementById('erFups').value);
    const _ansRaw=String((document.getElementById('erAns')||{}).value||'').trim(),_ans=_ansRaw===''?null:pn(_ansRaw);
    if(_ansRaw!==''&&!/^\d+$/.test(_ansRaw)){showToast('Diangkat harus angka (kosongkan kalau tidak tahu).','error');return;}
    if(_ans!=null&&_ans>calls){showToast('Diangkat tidak boleh lebih dari Calls.','error');return;}
    const notes=document.getElementById('erNotes').value.trim();
    if(window.db){
      showToast('Saving...','info');
      _txnRecord('activities',date,sig,r=>{Object.assign(r,{chats,calls,fups,notes,editedAt:Date.now()});if(_ans!=null)r.answered=_ans;else delete r.answered;return r;}).then(()=>{
        showToast('Activity updated!','success');
        renderEditRecords();renderAll();
      }).catch(_changed);
    } else {
      try{localStorage.setItem('hxcs',JSON.stringify({s:allData,a:allActs}));}catch(e){}
      showToast('Updated (local)','success');
      renderEditRecords();renderAll();
    }
  }
  closeEditMo();
}

async function deleteRecord(type,date,idx){
  const sig=_recSig(((type==='sale'?allData[date]:allActs[date])||[])[idx]||{});   // isi record saat tombol diketuk
  const ok=await showConfirm('Delete Record','Delete this record? This cannot be undone.','Delete',true);
  if(!ok)return;
  if(window.db){
    _txnRecord(type==='sale'?'scores':'activities',date,sig,()=>null).then(()=>{showToast('Record deleted','success');renderEditRecords();renderAll();})
      .catch(err=>showToast(err&&err.message==='changed'?'Record ini sudah berubah / terhapus di HP lain — tidak ada yang dihapus.':'Delete failed: '+(err&&err.message),'error'));
    return;
  }
  if(type==='sale'){
    allData[date].splice(idx,1);
    if(window.db){
      if(allData[date].length)window.db.ref('scores/'+date).set(allData[date]);
      else window.db.ref('scores/'+date).remove();
    } else {
      try{localStorage.setItem('hxcs',JSON.stringify({s:allData,a:allActs}));}catch(e){}
    }
  } else {
    allActs[date].splice(idx,1);
    if(window.db){
      if(allActs[date].length)window.db.ref('activities/'+date).set(allActs[date]);
      else window.db.ref('activities/'+date).remove();
    } else {
      try{localStorage.setItem('hxcs',JSON.stringify({s:allData,a:allActs}));}catch(e){}
    }
  }
  renderEditRecords();
  renderAll();
  showToast('Record deleted','success');
}

// ══ TOAST NOTIFICATION ══
function showToast(message, type){
  let toast=document.getElementById('hxcsToast');
  if(!toast){
    toast=document.createElement('div');
    toast.id='hxcsToast';
    toast.style.cssText='position:fixed;bottom:30px;left:50%;transform:translateX(-50%) translateY(150%);background:#161624;border:1px solid #252540;border-radius:12px;padding:14px 20px;color:white;font-family:Space Grotesk,sans-serif;font-size:14px;font-weight:700;z-index:9999;box-shadow:0 8px 30px rgba(0,0,0,0.5);transition:transform 0.3s,opacity 0.3s;max-width:90vw;text-align:center;opacity:0;pointer-events:none;';
    document.body.appendChild(toast);
  }
  if(type==='error'){toast.style.borderColor='#ff3b5c';toast.style.color='#ff3b5c';}
  else if(type==='success'){toast.style.borderColor='#00e676';toast.style.color='#00e676';}
  else {toast.style.borderColor='#f5c518';toast.style.color='#f5c518';}
  toast.textContent=message;
  toast.style.transform='translateX(-50%) translateY(0)';
  toast.style.opacity='1';
  toast.style.visibility='visible';
  clearTimeout(window._toastTimer);
  clearTimeout(window._toastHideTimer);
  window._toastTimer=setTimeout(()=>{
    toast.style.transform='translateX(-50%) translateY(150%)';
    toast.style.opacity='0';
    // visibility is not animated, so nothing can pin the toast on screen
    window._toastHideTimer=setTimeout(()=>{toast.style.visibility='hidden';},400);
  },3500);
}

function saveTargets(){
  try{
    const chatTarget=parseInt(document.getElementById('setChatTarget').value)||160;
    const revTarget=parseInt(document.getElementById('setRevTarget').value)||70000000;
    const deadlineHour=parseInt(document.getElementById('setDeadline').value)||14;
    const cfg={chatTarget,revTarget,deadlineHour,updatedAt:Date.now()};

    // Update global variables so dashboard sees new values
    TC=chatTarget;
    TR=revTarget;

    // Save locally always
    try{localStorage.setItem('hxcs_config',JSON.stringify(cfg));}catch(e){}
    window._cfgChatTarget=chatTarget;
    window._cfgRevTarget=revTarget;

    showToast('Saving targets...','info');

    // Update goal card text immediately
    updateGoalCardText(chatTarget,revTarget);

    if(window.db){
      // update() — NEVER set(): a whole-node set() here once wiped config/teams + config/products
      window.db.ref('config').update(cfg).then(()=>{
        showToast('Targets saved! Chat: '+chatTarget+' · Rp '+fRp(revTarget),'success');
        renderAll();
      }).catch(err=>{
        showToast('Local only: '+err.message,'error');
        renderAll();
      });
    } else {
      showToast('Targets saved locally','success');
      renderAll();
    }
  } catch(e){
    showToast('Error: '+e.message,'error');
  }
}

function updateGoalCardText(chatT,revT){
  const goalMain=document.querySelector('.goal-main');
  if(goalMain){
    goalMain.textContent=chatT+' Chats · Target Rp '+revT.toLocaleString('id-ID');
  }
}

function renderAdminProducts(){
  const list=document.getElementById('adminProductList');
  list.innerHTML=Object.entries(P).map(([name,price])=>`
    <div style="display:grid;grid-template-columns:1fr 1fr auto;gap:8px;align-items:center;padding:8px 12px;background:#0e0e1a;border:1px solid #252540;border-radius:8px;">
      <div style="font-family:'Space Grotesk',sans-serif;font-size:13px;font-weight:700;color:white;">${name}</div>
      <div style="display:flex;align-items:center;gap:6px;">
        <span style="font-family:'Space Mono',monospace;font-size:10px;color:#6060a0;">Rp</span>
        <input type="number" value="${price}" id="prodPrice_${name.replace(/[^a-zA-Z0-9]/g,'_')}" style="background:transparent;border:none;color:white;font-family:'Space Grotesk',sans-serif;font-size:13px;width:100%;outline:none;" onchange="updateProductPrice('${name}',this.value)"/>
      </div>
      <button onclick="deleteProduct('${name}')" aria-label="Hapus produk" title="Hapus" style="background:rgba(255,59,92,0.1);border:1px solid rgba(255,59,92,0.2);color:#ff3b5c;width:32px;height:32px;border-radius:6px;cursor:pointer;font-size:14px;">✕</button>
    </div>`).join('');
}

function updateProductPrice(name,newPrice){
  const v=parseInt(newPrice)||0;
  if(!saveProductsToFirebase(name,v))return;
  P[name]=v;
}

async function deleteProduct(name){
  const ok=await showConfirm('Delete Product',`Delete product "${name}"?`,'Delete',true);
  if(!ok)return;
  if(!saveProductsToFirebase(name,null))return;
  delete P[name];
  renderAdminProducts();
  refreshProductDropdown();
}

function addNewProduct(){
  const name=document.getElementById('newProdName').value.trim().toUpperCase();
  const price=parseInt(document.getElementById('newProdPrice').value);
  if(!name||!price){showToast('Enter both name and price','error');return;}
  if(/[.#$\[\]\/]/.test(name)){showToast('Nama produk tidak boleh berisi . # $ [ ] /','error');return;}
  if(P[name]){showToast('Product already exists!','error');return;}
  if(!saveProductsToFirebase(name,price))return;
  P[name]=price;
  document.getElementById('newProdName').value='';
  document.getElementById('newProdPrice').value='';
  renderAdminProducts();
  refreshProductDropdown();
  showToast('Product added: '+name,'success');
}

// satu produk per tulisan (null = hapus) — tidak pernah set() seluruh katalog (aturan insiden 2026-07-11)
function saveProductsToFirebase(name,price){
  if(window.db){
    if(!window._cfgTeamsLoaded){showToast('Katalog belum dimuat — tunggu sebentar lalu ulangi.','error');return false;}
    if(name==null)return false;
    const fail=err=>showToast('Gagal menyimpan produk: '+err.message,'error');
    if(!window._cfgHasProducts){
      // katalog di server kosong (mis. setelah terhapus): isi ulang SELURUHNYA lewat update, jangan cuma 1 produk
      window.db.ref('config/products').update(Object.assign({},P,{[name]:price==null?null:price})).catch(fail);
      return true;
    }
    const ref=window.db.ref('config/products/'+name);
    (price==null?ref.remove():ref.set(price)).catch(fail);
    return true;
  }
  try{localStorage.setItem('hxcs_products',JSON.stringify(Object.assign({},P,name==null?{}:{[name]:price})));}catch(e){}
  return true;
}

function refreshProductDropdown(){
  const sel=document.getElementById('inProd');
  if(!sel)return;
  const current=sel.value;
  sel.innerHTML='<option value="">— Pilih Produk —</option>'+
    Object.keys(P).map(p=>`<option value="${p}">${p}</option>`).join('');
  sel.value=current;
}

function _htmlEsc(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');}

function renderAdminTeams(){
  const list=document.getElementById('adminTeamList');
  list.innerHTML=Object.entries(TM).map(([teamName,tc])=>`
    <div style="background:#0e0e1a;border:1px solid #252540;border-radius:10px;padding:14px;">
      <div style="display:flex;align-items:center;gap:10px;margin-bottom:10px;">
        ${teamTav(teamName,tc)}
        <div style="font-family:'Space Grotesk',sans-serif;font-size:15px;font-weight:800;color:white;">${_htmlEsc(teamName)}</div>
        <span style="margin-left:auto;font-family:'Space Mono',monospace;font-size:9px;color:#6060a0;">${tc.m.length} members</span>
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px;">
        ${tc.m.map(sp=>`
          <div style="display:flex;align-items:center;gap:7px;background:#161624;border:1px solid #252540;border-radius:20px;padding:5px 9px 5px 12px;">
            <span style="font-family:'Space Grotesk',sans-serif;font-size:12px;font-weight:700;color:white;">${_htmlEsc(sp)}</span>
            <span class="adm-mem-edit" data-team="${_htmlEsc(teamName)}" data-name="${_htmlEsc(sp)}" title="Rename" style="cursor:pointer;color:#f5c518;font-size:12px;"></span>
            <span class="adm-mem-del" data-team="${_htmlEsc(teamName)}" data-name="${_htmlEsc(sp)}" title="Remove" style="cursor:pointer;color:#ff3b5c;font-size:14px;line-height:1;">✕</span>
          </div>`).join('')}
      </div>
      <div style="display:flex;gap:6px;">
        <input type="text" id="newMember_${teamName.replace(/\s/g,'_')}" placeholder="New member name..." style="flex:1;background:#161624;border:1px solid #252540;border-radius:8px;padding:7px 10px;color:white;font-size:12px;outline:none;"/>
        <button onclick="addMember('${teamName}')" class="btn bg-gold" style="height:32px;font-size:11px;padding:0 14px;">+ Add</button>
      </div>
    </div>`).join('');
  // Injection-safe member actions — names (incl. quotes/specials) carried via data-attrs, not inline JS strings
  list.onclick=(ev)=>{
    const ed=ev.target.closest('.adm-mem-edit');
    if(ed){renameMember(ed.dataset.team,ed.dataset.name);return;}
    const dl=ev.target.closest('.adm-mem-del');
    if(dl){removeMember(dl.dataset.team,dl.dataset.name);return;}
  };
}

// Reusable text-input modal (Promise resolves to the entered string, or null if cancelled)
let _promptResolve=null;
function showPrompt(title,message,defaultValue,okText){
  return new Promise(resolve=>{
    let mo=document.getElementById('promptMo');
    if(!mo){
      mo=document.createElement('div');
      mo.id='promptMo';mo.className='mo';mo.style.display='none';
      mo.innerHTML='<div class="mbox" style="max-width:400px;">'
        +'<div id="promptTitle" style="font-family:\'Space Grotesk\',sans-serif;font-size:17px;font-weight:800;color:white;margin-bottom:8px;"></div>'
        +'<div id="promptMessage" style="font-family:\'Space Mono\',monospace;font-size:11px;color:#6060a0;margin-bottom:14px;line-height:1.5;"></div>'
        +'<input id="promptInput" type="text" autocomplete="off" style="width:100%;box-sizing:border-box;background:#0e0e1a;border:1px solid #252540;border-radius:8px;padding:10px 12px;color:white;font-size:14px;font-family:\'Space Grotesk\',sans-serif;outline:none;margin-bottom:16px;"/>'
        +'<div style="display:flex;gap:8px;justify-content:flex-end;">'
        +'<button id="promptCancelBtn" class="btn" style="background:#252540;color:#9090c0;height:38px;padding:0 16px;">Cancel</button>'
        +'<button id="promptOkBtn" class="btn bg-gold" style="height:38px;padding:0 18px;"></button>'
        +'</div></div>';
      document.body.appendChild(mo);
      const inp=mo.querySelector('#promptInput');
      const finish=(val)=>{mo.style.display='none';const r=_promptResolve;_promptResolve=null;if(r)r(val);};
      mo.querySelector('#promptOkBtn').addEventListener('click',()=>finish(inp.value));
      mo.querySelector('#promptCancelBtn').addEventListener('click',()=>finish(null));
      mo.addEventListener('click',e=>{if(e.target===mo)finish(null);});
      inp.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();finish(inp.value);}else if(e.key==='Escape'){finish(null);}});
    }
    _promptResolve=resolve;
    mo.querySelector('#promptTitle').textContent=title||'';
    mo.querySelector('#promptMessage').textContent=message||'';
    mo.querySelector('#promptOkBtn').textContent=okText||'Save';
    const inp=mo.querySelector('#promptInput');
    inp.value=defaultValue||'';
    mo.style.display='flex';
    setTimeout(()=>{inp.focus();inp.select();},50);
  });
}

// Atomically rename matching entries inside one Firebase date node. Uses a transaction
// (not whole-array .set) so a sale logged concurrently on the same date can't be lost.
// Handles both array- and object-stored nodes.
function _renameInNode(ref,oldName,newName,teamScope){
  return ref.transaction(curr=>{
    if(!curr)return curr;
    Object.keys(curr).forEach(k=>{
      const e=curr[k];
      if(e&&e.sp===oldName&&(!teamScope||e.team===teamScope))e.sp=newName;
    });
    return curr;
  });
}

// Rename a salesperson everywhere: roster (config/teams) + all historical scores & activities
async function renameMember(teamName,oldName){
  if(window.db&&!window._cfgTeamsLoaded){showToast('Roster is still loading — try again in a moment','error');return;}
  if(!TM[teamName]||!Array.isArray(TM[teamName].m)||!TM[teamName].m.includes(oldName)){showToast('Member not found','error');return;}
  // Marketplace channels are tied to a hardcoded warning-exclude list; renaming would silently un-exclude them.
  if(typeof _isWarnExcluded==='function'&&_isWarnExcluded(oldName)){showToast('"'+oldName+'" is a marketplace channel and can\'t be renamed here','error');return;}
  // team lead dikenali lewat daftar nama _LEADERS; rename diam-diam membuatnya dinilai sebagai seller lagi
  if(typeof _isLeader==='function'&&_isLeader(oldName)){showToast('"'+oldName+'" adalah team lead dan tidak bisa di-rename di sini','error');return;}
  const raw=await showPrompt('Rename Member','Rename "'+oldName+'" in team '+teamName+'. This also updates all of their past sales & activity records.',oldName,'Rename');
  if(raw===null)return;
  if(!TM[teamName]||!Array.isArray(TM[teamName].m)){showToast('Team "'+teamName+'" sudah tidak ada — muat ulang halaman','error');return;}
  const newName=raw.trim();
  if(!newName){showToast('Name cannot be empty','error');return;}
  if(newName===oldName)return;
  if(TM[teamName].m.includes(newName)){showToast('"'+newName+'" already exists in this team','error');return;}
  // If the same name exists in ANOTHER team's roster it's a genuinely different person → scope to this team.
  // Otherwise rename by name across ALL teams, so records logged under a previous/mistyped team aren't orphaned.
  const ambiguous=Object.entries(TM).some(([t,tc])=>t!==teamName&&Array.isArray(tc.m)&&tc.m.includes(oldName));
  const teamScope=ambiguous?teamName:null;
  const match=(e)=>e&&e.sp===oldName&&(!teamScope||e.team===teamScope);
  // 1) roster
  TM[teamName].m=TM[teamName].m.map(m=>m===oldName?newName:m);
  // 2) optimistic in-memory rename for instant UI + collect affected dates
  let recCount=0;const scoreDates=[],actDates=[];
  Object.keys(allData).forEach(d=>{let t=false;(allData[d]||[]).forEach(e=>{if(match(e)){e.sp=newName;t=true;recCount++;}});if(t)scoreDates.push(d);});
  Object.keys(allActs).forEach(d=>{let t=false;(allActs[d]||[]).forEach(e=>{if(match(e)){e.sp=newName;t=true;recCount++;}});if(t)actDates.push(d);});
  renderAdminTeams();refreshTeamDropdowns();if(typeof populateMsSPSelect==='function')populateMsSPSelect();renderAll();
  // 3) persist — await every write and surface failures honestly (no false "success")
  if(window.db){
    showToast('Saving rename…','info');
    const writes=[_teamsWrite(function(t){
      if(t[teamName]&&Array.isArray(t[teamName].m))
        t[teamName].m=t[teamName].m.map(m=>m===oldName?newName:m);
    })];
    scoreDates.forEach(d=>writes.push(_renameInNode(window.db.ref('scores/'+d),oldName,newName,teamScope)));
    actDates.forEach(d=>writes.push(_renameInNode(window.db.ref('activities/'+d),oldName,newName,teamScope)));
    try{
      await Promise.all(writes);
      showToast('Renamed "'+oldName+'" → "'+newName+'" ('+recCount+' record'+(recCount!==1?'s':'')+' updated)','success');
    }catch(err){
      showToast('Save failed — check internet and refresh; some records may be inconsistent','error');
    }
  }else{
    saveTeamsToFirebase();
    try{localStorage.setItem('hxcs',JSON.stringify({s:allData,a:allActs}));}catch(e){}
    showToast('Renamed "'+oldName+'" → "'+newName+'" ('+recCount+' record'+(recCount!==1?'s':'')+' updated)','success');
  }
}

function addMember(teamName){
  if(window.db&&!window._cfgTeamsLoaded){showToast('Roster is still loading — try again in a moment','error');return;}
  const input=document.getElementById('newMember_'+teamName.replace(/\s/g,'_'));
  const name=input.value.trim();
  if(!name)return;
  // roster dibaca live: team ini bisa saja baru dihapus/di-rename di perangkat lain
  if(!TM[teamName]){showToast('Team "'+teamName+'" sudah tidak ada — muat ulang halaman','error');return;}
  if(TM[teamName].m.includes(name)){showToast('Member already in this team','error');return;}
  TM[teamName].m.push(name);
  _teamsWrite(function(t){
    // JANGAN membuat team di sini. Tab Admin yang basi bisa menghidupkan kembali
    // team yang sudah di-rename (mis. Noah) hanya dengan menambah satu anggota.
    if(!t[teamName]||typeof t[teamName]!=='object')return;
    const T=_teamMembers(t,teamName);
    if(!T.m.some(x=>String(x).trim().toLowerCase()===name.toLowerCase()))T.m.push(name);
  });
  renderAdminTeams();
  refreshTeamDropdowns();
  input.value='';
}

async function removeMember(teamName,memberName){
  if(window.db&&!window._cfgTeamsLoaded){showToast('Roster is still loading — try again in a moment','error');return;}
  const ok=await showConfirm('Remove Member',`Remove ${memberName} from team ${teamName}?`,'Remove',true);
  if(!ok)return;
  if(!TM[teamName]||!Array.isArray(TM[teamName].m)){showToast('Team "'+teamName+'" sudah tidak ada — muat ulang halaman','error');return;}
  TM[teamName].m=TM[teamName].m.filter(m=>m!==memberName);
  _teamsWrite(function(t){
    if(t[teamName]&&Array.isArray(t[teamName].m))
      t[teamName].m=t[teamName].m.filter(m=>m!==memberName);
  });
  renderAdminTeams();
  refreshTeamDropdowns();
}

// Roster ditulis lewat TRANSACTION yang menerapkan HANYA perubahannya ke nilai
// yang ada di server. Dulu memakai ref('config/teams').set(TM) — seluruh roster
// ditimpa salinan milik tab itu. Tab Admin yang sudah lama terbuka punya TM
// basi (config dibaca sekali saja saat load), jadi begitu dia menambah atau
// menghapus SATU orang, semua orang yang ditambahkan setelah tab itu dimuat
// ikut TERHAPUS.
// Kejadian nyata 2026-09-11: Zaki & Yora ditambahkan 15:07, hilang 16:07
// terbawa penulisan yang menambahkan 'vita' — persis mekanisme yang sama yang
// dulu menghapus Rico Sby.
function _teamsWrite(apply){
  if(!window.db){
    apply(TM);
    try{localStorage.setItem('hxcs_teams',JSON.stringify(TM));}catch(e){}
    return Promise.resolve();
  }
  return window.db.ref('config/teams').transaction(function(cur){
    // cur==null hanya kalau node-nya belum ada sama sekali
    const base=(cur&&typeof cur==='object')?cur:JSON.parse(JSON.stringify(TM));
    apply(base);
    return base;
  });
}
function _teamMembers(t,teamName){
  const T=t[teamName]||(t[teamName]={m:[],c:'#888',bg:'#161624',e:''});
  if(!Array.isArray(T.m))T.m=[];
  return T;
}

// Dipakai hanya di jalur tanpa Firebase; ke Firebase selalu lewat _teamsWrite.
function saveTeamsToFirebase(){
  if(!window.db){
    try{localStorage.setItem('hxcs_teams',JSON.stringify(TM));}catch(e){}
  }
}

function refreshTeamDropdowns(){
  if(typeof updateSPList==='function')updateSPList();
  if(typeof updateActSP==='function')updateActSP();
}

function adminRefreshAll(){
  if(!window.db){
    renderEditRecords();
    showToast('Refreshed (local data)','info');
    return;
  }
  showToast('Fetching from Firebase...','info');
  Promise.all([
    window.db.ref('scores').once('value'),
    window.db.ref('activities').once('value')
  ]).then(([sSnap,aSnap])=>{
    const sData=sSnap.val()||{};
    const aData=aSnap.val()||{};
    allData={};
    Object.keys(sData).forEach(k=>{const v=sData[k];allData[k]=Array.isArray(v)?v:Object.values(v);});
    allActs={};
    Object.keys(aData).forEach(k=>{const v=aData[k];allActs[k]=Array.isArray(v)?v:Object.values(v);});
    renderAll();
    renderEditRecords();
    showToast('Data refreshed from Firebase!','success');
  }).catch(err=>{
    showToast('Refresh failed: '+err.message,'error');
  });
}

function exportAllData(){
  try{
    const allEntries=[];
    Object.entries(allData).forEach(([date,entries])=>{
      entries.forEach(e=>{
        allEntries.push({date,team:e.team,sp:e.sp,product:e.prod||'',units:e.units||0,price:e.price||0,revenue:e.revenue||0,saleType:(Array.isArray(e.saleType)?e.saleType.join('+'):e.saleType||''),notes:e.notes||''});
      });
    });
    Object.entries(allActs).forEach(([date,acts])=>{
      acts.forEach(a=>{
        allEntries.push({date,team:a.team,sp:a.sp,product:'CALLS/FUPS',units:0,price:0,revenue:0,saleType:`chats:${a.chats||0}|calls:${a.calls}|answered:${typeof a.answered==='number'?a.answered:''}|fups:${a.fups}`,notes:a.notes||''});
      });
    });

    if(!allEntries.length){showToast('No data to export','error');return;}

    const headers=['Date','Team','Salesperson','Product','Units','Price','Revenue','SaleType','Notes'];
    const csv=[headers.join(',')].concat(
      allEntries.map(r=>[r.date,r.team,r.sp,r.product,r.units,r.price,r.revenue,r.saleType,(r.notes||'').replace(/,/g,';')].map(v=>`"${v}"`).join(','))
    ).join('\n');

    // Show modal with CSV inside dashboard (no popup needed)
    let modal=document.getElementById('csvExportMo');
    if(!modal){
      modal=document.createElement('div');
      modal.id='csvExportMo';
      modal.className='mo';
      modal.style.display='none';
      modal.innerHTML='<div style="background:#161624;border:1px solid #252540;border-radius:18px;padding:22px;max-width:500px;width:93%;max-height:85vh;overflow-y:auto;"><div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:14px;"><div style="font-family:Space Grotesk,sans-serif;font-size:18px;font-weight:800;color:white;">CSV Export</div><span onclick="document.getElementById(\'csvExportMo\').style.display=\'none\'" style="cursor:pointer;color:#6060a0;font-size:20px;">✕</span></div><div id="csvRowCount" style="font-family:Space Mono,monospace;font-size:11px;color:#6060a0;margin-bottom:10px;"></div><div style="display:flex;gap:8px;margin-bottom:12px;"><button onclick="copyCsvToClipboard()" class="btn bg-gold" style="flex:1;height:40px;font-size:13px;">Copy All</button><button onclick="downloadCsvFile()" class="btn" style="flex:1;height:40px;font-size:13px;background:#00e676;color:#000;">Download File</button></div><textarea id="csvOutput" readonly style="width:100%;height:300px;background:#0e0e1a;color:#e8e8f8;border:1px solid #252540;border-radius:8px;padding:10px;font-family:Space Mono,monospace;font-size:10px;resize:none;"></textarea><div style="font-family:Space Mono,monospace;font-size:9px;color:#6060a0;margin-top:10px;text-align:center;">Tip: Tap inside textarea → Select All → Copy → paste into Excel</div></div>';
      document.body.appendChild(modal);
    }
    document.getElementById('csvOutput').value=csv;
    document.getElementById('csvRowCount').textContent=allEntries.length+' rows ready to export';
    modal.style.display='flex';
    window._csvData=csv;
  } catch(e){
    showToast('Export error: '+e.message,'error');
  }
}

function copyCsvToClipboard(){
  const ta=document.getElementById('csvOutput');
  ta.select();
  ta.setSelectionRange(0,99999);
  try{
    document.execCommand('copy');
    showToast('CSV copied to clipboard!','success');
  } catch(e){
    if(navigator.clipboard){
      navigator.clipboard.writeText(window._csvData).then(()=>{
        showToast('CSV copied to clipboard!','success');
      });
    }
  }
}

function downloadCsvFile(){
  try{
    const blob=new Blob([window._csvData],{type:'text/csv;charset=utf-8'});
    const url=URL.createObjectURL(blob);
    const a=document.createElement('a');
    a.href=url;
    a.download='hurricane-data-'+dk(new Date())+'.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(()=>URL.revokeObjectURL(url),1000);
    showToast('Downloaded!','success');
  } catch(e){
    showToast('Download failed. Use Copy instead.','error');
  }
}

async function resetTodayData(){
  const ok=await showConfirm('Reset Today','Reset TODAY\'s entries and activities? This cannot be undone.','Reset',true);
  if(!ok)return;
  const k=dk(new Date());

  // Clear local data immediately
  delete allData[k];
  delete allActs[k];

  if(window.db){
    Promise.all([
      window.db.ref('scores/'+k).remove(),
      window.db.ref('activities/'+k).remove(),
      window.db.ref('omset/'+k).remove()
    ]).then(()=>{
      renderAll();
      if(typeof renderEditRecords==='function')renderEditRecords();
      showToast('Today\'s data cleared!','success');
    }).catch(err=>{
      console.error('Firebase delete error:',err);
      showToast('Firebase delete failed: '+err.message,'error');
    });
  } else {
    try{localStorage.setItem('hxcs',JSON.stringify({s:allData,a:allActs}));}catch(e){}
    renderAll();
    if(typeof renderEditRecords==='function')renderEditRecords();
    showToast('Today\'s data cleared (local)','success');
  }
}

async function resetAllData(){
  const ok1=await showConfirm('DELETE ALL DATA?','This will erase EVERY entry and activity from EVERY day. This cannot be undone!','Delete All',true);
  if(!ok1)return;
  const ok2=await showConfirm('Final Confirmation','Are you absolutely sure? This is your last chance to cancel.','Yes Delete Everything',true);
  if(!ok2)return;

  // Clear local immediately
  allData={};
  allActs={};

  if(window.db){
    Promise.all([
      window.db.ref('scores').remove(),
      window.db.ref('activities').remove(),
      window.db.ref('omset').remove()
    ]).then(()=>{
      renderAll();
      if(typeof renderEditRecords==='function')renderEditRecords();
      showToast('All data deleted!','success');
    }).catch(err=>{
      console.error('Firebase delete error:',err);
      showToast('Firebase delete failed: '+err.message,'error');
    });
  } else {
    try{localStorage.setItem('hxcs',JSON.stringify({s:{},a:{}}));}catch(e){}
    renderAll();
    if(typeof renderEditRecords==='function')renderEditRecords();
    showToast('All data deleted (local)','success');
  }
}

function changePassword(){
  const current=document.getElementById('currentPwd').value;
  const newP=document.getElementById('newPwd').value;
  if(current!==getAdminPwd()){showToast('Current password is wrong','error');return;}
  if(newP.length<6){showToast('New password must be at least 6 characters','error');return;}
  window.__hxAdminPwd=newP;try{localStorage.setItem('hxcs_admin_pwd',newP);}catch(e){}
  document.getElementById('currentPwd').value='';
  document.getElementById('newPwd').value='';
  showToast('Password updated!','success');
}

// Load admin config on page load (for everyone, applies settings)
function loadGlobalConfig(){
  if(window.db&&!window.__hxCfgListen){
    window.__hxCfgListen=true;   // dipanggil dua kali (awal onload + akhir onload) — listener cukup satu
    // .on, bukan .once: roster harus tetap segar di SEMUA tab. Dengan .once,
    // tab yang dibuka pagi masih memakai roster pagi — orang yang baru
    // ditambahkan tidak muncul di dropdown sampai halaman di-reload, dan TM
    // basi itulah bahan baku bug penimpaan roster di atas.
    window.db.ref('config').on('value',snap=>{
      const c=snap.val()||{};
      window._cfgTeamsLoaded=true; // roster writes are blocked until the shared config has loaded
      // config/products = katalog lengkap (termasuk PENGHAPUSAN); daftar di kode hanya cadangan kalau node kosong
      window._cfgHasProducts=!!(c.products&&typeof c.products==='object'&&Object.keys(c.products).length);
      if(window._cfgHasProducts){
        Object.keys(P).forEach(k=>{if(!Object.prototype.hasOwnProperty.call(c.products,k))delete P[k];});
        Object.assign(P,c.products);
      }

      // Safe team merge — terima team yang ADA di config, termasuk yang
      // anggotanya kosong. Dulu team beranggota 0 ditolak, lalu blok "restore"
      // di bawah mengisinya dari TM_DEFAULT yang di-hardcode — jadi menghapus
      // anggota TERAKHIR sebuah team menghidupkan kembali nama-nama lama
      // (Rico, wati) di semua tab, sekaligus membatalkan _HIDDEN_SP karena
      // orang yang kembali masuk roster dianggap masih aktif.
      // Config adalah SUMBER KEBENARAN roster, termasuk untuk PENGHAPUSAN.
      // Listener .on dulu hanya menambah/mengganti team dan tidak pernah
      // membuang: team yang dihapus atau di-rename (mis. Noah -> Stanley)
      // tertinggal di semua tab yang terbuka, dan anggotanya tampil dobel
      // sampai halaman di-reload.
      const _cfgTeams=(c.teams&&typeof c.teams==='object')?c.teams:null;
      if(_cfgTeams&&Object.keys(_cfgTeams).length){
        Object.keys(TM).forEach(k=>{
          if(!Object.prototype.hasOwnProperty.call(_cfgTeams,k))delete TM[k];
        });
        Object.entries(_cfgTeams).forEach(([teamName,teamData])=>{
          if(teamData&&typeof teamData==='object'){
            TM[teamName]={
              m:Array.isArray(teamData.m)
                ?teamData.m.filter(x=>typeof x==='string'&&x.trim().length>0)
                :[],
              c:teamData.c||'#888',
              bg:teamData.bg||'#161624',
              e:teamData.e||''
            };
          }
        });
      }else{
        // Pengaman insiden 2026-07-11: config/teams terhapus TOTAL -> kembali
        // ke roster default supaya dashboard tetap bisa dipakai.
        Object.keys(TM_DEFAULT).forEach(k=>{
          if(!TM[k]||!TM[k].m||TM[k].m.length===0){
            TM[k]=JSON.parse(JSON.stringify(TM_DEFAULT[k]));
          }
        });
      }

      // Apply targets to global vars
      if(c.chatTarget){TC=c.chatTarget;window._cfgChatTarget=c.chatTarget;}
      if(c.revTarget){TR=c.revTarget;window._cfgRevTarget=c.revTarget;}
      if(c.chatTarget||c.revTarget){updateGoalCardText(TC,TR);}

      refreshProductDropdown();
      refreshTeamSelects();
      updateSPList();
      updateActSP();
      // panel Admin ikut digambar ulang kalau sedang dibuka, supaya daftarnya
      // tidak menampilkan roster yang sudah berubah di perangkat lain
      const _pa=document.getElementById('page-admin');
      if(typeof renderAdminTeams==='function'&&_pa&&_pa.classList.contains('active'))renderAdminTeams();
      if(typeof populateMsSPSelect==='function')populateMsSPSelect();
      // daftar peserta di Admin → Form Closing ikut roster live
      if(window.HXClosing&&HXClosing.repaintAdmin)HXClosing.repaintAdmin();
      renderAll();
    });
  }
  setTimeout(()=>{
    updateSPList();
    updateActSP();
    if(typeof populateMsSPSelect==='function')populateMsSPSelect();
  },100);
}

// ══════════════════════════════════════
// ══ MY SALES PAGE ══
// ══════════════════════════════════════
let msPeriod='thisMonth';

function populateMsSPSelect(){
  const sel=document.getElementById('msSPSelect');
  if(!sel)return;
  const prev=sel.value;
  sel.innerHTML='<option value="">— Pick your name —</option>';
  Object.entries(TM).forEach(([team,tc])=>{
    if(!tc.m||!tc.m.length)return;
    const grp=document.createElement('optgroup');
    grp.label='Team '+team;
    tc.m.forEach(sp=>{
      const opt=document.createElement('option');
      opt.value=sp+'|'+team;
      opt.textContent=sp;
      if(opt.value===prev)opt.selected=true;
      grp.appendChild(opt);
    });
    sel.appendChild(grp);
  });
}

function setMsPeriod(period,btn){
  msPeriod=period;
  document.querySelectorAll('#msFilter .ins-period-btn').forEach(b=>b.classList.remove('active'));
  if(btn)btn.classList.add('active');
  renderMySales();
}

function renderMySales(){
  const sel=document.getElementById('msSPSelect');
  if(!sel)return;
  const val=sel.value;
  const summary=document.getElementById('msSummary');
  const filter=document.getElementById('msFilter');
  const list=document.getElementById('msSalesList');
  const empty=document.getElementById('msEmpty');

  if(!val){
    if(summary)summary.innerHTML='';
    if(filter)filter.style.display='none';
    if(list)list.innerHTML='';
    if(empty)empty.style.display='block';
    return;
  }

  const [sp,team]=val.split('|');
  if(empty)empty.style.display='none';
  if(filter)filter.style.display='block';

  // Date range for period filter
  const now=new Date();
  const thisMonthStart=dk(new Date(now.getFullYear(),now.getMonth(),1));
  const last30Start=dk(new Date(now.getTime()-30*24*60*60*1000));

  // Collect all sales for this SP
  let spSales=[];
  Object.entries(allData).forEach(([date,entries])=>{
    entries.forEach((e,idx)=>{
      if(e&&(e.sp===sp&&e.team===team||rosterKey(e.sp,e.team)===val)){
        if(msPeriod==='thisMonth'&&date<thisMonthStart)return;
        if(msPeriod==='last30'&&date<last30Start)return;
        spSales.push({...e,_date:date,_idx:idx});
      }
    });
  });

  // Sort newest first
  spSales.sort((a,b)=>b._date.localeCompare(a._date)||(b.ts||0)-(a.ts||0));

  // Totals
  const totalRev=spSales.reduce((s,e)=>s+(e.revenue||0),0);
  const totalUnits=spSales.reduce((s,e)=>s+(e.units||0),0);
  const totalOrders=spSales.length;
  const upsellCnt=spSales.filter(e=>(Array.isArray(e.saleType)?e.saleType:[]).includes('upsell')).length;
  const crossCnt=spSales.filter(e=>(Array.isArray(e.saleType)?e.saleType:[]).includes('cross')).length;
  const repeatCnt=spSales.filter(e=>(Array.isArray(e.saleType)?e.saleType:[]).includes('repeat')).length;

  const tc=TM[team]||{c:'#888',bg:'#161624',e:''};

  // Render summary
  if(summary){
    summary.innerHTML=`
      <div class="ms-profile-card" style="border-color:${tc.c}33;background:${tc.bg};">
        <div class="ms-avatar" style="background:${tc.bg};color:${tc.c};border:2px solid ${tc.c}40;">${sp[0].toUpperCase()}</div>
        <div>
          <div class="ms-name">${sp}</div>
          <div class="ms-team" style="color:${tc.c}">${teamChip(team)}Team ${team}</div>
        </div>
      </div>
      <div class="ms-kpi-row">
        <div class="ms-kpi" style="border-color:rgba(245,197,24,0.3)">
          <div class="ms-kpi-lbl">Total Omset</div>
          <div class="ms-kpi-val" style="color:#f5c518;">${fFull(totalRev)}</div>
          <div class="ms-kpi-sub">${totalOrders} order${totalOrders!==1?'s':''} · ${totalUnits} unit${totalUnits!==1?'s':''}</div>
        </div>
        <div class="ms-kpi" style="border-color:rgba(255,107,26,0.3)">
          <div class="ms-kpi-lbl">Upselling</div>
          <div class="ms-kpi-val" style="color:#ff6b1a;">${upsellCnt}</div>
          <div class="ms-kpi-sub">${totalOrders?Math.round(upsellCnt/totalOrders*100):0}% of orders</div>
        </div>
        <div class="ms-kpi" style="border-color:rgba(124,77,255,0.3)">
          <div class="ms-kpi-lbl">Cross-Sell</div>
          <div class="ms-kpi-val" style="color:#7c4dff;">${crossCnt}</div>
          <div class="ms-kpi-sub">${totalOrders?Math.round(crossCnt/totalOrders*100):0}% of orders</div>
        </div>
        <div class="ms-kpi" style="border-color:rgba(0,230,118,0.3)">
          <div class="ms-kpi-lbl">Repeat</div>
          <div class="ms-kpi-val" style="color:#00e676;">${repeatCnt}</div>
          <div class="ms-kpi-sub">${totalOrders?Math.round(repeatCnt/totalOrders*100):0}% of orders</div>
        </div>
      </div>`;
  }

  // Empty for this period
  if(!spSales.length){
    if(list)list.innerHTML=`<div style="text-align:center;padding:40px 20px;background:#0e0e1a;border:1px solid #1e1e32;border-radius:12px;">
      <div style="font-size:32px;margin-bottom:10px;"></div>
      <div style="font-family:'Space Grotesk',sans-serif;font-size:15px;font-weight:700;color:white;margin-bottom:6px;">No sales in this period</div>
      <div style="font-family:'Space Mono',monospace;font-size:10px;color:#6060a0;">Try switching to "All Time" above</div>
    </div>`;
    return;
  }

  // Group by date
  const byDate={};
  spSales.forEach(e=>{
    if(!byDate[e._date])byDate[e._date]=[];
    byDate[e._date].push(e);
  });

  if(list){
    list.innerHTML=Object.keys(byDate).sort().reverse().map(date=>{
      const d=new Date(date+'T00:00:00');
      const dateStr=d.toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric',year:'numeric'});
      const dayRev=byDate[date].reduce((s,e)=>s+(e.revenue||0),0);
      const entries=byDate[date];
      return`<div class="ms-date-group">
        <div class="ms-date-hdr">
          <div class="ms-date-lbl">${dateStr}</div>
          <div class="ms-date-rev">${fFull(dayRev)}</div>
        </div>
        ${entries.map(e=>{
          const tags=Array.isArray(e.saleType)?e.saleType:(e.saleType?[e.saleType]:[]);
          const hasTags=tags.length>0;
          return`<div class="ms-sale-card">
            <div class="ms-sale-top">
              <div class="ms-sale-prod">${e.prod||'—'}</div>
              <div class="ms-sale-rev">${fFull(e.revenue||0)}</div>
            </div>
            <div class="ms-sale-meta">
              ${e.units>1?`<span class="ms-badge">×${e.units} units</span>`:''}
              ${e.priceMode==='custom'?'<span class="ms-badge ms-badge-custom">Custom price</span>':''}
              ${tags.map(t=>t==='upsell'?'<span class="sale-type-tag tag-upsell">Upsell</span>':t==='cross'?'<span class="sale-type-tag tag-cross">Cross</span>':t==='repeat'?'<span class="sale-type-tag tag-repeat">Repeat</span>':t==='testdrive'?'<span class="sale-type-tag tag-testdrive">Test Drive</span>':t==='complete'?'<span class="sale-type-tag tag-complete">'+(e.src==='closing'?'Langsung Order':'Complete')+'</span>':'').join('')}
              ${!hasTags&&!e.units>1?'<span class="ms-badge" style="color:#6060a0;border-color:#252540;">Regular sale</span>':''}
              ${e.notes?`<span class="ms-note">${_htmlEsc(e.notes)}</span>`:''}
            </div>
          </div>`;
        }).join('')}
      </div>`;
    }).join('');
  }
}

// ══════════════════════════════════════
// ══ ADMIN QUICK ADD SALE ══
// ══════════════════════════════════════
let adminAddPriceMode='normal';
const adminAddTypes=new Set();

function initAdminQuickAdd(){
  // Set default date to today
  const dateEl=document.getElementById('adminAddDate');
  if(dateEl)dateEl.value=dk(new Date());

  // Populate team dropdown
  const teamSel=document.getElementById('adminAddTeam');
  if(teamSel){
    teamSel.innerHTML=Object.keys(TM).map(t=>`<option>${t}</option>`).join('');
    adminAddUpdateSP();
  }

  // Populate product dropdown
  const prodSel=document.getElementById('adminAddProd');
  if(prodSel){
    prodSel.innerHTML='<option value="">— Select Product —</option>'+
      Object.keys(P).map(p=>`<option value="${p}">${p}</option>`).join('');
  }

  // Reset types
  adminAddTypes.clear();
  ['upsell','cross','repeat'].forEach(t=>{
    const b=document.getElementById('aatb_'+t);
    if(b)b.className='sale-type-btn';
  });

  // Reset price section
  const ps=document.getElementById('adminAddPriceSection');
  if(ps)ps.style.display='none';
  adminAddPriceMode='normal';
}

function adminAddUpdateSP(){
  const teamSel=document.getElementById('adminAddTeam');
  const spSel=document.getElementById('adminAddSP');
  if(!teamSel||!spSel)return;
  const team=teamSel.value;
  const prev=spSel.value;
  spSel.innerHTML=((TM[team]&&TM[team].m)||[]).map(sp=>`<option>${sp}</option>`).join('');
  // Pilihan dijaga. Tanpa ini, perubahan roster live (mis. team dipecah) yang
  // memindahkan team di form Quick Add Sale juga mereset nama sales ke anggota
  // pertama team, dan penjualan tercatat atas nama team lead.
  if(typeof _restoreSel==='function')_restoreSel(spSel,prev);
}

function adminAddUpdatePrice(){
  const prod=document.getElementById('adminAddProd').value;
  const section=document.getElementById('adminAddPriceSection');
  if(!prod){section.style.display='none';return;}
  section.style.display='block';
  adminAddPriceMode='normal';
  adminAddSetPriceMode('normal');
}

function adminAddSetPriceMode(mode){
  adminAddPriceMode=mode;
  const normalEl=document.getElementById('adminAddNormalPrice');
  const customEl=document.getElementById('adminAddCustomPrice');
  const btnN=document.getElementById('adminPtbNormal');
  const btnC=document.getElementById('adminPtbCustom');
  if(mode==='normal'){
    normalEl.style.display='flex';customEl.style.display='none';
    btnN.className='price-toggle-btn active-normal';btnC.className='price-toggle-btn';
    const prod=document.getElementById('adminAddProd').value;
    document.getElementById('adminAddNormalPriceVal').textContent=prod&&P[prod]?fFull(P[prod]):'—';
  } else {
    normalEl.style.display='none';customEl.style.display='block';
    btnN.className='price-toggle-btn';btnC.className='price-toggle-btn active-custom';
    const ci=document.getElementById('adminAddCustomVal');if(ci)ci.focus();
  }
}

function adminAddToggleType(type){
  if(adminAddTypes.has(type))adminAddTypes.delete(type);
  else adminAddTypes.add(type);
  ['upsell','cross','repeat','testdrive','complete'].forEach(t=>{
    const btn=document.getElementById('aatb_'+t);
    if(btn)btn.className='sale-type-btn'+(adminAddTypes.has(t)?' active-'+t:'');
  });
}

async function adminAddSale(){
  try{
    const date=document.getElementById('adminAddDate').value;
    const team=document.getElementById('adminAddTeam').value;
    const sp=document.getElementById('adminAddSP').value;
    const prod=document.getElementById('adminAddProd').value;
    const units=parseInt(document.getElementById('adminAddUnits').value)||1;
    const notes=(document.getElementById('adminAddNotes').value||'').trim();
    const saleType=[...adminAddTypes];

    if(!date){showToast('Select a date','error');return;}
    if(!prod){showToast('Select a product','error');return;}
    if(!sp){showToast('Select a salesperson','error');return;}

    let price=0;
    if(adminAddPriceMode==='normal'){
      price=P[prod]||0;
      if(!price){showToast('Product has no price — use Custom','error');return;}
    } else {
      price=parseInt(String(document.getElementById('adminAddCustomVal').value||'').replace(/[^0-9]/g,''))||0;
      if(!price){showToast('Enter custom price','error');return;}
    }

    const entry={team,sp,prod,chats:0,units,price,revenue:price*units,saleType,notes,priceMode:adminAddPriceMode,ts:Date.now(),addedByAdmin:true};

    if(window.db){
      if(window.__hxQuickAdding){showToast('Masih menyimpan…','info');return;}
      window.__hxQuickAdding=true;
      showToast('Saving...','info');
      // transaction: digabung dengan data server, tidak pernah menimpa satu hari penuh
      _txnAppend('scores',date,entry).then(()=>{
        window.__hxQuickAdding=false;
        showToast('Sale added for '+sp+' on '+date,'success');
        renderAll();
        renderEditRecords();
        // Reset form
        document.getElementById('adminAddProd').value='';
        document.getElementById('adminAddUnits').value='1';
        document.getElementById('adminAddNotes').value='';
        document.getElementById('adminAddPriceSection').style.display='none';
        adminAddTypes.clear();
        ['upsell','cross','repeat'].forEach(t=>{const b=document.getElementById('aatb_'+t);if(b)b.className='sale-type-btn';});
        adminAddPriceMode='normal';
      }).catch(err=>{window.__hxQuickAdding=false;showToast('Save failed: '+err.message,'error');});
    } else {
      (allData[date]=allData[date]||[]).push(entry);
      try{localStorage.setItem('hxcs',JSON.stringify({s:allData,a:allActs}));}catch(e){}
      showToast('Sale added (local)','success');
      renderAll();
      renderEditRecords();
    }
  }catch(err){
    showToast('Error: '+err.message,'error');
    console.error('adminAddSale error:',err);
  }
}
