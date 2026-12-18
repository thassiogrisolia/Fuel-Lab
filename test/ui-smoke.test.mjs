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

 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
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
 const fake='let account,listener,records=[]; const listRows=()=>records.map(({doc,photo,portal,...r})=>({...r,_revision:1,_files:{doc:{},photo:{}}})); export async function init(cb){account=cb;cb(null)} export async function login(){account({uid:"test-owner",email:"owner@example.test"})} export async function signOut(){account(null)} export function subscribe(uid,cb){listener=cb;queueMicrotask(()=>cb(listRows(),false));return()=>{listener=null}} export async function list(){return listRows()} export async function save(uid,r,mode){if(records.some(x=>x.key===r.key))return {duplicate:true};records.push({...r,seq:records.length+1});listener?.(listRows(),false);return {seq:records.length}} export async function hydrate(uid,r){return {...records.find(x=>x.key===r.key),_revision:r._revision,_files:r._files}} export async function attachment(uid,r,k){return records.find(x=>x.key===r.key)[k]}';
 await page.route('**/cloud.js?v=1.5.0',route=>route.fulfill({status:200,contentType:'text/javascript',body:fake}));
 await page.goto(base+'/');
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
 await page.getByRole('button',{name:'Ver resumo',exact:true}).click();
 assert.equal(await page.locator('#summary').evaluate(el=>el.open),true);
 assert.match(await page.locator('#summaryBody').innerText(),/Posto Teste/);
 await page.locator('#closeSum').click();
 await page.getByRole('button',{name:'Revisar',exact:true}).click();
 await page.waitForFunction(()=>document.querySelector('#dlg').open);
 assert.equal(await page.locator('#station').inputValue(),'Posto Teste');
 await page.locator('#close').click();
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Mobile horizontal overflow');
 await page.locator('#logout').click();
 await wait(page,'#authStatus','Entre com Google');
 assert.equal(await page.locator('#add').isEnabled(),false);
 assert.equal(await page.locator('#detail').innerText(),'');
 assert.deepEqual(errors,[]);
 console.log('Real Firebase SDK initialization, mobile layout, synthetic local migration, data display, review, summary and logout passed.');
 await page.close();
}finally{await browser.close();await new Promise(r=>server.close(r))}
