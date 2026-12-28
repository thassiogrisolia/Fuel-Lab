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
 await context.addInitScript(()=>{
  window.inbox=[];
  window.showDirectoryPicker=async opts=>{
   window.pickerMode=opts.mode;
   return {name:'DANFEs',async *values(){
    for(const file of window.inbox)yield {kind:'file',name:file.name,getFile:async()=>file};
   }};
  };
 });
 // Intercept before the external page loads. No real fiscal key leaves this test.
 await context.route('https://www.danfeonline.com.br/**',route=>route.fulfill({status:200,contentType:'text/html',body:'<title>DANFE test</title>'}));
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
 // Exercise the DANFE flow with synthetic data, without visiting a provider.
 await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async k=>{window.copiedKey=k}}}));
 const direct=async button=>{
  const [popup]=await Promise.all([context.waitForEvent('page',{timeout:10000}),button.click()]);
  await popup.waitForLoadState('domcontentloaded');
  assert.equal(popup.url(),'https://www.danfeonline.com.br/');
  assert.equal(await popup.evaluate(()=>!window.opener&&!document.referrer),true);
  await popup.close();
 };
 await direct(page.locator('#detail').getByText('Gerar DANFE em PDF',{exact:true}));
 await wait(page,'#copyState','Chave copiada');
 assert.equal(await page.evaluate(()=>window.copiedKey),r.key);
 assert.equal(await page.locator('#attachDanfe').isVisible(),false);
 assert.deepEqual(await page.locator('#danfeDialog a').evaluateAll(links=>links.map(a=>[a.href,a.target,a.rel])),[
  ['https://www.danfeonline.com.br/','_blank','noopener noreferrer']
 ]);
 await page.locator('#closeDanfe').click();
 await page.locator('#add').click();
 await page.locator('#key').fill(r.key.slice(0,43));
 assert.equal(await page.locator('#makeDanfe').isEnabled(),false);
 await page.locator('#key').fill(r.key.match(/.{4}/g).join(' '));
 assert.equal(await page.locator('#lookup').isEnabled(),true);
 await page.locator('#chooseFolder').click();
 assert.equal(await page.evaluate(()=>window.pickerMode),'read');
 const putPDF=(name,key,age=0)=>page.evaluate(async ({name,key,age})=>{
  const pdf=await PDFLib.PDFDocument.create();
  pdf.addPage().drawText('CHAVE DE ACESSO '+key.match(/.{4}/g).join(' '),{x:22,y:650,size:10});
  const file=new File([await pdf.save()],name,{type:'application/pdf',lastModified:Date.now()-age});
  window.inbox.push(file);
  window.dispatchEvent(new Event('focus'));
  return await fileData(file);
 },{name,key,age});
 await putPDF('antigo.pdf',r.key,90000);
 await direct(page.locator('#makeDanfe'));
 const wrongKey='2'+r.key.slice(1);
 await putPDF('outra.pdf',wrongKey);
 await wait(page,'#watchState','outra chave');
 assert.equal(await page.locator('#doc').evaluate(el=>el.files.length),0);
 const sent=await putPDF('correto.pdf',r.key);
 await wait(page,'#viewer canvas','visible');
 assert.equal(await page.locator('#doc').evaluate(el=>el.files[0].name),'correto.pdf');
 assert.equal(await page.locator('#doc').evaluate(el=>fileData(el.files[0])),sent);
 assert.equal(await page.locator('#saveOriginal').isEnabled(),true);
 const [download]=await Promise.all([page.waitForEvent('download'),page.locator('#saveOriginal').click()]);
 assert.equal((await readFile(await download.path())).toString('base64'),sent.split(',')[1]);
 await page.locator('#dismissViewer').click();
 assert.equal(await page.locator('#dlg').isVisible(),true);
 assert.equal(await page.locator('#doc').evaluate(el=>el.files[0].name),'correto.pdf');
 await page.locator('#forgetFolder').click();
 await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:undefined}));
 await page.locator('#makeDanfe').click();
 await wait(page,'#copyState','Copie os 44');
 assert.equal(await page.locator('#danfeKey').inputValue(),r.key);
 assert.ok(await page.locator('#danfeDialog').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
 const [chooser]=await Promise.all([page.waitForEvent('filechooser'),page.locator('#attachDanfe').click()]);
 assert.equal(await chooser.element().getAttribute('id'),'doc');
 await chooser.setFiles([]);
 assert.ok(await page.locator('#dlg').isVisible());
 await page.locator('#close').click();
 await page.getByRole('button',{name:'Ver resumo',exact:true}).click();
 assert.equal(await page.locator('#summary').evaluate(el=>el.open),true);
 assert.match(await page.locator('#summaryBody').innerText(),/Posto Teste/);
 await page.locator('#closeSum').click();
 await page.getByRole('button',{name:'Revisar',exact:true}).click();
 await page.waitForFunction(()=>document.querySelector('#dlg').open);
 assert.equal(await page.locator('#station').inputValue(),'Posto Teste');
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
