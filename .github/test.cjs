const {chromium}=require('playwright-core'),assert=require('node:assert/strict'),fs=require('node:fs');
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
 const p=await browser.newPage({viewport:{width:390,height:844}});
 p.setDefaultTimeout(9000);p.on('pageerror',e=>console.error(e.message));p.on('console',m=>{if(m.type()==='error')console.log(m.text())});
 // Exercise document actions offline with a signed-in synthetic account.
 await p.route('**/cloud.js?*',route=>route.fulfill({contentType:'text/javascript',body:`
  const read=()=>JSON.parse(localStorage.getItem('test-docs')||'[]');
  export function init(callback){callback({uid:'test',email:'test@example.test'})}
  export function subscribe(uid,callback){queueMicrotask(()=>callback(list(),false));return ()=>{}}
  export function list(){return read().map(({doc,photo,portal,...row})=>({...row,_files:{doc:{},photo:{},portal:{}}}))}
  export function hydrate(uid,row){return read().find(r=>r.key===row.key)}
  export function attachment(uid,row,k){return hydrate(uid,row)[k]}
  export function save(uid,row,mode){
   const rows=read(),i=rows.findIndex(r=>r.key===row.key);
   if(i>=0&&mode!=='edit')return {duplicate:true};
   const seq=i<0?rows.length+1:rows[i].seq;
   rows[seq-1]={...row,seq};localStorage.setItem('test-docs',JSON.stringify(rows));return {seq}
  }
 `}));
 await p.goto('http://127.0.0.1:8080/');
 await p.waitForSelector('#first:enabled');
 let record=await p.evaluate(async()=>{
 let d=await PDFLib.PDFDocument.create();d.addPage().drawText('Teste');
 let c=document.createElement('canvas');c.width=c.height=40;
 let key='0'.repeat(20)+'55'+'0'.repeat(21);key+=String((11-(5*8+5*7)%11)%11%10);
 return {key,doc:await d.saveAsBase64({dataUri:true}),photo:c.toDataURL(),portal:c.toDataURL("image/jpeg"),station:'Exemplo',date:'2026-01-01',driver:'Demo',vehicle:'Teste',price:5,liters:10,amount:50,ticketLiters:10,paid:50,fuel:'Etanol',km:100,note:'Teste de resumo'}
 });
 let input=()=>p.setInputFiles('#file',{name:'teste.html',mimeType:'text/html',buffer:Buffer.from('const seed='+JSON.stringify(record)+';')});
 await input();await p.waitForSelector('#list button');assert.match(await p.innerText('#detail'),/#0001/);
 await input();await p.getByText(/1 duplicado\(s\) preservado/).waitFor();assert.equal(await p.locator('#list button').count(),1);
 await p.reload();await p.waitForSelector('#list button');assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 let downloads=0;p.on('download',()=>downloads++);
 for(const [i,label,field,tag] of [[0,'DANFE','doc','canvas'],[1,'Ticket Log','photo','img'],[2,'Consulta oficial','portal','img']]){
  await p.getByRole('button',{name:label,exact:true}).click();
  await p.waitForSelector('#sheet '+tag);assert.equal(downloads,i);
  await p.click('#zoomFile');await p.waitForSelector('#sheet.enlarged');
  const [file]=await Promise.all([p.waitForEvent('download'),p.click('#saveOriginal')]);
  assert.equal(fs.readFileSync(await file.path()).toString('base64'),record[field].split(',')[1]);
  await p.click('#dismissViewer');await p.waitForSelector('#viewer',{state:'hidden'});
 }
 await p.evaluate(()=>{window.open=url=>window.destination=url});
 await p.locator('#detail').getByText('Consultar na Fazenda ↗',{exact:true}).click();
 assert.equal(await p.evaluate(()=>window.destination),'https://www.nfe.fazenda.gov.br/portal/consultaRecaptcha.aspx?tipoConsulta=resumo&tipoConteudo=7PhJ+gAVw2g%3D');
 async function pdf(n,selector='PDF · DANFE + Ticket Log'){let [dl]=await Promise.all([p.waitForEvent('download'),p.getByText(selector,{exact:true}).click()]);let data=fs.readFileSync(await dl.path()).toString('base64');assert.equal(await p.evaluate(async s=>(await PDFLib.PDFDocument.load(s)).getPageCount(),data),n)}
 await pdf(2);await p.getByText('Ver resumo').click();assert.match(await p.innerText('#summaryBody'),/Teste de resumo/);assert(!await p.isVisible('#savePDF'));await p.click('#makePDF');await pdf(1,'Baixar resumo em PDF');await p.click('#closeSum');await p.getByRole('button',{name:'Revisar',exact:true}).click();await p.fill('#note','');
 const receipt=await p.evaluate(()=>{const canvas=document.createElement('canvas');canvas.width=90;canvas.height=130;return canvas.toDataURL('image/jpeg')});
 await p.setInputFiles('#ticketCamera',{name:'ticket.jpg',mimeType:'image/jpeg',buffer:Buffer.from(receipt.split(',')[1],'base64')});
 await p.waitForSelector('#ticketThumb');await p.click('#save');await p.waitForSelector('#dlg',{state:'hidden'});
 assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('test-docs'))[0].photo),receipt);
 assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('test-docs'))[0].doc),record.doc);
 await pdf(2);
 await p.click('#add');await p.setInputFiles('#doc',{name:'teste.pdf',mimeType:'application/pdf',buffer:Buffer.from(record.doc.split(',')[1],'base64')});await p.waitForSelector('#save:enabled');await p.click('#close');
 await p.click('#add');
 const png=await p.evaluate(k=>{
  const cv=document.createElement('canvas');cv.width=1180;cv.height=260;const ctx=cv.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,cv.width,cv.height);ctx.fillStyle='black';let x=48;
  const codes=[105,...k.match(/../g).map(Number)];codes.push(codes.reduce((s,v,i)=>s+(i||1)*v,0)%103,106);
  for(let code of codes)widths[code].forEach((n,i)=>{if(i%2===0)ctx.fillRect(x,60,4*n,140);x+=4*n});
  Object.defineProperty(window,'BarcodeDetector',{value:undefined,configurable:true});
  Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async()=>{window.fake=cv.captureStream(12);setTimeout(()=>ctx.fillRect(0,0,1,1),110);return window.fake}});
  return cv.toDataURL().split(',')[1]
 },record.key);
 await p.click('#bars summary');
 await p.setInputFiles('#scanPhoto',{name:'nota.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
 await p.waitForSelector('#existing');assert.equal(await p.inputValue('#key'),record.key);assert(await p.isEnabled('#lookup'));
 await p.fill('#key','123');assert(!await p.isEnabled('#lookup'));await p.click('#camera');await p.waitForSelector('#existing');assert.equal(await p.inputValue('#key'),record.key);assert(await p.evaluate(()=>window.fake.getTracks()[0].readyState==='ended'));
 await p.click('#existing');await p.waitForSelector('#dlg',{state:'hidden'});console.log('OK: PDF 2 + 1, duplicate, import, reload, camera simulation, photo, mobile, edit');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})