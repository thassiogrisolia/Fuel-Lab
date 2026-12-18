const {chromium}=require('playwright-core'),assert=require('node:assert/strict'),fs=require('node:fs');
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
 const p=await browser.newPage({viewport:{width:390,height:844}});
 p.setDefaultTimeout(9000);p.on('pageerror',e=>console.error(e.message));p.on('console',m=>{if(m.type()==='error')console.log(m.text())});
 await p.goto('http://127.0.0.1:8080/');
 await p.waitForSelector('#first:enabled');
 let record=await p.evaluate(async()=>{
 let d=await PDFLib.PDFDocument.create();d.addPage().drawText('Teste');
 let c=document.createElement('canvas');c.width=c.height=40;
 let key='0'.repeat(20)+'55'+'0'.repeat(21);key+=String((11-(5*8+5*7)%11)%11%10);
 return {key,doc:await d.saveAsBase64({dataUri:true}),photo:c.toDataURL(),station:'Exemplo',date:'2026-01-01',driver:'Demo',vehicle:'Teste',price:5,liters:10,amount:50,ticketLiters:10,paid:50,fuel:'Etanol',km:100,note:'Teste de resumo'}
 });
 let input=()=>p.setInputFiles('#file',{name:'teste.html',mimeType:'text/html',buffer:Buffer.from('const seed='+JSON.stringify(record)+';')});
 await input();await p.waitForSelector('#list button');assert.match(await p.innerText('#detail'),/#0001/);
 await input();await p.getByText(/Nenhum registro novo/).waitFor();assert.equal(await p.locator('#list button').count(),1);
 await p.reload();await p.waitForSelector('#list button');assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 async function pdf(n){let [dl]=await Promise.all([p.waitForEvent('download'),p.getByText('Gerar PDF').click()]);let data=fs.readFileSync(await dl.path()).toString('base64');assert.equal(await p.evaluate(async s=>(await PDFLib.PDFDocument.load(s)).getPageCount(),data),n)}
 await pdf(3);await p.getByText('Revisar').click();await p.fill('#note','');await p.click('#save');await p.waitForSelector('#dlg',{state:'hidden'});await pdf(2);
 await p.click('#add');await p.setInputFiles('#doc',{name:'teste.pdf',mimeType:'application/pdf',buffer:Buffer.from(record.doc.split(',')[1],'base64')});await p.waitForSelector('#save:enabled');await p.click('#close');
 console.log('OK: import, duplicate, reload, mobile, edit, PDF 3/2');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})