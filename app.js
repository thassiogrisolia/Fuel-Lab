'use strict';
const $=id=>document.getElementById(id),money=x=>x.toLocaleString('pt-BR',{style:'currency',currency:'BRL'}),num=x=>x.toLocaleString('pt-BR',{maximumFractionDigits:3}),date=s=>s.split('-').reverse().join('/'),id=r=>'#'+String(r.seq).padStart(4,'0'),nf=r=>Number(r.key.slice(25,34)),msg=s=>$('msg').textContent=s;
let rows=[],selected,editing,detected='',cloud,activeUid='',connected=false,busy=false,legacyRows=[],unsubscribe=null,epoch=0,authReady=false;
const fields={key:'Chave da NF-e (44 dígitos)',station:'Posto',date:'Data',fuel:'Combustível',vehicle:'Placa',driver:'Condutor confirmado',km:'Hodômetro (km)',liters:'Litros no DANFE',price:'Preço por litro (R$)',amount:'Total da NF-e (R$)',ticketLiters:'Litros na Ticket Log',paid:'Valor pago (R$)',fiscalKm:'Km no DANFE (opcional)',fiscalDriver:'Condutor no DANFE (opcional)',fiscalPlate:'Placa no DANFE (opcional)'},numbers=['km','liters','price','amount','ticketLiters','paid','fiscalKm'];
for(const [k,v] of Object.entries(fields)){
 if(k==='key')continue;
 let l=document.createElement('label'),i=document.createElement('input');l.textContent=v;i.id=k;i.required=!k.startsWith('fiscal');i.maxLength=120;if(k==='date')i.type='date';if(numbers.includes(k))i.inputMode='decimal';if(k==='key')l.className='full';l.append(i);$('fields').append(l)
}
function keyOK(k){if(!/^\d{44}$/.test(k)||k.slice(20,22)!=='55')return false;let s=0;for(let i=42;i>=0;i--)s+=Number(k[i])*(2+(42-i)%8);return (11-s%11)%11%10===Number(k[43])}
function check(r){
 if(typeof r.key!=='string'||!keyOK(r.key))throw Error('Revise a chave de acesso da NF-e modelo 55.');
 if(!/^\d{4}-\d\d-\d\d$/.test(r.date)||!Number.isFinite(Date.parse(r.date))||new Date(r.date).toISOString().slice(0,10)!==r.date)throw Error('Confira a data.');
 for(const k of Object.keys(fields)){
 let v=r[k];if(k.startsWith('fiscal')&&(v==null||v===''))continue;
 if(numbers.includes(k)?(!Number.isFinite(v)||v<=0||(/km/i.test(k)&&!Number.isSafeInteger(v))):(typeof v!=='string'||!v.trim()))throw Error('Confira o campo '+fields[k])
 }
 if(!/^data:application\/pdf;base64,JVBER/.test(r.doc)||!/^data:image\/(jpeg|png|webp);base64,/.test(r.photo))throw Error('Anexe o DANFE em PDF e o comprovante em JPG, PNG ou WebP.');
 if(r.note!=null&&typeof r.note!=='string')throw Error('Observação inválida.')
}
function issues(r){let w=[];if(Math.abs(r.amount-r.paid)>.009)w.push('Valor pago diferente do DANFE.');if(Math.abs(r.ticketLiters-r.liters)>.00501)w.push('Volume divergente.');if(r.fiscalKm&&r.fiscalKm!==r.km)w.push('Hodômetro divergente.');if(r.fiscalDriver&&r.driver.toUpperCase()!==r.fiscalDriver.toUpperCase())w.push('Condutor divergente.');if(r.fiscalPlate&&r.fiscalPlate.toUpperCase().replace(/\W/g,'')!==r.vehicle.toUpperCase().replace(/\W/g,''))w.push('Placa divergente.');return w}
function controls(){
 const available=!!activeUid&&connected&&!busy;
 for(const k of ['add','first','restore'])$(k).disabled=!available;if($('revise'))$('revise').disabled=!available;
 $('backup').disabled=!available||!rows.length;
 $('syncNow').disabled=!activeUid||busy;
 $('googleLogin').disabled=busy||!cloud||!authReady;$('googleLogin').hidden=!authReady||!!activeUid;
 $('logout').hidden=!activeUid;$('logout').disabled=busy;
 const keys=new Set(rows.map(r=>r.key)),pending=legacyRows.filter(r=>!keys.has(r.key)).length;
 $('migrate').hidden=!activeUid||!legacyRows.length;
 $('migrate').disabled=!available||!pending;
 $('migrate').textContent=pending?'Migrar '+pending+' registro(s) deste navegador':'Histórico local já localizado na nuvem';
 $('localBackup').hidden=!legacyRows.length;$('localBackup').disabled=busy;
 $('emptyHint').textContent=!activeUid?'Entre com sua conta Google para acessar o histórico privado.':!connected?'Aguarde a confirmação da conexão com o banco.':'Nenhum abastecimento na nuvem. Importe seu histórico anterior ou registre um novo.';
}
function state(text){$('authStatus').textContent=text;controls()}
function setBusy(value){busy=value;controls()}
function showRows(data){rows=data.slice().sort((a,b)=>b.date.localeCompare(a.date)||b.km-a.km);render()}
function cloudError(err){return err?.code==='permission-denied'?'Acesso negado. Confira a conta Google e as regras privadas do Firestore.':err?.code==='auth/popup-blocked'?'Permita a janela de login do Google e tente novamente.':err?.code==='auth/popup-closed-by-user'?'Login cancelado.':err?.message||'Falha na conexão.'}
async function refresh(){
 const uid=activeUid,e=epoch;if(!uid)return;
 const data=await cloud.list(uid);if(e!==epoch||uid!==activeUid)return;
 connected=true;showRows(data);state('Sincronizado com a nuvem');
}
async function readLegacy(){
 // Never change the existing database or delete the original records.
 const local=await new Promise((ok,no)=>{const q=indexedDB.open('fuel-lab-v02',1);q.onupgradeneeded=()=>q.result.createObjectStore('fuel',{keyPath:'key'}).createIndex('seq','seq',{unique:true});q.onsuccess=()=>ok(q.result);q.onerror=()=>no(q.error)});
 try{return await new Promise((ok,no)=>{const t=local.transaction('fuel','readonly'),q=t.objectStore('fuel').getAll();q.onsuccess=()=>ok(q.result);q.onerror=()=>no(q.error);t.onabort=()=>no(t.error)})}finally{local.close()}
}
function accountChanged(user){
 authReady=true;epoch++;const e=epoch;unsubscribe?.();unsubscribe=null;
 for(const k of ['dlg','summary','viewer'])if($(k).open)$(k).close();
 activeUid=user?.uid||'';connected=false;busy=false;selected=editing=null;showRows([]);
 $('accountName').textContent=user?.email||'';
 state(user?'Conectando ao histórico privado…':'Entre com Google para sincronizar');
 if(!user)return;
 try{unsubscribe=cloud.subscribe(user.uid,(data,fromCache)=>{
  if(e!==epoch)return;
  if(fromCache){connected=false;state('Aguardando conexão · alterações bloqueadas');return}
  connected=true;showRows(data);state('Sincronizado com a nuvem');
 },err=>{if(e===epoch){connected=false;showRows([]);state('Falha na sincronização');msg(cloudError(err))}})}
 catch(err){state('Falha na conexão');msg(cloudError(err))}
}
async function start(){
 state('Restaurando sessão…');showRows([]);
 readLegacy().then(data=>{legacyRows=data;controls()}).catch(()=>msg('O armazenamento local antigo não pôde ser lido; não foi alterado.'));
 try{
  cloud=await import('./cloud.js?v=1.5.1');await cloud.init(accountChanged);
 }catch(err){state('Firebase indisponível');msg(cloudError(err))}
}
$('googleLogin').onclick=async()=>{if(!cloud||busy||!authReady||activeUid)return;setBusy(true);try{await cloud.login()}catch(err){msg(cloudError(err))}finally{setBusy(false)}};
$('logout').onclick=async()=>{if(busy)return;setBusy(true);try{await cloud.signOut();msg('Sessão encerrada.')}catch(err){msg(cloudError(err))}finally{setBusy(false)}};
$('syncNow').onclick=async()=>{if(busy||!activeUid)return;setBusy(true);try{await refresh()}catch(err){msg(cloudError(err))}finally{setBusy(false)}};
function element(tag,value,parent){let e=document.createElement(tag);e.textContent=value;parent.append(e);return e}
function action(parent,label,fn){let b=element('button',label,parent);b.onclick=fn;return b}
function renderTrend(){
 const car=$('cars'),old=car.value,m=$('metric').selectedIndex,plot=$('plot'),note=$('trendNote');
 const plate=r=>r.vehicle.toUpperCase().replace(/[^A-Z0-9]/g,'');
 car.replaceChildren();plot.replaceChildren();note.textContent='';$('trend').hidden=!rows.length;
 if(!rows.length)return;
 const labels=new Map(rows.map(r=>[plate(r),r.vehicle]));
 for(const [key,label] of labels)car.add(new Option(label,key));
 if(labels.has(old))car.value=old;
 const list=rows.filter(r=>plate(r)===car.value).slice().reverse();
 const data=list.map((r,i)=>{
  const prev=list[i-1],km=prev&&r.km>prev.km?r.km-prev.km:null;
  return {r,prev,km,v:[km&&km/r.liters,km&&r.paid/km,km,r.price,r.liters,r.paid][m]};
 }).slice(m<3?1:0).reverse();
 if(!data.length){note.textContent='O primeiro registro serve de referência. Aguardando o próximo abastecimento desta placa.';return}
 const max=data.reduce((a,x)=>Math.max(a,x.v||0),0);
 for(const {r,v} of data){
  const btn=action(plot,'',()=>{selected=r.key;$('search').value='';render();$('detail').scrollIntoView({block:'start'})});
  element('span',date(r.date),btn);
  element('b','',element('i','',btn)).style.width=(max&&v?100*v/max:0)+'%';
  const fmt=v==null?'':v.toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
  element('strong',v==null?'Revisar km':[fmt+' km/L',money(v)+'/km',num(v)+' km',money(v)+'/L',num(v)+' L',money(v)][m],btn);
  btn.title=r.fuel+' · '+num(r.liters)+' L · '+money(r.paid);
 }
 const {r,prev,km}=data[0];
 note.textContent=(m<3&&km?date(prev.date)+' a '+date(r.date)+' · '+num(km)+' km · '+num(r.liters)+' L · '+money(r.paid)+'. ':'')+(m<2?'Estimativa entre tanques cheios, sem abastecimentos omitidos. ':'')+'Toque na barra para abrir o registro.';
}
$('metric').onchange=$('cars').onchange=renderTrend;
function render(){
 renderTrend();
 let sum=k=>rows.reduce((n,r)=>n+r[k],0);$('count').textContent=rows.length+' registro(s) '+(connected?'na nuvem':activeUid?' · conexão pendente':' · entre com Google');$('total').textContent=money(sum('paid'));$('volume').textContent=num(sum('liters'))+' L';$('last').textContent=rows.length?num(rows[0].km)+' km':'—';controls();
 let box=$('list'),d=$('detail');box.replaceChildren();d.replaceChildren();$('empty').hidden=!!rows.length;
 let term=$('search').value.trim().toLowerCase(),found=rows.filter(r=>[id(r),r.station,r.key,nf(r),date(r.date),r.vehicle,r.driver].join(' ').toLowerCase().includes(term));
 if(!found.length){element('p',rows.length?'Nenhum resultado.':'Nenhum registro ainda.',box).className='muted';if(rows.length)element('p','Tente outro posto, data ou placa.',d);return}
 let r=found.find(x=>x.key===selected)||found[0];selected=r.key;
 for(let a of found){let b=action(box,id(a)+' · '+date(a.date)+' · '+money(a.paid),()=>{selected=a.key;render()});element('small',a.station+' · '+a.vehicle,b);if(a===r)b.className='active'}
 let h=element('div','',d);h.className='row';element('em',id(r)+' · NF-e '+nf(r)+' · '+date(r.date),h);let review=action(h,'Revisar',()=>openForm(r));review.id='revise';review.disabled=!connected||busy;element('h2',r.station,d);element('p',r.vehicle+' · '+r.driver,d);element('small',r.fuel+' · '+money(r.price)+'/L',d);
 let t=element('table','',d);for(const [i,a] of [['Campo','DANFE','Ticket Log'],['Volume',num(r.liters)+' L',num(r.ticketLiters)+' L'],['Total',money(r.amount),money(r.paid)],['Km',r.fiscalKm?num(r.fiscalKm):'—',num(r.km)]].entries()){let tr=element('tr','',t);a.forEach(x=>element(i?'td':'th',x,tr))}
 element('small',r.key.match(/.{4}/g).join(' '),d);
 let bar=element('div','',d);bar.className='bar';for(let [k,label] of [['doc','DANFE'],['photo','Ticket Log'],['portal','Consulta oficial']])if(r._files?.[k])action(bar,label,async e=>{const btn=e.currentTarget,uid=activeUid;btn.disabled=true;try{const value=await cloud.attachment(uid,r,k);if(uid===activeUid)await previewAttachment(value,label,nf(r))}catch(err){msg(cloudError(err))}finally{btn.disabled=false}});
 action(bar,'Consultar na Fazenda ↗',()=>consult(r.key));let actions=element('div','',d);actions.className='documentActions';action(actions,'Ver resumo',()=>showSummary(r));
 action(actions,'PDF · DANFE + Ticket Log',async e=>{let b=e.currentTarget;b.disabled=true;try{const uid=activeUid,full=await cloud.hydrate(uid,r);if(uid!==activeUid)return;await exportPDF(full);msg('PDF com DANFE e comprovante gerado.')}catch{msg('Verifique se o DANFE abre sem senha e se a imagem é válida.')}finally{b.disabled=false}}).className='primary'
}
function blob(s){let [head,body]=s.split(',');return new Blob([Uint8Array.from(atob(body),c=>c.charCodeAt(0))],{type:head.slice(5,-7)})}
function download(b,n){let a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=n;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)}
function fileData(f){return new Promise((ok,no)=>{let q=new FileReader();q.onload=()=>ok(q.result);q.onerror=()=>no(q.error);q.readAsDataURL(f)})}
function unpack(t){if(t.trimStart().startsWith('{')){let a=JSON.parse(t);if(![1,2].includes(a.version)||!Array.isArray(a.rows))throw Error('Backup incompatível.');return a.rows}
 let m=/\bseed\s*=\s*\{/.exec(t);if(!m)throw Error('Selecione o HTML original do Fuel Lab v0.1 ou o backup JSON.');let start=m.index+m[0].length-1,depth=0,quoted=false;
 for(let i=start;i<t.length;i++){let c=t[i];if(quoted&&c==='\\'){i++;continue}if(c==='"')quoted=!quoted;if(!quoted){if(c==='{')depth++;if(c==='}'&&--depth===0)return [JSON.parse(t.slice(start,i+1))]}}
 throw Error('Registro inicial incompleto.')}
function cleanBackup(r){const out={...r};delete out._files;delete out._revision;return out}
function backupData(data,name){download(new Blob([JSON.stringify({version:2,rows:data.map(cleanBackup)})],{type:'application/json'}),name)}
async function importData(items){
 if(!connected||busy||!activeUid)return msg('Entre com Google e aguarde a sincronização.');
 const a=items.slice().sort((x,y)=>(x.seq||0)-(y.seq||0)),uid=activeUid,e=epoch;
 // Validate all before writing. Each upload is independently acknowledged.
 for(const r of a)check(r);
 let added=0,duplicates=0;setBusy(true);
 try{
  for(const r of a){
   if(e!==epoch)throw Error('A sessão mudou.');
   msg('Sincronizando '+(added+duplicates+1)+' de '+a.length+'…');
   const result=await cloud.save(uid,r,'import');
   if(result.duplicate)duplicates++;else{added++;selected=r.key}
  }
  $('search').value='';await refresh();
  msg(added+' registro(s) na nuvem. '+duplicates+' duplicado(s) preservado(s). A cópia local não foi apagada.');
 }catch(err){msg(added+' registro(s) confirmado(s) antes da interrupção. A origem foi preservada. '+cloudError(err))}
 finally{if(e===epoch)setBusy(false)}
}
$('restore').onclick=$('first').onclick=()=>{if(connected&&!busy)$('file').click()};
$('file').onchange=async e=>{const f=e.target.files[0];if(!f)return;e.target.value='';try{await importData(unpack(await f.text()))}catch(err){msg('Falha na importação. '+cloudError(err))}};
$('migrate').onclick=()=>{if(!connected||busy)return;const confirmed=confirm('Enviar os registros locais e seus anexos para a sua conta Google? A cópia original ficará intacta.');if(confirmed)importData(legacyRows).catch(err=>msg(cloudError(err)))};
$('localBackup').onclick=()=>backupData(legacyRows,'Fuel-Lab-local-privado.json');
$('backup').onclick=async()=>{
 if(busy||!connected)return;const uid=activeUid,e=epoch;setBusy(true);
 try{const result=[];for(const r of await cloud.list(uid)){msg('Preparando backup privado…');result.push(await cloud.hydrate(uid,r))}if(e===epoch){backupData(result,'Fuel-Lab-privado.json');msg('Backup completo preparado.')}}
 catch(err){msg('Não foi possível gerar o backup. '+cloudError(err))}finally{if(e===epoch)setBusy(false)}
};
$('search').oninput=render;

async function openForm(r){if(!connected||busy)return;const uid=activeUid,e=epoch;if(r){setBusy(true);try{r=await cloud.hydrate(uid,r)}catch(err){msg(cloudError(err));return}finally{if(e===epoch)setBusy(false)}}if(e!==epoch||!connected)return;stopCamera();editing=r;detected='';$('form').reset();resetAttachments();resetReaders();$('err').hidden=true;$('save').disabled=false;$('title').textContent=r?'Revisar '+id(r):'Novo abastecimento';$('hint').textContent=r?'Os anexos serão mantidos, salvo se você escolher outros.':'Importe a nota e fotografe o comprovante para preencher os dados.';for(let k of Object.keys(fields))$(k).value=r?.[k]??(['driver','vehicle'].includes(k)?rows[0]?.[k]||'':'');$('note').value=r?.note||'';$('key').readOnly=!!r;$('dlg').showModal();$('dlg').scrollTop=0;inspectKey()}
$('add').onclick=()=>openForm(null);$('close').onclick=()=>$('dlg').close();
let ticketURL='';
function resetAttachments(){
 $('bars').open=false;
 $('docName').textContent=editing?'PDF atual mantido até a substituição.':'Selecione o PDF da nota fiscal.';
 showTicket(null);
}
function showTicket(file){
 if(ticketURL)URL.revokeObjectURL(ticketURL);
 ticketURL='';
 const preview=$('ticketThumb'),status=$('ticketName');
 preview.hidden=true;preview.removeAttribute('src');
 status.hidden=!file&&!editing;
 status.textContent=file?file.name:editing?'Comprovante atual mantido até a substituição.':'';
 if(!file)return;
 if(!/^image\/(jpeg|png|webp)$/.test(file.type)){
  status.textContent='Escolha um comprovante em JPG, PNG ou WebP.';
  return;
 }
 ticketURL=URL.createObjectURL(file);
 preview.src=ticketURL;preview.hidden=false;
}
$('dlg').addEventListener('close',()=>{
 if($('dlg').open)return;
 resetReaders();showTicket(null);
 for(const id of ['doc','photo','ticketCamera'])$(id).value='';
});
for(const [button,input] of [['pickDoc','doc'],['takeTicket','ticketCamera'],['pickTicket','photo']]){
 $(button).onclick=()=>{stopCamera();$(input).click()};
}
for(const [input,other] of [['ticketCamera','photo'],['photo','ticketCamera']]){
 $(input).onchange=()=>{
  const file=$(input).files[0];
  if(file)$(other).value='';
  const ticket=file||$(other).files[0];
  showTicket(ticket);
  runRead('photo',ticket);
 };
}
$('doc').onchange=e=>{
 const file=e.target.files[0];
 $('docName').textContent=file?.name||(editing?'PDF atual mantido.':'Selecione o PDF da nota fiscal.');
 runRead('doc',file);
};
$('form').onsubmit=async e=>{e.preventDefault();if($('save').disabled||busy||!connected)return;$('save').disabled=true;const uid=activeUid,eid=epoch;setBusy(true);$('err').hidden=true;
 try{let r={...editing,seq:editing?.seq||1,note:$('note').value.trim()};
 for(let k of Object.keys(fields)){let v=$(k).value.trim();r[k]=!numbers.includes(k)?v:!v?null:Number(/km/i.test(k)?v.replace(/\./g,''):v.includes(',')?v.replace(/\./g,'').replace(',','.'):v)}
 if(invalidBundle)throw Error('Selecione um PDF com apenas uma NF-e.');
 r.key=cleanKey();if(detected&&detected!==r.key)throw Error('A chave difere do DANFE.');if(!editing&&rows.some(x=>x.key===r.key))throw Error('Esta NF-e já está no histórico.');
 const doc=$('doc').files[0],ticket=$('ticketCamera').files[0]||$('photo').files[0];
 if(doc)r.doc=await fileData(doc);
 if(ticket)r.photo=await fileData(ticket);
 check(r);let warnings=issues(r);if(warnings.length&&!r.note)throw Error(warnings.join(' ')+' Informe a justificativa.');
 const saved=await cloud.save(uid,r,editing?'edit':'new');if(eid!==epoch)return;selected=r.key;$('search').value='';$('dlg').close();try{await refresh()}catch(err){msg('Abastecimento confirmado na nuvem; atualize o histórico.');return}msg('#'+String(saved.seq).padStart(4,'0')+' salvo na nuvem.')
 }catch(err){$('err').hidden=false;$('err').textContent=cloudError(err)}finally{if(eid===epoch){$('save').disabled=false;setBusy(false)}}};
async function exportPDF(r){
 let out=await PDFLib.PDFDocument.create(),doc=await PDFLib.PDFDocument.load(await blob(r.doc).arrayBuffer());
 for(let p of await out.copyPages(doc,doc.getPageIndices()))out.addPage(p);
 let im=await createImageBitmap(blob(r.photo)),c=document.createElement('canvas');c.width=im.width;c.height=im.height;let ctx=c.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(im,0,0);im.close();let pic=await out.embedJpg(c.toDataURL('image/jpeg',.95)),dim=pic.scaleToFit(545,790);out.addPage([595,842]).drawImage(pic,{x:(595-dim.width)/2,y:(842-dim.height)/2,...dim});
 download(new Blob([await out.save()],{type:'application/pdf'}),'Fuel-Lab-'+id(r).slice(1)+'.pdf')
}

function summaryLines(r){
 return [
 ['Abastecimento '+id(r),20],[date(r.date)+'   /   NF-e '+nf(r),14],[r.station,13],
 ['Veículo e condutor',14],[r.vehicle+'   /   '+r.driver+'   /   '+num(r.km)+' km'],
 ['DANFE',14],[r.fuel+'   /   '+num(r.liters)+' L   /   '+money(r.price)+'/L   /   '+money(r.amount)],
 [[r.fiscalDriver,r.fiscalPlate,r.fiscalKm&&num(r.fiscalKm)+' km'].filter(Boolean).join('   /   ')],[r.key.match(/.{4}/g).join(' ')],
 ['Ticket Log',14],[num(r.ticketLiters)+' L   /   '+money(r.paid)],
 ['Conferência',14],[issues(r).join('\n')||'Sem divergências nos campos comparados.'],
 ...(r.note?[['Observações',14],[r.note]]:[])
 ].filter(([v])=>v)
}
let summaryURL='',summaryId=0;
function clearSummary(){summaryId++;if(summaryURL)URL.revokeObjectURL(summaryURL);summaryURL='';$('savePDF').removeAttribute('href');$('savePDF').hidden=true;$('makePDF').hidden=false;$('makePDF').disabled=false;$('sumStatus').textContent=''}
$('closeSum').onclick=()=>$('summary').close();$('summary').onclose=clearSummary;
function showSummary(r){
 clearSummary();let body=$('summaryBody');body.replaceChildren();let lines=summaryLines(r);
 for(let [v,size] of lines)element(size?'h3':'p',v,body);
 $('summary').showModal();$('summary').scrollTop=0;
 $('makePDF').onclick=async()=>{
  let ticket=summaryId;$('makePDF').disabled=true;
  try{
   let out=await PDFLib.PDFDocument.create(),font=await out.embedFont('Helvetica'),bold=await out.embedFont('Helvetica-Bold'),page,y;
   function nextPage(){page=out.addPage([595,842]);page.drawText('FUEL LAB   /   RESUMO',{x:42,y:795,size:11,font:bold});y=755}
   nextPage();
   for(let [value,size] of lines){
    let f=size?bold:font;size=size||11;
    if(size>=14)y-=6;
    function line(t){if(y<42)nextPage();page.drawText(t,{font:f,size,x:42,y});y-=size+6}
    for(let paragraph of String(value).split('\n')){
     let buf='';for(let ch of paragraph.replace(/[^\x20-\x7e\xa0-\xff]/g,' ')){if(f.widthOfTextAtSize(buf+ch,size)>505){line(buf);buf=''}buf+=ch}line(buf)
    }
   }
   let bytes=await out.save();if(ticket!==summaryId)return;
   summaryURL=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'}));let a=$('savePDF');a.href=summaryURL;a.download='Fuel-Lab-Resumo-'+id(r).slice(1)+'.pdf';a.hidden=false;$('makePDF').hidden=true;a.focus()
  }catch{$('sumStatus').textContent='Não foi possível gerar o resumo. Tente novamente.';$('makePDF').disabled=false}
 }
}
start();

async function previewAttachment(data,label,number){
 const dialog=$('viewer'),sheet=$('sheet'),info=$('pageInfo'),prev=$('prevFile'),next=$('nextFile'),zoom=$('zoomFile');
 let loading,pdf,closed=false;
 function controls(page,count){
  prev.hidden=next.hidden=count<2;
  prev.disabled=page<=1;next.disabled=page>=count;
  info.textContent=count>1?'Página '+page+' de '+count:'';
  zoom.disabled=false;
 }
 function fit(){
  sheet.classList.remove('enlarged');zoom.textContent='Ampliar';sheet.scrollTo(0,0);
 }
 function failed(){
  if(closed)return;
  sheet.replaceChildren();zoom.disabled=prev.disabled=next.disabled=true;
  info.textContent='Não foi possível visualizar este arquivo.';
 }
 async function display(page){
  prev.disabled=next.disabled=true;
  try{
   const source=await pdf.getPage(page);
   if(closed)return;
   const base=source.getViewport({scale:1});
   const viewport=source.getViewport({scale:Math.min(1800/base.width,3400/base.height)});
   const canvas=document.createElement('canvas');
   canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
   canvas.setAttribute('aria-label',label+' · página '+page);
   await source.render({canvasContext:canvas.getContext('2d'),viewport}).promise;
   if(closed)return;
   sheet.replaceChildren(canvas);fit();controls(page,pdf.numPages);
   prev.onclick=()=>display(page-1);next.onclick=()=>display(page+1);
  }catch{failed()}
 }
 $('attachmentTitle').textContent=label;
 $('dismissViewer').onclick=()=>dialog.close();
 $('saveOriginal').disabled=true;
 fit();prev.hidden=next.hidden=zoom.disabled=true;info.textContent='Carregando…';
 zoom.onclick=()=>{zoom.textContent=sheet.classList.toggle('enlarged')?'Ajustar':'Ampliar';sheet.scrollTo(0,0)};
 dialog.onclose=()=>{
  closed=true;sheet.replaceChildren();
  prev.onclick=next.onclick=zoom.onclick=$('saveOriginal').onclick=dialog.onclose=null;
  loading?.destroy().catch(()=>{});
 };
 dialog.showModal();
 try{
  const file=blob(data);
  $('saveOriginal').onclick=()=>download(file,label+'-'+number+'.'+file.type.split('/')[1]);
  $('saveOriginal').disabled=false;
  if(file.type.startsWith('image/')){
   const img=new Image();img.alt=label;img.src=data;await img.decode();
   if(!closed){sheet.replaceChildren(img);controls(1,1)}
   return;
  }
  const lib=await import('./vendor/pdf.min.mjs'),bytes=await file.arrayBuffer();
  if(closed)return;
  lib.GlobalWorkerOptions.workerSrc=new URL('./vendor/pdf.worker.min.mjs',location.href).href;
  loading=lib.getDocument({data:bytes,isEvalSupported:false});
  pdf=await loading.promise;
  if(!closed)await display(1);
 }catch{failed()}
}

// Re-evaluate authentication when returning to a cached page, including logout in another tab.
window.addEventListener('pageshow',event=>{if(event.persisted)location.reload()});
