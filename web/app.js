async function apiRequest(path,options={}){const r=await fetch('/api/v1'+path,{credentials:'include',...options,headers:{'Content-Type':'application/json','X-Requested-With':'devicescope',...(options.headers||{})}});const raw=await r.text();let j={};if(raw.trim()){try{j=JSON.parse(raw)}catch{throw new Error('پاسخ سرور JSON معتبر نیست (HTTP '+r.status+'). '+raw.slice(0,180))}}if(!r.ok)throw new Error(j.message||('خطای سرور HTTP '+r.status+(raw?'':'؛ پاسخ خالی دریافت شد')));if(!raw.trim())throw new Error('سرور پاسخ خالی فرستاد (HTTP '+r.status+'). مسیر API یا Worker را بررسی کنید.');return j.data??j}
function faDate(v){return v?new Date(v).toLocaleString('fa-IR'):'—'}
async function loadDevices(){const root=document.getElementById('deviceList');root.textContent='در حال دریافت…';try{const rows=await apiRequest('/devices');root.innerHTML='';if(!rows.length){root.textContent='دستگاهی متصل نیست.';return}rows.forEach(d=>{const box=document.createElement('div');box.className='card';const p=document.createElement('p');p.textContent=d.name+' · '+d.model+' · '+({online:'متصل',offline:'آفلاین',never_seen:'بدون ارتباط',revoked:'لغوشده'}[d.connectionStatus]||'نامشخص');const last=document.createElement('p');last.className='tiny';last.textContent='آخرین ارتباط: '+faDate(d.lastSeenAt)+' | همگام‌سازی: '+faDate(d.lastSyncAt);const b=document.createElement('button');b.textContent='جزئیات';b.onclick=()=>loadDeviceDetails(d.id);const revoke=document.createElement('button');revoke.textContent=d.connectionStatus==='revoked'?'اتصال لغوشده':'لغو اتصال';revoke.className='danger';revoke.disabled=d.connectionStatus==='revoked';revoke.onclick=()=>revokeDevice(d.id,d.name);box.append(p,last,b,revoke);root.append(box)})}catch(e){root.textContent='خطا در دریافت: '+e.message+'؛ نشست ورود سرور لازم است.'}}
async function revokeDevice(id,name){if(!confirm('اتصال دستگاه «'+name+'» لغو شود؟ توکن فعلی باطل و رضایت‌های ثبت‌شده پاک می‌شوند.'))return;try{await apiRequest('/devices/'+id+'/revoke',{method:'POST',body:'{}'});await loadDevices();alert('اتصال دستگاه لغو شد. برای اتصال دوباره باید کد جفت‌سازی جدید بسازید.')}catch(e){alert('لغو اتصال ناموفق بود: '+e.message)}}
async function loadDeviceDetails(id){
  const p=document.getElementById('devicePermissions'),s=document.getElementById('deviceReport'),u=document.getElementById('deviceUsageReport');
  p.textContent='در حال دریافت…';s.textContent='در حال دریافت…';if(u)u.textContent='در حال دریافت…';
  try{
    const [a,b,c]=await Promise.all([
      apiRequest('/devices/'+id+'/permissions'),
      apiRequest('/devices/'+id+'/sync-status'),
      apiRequest('/devices/'+id+'/usage-report')
    ]);
    p.innerHTML='';
    (a.permissions||[]).forEach(x=>{const row=document.createElement('div');row.className='feature';row.textContent=x.feature+' — '+(x.granted?'رضایت ثبت شده':'غیرفعال / لغوشده');p.append(row)});
    if(!a.permissions||!a.permissions.length)p.textContent='رضایتی گزارش نشده است.';
    s.innerHTML='';
    (b.recent||[]).forEach(x=>{const row=document.createElement('div');row.className='feature';row.textContent=faDate(x.startedAt)+' · '+x.status+' · پذیرفته '+x.accepted+' · رد '+x.rejected;s.append(row)});
    if(!b.recent||!b.recent.length)s.textContent='گزارشی موجود نیست.';
    if(u){
      u.innerHTML='';
      if(!c.enabled){u.textContent='گزارش فعالیت غیرفعال است؛ ابتدا رضایت صریح روی خود دستگاه و مجوز Usage Access اندروید لازم است.'}
      else if(!(c.apps||[]).length){u.textContent='برای بازه هفت روز اخیر گزارشی ثبت نشده است.'}
      else{
        const total=document.createElement('p');total.textContent='مجموع استفاده ثبت‌شده: '+Math.round(c.totalForegroundMs/60000)+' دقیقه';u.append(total);
        (c.apps||[]).forEach(app=>{
          const row=document.createElement('div');row.className='feature';
          row.textContent=app.packageName+' · '+Math.round(app.totalForegroundMs/60000)+' دقیقه · '+app.intervals+' بازه · آخرین استفاده: '+faDate(app.latestUsedAt);
          u.append(row);
        });
      }
    }
  }catch(e){p.textContent=e.message;s.textContent=e.message;if(u)u.textContent=e.message}
}
async function createPairingCode(){const root=document.getElementById('pairingResult');root.textContent='در حال ساخت…';try{const d=await apiRequest('/devices/pairing-code',{method:'POST',body:JSON.stringify({})});root.textContent='کد: '+d.code+' | اعتبار تا: '+faDate(d.expiresAt)}catch(e){root.textContent='خطا: '+e.message}}
async function logoutAllSessions(){if(!confirm('همه نشست‌های فعال این حساب باطل شوند؟'))return;try{await apiRequest('/auth/logout-all',{method:'POST',body:'{}'});window.registeredUsername=null;showPage('login');alert('همه نشست‌های حساب با موفقیت باطل شدند.')}catch(e){alert('ابطال نشست‌ها ناموفق بود: '+e.message)}}
async function logoutUser(){try{await apiRequest('/auth/logout',{method:'POST',body:'{}'});window.registeredUsername=null;showPage('login');alert('از حساب خارج شدید.')}catch(e){alert('خروج ناموفق بود: '+e.message)}}
async function recoverAccount(){const username=document.getElementById('recovername').value.trim().toLowerCase(),recoveryCode=document.getElementById('recovercode').value.trim(),password=document.getElementById('recoverpass1').value,confirmPassword=document.getElementById('recoverpass2').value,result=document.getElementById('recoverResult');result.classList.remove('hide');if(!username||!/^[a-f0-9]{64}$/i.test(recoveryCode)||password.length<12||password!==confirmPassword){result.textContent='نام کاربری، کد بازیابی ۶۴ رقمی و دو رمز یکسان (حداقل ۱۲ نویسه) لازم است.';return}result.textContent='در حال اعتبارسنجی و بازیابی…';try{const codeDigest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(recoveryCode.toLowerCase()))),x=>x.toString(16).padStart(2,'0')).join('');const operationKey='devicescope:recovery:'+username+':'+codeDigest;let operationId=sessionStorage.getItem(operationKey);if(!operationId){operationId=crypto.randomUUID();sessionStorage.setItem(operationKey,operationId)}const data=await apiRequest('/auth/recover',{method:'POST',body:JSON.stringify({username,recoveryCode,newPassword:password,operationId})});if(!Array.isArray(data.recoveryCodes)||data.recoveryCodes.length!==1||data.recoveryCodes.some(x=>typeof x!=='string'||!/^[a-f0-9]{64}$/i.test(x)))throw new Error('پاسخ کدهای جدید معتبر نیست؛ با پشتیبانی تماس بگیرید.');sessionStorage.removeItem(operationKey);result.textContent='رمز با موفقیت تغییر کرد. نشست‌های قبلی باطل شدند. اکنون با رمز جدید وارد شوید. کد بازیابی جدید را همین حالا در محل امن ذخیره کنید: '+data.recoveryCodes[0];window.registeredUsername=data.username;document.getElementById('recovercode').value='';document.getElementById('recoverpass1').value='';document.getElementById('recoverpass2').value='';}catch(e){result.textContent='بازیابی تکمیل نشده یا نیازمند تلاش دوباره است: '+e.message+'؛ همان کد و رمز را وارد کنید تا عملیات نیمه‌تمام با همان شناسه ادامه یابد.'}}
async function loginUser(){const username=document.getElementById('loginname').value.trim().toLowerCase(),password=document.getElementById('loginpassword').value;if(!username||!password){alert('نام کاربری و رمز عبور را وارد کنید.');return}try{const d=await apiRequest('/auth/login',{method:'POST',body:JSON.stringify({username,password})});window.registeredUsername=d.username;const identity=document.getElementById('accountIdentity');if(identity)identity.textContent='نام کاربری: '+d.username;showPage('dashboard');loadDashboardSummary()}catch(e){alert('ورود ناموفق بود: '+e.message)}}
function showPage(id,btn){document.querySelectorAll('.page').forEach(x=>x.classList.remove('active'));let el=document.getElementById(id);if(el)el.classList.add('active');if(id==='hosts')renderHosts();if(btn){document.querySelectorAll('.nav').forEach(x=>x.classList.remove('active'));btn.classList.add('active')}if(['dashboard','licenses','buy','orders','support','account','devices','theft'].includes(id)){document.getElementById('workspace').classList.add('active');document.querySelectorAll('#workspace .page').forEach(x=>x.classList.remove('active'));document.getElementById(id).classList.add('active');if(id==='devices')loadDevices()}}

let hosts=[{id:1,name:'سرور اصلی',url:'https://api.example.com',note:'هاست پیش‌فرض نمایشی',active:true,isDefault:true},{id:2,name:'سرور پشتیبان',url:'https://backup.example.com',note:'هاست پشتیبان نمایشی',active:true,isDefault:false}];
let nextHostId=3;
function renderHosts(){const root=document.getElementById('hostList');if(!root)return;root.innerHTML='';hosts.forEach(h=>{const row=document.createElement('div');row.className='card';const head=document.createElement('div');head.className='row';const name=document.createElement('b');name.textContent=h.name;const state=document.createElement('span');state.className=h.isDefault?'pill':'wait pill';state.textContent=h.isDefault?'هاست پیش‌فرض':(h.active?'فعال':'غیرفعال');head.append(name,state);row.append(head);const url=document.createElement('p');url.className='muted';url.textContent=h.url;row.append(url);const note=document.createElement('p');note.className='tiny';note.textContent=h.note||'';row.append(note);[['ویرایش',()=>editHost(h.id)],['انتخاب پیش‌فرض',()=>setDefaultHost(h.id)], [h.active?'غیرفعال‌کردن':'فعال‌کردن',()=>toggleHost(h.id)],['حذف',()=>removeHost(h.id)]].forEach((a,i)=>{const b=document.createElement('button');b.textContent=a[0];b.className=i===3?'danger':'secondary';b.disabled=(i===1&&(h.isDefault||!h.active))||(i===2&&h.isDefault);b.onclick=a[1];row.append(b)});root.append(row)})}
function checkAllHosts(){const summary=document.getElementById('hostHealthSummary');if(summary)summary.textContent='پیش‌نمایش: برای سنجش واقعی، API سلامت سرور باید در Backend پیاده‌سازی و متصل شود. هیچ هاستی در این صفحه واقعاً ping یا بررسی نشده است.';alert('این قابلیت در طراحی پنل اضافه شد؛ بررسی واقعی پس از اتصال API سلامت سرور فعال می‌شود.')}
function safeFailover(){const healthy=hosts.filter(h=>h.active&&!h.isDefault);if(!healthy.length){alert('هاست جایگزین فعالی در فهرست نیست.');return}alert('پیش‌نمایش: هاست جایگزین پیشنهادی «'+healthy[0].name+'» است. تغییر مسیر واقعی تا زمان پیاده‌سازی و تأیید سلامت Backend انجام نمی‌شود.')}
function addHost(){const name=document.getElementById('hostName').value.trim(),url=document.getElementById('hostUrl').value.trim(),note=document.getElementById('hostNote').value.trim();try{if(new URL(url).protocol!=='https:')throw 0}catch(e){alert('آدرس معتبر HTTPS وارد کنید.');return}if(!name){alert('نام هاست الزامی است.');return}hosts.push({id:nextHostId++,name,url,note,active:true,isDefault:hosts.length===0});document.getElementById('hostName').value='';document.getElementById('hostUrl').value='';document.getElementById('hostNote').value='';renderHosts()}
function editHost(id){const h=hosts.find(x=>x.id===id);if(!h)return;const name=prompt('نام جدید',h.name);if(name===null)return;const url=prompt('آدرس HTTPS جدید',h.url);if(url===null)return;try{if(new URL(url).protocol!=='https:')throw 0}catch(e){alert('آدرس HTTPS معتبر نیست.');return}h.name=name.trim()||h.name;h.url=url.trim();h.note=prompt('توضیحات',h.note)||'';renderHosts()}
function setDefaultHost(id){const h=hosts.find(x=>x.id===id);if(!h||!h.active)return;hosts.forEach(x=>x.isDefault=x.id===id);renderHosts()}
function toggleHost(id){const h=hosts.find(x=>x.id===id);if(!h)return;if(h.isDefault){alert('ابتدا هاست دیگری را پیش‌فرض کنید.');return}h.active=!h.active;renderHosts()}
function removeHost(id){const h=hosts.find(x=>x.id===id);if(!h)return;if(h.isDefault){alert('ابتدا هاست دیگری را پیش‌فرض کنید.');return}if(!confirm('هاست نمایشی حذف شود؟ در نسخه عملیاتی وابستگی‌ها بررسی می‌شوند.'))return;hosts=hosts.filter(x=>x.id!==id);renderHosts()}



function passkeySupported(){return window.isSecureContext&&!!(window.PublicKeyCredential&&navigator.credentials&&navigator.credentials.create)}
function updatePasskeySupport(){const el=document.getElementById('passkeySupport');if(!el)return;el.textContent=passkeySupported()?'این مرورگر از Passkey پشتیبانی می‌کند. ثبت واقعی پس از اتصال API امن سرور فعال می‌شود.':'برای Passkey به مرورگر سازگار و اتصال امن HTTPS یا localhost نیاز دارید.'}
function beginPasskeySetup(){updatePasskeySupport();if(!passkeySupported()){alert('این مرورگر یا اتصال فعلی از Passkey پشتیبانی نمی‌کند. از مرورگر به‌روز و HTTPS استفاده کنید.');return}alert('قابلیت Passkey در رابط پنل اضافه شد؛ ثبت واقعی تا زمان راه‌اندازی API ثبت و تأیید WebAuthn در Backend غیرفعال است. هیچ Passkeyای هنوز ساخته یا ذخیره نشده است.')}
function showPasskeyHelp(){alert('Passkey روش ورود امن با اثر انگشت، تشخیص چهره، PIN دستگاه یا کلید امنیتی است. اطلاعات بیومتریکی روی دستگاه می‌ماند؛ سرور فقط کلید عمومی را ذخیره می‌کند. برای بازیابی حساب، دستگاه دوم یا کدهای بازیابی را نگه دارید.')}
function toggle(id,btn){let x=document.getElementById(id);x.type=x.type==='password'?'text':'password';btn.textContent=x.type==='password'?'◉':'◌'}
async function generateRecovery(){const n=document.getElementById('regname').value.trim().toLowerCase(),a=document.getElementById('pass1').value,b=document.getElementById('pass2').value;if(n.length<4||a.length<12||a!==b){alert('نام کاربری باید حداقل ۴ نویسه و رمزها یکسان و حداقل ۱۲ نویسه باشند.');return}try{const d=await apiRequest('/auth/register',{method:'POST',body:JSON.stringify({username:n,password:a})});const codes=d.recoveryCodes||[];if(codes.length!==1||typeof codes[0]!=='string'||!/^[a-f0-9]{64}$/i.test(codes[0]))throw new Error('کد بازیابی معتبر از سرور دریافت نشد.');document.getElementById('codeA').value=codes[0];document.getElementById('recovery').classList.remove('hide');window.registeredUsername=d.username;document.getElementById('regname').disabled=true;document.getElementById('pass1').disabled=true;document.getElementById('pass2').disabled=true;}catch(e){alert('ثبت‌نام انجام نشد: '+e.message)}}
function completeRegister(){if(!document.getElementById('saved').checked){alert('ابتدا ذخیره کدهای بازیابی را تأیید کنید.');return}if(!window.registeredUsername){alert('ابتدا ثبت‌نام را از سرور انجام دهید.');return}const identity=document.getElementById('accountIdentity');if(identity)identity.textContent='نام کاربری: '+window.registeredUsername;showPage('dashboard');loadDashboardSummary()}
async function loadDashboardSummary(){
  const stats=[...document.querySelectorAll("#dashboard .stat")];
  if(stats.length<3)return;
  stats.forEach(x=>{x.textContent="…";});
  try{
    const [devices,licenses,orders]=await Promise.all([
      apiRequest("/devices"),apiRequest("/licenses"),apiRequest("/orders")
    ]);
    const active=licenses.filter(x=>x.active);
    const seats=active.reduce((sum,x)=>sum+(Number(x.seats)||0),0);
    const pending=orders.filter(x=>["awaiting_quote","awaiting_payment","pending_review"].includes(x.status)).length;
    [active.length,seats,pending].forEach((value,i)=>{stats[i].textContent=String(value);});
    const featureCard=document.querySelector("#dashboard > .card");
    if(featureCard){
      const heading=document.createElement("h3");heading.textContent="وضعیت واقعی دستگاه‌ها و مجوزها";
      featureCard.replaceChildren(heading);
      const deviceLine=document.createElement("p");
      deviceLine.textContent="دستگاه‌های متصل: "+devices.length+" · آنلاین: "+devices.filter(x=>x.connectionStatus==="online").length;
      featureCard.append(deviceLine);
      if(!active.length){
        const empty=document.createElement("p");empty.className="muted";empty.textContent="مجوز فعالی برای این حساب ثبت نشده است.";featureCard.append(empty);
      }else{
        active.forEach(license=>{
          const line=document.createElement("p");line.className="feature";
          line.textContent="پکیج "+license.planId+" · "+license.seats+" دستگاه · پایان اعتبار: "+faDate(license.expiresAt);
          featureCard.append(line);
        });
      }
    }
  }catch(e){
    stats.forEach(x=>{x.textContent="—";});
    const note=document.querySelector("#dashboard .hero p");
    if(note)note.textContent="دریافت آمار از سرور ممکن نشد: "+e.message;
  }
}
async function restoreSession(){
  try{
    const d=await apiRequest("/auth/me");
    window.registeredUsername=d.username;
    const account=document.getElementById("accountIdentity");
    if(account)account.textContent="نام کاربری: "+d.username;
    showPage("dashboard");
    await loadDashboardSummary();
  }catch(_){
    window.registeredUsername=null;
  }
}
window.addEventListener("load",()=>{updatePasskeySupport();restoreSession();});

async function refreshTheftDevices(){const s=document.getElementById('theftStatus'),sel=document.getElementById('theftDevice');s.textContent='در حال دریافت فهرست دستگاه‌ها…';try{const rows=await apiRequest('/devices');sel.innerHTML='';if(!rows.length){sel.innerHTML='<option value="">دستگاهی متصل نیست</option>';s.textContent='هیچ دستگاه متصل‌شده‌ای برای این حساب ثبت نشده است.';return}rows.forEach(d=>{const o=document.createElement('option');o.value=d.id;o.textContent=d.name+' · '+d.model+' · '+(d.connectionStatus==='online'?'آنلاین':'آفلاین');sel.append(o)});s.textContent='فهرست دستگاه‌ها دریافت شد.'}catch(e){s.textContent='خطا: '+e.message}}
async function declareTheft(){const id=document.getElementById('theftDevice').value,s=document.getElementById('theftStatus');if(!id){s.textContent='ابتدا یک دستگاه انتخاب کنید.';return}if(!confirm('اعلام سرقت برای این دستگاه ثبت شود؟'))return;s.textContent='در حال ثبت درخواست اضطراری…';try{const d=await apiRequest('/devices/'+id+'/emergency',{method:'POST',body:JSON.stringify({reason:'theft_reported_from_owner_panel'})});s.textContent='درخواست اضطراری در سرور ثبت شد: '+faDate(d.requestedAt)+'. سرویس آماده‌باش مکان باید قبلاً روی گوشی با رضایت روشن شده باشد؛ در غیر این صورت مکان‌یابی از راه دور شروع نمی‌شود.';await loadTheftReport()}catch(e){s.textContent='ثبت درخواست ناموفق بود: '+e.message}}
async function stopTheft(){const id=document.getElementById('theftDevice').value,s=document.getElementById('theftStatus');if(!id){s.textContent='ابتدا یک دستگاه انتخاب کنید.';return}if(!confirm('حالت اضطراری این دستگاه متوقف شود؟'))return;s.textContent='در حال ارسال فرمان توقف…';try{const d=await apiRequest('/devices/'+id+'/emergency/stop',{method:'POST',body:'{}'});s.textContent='درخواست توقف در سرور ثبت شد: '+faDate(d.stoppedAt)+'. سرور از همین لحظه ارسال موقعیت جدید را رد می‌کند و سرویس گوشی در polling بعدی جمع‌آوری محلی را متوقف می‌کند.';await loadTheftReport()}catch(e){s.textContent='توقف حالت اضطراری ناموفق بود: '+e.message}}
async function loadTheftReport(){const id=document.getElementById('theftDevice').value,s=document.getElementById('theftStatus');if(!id){s.textContent='ابتدا دستگاه را انتخاب کنید.';return}s.textContent='در حال دریافت گزارش…';try{const d=await apiRequest('/devices/'+id+'/emergency-report');document.getElementById('theftLastSeen').textContent=faDate(d.lastSeenAt);document.getElementById('theftLastSync').textContent=faDate(d.lastSyncAt);const loc=d.lastLocation;document.getElementById('theftLocation').textContent=loc?Number(loc.latitude).toFixed(5)+', '+Number(loc.longitude).toFixed(5):'موجود نیست';const map=document.getElementById('theftMap');map.innerHTML='';if(loc){const a=document.createElement('a');a.href='https://www.google.com/maps?q='+encodeURIComponent(loc.latitude+','+loc.longitude);a.target='_blank';a.rel='noopener noreferrer';a.textContent='بازکردن آخرین موقعیت در نقشه · دقت '+(loc.accuracyM??'نامشخص')+' متر';map.append(a)}else map.textContent='هنوز هیچ موقعیت معتبری از دستگاه دریافت نشده است.';const list=document.getElementById('theftLocations');list.innerHTML='';(d.locations||[]).slice().reverse().forEach(x=>{const p=document.createElement('p');p.textContent=faDate(x.recordedAt)+' · '+x.latitude+', '+x.longitude+' · دقت '+(x.accuracyM??'—')+' متر';list.append(p)});const events=document.getElementById('theftEvents');events.innerHTML='';(d.events||[]).slice().reverse().forEach(x=>{const p=document.createElement('p');p.textContent=faDate(x.occurredAt)+' · '+x.type;events.append(p)});if(!(d.events||[]).length)events.textContent='رویداد ثبت‌شده‌ای موجود نیست.';s.textContent=d.emergencyMode?'حالت اضطراری برای این دستگاه ثبت شده است.':'گزارش دریافت شد؛ حالت اضطراری فعال نیست.'}catch(e){s.textContent='دریافت گزارش ناموفق بود: '+e.message}}


// Live commerce and support UI. All customer-visible records come from the authenticated API.
function commerceNode(tag, text, cls) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (cls) node.className = cls;
  return node;
}
function commerceField(labelText, type, placeholder) {
  const wrap = commerceNode("label", labelText, "commerce-field");
  const input = document.createElement(type === "textarea" ? "textarea" : "input");
  if (type !== "textarea") input.type = type;
  if (placeholder) input.placeholder = placeholder;
  input.className = "field";
  wrap.append(input);
  return { wrap, input };
}
function replaceCommercePage(id, title) {
  const root = document.getElementById(id);
  if (!root) return null;
  root.replaceChildren(commerceNode("h2", title));
  return root;
}
function installCommerceUi() {
  const buy = replaceCommercePage("buy", "خرید و صدور لایسنس");
  if (buy) {
    buy.append(commerceNode("p", "سفارش با قیمت‌گذاری مدیر ثبت می‌شود. پس از دریافت پیش‌فاکتور، شناسه تراکنش بانکی را وارد کنید؛ لایسنس فقط پس از بررسی انسانی صادر می‌شود.", "muted"));
    const plan = document.createElement("select"); plan.className = "field";
    [["starter","پایه"],["professional","حرفه‌ای"],["complete","کامل"]].forEach(([v,t]) => { const o=document.createElement("option");o.value=v;o.textContent=t;plan.append(o); });
    const seats = document.createElement("input"); seats.type="number"; seats.min="1"; seats.max="50"; seats.value="1"; seats.className="field";
    const term = document.createElement("select"); term.className="field";
    [30,90,180,365].forEach(v=>{const o=document.createElement("option");o.value=String(v);o.textContent=v+" روز";term.append(o)});
    const create = commerceNode("button","ثبت سفارش");
    create.addEventListener("click", async()=>{try{const d=await apiRequest("/orders",{method:"POST",body:JSON.stringify({planId:plan.value,seats:Number(seats.value),termDays:Number(term.value)})});alert("سفارش ثبت شد: "+d.order.id);showPage("orders");loadOrders()}catch(e){alert("ثبت سفارش ناموفق: "+e.message)}});
    buy.append(commerceNode("label","نوع لایسنس"),plan,commerceNode("label","تعداد دستگاه"),seats,commerceNode("label","مدت"),term,create);
  }
  const orders = replaceCommercePage("orders", "سفارش‌ها و پرداخت");
  if (orders) {
    orders.append(commerceNode("p","وضعیت و مبلغ هر سفارش از سرور دریافت می‌شود. ارسال رسید فقط با شناسه تراکنش بانکی انجام می‌شود؛ تصویر رسید در این نسخه بارگذاری یا ذخیره نمی‌شود.","muted"));
    const list=commerceNode("div");list.id="liveOrderList";orders.append(list);
    const refresh=commerceNode("button","به‌روزرسانی سفارش‌ها");refresh.addEventListener("click",loadOrders);orders.append(refresh);
  }
  const licenses = document.getElementById("licenses");
  if (licenses) {
    licenses.replaceChildren(commerceNode("h2","لایسنس‌های حساب"));
    const code=commerceField("کد لایسنس","text","شناسه.امضای ۶۴ رقمی");
    const redeem=commerceNode("button","فعال‌سازی لایسنس");
    redeem.addEventListener("click",async()=>{try{const d=await apiRequest("/licenses/redeem",{method:"POST",body:JSON.stringify({code:code.input.value.trim()})});alert("لایسنس فعال شد تا "+faDate(d.expiresAt));code.input.value="";loadLicenses()}catch(e){alert("فعال‌سازی ناموفق: "+e.message)}});
    const list=commerceNode("div");list.id="liveLicenseList";
    licenses.append(code.wrap,redeem,list);
  }
  const support=replaceCommercePage("support","پشتیبانی واقعی");
  if (support) {
    support.append(commerceNode("p","پیام شما فقط پس از فشردن ارسال ثبت می‌شود و در صورت پیکربندی، اعلان آن به بات رسمی مدیر ارسال خواهد شد.","muted"));
    const subject=commerceField("موضوع","text","موضوع درخواست");
    const message=commerceField("پیام","textarea","شرح درخواست (حداقل ۱۰ نویسه)");
    const send=commerceNode("button","ارسال درخواست پشتیبانی");
    send.addEventListener("click",async()=>{try{const d=await apiRequest("/support/tickets",{method:"POST",body:JSON.stringify({subject:subject.input.value,message:message.input.value})});subject.input.value="";message.input.value="";loadSupportTickets();const states=Object.entries(d.notifications||{}).map(([k,v])=>k+": "+v).join("، ");alert("درخواست پشتیبانی ثبت شد. وضعیت اعلان‌ها: "+(states||"هیچ کانالی پیکربندی نشده است."))}catch(e){alert("ارسال ناموفق: "+e.message)}});
    const list=commerceNode("div");list.id="liveSupportTickets";
    support.append(subject.wrap,message.wrap,send,commerceNode("h3","درخواست‌های من"),list);
  }
  const originalShowPage=window.showPage;
  if (typeof originalShowPage==="function" && !window.__commerceShowPageWrapped) {
    window.showPage=function(id,btn){originalShowPage(id,btn);if(id==="orders")loadOrders();if(id==="licenses")loadLicenses();if(id==="support")loadSupportTickets()};
    window.__commerceShowPageWrapped=true;
  }
}
async function loadOrders() {
  const root=document.getElementById("liveOrderList");if(!root)return;root.textContent="در حال دریافت سفارش‌ها…";
  try{
    const rows=await apiRequest("/orders");root.replaceChildren();
    if(!rows.length){root.textContent="هنوز سفارشی ثبت نشده است.";return}
    rows.forEach(order=>{
      const card=commerceNode("section",undefined,"card");
      card.append(commerceNode("b","سفارش "+order.id));
      card.append(commerceNode("p","پکیج "+order.planId+" · "+order.seats+" دستگاه · "+order.termDays+" روز"));
      card.append(commerceNode("p","وضعیت: "+order.status));
      if(order.amountMinor!==undefined)card.append(commerceNode("p","مبلغ: "+order.amountMinor+" "+order.currency));
      if(order.status==="awaiting_quote")card.append(commerceNode("p","در انتظار تعیین قیمت توسط مدیریت."));
      if(order.status==="awaiting_payment"){
        const ref=commerceField("شناسه تراکنش بانکی","text","شماره پیگیری یا مرجع پرداخت");
        const submit=commerceNode("button","ثبت پرداخت برای بررسی");
        submit.addEventListener("click",async()=>{try{await apiRequest("/orders/"+order.id+"/payment",{method:"POST",body:JSON.stringify({reference:ref.input.value})});loadOrders();alert("پرداخت برای بررسی ارسال شد.")}catch(e){alert("ثبت پرداخت ناموفق: "+e.message)}});
        card.append(ref.wrap,submit);
      }
      if(order.status==="approved")card.append(commerceNode("p","لایسنس صادر شده است. کد فعال‌سازی را از پیام مدیریت یا بخش پشتیبانی دریافت کنید."));
      root.append(card);
    });
  }catch(e){root.textContent="خطا: "+e.message}
}
async function loadLicenses() {
  const root=document.getElementById("liveLicenseList");if(!root)return;root.textContent="در حال دریافت…";
  try{const rows=await apiRequest("/licenses");root.replaceChildren();if(!rows.length){root.textContent="لایسنسی برای این حساب ثبت نشده است.";return}
    rows.forEach(l=>root.append(commerceNode("p",l.planId+" · "+l.seats+" دستگاه · تا "+faDate(l.expiresAt)+" · "+(l.active?"فعال":"منقضی"))));
  }catch(e){root.textContent="خطا: "+e.message}
}
async function loadSupportTickets() {
  const root=document.getElementById("liveSupportTickets");if(!root)return;root.textContent="در حال دریافت…";
  try{const rows=await apiRequest("/support/tickets");root.replaceChildren();if(!rows.length){root.textContent="هنوز درخواستی ثبت نشده است.";return}
    rows.forEach(t=>{const card=commerceNode("section",undefined,"card");card.append(commerceNode("b",t.subject),commerceNode("p",t.message),commerceNode("small",t.status+" · "+faDate(t.createdAt)));if(t.reply)card.append(commerceNode("p","پاسخ پشتیبانی: "+t.reply));root.append(card)});
  }catch(e){root.textContent="خطا: "+e.message}
}
window.addEventListener("load",()=>{installCommerceUi()});
