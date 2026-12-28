import {chromium} from 'playwright';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import assert from 'node:assert/strict';

const root=resolve('.'),types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.svg':'image/svg+xml','.css':'text/css'};
const server=createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,'http://localhost'),file=resolve(root,'.'+(url.pathname==='/'?'/index.html':url.pathname));
  if(!file.startsWith(root+'/')){res.writeHead(403);res.end();return}
  if(url.pathname==='/seed.html'){res.writeHead(200,{'Content-Type':'text/html'});res.end('<!doctype html><title>Seed synthetic test</title>');return}
  const data=await readFile(file);res.writeHead(200,{'Content-Type':types[extname(file)]||'application/octet-stream'});res.end(data);
 }catch{res.writeHead(404);res.end()}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({headless:true});
const wait=async(page,selector,condition)=>page.waitForFunction(({selector,condition})=>{const e=document.querySelector(selector);return e&&condition==='enabled'?!e.disabled:condition==='visible'?!!e&&!e.hidden&&e.getClientRects().length>0:!!e&&e.textContent.includes(condition)},{selector,condition},{timeout:20000});
try{
 const real=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 await real.goto(base+'/');
 await wait(real,'#authStatus','Entre com Google para sincronizar');
 assert.equal(await real.locator('#googleLogin').isEnabled(),true);
 await real.close();

 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 const page=await context.newPage();
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 const keyPrefix='1'.repeat(20)+'55'+'1'.repeat(21);
 let sum=0;for(let i=42;i>=0;i--)sum+=Number(keyPrefix[i])*(2+(42-i)%8);
 const r={key:keyPrefix+((11-sum%11)%11%10),seq:1,station:'Posto Teste',date:'2026-12-18',fuel:'DIESEL',vehicle:'ABC1D23',driver:'Condutor Teste',km:100,liters:10,price:5,amount:50,ticketLiters:10,paid:50,fiscalKm:null,fiscalDriver:'',fiscalPlate:'',note:'',
  doc:'data:application/pdf;base64,JVBERi0xLjQ=',photo:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl2QmcAAAAASUVORK5CYII='};
 await page.goto(base+'/seed.html');
 await page.evaluate(record=>new Promise((ok,no)=>{
  const q=indexedDB.open('fuel-lab-v02',1);q.onupgradeneeded=()=>q.result.createObjectStore('fuel',{keyPath:'key'}).createIndex('seq','seq',{unique:true});
  q.onsuccess=()=>{const db=q.result,t=db.transaction('fuel','readwrite');t.objectStore('fuel').add(record);t.oncomplete=()=>{db.close();ok()};t.onabort=()=>no(t.error)};q.onerror=()=>no(q.error);
 }),r);
 const fake=`let account,listener;const sk='fuel-synthetic-auth',rk='fuel-synthetic-records';const read=()=>JSON.parse(localStorage.getItem(rk)||'[]');const listRows=()=>read().map(({doc,photo,portal,...r})=>({...r,_revision:1,_files:{doc:{},photo:{}}}));export async function init(cb){account=cb;await new Promise(resolve=>window.__fuelTestResume=resolve);cb(JSON.parse(localStorage.getItem(sk)||'null'))}export async function login(){const user={uid:'test-owner',email:'owner@example.test'};localStorage.setItem(sk,JSON.stringify(user));account(user)}export async function signOut(){localStorage.removeItem(sk);account(null)}export function subscribe(uid,cb){listener=cb;queueMicrotask(()=>cb(listRows(),false));return()=>{listener=null}}export async function list(){return listRows()}export async function save(uid,r,mode){const records=read();if(records.some(x=>x.key===r.key))return {duplicate:true};records.push({...r,seq:records.length+1});localStorage.setItem(rk,JSON.stringify(records));listener?.(listRows(),false);return {seq:records.length}}export async function hydrate(uid,r){return {...read().find(x=>x.key===r.key),_revision:r._revision,_files:r._files}}export async function attachment(uid,r,k){return read().find(x=>x.key===r.key)[k]}`;
 await page.context().route('**/cloud.js?v=1.5.1',route=>route.fulfill({status:200,contentType:'text/javascript',body:fake}));
 const restore=async p=>{await p.waitForFunction(()=>typeof window.__fuelTestResume==='function');assert.equal(await p.locator('#googleLogin').isVisible(),false);assert.equal(await p.locator('#add').isEnabled(),false);await p.evaluate(()=>window.__fuelTestResume())};
 await page.goto(base+'/');
 await restore(page);
 await wait(page,'#googleLogin','enabled');
 await wait(page,'#localBackup','visible');
 assert.equal(await page.locator('#add').isEnabled(),false);
 await page.locator('#googleLogin').click();
 await wait(page,'#authStatus','Sincronizado com a nuvem');
 await wait(page,'#migrate','enabled');
 await page.locator('#migrate').click();
 await wait(page,'#count','1 registro(s) na nuvem');
 await wait(page,'#migrate','Histórico local já localizado na nuvem');
 assert.equal(await page.locator('#migrate').isEnabled(),false);
 assert.match(await page.locator('#total').innerText(),/50,00/);
 // Manual PDF and mobile receipt capture. Use synthetic files only.
 await page.locator('#add').click();
 assert.equal(await page.locator('#bars').evaluate(el=>el.open),false);
 assert.equal(await page.locator('#ticketCamera').getAttribute('capture'),'environment');
 assert.equal(await page.locator('#makeDanfe,#chooseFolder').count(),0);
 const choose=async(selector,input,file)=>{
  const [chooser]=await Promise.all([page.waitForEvent('filechooser'),page.locator(selector).click()]);
  assert.equal(await chooser.element().getAttribute('id'),input);
  await chooser.setFiles(file);
 };
 const pdf64=await page.evaluate(async key=>{
  const pdf=await PDFLib.PDFDocument.create();
  pdf.addPage().drawText('CHAVE DE ACESSO '+key.match(/.{4}/g).join(' ')+' DIESEL',{x:22,y:650,size:10});
  pdf.addPage().drawText('DADOS ADICIONAIS\nPlaca: ABC-1D23; KM: 2.765; Motorista: ANA TESTE; Carro: Demo',{x:22,y:650,size:10});
  return pdf.saveAsBase64();
 },r.key);
 await choose('#pickDoc','doc',{name:'nota.pdf',mimeType:'application/pdf',buffer:Buffer.from(pdf64,'base64')});
 await wait(page,'#hint','Chave identificada');
 assert.equal(await page.locator('#key').inputValue(),r.key);
 assert.equal(await page.locator('#fuel').inputValue(),'DIESEL');
 assert.ok(await page.locator('#existing').isVisible());
 assert.equal(await page.locator('#fiscalKm').inputValue(),'2765');
 assert.equal(await page.locator('#fiscalPlate').inputValue(),'ABC1D23');
 assert.equal(await page.locator('#fiscalDriver').inputValue(),'ANA TESTE');
 assert.equal(await page.locator('#km').inputValue(),'');
 const receipt=await page.evaluate(()=>{
  const canvas=document.createElement('canvas');canvas.width=950;canvas.height=840;
  const c=canvas.getContext('2d');c.fillStyle='white';c.fillRect(0,0,950,840);
  c.fillStyle='black';c.font='42px monospace';
  ['TICKET LOG','COMPRA','Etanol','Km: 45217','         Litros    Valor','Abast.    26,51   124,60','Valor Total       124,60','ABC1D23'].forEach((line,i)=>c.fillText(line,75,90+82*i));
  return canvas.toDataURL().split(',')[1];
 });
 await choose('#takeTicket','ticketCamera',{name:'test.png',mimeType:'image/png',buffer:Buffer.from(receipt,'base64')});
 await page.waitForFunction(()=>document.getElementById('stopRead').hidden,null,{timeout:70000});
 console.log('Synthetic OCR',await page.locator('#photoStatus').innerText());
 assert.equal(await page.locator('#km').inputValue(),'45217');
 assert.equal(await page.locator('#paid').inputValue(),'124,60');
 assert.equal(await page.locator('#ticketLiters').inputValue(),'26,51');
 assert.equal(await page.locator('#fiscalKm').inputValue(),'2765');
 assert.match(await page.locator('#differences').innerText(),/Hodômetro/);
 await page.locator('#km').fill('45218');
 const pic={name:'foto.png',mimeType:'image/png',buffer:Buffer.from(r.photo.split(',')[1],'base64')};
 await choose('#takeTicket','ticketCamera',pic);
 await wait(page,'#ticketThumb','visible');
 assert.equal(await page.locator('#ticketName').innerText(),'foto.png');
 assert.equal(await page.locator('#km').inputValue(),'45218');
 assert.equal(await page.locator('#paid').inputValue(),'');
 await page.locator('#km').fill('');
 await page.locator('#confirmKm').click({timeout:5000});
 assert.equal(await page.locator('#km').inputValue(),'2765');
 assert.equal(await page.evaluate(()=>receiptKm('Km:45781')),'45781');
 assert.equal(await page.evaluate(()=>receiptKm('K M: 45.781')),'45781');
 assert.equal(await page.evaluate(()=>receiptKm('33,66 149,76')),'');
 assert.equal(await page.evaluate(()=>receiptKm('an: 45217\nLitros Valor\nAbast. 26,51 124,60')),'45217');
 assert.equal(await page.evaluate(()=>receiptKm('an: 45217')),'');
 assert.equal(await page.evaluate(()=>receiptKm('AUT: 45217\nLitros Valor\nAbast. 26,51 124,60')),'');
 assert.ok(await page.locator('#dlg').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
 await choose('#pickTicket','photo',{...pic,name:'galeria.png'});
 assert.equal(await page.locator('#ticketCamera').evaluate(el=>el.files.length),0);
 assert.equal(await page.locator('#ticketName').innerText(),'galeria.png');
 await page.locator('#close').click();
 await page.locator('#add').click();
 assert.equal(await page.locator('#ticketThumb').isVisible(),false);
 assert.equal(await page.locator('#doc').evaluate(el=>el.files.length),0);
 await page.locator('#close').click();
 await page.getByRole('button',{name:'Ver resumo',exact:true}).click();
 assert.equal(await page.locator('#summary').evaluate(el=>el.open),true);
 assert.match(await page.locator('#summaryBody').innerText(),/Posto Teste/);
 await page.locator('#closeSum').click();
 await page.getByRole('button',{name:'Revisar',exact:true}).click();
 await page.waitForFunction(()=>document.querySelector('#dlg').open);
 assert.equal(await page.locator('#station').inputValue(),'Posto Teste');
 assert.equal(await page.locator('#km').inputValue(),'100');
 await choose('#pickTicket','photo',{name:'test.png',mimeType:'image/png',buffer:Buffer.from(receipt,'base64')});
 await page.waitForFunction(()=>document.getElementById('stopRead').hidden,null,{timeout:70000});
 assert.match(await page.locator('#photoStatus').innerText(),/45217 km/);
 assert.equal(await page.locator('#km').inputValue(),'100');
 assert.equal(await page.locator('#paid').inputValue(),'50');
 assert.match(await page.locator('#differences').innerText(),/45217/);
 await page.locator('#close').click();
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Mobile horizontal overflow');
 // Reopen in another page of the same browser profile, then reload.
 const reopened=await page.context().newPage();
 reopened.on('pageerror',e=>errors.push(e.message));
 await reopened.goto(base+'/');
 await restore(reopened);
 await wait(reopened,'#authStatus','Sincronizado com a nuvem');
 assert.equal(await reopened.locator('#googleLogin').isVisible(),false);
 await wait(reopened,'#count','1 registro(s) na nuvem');
 await reopened.close();
 await page.reload();
 await restore(page);
 await wait(page,'#authStatus','Sincronizado com a nuvem');
 assert.equal(await page.locator('#googleLogin').isVisible(),false);
 await wait(page,'#count','1 registro(s) na nuvem');
 await page.locator('#logout').click();
 await wait(page,'#authStatus','Entre com Google');
 assert.equal(await page.locator('#add').isEnabled(),false);
 assert.equal(await page.locator('#detail').innerText(),'');
 await page.reload();
 await restore(page);
 await wait(page,'#authStatus','Entre com Google');
 assert.equal(await page.locator('#googleLogin').isVisible(),true);
 assert.equal(await page.locator('#add').isEnabled(),false);
 assert.deepEqual(errors,[]);
 console.log('Real Firebase SDK initialization, mobile layout, synthetic local migration, data display, review, summary, remembered session across reload/new tab and persistent logout passed.');
 await context.close();
}finally{await browser.close();await new Promise(r=>server.close(r))}
