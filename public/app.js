const $=s=>document.querySelector(s);
const screen=$('#screen'), dialog=$('#personaDialog'), status=$('#status');
const dict={
 workspace:['DEMO WORKSPACE','演示工作区'],rider:['Rider','乘客'],driver:['Driver','司机'],operator:['Operator','运营方'],safety:['Safety by design','安全设计'],simNote:['Fictional people and zones. No real rides, money or personal data.','仅使用虚构人物与地点，不支持真实载客、资金或个人信息。'],demoIdentities:['DEMO IDENTITIES','演示身份'],choosePersona:['Try both sides of the market','切换至不同身份'],personaHelp:['Open a second tab to try a different fictional persona; updates sync automatically.','在另一个标签页选择不同身份，即可测试实时同步。'],close:['Close','关闭'],footer:['Prototype only — not a transportation service.','仅为测试原型，不提供实际运输服务。'],switch:['Switch persona','切换身份'],connected:['Live sync connected','实时同步已连接'],reconnecting:['Reconnecting…','正在重连…'],
 riderTitle:['Where are you going?','今天想去哪里？'],riderSub:['Post a request and choose a quote from a demo driver.','发布模拟行程，自主选择司机报价。'],driverTitle:['Find a trip that works for you.','寻找合适的模拟行程'],driverSub:['Set your own quote and choose requests in the community.','自主选择请求、设置报价。'],operatorTitle:['Community controls','社区管理'],operatorSub:['Review fictional drivers, reports and the simulation gate.','审核虚构司机、举报与演示运行状态。'],newRide:['New ride request','发布出行需求'],community:['Demo community','演示社区'],origin:['Pickup zone','上车区域'],destination:['Destination zone','目的地区域'],budget:['Your budget (USD)','期望价格（USD）'],post:['Publish request','发布请求'],myRides:['Your requests','我的请求'],openRides:['Available requests','待报价请求'],assigned:['Your assigned trips','我的接单'],noRides:['No requests yet.','暂无出行请求。'],noOffers:['Waiting for a driver quote.','等待司机报价。'],offers:['Driver quotes','司机报价'],select:['Accept quote','接受报价'],eta:['ETA (min)','预计到达（分钟）'],price:['Quote (USD)','报价（USD）'],sendOffer:['Send / update quote','提交 / 更新报价'],start:['Start simulated trip','开始模拟行程'],complete:['Complete trip','完成模拟行程'],cancel:['Cancel','取消'],report:['Report','举报'],category:['Report category','举报类型'],zoneNote:['Illustrative zones only; no live GPS or navigation.','仅为模拟区域，不使用真实定位或导航。'],hold:['Community is on hold. New requests and matching are paused.','社区已暂停：不能新增请求或撮合。'],pending:['Driver approval pending. An operator must approve this fictional driver.','演示司机尚未审核，需要运营方批准。'],ready:['Approved demo driver','已审核演示司机'],demo:['Simulation','演示模式'],request:['Requests visible','可见请求'],quotes:['Quotes visible','可见报价'],funds:['Actual payments','真实支付'],region:['Operating state','运营状态'],pause:['Pause matching','暂停撮合'],resume:['Resume simulation','恢复演示'],review:['Driver approval','司机审核'],reports:['Reports','举报'],resolve:['Resolve','处理'],audit:['Recent activity','近期活动'],none:['Nothing to review.','暂无记录。'],approve:['Approve','批准'],suspend:['Suspend','暂停'],approved:['Approved','已审核'],unapproved:['Pending / suspended','待审核 / 已暂停'],route:['Trip','行程'],budgetLabel:['Budget','期望'],acceptedPrice:['Agreed price','确认价格'],yourOffer:['Your quote','我的报价'],noActual:['No real payments are collected.','不收取真实费用。'],actionOK:['Updated successfully.','更新成功。'],sOpen:['Open','待报价'],sAccepted:['Accepted','已接受'],sInProgress:['In progress','模拟进行中'],sCompleted:['Completed','已完成'],sCancelled:['Cancelled','已取消'],sResolved:['Resolved','已处理'],zone:['Zones','区域'],demoOnly:['Fictional test market','虚构测试市场'],reportSafety:['Safety concern','安全问题'],reportInfo:['Incorrect information','信息错误'],reportNoShow:['No show','未到场'],reportOther:['Other','其他'],networkError:['Unable to connect. Try again.','无法连接，请重试。'],identityNote:['Demo identity · no real authentication','演示身份 · 非真实身份验证'],quoteUpdate:['Your quote is visible to the rider.','报价已发送给乘客。'],holdLabel:['On hold','暂停'],reviewOnly:['Approval here is fictional; it does not verify real identity or legal eligibility.','此处审核仅用于测试，不代表真实身份或法律资质核验。']
};
const zoneNames={'Harbor':'港湾','Central Station':'中央车站','North Park':'北公园','Market Square':'市集广场','Lakeside':'湖边','Airport':'机场'};
const stateKey={open:'sOpen',accepted:'sAccepted',in_progress:'sInProgress',completed:'sCompleted',cancelled:'sCancelled',resolved:'sResolved'};
let lang=localStorage.getItem('openride-lang')==='zh'?'zh':'en',token=sessionStorage.getItem('openride-token'),state=null,personas=[],streamAbort=null,roleFilter=null,noticeTimer=null,loading=false,renderedOnce=false;
let drafts=new Map();
const tr=k=>dict[k]?.[lang==='zh'?1:0]??k;
const z=k=>lang==='zh'?(zoneNames[k]??k):k;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const dollars=v=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format((v??0)/100);
const badge=v=>'<span class="badge '+esc(v)+'">'+esc(tr(stateKey[v]??v))+'</span>';
const button=(label,action,id='',extra='',cls='secondary',disabled=false)=>'<button type="button" class="'+cls+'" data-action="'+esc(action)+'" data-id="'+esc(id)+'" '+extra+(disabled?' disabled':'')+'>'+esc(tr(label))+'</button>';
function alertMsg(msg,error=false){clearTimeout(noticeTimer);status.textContent=msg;status.className='status on'+(error?' error':'');noticeTimer=setTimeout(()=>{status.className='status'},6500)}
function translateShell(){document.documentElement.lang=lang;document.querySelectorAll('[data-i18n]').forEach(el=>el.textContent=tr(el.dataset.i18n));$('#lang').textContent=lang==='zh'?'English':'中文';$('#personaBtn').textContent=tr('switch');$('.demo').textContent='● '+tr('demo')}
async function api(path,{method='GET',data,signal}={}){
 const res=await fetch(path,{method,headers:{...(data?{'Content-Type':'application/json'}:{}),...(token?{Authorization:'Bearer '+token}:{})},...(data?{body:JSON.stringify(data)}:{}),signal});
 const j=await res.json();if(!res.ok){const e=new Error(j.error||'Request failed');e.status=res.status;throw e;}return j;
}
async function refresh(){if(!token)return;const currentToken=token;try{const next=await api('/api/state');if(currentToken!==token)return;state=next;render();}catch(e){if(currentToken!==token)return;if(e.status===401){sessionStorage.removeItem('openride-token');token=null;showPersonas();}else alertMsg(e.message,true)}}
function captureDrafts(){document.querySelectorAll('[data-draft]').forEach(el=>drafts.set(el.dataset.draft,el.value))}
function restoreDrafts(){document.querySelectorAll('[data-draft]').forEach(el=>{if(drafts.has(el.dataset.draft)){const val=drafts.get(el.dataset.draft);if(el.tagName!=='SELECT'||Array.from(el.options).some(o=>o.value===val))el.value=val}})}
function showPersonas(role=null){roleFilter=role;$('#personas').innerHTML=personas.filter(p=>!role||p.role===role).map(p=>'<button class="persona" data-persona="'+esc(p.id)+'"><div><strong>'+esc(p.name)+'</strong><span>'+esc(tr(p.role))+(p.role==='driver'?' · '+esc(p.vehicle):'')+'</span></div><strong>→</strong></button>').join('');if(!dialog.open)dialog.showModal()}
async function signIn(id){try{if(streamAbort)streamAbort.abort();const res=await api('/api/session',{method:'POST',data:{persona:id}});token=res.token;sessionStorage.setItem('openride-token',token);drafts.clear();renderedOnce=false;if(dialog.open)dialog.close();await refresh();listen();}catch(e){alertMsg(e.message,true)}}
async function listen(){
 if(streamAbort)streamAbort.abort();const controller=new AbortController();streamAbort=controller;const activeToken=token;
 while(!controller.signal.aborted&&activeToken===token){
  try{
   $('#connection').textContent='● '+tr('reconnecting');
   const res=await fetch('/api/events',{headers:{Authorization:'Bearer '+token},signal:controller.signal});
   if(res.status===401){await refresh();return;}if(!res.ok)throw new Error('Stream unavailable');
   $('#connection').textContent='● '+tr('connected');let buffer='';
   for await(const chunk of res.body.pipeThrough(new TextDecoderStream())){
    buffer+=chunk;let idx;while((idx=buffer.indexOf('\n\n'))>=0){const msg=buffer.slice(0,idx);buffer=buffer.slice(idx+2);if(msg.startsWith('event: update'))await refresh();}
   }
  }catch(e){if(controller.signal.aborted)return;}
  await new Promise(r=>setTimeout(r,1500));
 }
}
const section=(title,body,extra='')=>'<section class="panel '+extra+'"><div class="panel-head"><h2>'+esc(tr(title))+'</h2></div>'+body+'</section>';
const empty=()=>'<div class="empty">'+esc(tr('noRides'))+'</div>';
const title=(a,b)=>'<div class="page-head"><div><div class="eyebrow">'+esc(tr('community'))+'</div><h1>'+esc(tr(a))+'</h1><p class="muted">'+esc(tr(b))+'</p></div><span class="pill">'+esc(state.region==='hold'?tr('holdLabel'):tr('demoOnly'))+'</span></div>';
function stat(name,value){return '<div class="stat"><b class="mono">'+esc(value)+'</b><small>'+esc(tr(name))+'</small></div>'}
function metric(){return '<div class="overview"><h2>OpenRide</h2><p>'+esc(tr('simNote'))+'</p><div class="stats">'+stat('request',state.rides.length)+stat('quotes',state.rides.reduce((n,r)=>n+r.offers.length,0))+stat('funds','$0')+'</div></div>'}
function route(r){return '<div class="route"><div class="dot"></div><div class="from">'+esc(z(r.origin))+'</div><div class="line"></div><div></div><div class="dot end"></div><div class="to">'+esc(z(r.destination))+'</div></div>'}
function rideTop(r){return '<div class="ride-top"><div><span class="eyebrow">'+esc(tr(r.price==null?'budgetLabel':'acceptedPrice'))+'</span><div class="cost">'+esc(dollars(r.price??r.budget))+'</div></div>'+badge(r.status)+'</div>'+route(r)}
function reportForm(r){const reasons=[['Safety concern','reportSafety'],['Incorrect information','reportInfo'],['No show','reportNoShow'],['Other','reportOther']];return '<div class="report-field"><select aria-label="'+esc(tr('category'))+'" data-draft="report-'+esc(r.id)+'" id="report-'+esc(r.id)+'">'+reasons.map(([v,k])=>'<option value="'+esc(v)+'">'+esc(tr(k))+'</option>').join('')+'</select>'+button('report','report',r.id)+'</div>'}
function riderCard(r){let content=rideTop(r);
 if(r.status==='open'){content+='<div class="eyebrow">'+esc(tr('offers'))+'</div>';content+=r.offers.length?r.offers.map(o=>'<div class="quote"><div><strong>'+esc(o.driver_name)+'</strong><small>'+esc(o.vehicle)+' · '+esc(o.eta)+' min</small></div><div class="cost">'+esc(dollars(o.price))+'</div>'+button('select','accept',r.id,'data-offer="'+esc(o.id)+'" data-price="'+o.price+'"','primary',state.region==='hold')+'</div>').join(''):'<p class="muted">'+esc(tr('noOffers'))+'</p>';}
 if(r.driver_name)content+='<p class="muted">'+esc(tr('driver'))+': '+esc(r.driver_name)+' · '+esc(tr('noActual'))+'</p>';
 if(['open','accepted'].includes(r.status))content+='<div class="buttons">'+button('cancel','cancel',r.id,'','danger')+'</div>';
 content+=reportForm(r);return '<article class="ride">'+content+'</article>';
}
function driverCard(r){let content=rideTop(r)+'<p class="muted">'+esc(tr('rider'))+': '+esc(r.rider_name)+'</p>';
 if(r.status==='open'){
  const own=r.offers[0];
  if(own)content+='<div class="quote"><span>'+esc(tr('yourOffer'))+'</span><b>'+esc(dollars(own.price))+' · '+own.eta+' min</b></div>';
  content+='<form class="quote-form" data-quote="'+esc(r.id)+'"><div class="field"><label>'+esc(tr('price'))+'<input type="number" min="1" max="500" step="0.01" required name="price" data-draft="price-'+esc(r.id)+'" value="'+((own?.price??r.budget)/100).toFixed(2)+'"></label></div><div class="field"><label>'+esc(tr('eta'))+'<input type="number" min="1" max="180" required name="eta" data-draft="eta-'+esc(r.id)+'" value="'+(own?.eta??5)+'"></label></div><button class="primary" '+(!state.user.approved||state.region==='hold'?'disabled':'')+'>'+esc(tr('sendOffer'))+'</button></form>';
 }else if(r.driver===state.user.id){content+='<div class="buttons">'+(r.status==='accepted'?button('start','start',r.id,'','primary')+button('cancel','cancel',r.id,'','danger'):r.status==='in_progress'?button('complete','complete',r.id,'','primary'):'')+'</div>'+reportForm(r);}
 return '<article class="ride">'+content+'</article>';
}
function options(){return state.zones.map((v,i)=>'<option value="'+esc(v)+'">'+esc(z(v))+'</option>').join('')}
function zonesPanel(){return '<div class="zone-board">'+state.zones.map((v,i)=>'<div><span>'+['⌂','▤','♧','▦','≈','↗'][i]+'</span>'+esc(z(v))+'</div>').join('')+'</div><p class="map-note">'+esc(tr('zoneNote'))+'</p>'}
function riderScreen(){const disabled=state.region==='hold'?'disabled':'';
 const form='<form id="newRide"><div class="field-row"><div class="field"><label for="origin">'+esc(tr('origin'))+'</label><select required id="origin" name="origin" data-draft="origin">'+options()+'</select></div><div class="field"><label for="destination">'+esc(tr('destination'))+'</label><select required id="destination" name="destination" data-draft="destination">'+options()+'</select></div></div><div class="field"><label for="budget">'+esc(tr('budget'))+'</label><input id="budget" name="budget" data-draft="budget" type="number" min="1" max="500" step="0.01" required value="12.00"></div><button class="primary block" '+disabled+'>'+esc(tr('post'))+' →</button></form>';
 return title('riderTitle','riderSub')+(state.region==='hold'?'<div class="hold">'+esc(tr('hold'))+'</div>':'')+'<div class="layout"><div>'+metric()+section('newRide',zonesPanel()+form)+'</div>'+section('myRides',state.rides.length?state.rides.map(riderCard).join(''):empty())+'</div>';
}
function driverScreen(){const open=state.rides.filter(r=>r.status==='open'),assigned=state.rides.filter(r=>r.status!=='open');
 return title('driverTitle','driverSub')+(!state.user.approved?'<div class="hold">'+esc(tr('pending'))+'</div>':'')+(state.region==='hold'?'<div class="hold">'+esc(tr('hold'))+'</div>':'')+'<div class="layout"><div>'+metric()+section('openRides',open.length?open.map(driverCard).join(''):empty())+'</div>'+section('assigned',assigned.length?assigned.map(driverCard).join(''):empty())+'</div>'}
function operatorScreen(){const dr=state.drivers.map(d=>'<div class="tableRow"><div><b>'+esc(d.name)+'</b><p class="muted">'+esc(d.vehicle)+'</p><span class="badge">'+esc(tr(d.approved?'approved':'unapproved'))+'</span></div>'+button(d.approved?'suspend':'approve','driverApproval',d.id,'data-approved="'+(!d.approved)+'"')+'</div>').join('');
 const reports=state.reports.map(r=>'<div class="tableRow"><div><b>'+esc(r.reason)+'</b><p class="muted">'+esc(r.reporter)+' · '+esc(r.ride_id.slice(0,8))+'</p></div>'+(r.status==='open'?button('resolve','resolve',r.id):badge(r.status))+'</div>').join('');
 const events=state.events.map(e=>'<div class="tableRow"><div><b>'+esc(e.action.replaceAll('_',' '))+'</b><p class="muted">'+esc(e.actor)+' · '+esc(e.target?.slice(0,12))+'</p></div><span class="muted">'+esc(new Date(e.created_at).toLocaleTimeString())+'</span></div>').join('');
 return title('operatorTitle','operatorSub')+metric()+'<div class="layout">'+section('region','<p class="muted">'+esc(tr('reviewOnly'))+'</p><div class="tableRow"><b>'+esc(state.region==='demo'?tr('demo'):tr('holdLabel'))+'</b>'+button(state.region==='demo'?'pause':'resume','region','', 'data-state="'+(state.region==='demo'?'hold':'demo')+'"','primary')+'</div>')+section('review',dr)+section('reports',reports||'<p class="muted">'+esc(tr('none'))+'</p>')+section('audit',events||'<p class="muted">'+esc(tr('none'))+'</p>')+'</div>';
}
function render(){
 if(!state)return;
 let active=document.activeElement?.dataset?.draft,sel=null;try{sel=[document.activeElement.selectionStart,document.activeElement.selectionEnd]}catch{}
 if(renderedOnce)captureDrafts();
 translateShell();$('#identity').textContent=state.user.name;$('#identityDetail').textContent=tr('identityNote');document.querySelectorAll('.nav').forEach(el=>el.classList.toggle('active',el.dataset.role===state.user.role));
 screen.innerHTML=state.user.role==='rider'?riderScreen():state.user.role==='driver'?driverScreen():operatorScreen();
 if(!drafts.has('destination')&&$('#destination'))$('#destination').selectedIndex=1;
 restoreDrafts();renderedOnce=true;
 if(active){const el=[...document.querySelectorAll('[data-draft]')].find(el=>el.dataset.draft===active);if(el){el.focus({preventScroll:true});try{if(sel&&sel[0]!=null)el.setSelectionRange(...sel)}catch{}}}
}
async function mutation(path,data){if(loading)return false;loading=true;try{await api(path,{method:'POST',data});await refresh();alertMsg(tr('actionOK'));return true;}catch(e){alertMsg(e.message,true);await refresh();return false;}finally{loading=false;}}
document.addEventListener('click',async e=>{
 const persona=e.target.closest('[data-persona]');if(persona){await signIn(persona.dataset.persona);return}
 const nav=e.target.closest('button[data-role]');if(nav){if(state?.user.role!==nav.dataset.role)showPersonas(nav.dataset.role);return}
 const btn=e.target.closest('[data-action]');if(!btn)return;
 const {action,id}=btn.dataset;let path='/api/rides/'+id+'/'+action,data={};
 if(action==='accept')data={offerId:btn.dataset.offer,price:Number(btn.dataset.price)};
 if(action==='region'){path='/api/operator/region';data={state:btn.dataset.state};}
 if(action==='driverApproval'){path='/api/operator/driver';data={id,approved:btn.dataset.approved==='true'};}
 if(action==='resolve'){path='/api/operator/report';data={id};}
 if(action==='report')data={reason:document.getElementById('report-'+id).value};
 btn.disabled=true;try{await mutation(path,data);}finally{if(btn.isConnected)btn.disabled=false}
});
screen.addEventListener('submit',async e=>{
 const form=e.target;if(form.id!=='newRide'&&!form.dataset.quote)return;e.preventDefault();const d=new FormData(form),btn=form.querySelector('button');btn.disabled=true;
 try{if(form.id==='newRide'){await mutation('/api/rides',{origin:d.get('origin'),destination:d.get('destination'),budget:Math.round(Number(d.get('budget'))*100)});}
 else{await mutation('/api/rides/'+form.dataset.quote+'/offer',{price:Math.round(Number(d.get('price'))*100),eta:Number(d.get('eta'))});}}
 finally{if(btn.isConnected)btn.disabled=false}
});
$('#personaBtn').addEventListener('click',()=>showPersonas());$('#closeDialog').addEventListener('click',()=>dialog.close());$('#lang').addEventListener('click',()=>{lang=lang==='en'?'zh':'en';localStorage.setItem('openride-lang',lang);translateShell();render();if(dialog.open)showPersonas(roleFilter)});
translateShell();
try{personas=(await api('/api/personas')).personas;if(token){await refresh();if(state)listen();else if(!token)showPersonas();}else await signIn('rider-a');}catch(e){alertMsg(tr('networkError')+' '+e.message,true)}
