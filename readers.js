'use strict';
// Keep fiscal and operational readings separate, including when one is missing.
const fold=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase();
const cleanText=s=>s.replace(/[\u200b-\u200d\ufeff]/g,'').replace(/\u00a0/g,' ');
function asKm(s){
 if(!s||!/^(?:\d{1,7}|\d{1,3}(?:[. ,]\d{3}){1,2})(?:,0{1,2})?$/.test(s))return '';
 const n=Number(s.replace(/,0{1,2}$/,'').replace(/\D/g,''));
 return n>0&&n<10000000?String(n):'';
}
const platePattern=/\b([A-Z]{3})[\s.-]?(\d[A-Z0-9]\d{2})\b/;
function labeledData(raw){
 const text=fold(raw);
 const km=text.match(/(?:^|[^A-Z])(?:KM(?:S| ATUAL)?|H?ODOMETRO|QUILOMETRAGEM|KILOMETRAGEM)\b[\s:;=.#-]*(\d{1,3}(?:[. ,]\d{3}){1,2}|\d{1,7})(?![\dA-Z]|[.]\d)/)?.[1];
 const plate=text.match(/\bPLACA(?: DO VEICULO)?[\s.:;=-]+([A-Z]{3}[\s.-]?\d[A-Z0-9]\d{2})\b/)?.[1];
 const driver=raw.match(/\b(?:motorista|condutor|nome do motorista|nome do condutor)\s*[.:=-]*\s*([A-Za-zÀ-ÿ][A-Za-zÀ-ÿ '.-]{1,85}?)(?=\s*(?:[;,|/\n]|$|\b(?:carro|placa|km|hod[oô]metro|cpf|cnh|ve[ií]culo|valor|matr[ií]cula|posto|pedido|obs|frota|base|endereço)\b))/i)?.[1]?.trim();
 return {km:asKm(km),vehicle:plate?.replace(/[\s.-]/g,'')||'',driver:driver||''};
}
function parse(text){
 const raw=cleanText(text),flat=raw.replace(/\s+/g,' '),upper=fold(flat);
 const extra=raw.split(/DADOS\s+ADICIONAIS|INFORMA[CÇ][OÕ]ES\s+COMPLEMENTARES|INFORMA[CÇ][OÕ]ES\s+ADICIONAIS/i).slice(1).join('\n');
 const details=labeledData(extra||raw);
 const keys=new Set();
 for(const m of flat.matchAll(/(?:^|\D)((?:\d[ ]*){44,})(?!\d)/g)){
  const digits=m[1].replace(/ /g,'');
  for(let i=0;i+44<=digits.length;i++){
   const key=digits.slice(i,i+44);
   if(keyOK(key))keys.add(key);
  }
 }
 const station=flat.match(/RECEBEMOS DE\s+(.{2,100}?)\s*,?\s+OS PRODUTOS/i)?.[1]?.replace(/,$/,'')||
  flat.match(/IDENTIFICAÇÃO DO EMITENTE\s+(.{2,100}?)\s+(?:Av\b|Rua\b|Rod\b|ALAMEDA\b)/i)?.[1];
 const date=flat.match(/DATA (?:DE|DA) EMISS[AÃ]O\s*[:\-]?\s*(\d{2}\/\d{2}\/\d{4})/i)?.[1]||flat.match(/\b(\d{2}\/\d{2}\/\d{4})\b/)?.[1];
 const items=upper.split(/DADOS DOS PRODUTOS|DADOS DO PRODUTO/).pop().split(/DADOS ADICIONAIS/)[0];
 const fuel=items.match(/\b(ETANOL|GASOLINA|DIESEL|GNV|ALCOOL)\b/)?.[1];
 const q='(\\d{1,5}[,.]\\d{1,4})',p='(\\d{1,3}[,.]\\d{2,6})',v='((?:\\d{1,3}\\.)?\\d{1,5}[,.]\\d{2})';
 const m=items.match(new RegExp(q+'\\s*(?:LT?S?|LITROS?)\\s+'+p+'\\s+(?:[\\d.,]+\\s+)?'+v+'(?!\\d)'))||
  items.match(new RegExp('(?:^|\\s)(?:LT?S?|LITROS?)\\s+'+q+'\\s+'+p+'\\s+'+v+'(?!\\d)'))||
  items.match(new RegExp(q+'\\s+'+p+'\\s+'+v+'(?!\\d)'));
 const br=x=>x?.includes(',')?x.replace(/\./g,''):x?.replace('.',',');
 const total=upper.match(/VALOR TOTAL DA (?:NOTA(?: FISCAL)?|NF-?E)\s*[:\-]?\s*(?:R\$\s*)?([\d.]+,\d{2})\b/)?.[1];
 return {key:keys.size===1?[...keys][0]:'',multiple:keys.size>1,station,date:date?.split('/').reverse().join('-'),
  fuel,liters:br(m?.[1]),price:br(m?.[2]),amount:br(total||m?.[3]),
  fiscalKm:details.km,fiscalDriver:details.driver,fiscalPlate:details.vehicle};
}
function receiptKm(text){
 const candidates=new Set();
 for(const m of fold(text).matchAll(/(?:^|[^A-Z])(?:K[ .]*M(?:S| ATUAL)?|H?ODOMETRO|QUILOMETRAGEM|KILOMETRAGEM)(?![A-Z])[\s:;=.#\-|]*([0-9OIL]{1,3}[. ,][0-9OIL]{3}|[0-9OIL]{3,7})(?![\dA-Z]|[.,]\d)/g)){
  if((m[1].match(/\d/g)||[]).length<3)continue;
  const km=asKm(m[1].replace(/O/g,'0').replace(/[IL]/g,'1'));
  if(km)candidates.add(km);
 }
 // Marginal printing can cover "Km". Require the receipt's column headings
 // and both decimal values on the next row before accepting a damaged label.
 if(!candidates.size){
  const lines=fold(text).split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
  for(let i=1;i<lines.length-1;i++){
   if(!/\bL[I1]TR[O0]S\s+VAL[O0]R\b/.test(lines[i]))continue;
   if(!/\d+[,.]\d{2,4}\s+\d+[,.]\d{2}\b/.test(lines[i+1]))continue;
   const match=lines[i-1].match(/^[^A-Z0-9]{0,3}(?:AN|AM|KN|KM|RN|RM|M|K[NM]|[A-Z]M)\s*[:;]\s*(\d{4,7})$/);
   if(match&&asKm(match[1]))candidates.add(asKm(match[1]));
  }
 }
 return candidates.size===1?[...candidates][0]:'';
}
function parseTicket(text){
 const raw=cleanText(text);
 const lines=fold(raw).replace(/(\d)[ \t]*([.,])[ \t]*(?=\d)/g,'$1$2').split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
 const labels=labeledData(lines.join('\n'));
 const values=s=>[...s.matchAll(/(?:^|[^0-9.,])((?:\d{1,3}\.)?\d{1,5}[.,]\d{2,4})(?!\d)/g)].map(m=>m[1].includes(',')?m[1].replace(/\./g,''):m[1].replace('.',','));
 let liters='',total='',rowPaid='',plate=labels.vehicle;
 for(let i=0;i<lines.length;i++){
  const line=lines[i],nums=values(line);
  const underHeader=/L[I1]TR[O0]S.*VAL[O0]R/.test(lines[i-1]||'');
  if((/ABA\S{0,4}T|ABAST|ETANOL|GASOLINA|DIESEL/.test(line)||underHeader)&&nums.length>=2){
   liters=nums[0];rowPaid=nums.at(-1);
  }
  if(/\b(?:L[I1]TR[O0]S|VOLUME|QTD[E]?|QUANTIDADE)\b/.test(line)&&nums.length===1&&!/VALOR/.test(line))liters=nums[0];
  if(/(?:T[O0]TAL|VAL[O0]R PAG[O0]|PAG[O0]\b)/.test(line)&&nums.length)total=nums.at(-1);
  if(!plate&&/^(?:[A-Z0-9]\s+)?[A-Z]{3}[- .]?\d[A-Z0-9]\d{2}$/.test(line)){
   const found=line.match(platePattern);if(found)plate=found[1]+found[2];
  }
 }
 const money=total&&rowPaid&&total!==rowPaid?'':total||rowPaid;
 return {km:receiptKm(raw),vehicle:plate,driver:labels.driver,ticketLiters:parseFloat(liters.replace(',','.'))>0?liters:'',
  paid:/^\d+,\d{2}$/.test(money)&&Number(money.replace(',','.'))>0?money:''};
}

// A replacement cancels only its own reader. Manual changes always take priority.
const reading={doc:null,photo:null},changed=new Set(),automatic={doc:new Set(),photo:new Set()};
let ticketReading={},invalidBundle=false;
function controlsReading(){
 const waiting=!!(reading.doc||reading.photo);
 $('stopRead').hidden=!waiting;
 $('reread').disabled=waiting;
 $('save').disabled=waiting||busy;
}
function cancelRead(kind){
 const job=reading[kind];reading[kind]=null;
 if(job)job.controller.abort();
}
function resetReaders(){
 for(const k of ['doc','photo']){cancelRead(k);automatic[k].clear()}
 changed.clear();$('confirmKm').hidden=true;ticketReading={};invalidBundle=false;
 $('photoStatus').textContent='';$('differences').hidden=true;
 $('reread').hidden=!editing;
 for(const id of Object.keys(fields))$(id).removeAttribute('data-source');
 controlsReading();
}
$('confirmKm').onclick=()=>{
 if($('km').value||!$('fiscalKm').value)return;
 $('km').value=$('fiscalKm').value;
 $('km').dispatchEvent(new Event('input',{bubbles:true}));
};
function compareFields(){
 const read=k=>$(k).value.trim(),n=k=>Number(read(k).replace(',','.'));
 const button=$('confirmKm');
 button.hidden=!!(read('km')||!read('fiscalKm')||reading.photo||reading.doc||!$('ticketThumb').src||ticketReading.km);
 if(!button.hidden)button.textContent='Conferi no Ticket Log · usar '+Number(read('fiscalKm')).toLocaleString('pt-BR')+' km da nota';
 const warnings=[];
 const compare=(left,right,caption,tol)=>{
  if(read(left)&&read(right)&&Math.abs(n(left)-n(right))>tol)warnings.push(caption+' · DANFE '+read(left)+' / Ticket Log '+read(right));
 };
 compare('fiscalKm','km','Hodômetro (km)',0);
 compare('liters','ticketLiters','Litros',.00501);
 compare('amount','paid','Valor (R$)',.009);
 for(const [a,b,label] of [['fiscalPlate','vehicle','Placa'],['fiscalDriver','driver','Condutor']]){
  const norm=v=>fold(v).replace(/[^A-Z0-9]/g,'');
  if(read(a)&&read(b)&&norm(read(a))!==norm(read(b)))warnings.push(label+' · DANFE '+read(a)+' / cadastro '+read(b));
  if(ticketReading[b]&&norm(ticketReading[b])!==norm(read(b)))warnings.push(label+' com leitura incerta no comprovante. Confira a foto.');
 }
 for(const [key,label] of [['km','Hodômetro'],['paid','Valor pago'],['ticketLiters','Litros']]){
  if(ticketReading[key]&&Math.abs(Number(ticketReading[key].replace(',','.'))-n(key))>(key==='ticketLiters'?.00501:.0001))warnings.push(label+' lido no Ticket Log · '+ticketReading[key]+' (confira a foto)');
 }
 $('differences').hidden=!warnings.length;
 $('differences').textContent=warnings.length?'Confira as diferenças\n'+warnings.join('\n'):'';
}
$('form').addEventListener('input',e=>{
 const id=e.target.id;
 if(!Object.hasOwn(fields,id))return;
 changed.add(id);e.target.removeAttribute('data-source');compareFields();
});
function clearAuto(kind){
 for(const id of automatic[kind]){
  if(changed.has(id))continue;
  $(id).value=editing?.[id]??(['driver','vehicle'].includes(id)?rows[0]?.[id]||'':'');
  $(id).removeAttribute('data-source');
 }
 automatic[kind].clear();
 if(kind==='photo')ticketReading={};
 else{detected='';invalidBundle=false;inspectKey()}
 compareFields();
}
function applyFields(kind,data){
 const done=[];
 for(const [id,value] of Object.entries(data)){
  if(!Object.hasOwn(fields,id)||!value||changed.has(id))continue;
  if(id==='km'&&kind==='photo'){
   const previous=rows.find(row=>row.key!==cleanKey()&&row.vehicle&&row.vehicle.replace(/\W/g,'').toUpperCase()===$('vehicle').value.replace(/\W/g,'').toUpperCase()&&row.date<=($('date').value||'9999-12-31'));
   if(previous&&Number(value)<Number(previous.km))continue;
  }
  if((id==='driver'||id==='vehicle'||id==='key')&&$(id).value.trim())continue;
  if(editing&&$(id).value.trim())continue;
  $(id).value=value;
  $(id).dataset.source=kind;automatic[kind].add(id);done.push(id);
 }
 inspectKey();compareFields();
 return done;
}
function recognize(canvas,job,receipt){
 return new Promise((resolve,reject)=>{
  const signal=job.controller.signal;
  signal.throwIfAborted();
  const worker=new Worker('ocr-worker.js?v=1.7.1');
  const timer=setTimeout(()=>finish(null),60000);
  const abort=()=>finish(null);
  function finish(result){
   clearTimeout(timer);worker.terminate();signal.removeEventListener('abort',abort);
   if(result==null)reject(Error('OCR'));else resolve(result);
  }
  signal.addEventListener('abort',abort,{once:true});
  worker.onerror=e=>{e.preventDefault();finish(null)};
  worker.onmessage=({data})=>{
   if(data.error)return finish(null);
   if(data.text!==undefined)return finish(data.text);
   if(!signal.aborted)job.status.textContent='Reconhecendo texto · '+data.progress+'%';
  };
  canvas.toBlob(async blob=>{
   if(!blob||signal.aborted)return finish(null);
   try{
    const png=await blob.arrayBuffer();
    if(!signal.aborted)worker.postMessage({png,receipt},[png]);
   }catch{finish(null)}
  },'image/png');
 });
}
async function readReceipt(file,job){
 const image=await createImageBitmap(file);
 const c=document.createElement('canvas');
 try{
  if(Math.min(image.width,image.height)<90)return {};
  const longSide=Math.max(image.width,image.height);
  const ratio=longSide<1050?Math.min(2,1200/longSide):Math.min(1,2200/longSide);
  c.width=Math.round(image.width*ratio);c.height=Math.round(image.height*ratio);
  const ctx=c.getContext('2d',{alpha:false});ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);
  ctx.drawImage(image,0,0,c.width,c.height);
 }finally{image.close()}
 const text=await recognize(c,job,true);
 const result=parseTicket(text);
 if(!result.km){
  job.status.textContent='Buscando o hodômetro com ampliação…';
  // Suppress the background and enlarge the band above the volume/price row.
  const crop=document.createElement('canvas');
  const w=crop.width=Math.min(1800,Math.round(c.width*1.45));
  const h=crop.height=Math.min(1850,Math.round(c.height*.44*w/(c.width*.76)));
  const ctx=crop.getContext('2d');
  ctx.drawImage(c,c.width*.12,c.height*.30,c.width*.76,c.height*.44,0,0,w,h);
  const frame=ctx.getImageData(0,0,w,h),pixels=frame.data;
  ctx.filter='blur(12px)';ctx.drawImage(crop,0,0);
  const bg=ctx.getImageData(0,0,w,h).data;
  for(let i=0;i<pixels.length;i+=4){
   const d=(bg[i]-pixels[i]+2*(bg[i+1]-pixels[i+1])+bg[i+2]-pixels[i+2])/4;
   pixels[i]=pixels[i+1]=pixels[i+2]=255-5*Math.max(0,d-5);
  }
  ctx.putImageData(frame,0,0);
  try{result.km=receiptKm(await recognize(crop,job,true))}catch{} // Keep the first reading.
 }
 return result;
}
async function readDanfe(file,job){
 const lib=await import('./vendor/pdf.min.mjs');
 lib.GlobalWorkerOptions.workerSrc=new URL('./vendor/pdf.worker.min.mjs',location.href).href;
 const signal=job.controller.signal;
 const task=lib.getDocument({data:await file.arrayBuffer(),isEvalSupported:false});
 const pages=[];let missing=false;
 try{
  const pdf=await task.promise;
  for(let i=1;i<=pdf.numPages;i++){
   signal.throwIfAborted();
   job.status.textContent='Lendo DANFE · página '+i+' de '+pdf.numPages;
   const page=await pdf.getPage(i);
   const parts=(await page.getTextContent()).items;
   let text=parts.map(item=>(item.str||'')+(item.hasEOL?'\n':' ')).join('');
   if(text.trim().length<35&&(await page.getOperatorList()).fnArray.some(op=>[lib.OPS.paintImageXObject,lib.OPS.paintInlineImageXObject].includes(op))){
    const first=page.getViewport({scale:1});
    const viewport=page.getViewport({scale:Math.min(3,2400/Math.max(first.width,first.height))});
    const c=document.createElement('canvas');c.width=viewport.width;c.height=viewport.height;
    await page.render({canvasContext:c.getContext('2d'),viewport}).promise;
    try{text+='\n'+await recognize(c,job,false)}catch{missing=true}
   }
   pages.push(text);page.cleanup();
  }
  return {...parse(pages.join('\n')),missing};
 }finally{await task.destroy()}
}
async function runRead(kind,file){
 cancelRead(kind);clearAuto(kind);
 const doc=kind==='doc',status=$(doc?'hint':'photoStatus');
 if(!file){status.textContent='';controlsReading();return}
 const job={controller:new AbortController(),status};
 reading[kind]=job;controlsReading();
 status.textContent=doc?'Lendo DANFE…':'Lendo comprovante no dispositivo…';
 try{
  const data=doc?await readDanfe(file,job):await readReceipt(file,job);
  if(reading[kind]!==job||!$('dlg').open)return;
  if(doc){
   invalidBundle=data.multiple;
   if(invalidBundle){status.textContent='Há mais de uma chave no arquivo. Selecione apenas uma NF-e.';return}
   if(data.key){
    detected=data.key;
    if(cleanKey()&&cleanKey()!==detected){status.textContent='A chave do PDF difere da chave informada. Confira a nota.';inspectKey();return}
   }
   applyFields(kind,data);
   const fiscal=[data.fiscalKm,data.fiscalPlate,data.fiscalDriver].filter(Boolean).length;
   status.textContent=(data.key?'Chave identificada. ':'Confira e informe a chave. ')+fiscal+' de 3 dados adicionais lidos (km, placa e condutor).'+(data.missing?' Uma página ficou sem leitura.':'');
  }else{
   ticketReading=data;
   applyFields(kind,data);
   const result=[data.km&&data.km+' km',data.ticketLiters&&data.ticketLiters+' L',data.paid&&'R$ '+data.paid,
    data.vehicle&&data.vehicle===$('vehicle').value.replace(/\W/g,'').toUpperCase()&&data.vehicle,data.driver].filter(Boolean);
   status.textContent=result.length?'Confira a leitura · '+result.join(' · '):'Texto não identificado. Use uma foto mais nítida ou preencha manualmente.';
  }
   if(!doc&&!data.km)status.textContent+=' · Hodômetro não reconhecido. Confira o Km na foto.';
  }catch{
  if(reading[kind]===job)status.textContent='Não foi possível concluir a leitura. Confira a conexão ou preencha manualmente.';
 }finally{
  if(reading[kind]===job){reading[kind]=null;controlsReading();compareFields()}
 }
}
$('stopRead').onclick=()=>{
 for(const kind of ['doc','photo'])if(reading[kind]){
  reading[kind].status.textContent='Leitura interrompida. Complete os campos manualmente.';
  cancelRead(kind);
 }
 controlsReading();
};
$('reread').onclick=()=>{
 const pdf=$('doc').files[0]||(editing?.doc&&blob(editing.doc));
 const ticket=$('ticketCamera').files[0]||$('photo').files[0]||(editing?.photo&&blob(editing.photo));
 if(pdf)runRead('doc',pdf);
 if(ticket)runRead('photo',ticket);
};
