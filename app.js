'use strict';
const $=id=>document.getElementById(id),money=x=>x.toLocaleString('pt-BR',{style:'currency',currency:'BRL'}),num=x=>x.toLocaleString('pt-BR',{maximumFractionDigits:3}),date=s=>s.split('-').reverse().join('/'),id=r=>'#'+String(r.seq).padStart(4,'0'),nf=r=>Number(r.key.slice(25,34)),msg=s=>$('msg').textContent=s;
let db,rows=[],selected,editing,detected='',revision=0;
const fields={key:'Chave da NF-e (44 dígitos)',station:'Posto',date:'Data',fuel:'Combustível',vehicle:'Placa',driver:'Condutor confirmado',km:'Hodômetro (km)',liters:'Litros no DANFE',price:'Preço por litro (R$)',amount:'Total da NF-e (R$)',ticketLiters:'Litros na Ticket Log',paid:'Valor pago (R$)',fiscalKm:'Km no DANFE (opcional)',fiscalDriver:'Condutor no DANFE (opcional)',fiscalPlate:'Placa no DANFE (opcional)'},numbers=['km','liters','price','amount','ticketLiters','paid','fiscalKm'];
for(const [k,v] of Object.entries(fields)){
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
function transaction(fn,mode='readwrite'){return new Promise((ok,no)=>{let t=db.transaction('fuel',mode),s=t.objectStore('fuel');t.oncomplete=ok;t.onabort=()=>no(Error('Não foi possível salvar. Verifique o espaço disponível ou recarregue a página.'));try{fn(s)}catch(e){t.abort();no(e)}})}
async function refresh(){let q;await transaction(s=>q=s.getAll(),'readonly');rows=q.result.sort((a,b)=>b.date.localeCompare(a.date)||b.km-a.km);render()}
async function start(){try{db=await new Promise((ok,no)=>{let q=indexedDB.open('fuel-lab-v02',1);q.onupgradeneeded=()=>q.result.createObjectStore('fuel',{keyPath:'key'}).createIndex('seq','seq',{unique:true});q.onsuccess=()=>ok(q.result);q.onerror=()=>no(q.error)});await refresh();for(let k of ['add','first','restore'])$(k).disabled=false}catch{msg('Armazenamento local indisponível. Permita o armazenamento do site e recarregue a página.')}}
function element(tag,value,parent){let e=document.createElement(tag);e.textContent=value;parent.append(e);return e}
function action(parent,label,fn){let b=element('button',label,parent);b.onclick=fn;return b}
function render(){
 let sum=k=>rows.reduce((n,r)=>n+r[k],0);$('count').textContent=rows.length+' registro(s) neste navegador';$('total').textContent=money(sum('paid'));$('volume').textContent=num(sum('liters'))+' L';$('last').textContent=rows.length?num(rows[0].km)+' km':'—';$('backup').disabled=!rows.length;
 let box=$('list'),d=$('detail');box.replaceChildren();d.replaceChildren();$('empty').hidden=!!rows.length;
 let term=$('search').value.trim().toLowerCase(),found=rows.filter(r=>[id(r),r.station,r.key,nf(r),date(r.date),r.vehicle,r.driver].join(' ').toLowerCase().includes(term));
 if(!found.length){element('p',rows.length?'Nenhum resultado.':'Nenhum registro ainda.',box).className='muted';if(rows.length)element('p','Tente outro posto, data ou placa.',d);return}
 let r=found.find(x=>x.key===selected)||found[0];selected=r.key;
 for(let a of found){let b=action(box,id(a)+' · '+date(a.date)+' · '+money(a.paid),()=>{selected=a.key;render()});element('small',a.station+' · '+a.vehicle,b);if(a===r)b.className='active'}
 let h=element('div','',d);h.className='row';element('em',id(r)+' · NF-e '+nf(r)+' · '+date(r.date),h);action(h,'Revisar',()=>openForm(r));element('h2',r.station,d);element('p',r.vehicle+' · '+r.driver,d);element('small',r.fuel+' · '+money(r.price)+'/L',d);
 let t=element('table','',d);for(const [i,a] of [['Campo','DANFE','Ticket Log'],['Volume',num(r.liters)+' L',num(r.ticketLiters)+' L'],['Total',money(r.amount),money(r.paid)],['Km',r.fiscalKm?num(r.fiscalKm):'—',num(r.km)]].entries()){let tr=element('tr','',t);a.forEach(x=>element(i?'td':'th',x,tr))}
 let note=[...issues(r),r.note].filter(Boolean).join('\n');if(note)element('p',note,d).className='notice';element('small',r.key.match(/.{4}/g).join(' '),d);
 let bar=element('div','',d);bar.className='bar';for(let [k,label] of [['doc','DANFE'],['photo','Ticket Log'],['portal','Consulta oficial']])if(/^data:(application\/pdf|image\/(png|webp|jpeg));base64,/.test(r[k]))action(bar,label,()=>download(blob(r[k]),label+'-'+nf(r)+'.'+blob(r[k]).type.split('/')[1]));
 action(bar,'Gerar PDF',async e=>{let b=e.currentTarget;b.disabled=true;try{await exportPDF(r);msg('PDF gerado.')}catch{msg('Verifique se o DANFE abre sem senha e se a imagem é válida.')}finally{b.disabled=false}}).className='primary'
}
function blob(s){let [head,body]=s.split(',');return new Blob([Uint8Array.from(atob(body),c=>c.charCodeAt(0))],{type:head.slice(5,-7)})}
function download(b,n){let a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=n;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)}
function fileData(f){return new Promise((ok,no)=>{let q=new FileReader();q.onload=()=>ok(q.result);q.onerror=()=>no(q.error);q.readAsDataURL(f)})}
function unpack(t){if(t.trimStart().startsWith('{')){let a=JSON.parse(t);if(![1,2].includes(a.version)||!Array.isArray(a.rows))throw Error('Backup incompatível.');return a.rows}
 let m=/\bseed\s*=\s*\{/.exec(t);if(!m)throw Error('Selecione o HTML original do Fuel Lab v0.1 ou o backup JSON.');let start=m.index+m[0].length-1,depth=0,quoted=false;
 for(let i=start;i<t.length;i++){let c=t[i];if(quoted&&c==='\\'){i++;continue}if(c==='"')quoted=!quoted;if(!quoted){if(c==='{')depth++;if(c==='}'&&--depth===0)return [JSON.parse(t.slice(start,i+1))]}}
 throw Error('Registro inicial incompleto.')}
function next(){return rows.reduce((a,r)=>Math.max(a,r.seq),0)+1}
$('restore').onclick=$('first').onclick=()=>$('file').click();
$('file').onchange=async e=>{let f=e.target.files[0];if(!f)return;e.target.value='';try{let a=unpack(await f.text()),known=new Set(rows.map(r=>r.key)),seq=new Set(rows.map(r=>r.seq)),fresh=[],n=next();
 for(let r of a){check(r);if(known.has(r.key))continue;known.add(r.key);if(!Number.isSafeInteger(r.seq)||r.seq<1||seq.has(r.seq)){while(seq.has(n))n++;r.seq=n++}seq.add(r.seq);fresh.push(r)}
 if(!fresh.length)return msg('Nenhum registro novo. Os dados existentes foram preservados.');
 await transaction(s=>fresh.forEach(r=>s.add(r)));selected=fresh[0].key;$('search').value='';await refresh();msg(fresh.length+' registro(s) importado(s). '+(a.length-fresh.length)+' duplicado(s) ignorado(s).')
 }catch(err){msg('Falha na importação. '+err.message)}};
$('backup').onclick=()=>download(new Blob([JSON.stringify({version:2,rows})],{type:'application/json'}),'Fuel-Lab-privado.json');
$('search').oninput=render;

function openForm(r){editing=r;detected='';revision++;$('form').reset();$('err').hidden=true;$('save').disabled=false;$('title').textContent=r?'Revisar '+id(r):'Novo abastecimento';$('hint').textContent=r?'Os anexos serão mantidos, salvo se você escolher outros.':'Revise a leitura da NF-e e informe os dados da Ticket Log.';for(let k of Object.keys(fields))$(k).value=r?.[k]??(['driver','vehicle'].includes(k)?rows[0]?.[k]||'':'');$('note').value=r?.note||'';$('key').readOnly=!!r;$('dlg').showModal()}
$('add').onclick=()=>openForm(null);$('close').onclick=()=>$('dlg').close();
function parse(text){let find=re=>text.match(re)?.[1]?.trim()||'',m=text.match(/([\d.,]+)\s*(?:L|LT)\s+([\d.,]+)\s+[\d.,]+\s+([\d.,]+)/i);return {key:find(/(?:^|\D)((?:\d\s*){44})(?!\d)/).replace(/\s/g,''),station:find(/IDENTIFICAÇÃO DO EMITENTE (.+?) (?:Av\b|Rua\b|Rod\b|ALAMEDA\b)/i),fuel:find(/\b(ETANOL|GASOLINA|DIESEL)\b/i),date:find(/(\d{2}\/\d{2}\/\d{4})/).split('/').reverse().join('-'),liters:m?.[1],price:m?.[2],amount:m?.[3]}}
$('doc').onchange=async e=>{let f=e.target.files[0],rev=++revision;detected='';$('save').disabled=!!f;if(!f)return;$('hint').textContent='Lendo o DANFE…';let pdf;
 try{let lib=await import('./vendor/pdf.min.mjs');lib.GlobalWorkerOptions.workerSrc=new URL('./vendor/pdf.worker.min.mjs',location.href).href;pdf=await lib.getDocument({data:await f.arrayBuffer(),isEvalSupported:false}).promise;let a=parse((await (await pdf.getPage(1)).getTextContent()).items.map(x=>x.str).join(' ').replace(/\s+/g,' '));if(rev!==revision)return;if(!keyOK(a.key))throw Error();detected=a.key;
 if(editing&&editing.key!==detected){$('hint').textContent='O DANFE pertence a outra nota. Selecione o documento correto.';return}
 if(!editing)for(let [k,v] of Object.entries(a))if(v)$(k).value=v;
 $('hint').textContent='Chave identificada. Confira os campos preenchidos e complete os dados faltantes.'
 }catch{if(rev===revision)$('hint').textContent='Leitura automática incompleta. Preencha e confira os dados manualmente.'}finally{if(rev===revision)$('save').disabled=false;pdf?.destroy()}};
$('form').onsubmit=async e=>{e.preventDefault();if($('save').disabled)return;$('save').disabled=true;$('err').hidden=true;
 try{let r={...editing,seq:editing?.seq||next(),note:$('note').value.trim()};
 for(let k of Object.keys(fields)){let v=$(k).value.trim();r[k]=!numbers.includes(k)?v:!v?null:Number(/km/i.test(k)?v.replace(/\./g,''):v.includes(',')?v.replace(/\./g,'').replace(',','.'):v)}
 r.key=r.key.replace(/\s/g,'');if(detected&&detected!==r.key)throw Error('A chave difere do DANFE.');if(!editing&&rows.some(x=>x.key===r.key))throw Error('Esta NF-e já está no histórico.');
 for(let k of ['doc','photo'])if($(k).files.length)r[k]=await fileData($(k).files[0]);check(r);let warnings=issues(r);if(warnings.length&&!r.note)throw Error(warnings.join(' ')+' Informe a justificativa.');
 await transaction(s=>editing?s.put(r):s.add(r));selected=r.key;$('search').value='';$('dlg').close();await refresh();msg(id(r)+' salvo neste navegador.')
 }catch(err){$('err').hidden=false;$('err').textContent=err.message}finally{$('save').disabled=false}};
async function exportPDF(r){
 let out=await PDFLib.PDFDocument.create(),doc=await PDFLib.PDFDocument.load(await blob(r.doc).arrayBuffer());
 for(let p of await out.copyPages(doc,doc.getPageIndices()))out.addPage(p);
 let im=await createImageBitmap(blob(r.photo)),c=document.createElement('canvas');c.width=im.width;c.height=im.height;let ctx=c.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(im,0,0);im.close();let pic=await out.embedJpg(c.toDataURL('image/jpeg',.95)),dim=pic.scaleToFit(545,790);out.addPage([595,842]).drawImage(pic,{x:(595-dim.width)/2,y:(842-dim.height)/2,...dim});
 let w=issues(r);if(w.length||r.note){let p=out.addPage([595,842]),font=await out.embedFont('Helvetica'),y=790;
 function line(s,size=12){let t='';function write(){if(y<36)throw Error('Resumo extenso');p.drawText(t,{font,size,x:42,y});y-=size+7;t=''}
 for(let ch of String(s).replace(/[^\x20-\x7e\xa0-\xff]/g,' ')){if(font.widthOfTextAtSize(t+ch,size)>510)write();t+=ch}write()}
 line('FUEL LAB   /   '+id(r),22);line(date(r.date)+'   -   NF-e '+nf(r),15);line(r.station);line(r.vehicle+'   /   '+r.driver+'   /   '+num(r.km)+' km');line(r.fuel+'   /   '+num(r.liters)+' L   /   '+money(r.price)+'/L   /   '+money(r.amount));line('Ticket Log   /   '+num(r.ticketLiters)+' L   /   '+money(r.paid));line('Dados do DANFE',15);line([r.fiscalDriver,r.fiscalPlate,r.fiscalKm&&num(r.fiscalKm)+' km'].filter(Boolean).join('   /   '));line(r.key);line('Conferência',15);w.forEach(x=>line(x));if(r.note)line(r.note)}
 download(new Blob([await out.save()],{type:'application/pdf'}),'Fuel-Lab-'+id(r).slice(1)+'.pdf')
}
start();
