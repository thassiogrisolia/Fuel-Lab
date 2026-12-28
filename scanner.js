'use strict';
// Code 128 patterns adapted from JsBarcode 3.11.6, see vendor/LICENSE-jsbarcode.txt
const widths=["212222","222122","222221","121223","121322","131222","122213","122312","132212","221213","221312","231212","112232","122132","122231","113222","123122","123221","223211","221132","221231","213212","223112","312131","311222","321122","321221","312212","322112","322211","212123","212321","232121","111323","131123","131321","112313","132113","132311","211313","231113","231311","112133","112331","132131","113123","113321","133121","313121","211331","231131","213113","213311","213131","311123","311321","331121","312113","312311","332111","314111","221411","431111","111224","111422","121124","121421","141122","141221","112214","112412","122114","122411","142112","142211","241211","221114","413111","241112","134111","111242","121142","121241","114212","124112","124211","411212","421112","421211","212141","214121","412121","111143","111341","131141","114113","114311","411113","411311","113141","114131","311141","411131","211412","211214","211232","2331112"].map(s=>Array.from(s,Number));
function cleanKey(){return $('key').value.replace(/[\s.-]/g,'')}
function scanMessage(v){$('scanStatus').textContent=v}
function inspectKey(){
 let k=cleanKey(),ok=keyOK(k),dup=ok&&!editing&&rows.find(x=>x.key===k);
 $('makeDanfe').disabled=!ok;$('lookup').disabled=!ok;$('existing').hidden=!dup;
 if(dup)$('existing').onclick=()=>{$('dlg').close();$('search').value='';selected=dup.key;render()};
 scanMessage(!k?'':!ok?(k.length===44?'Chave inválida. Confira o modelo 55 e o dígito verificador.':k.length+' de 44 dígitos'):detected&&detected!==k?'Chave diferente do DANFE selecionado.':dup?'NF-e já cadastrada em '+id(dup)+'.':'Chave verificada localmente · NF-e '+Number(k.slice(25,34)))
}
$('key').oninput=inspectKey;
function consult(k){
 if(!keyOK(k))return;
 const tell=$('dlg').open?scanMessage:msg;
 const manual=()=>{tell('Copie a chave manualmente para consultar no Portal da NF-e.');if($('dlg').open)$('key').select()};
 if(navigator.clipboard?.writeText)navigator.clipboard.writeText(k).then(()=>tell('Chave copiada. Cole no Portal da NF-e.'),manual);else manual();
 window.open('https://www.nfe.fazenda.gov.br/portal/consultaRecaptcha.aspx?tipoConsulta=resumo&tipoConteudo=7PhJ+gAVw2g%3D','_blank','noopener,noreferrer')
}
$('lookup').onclick=()=>consult(cleanKey());

// The external site only receives the key when the user pastes it.
let copyAttempt=0,danfeFolder=null,watch=null;
const folderHelp=$('folderInfo').textContent;
$('folderControls').hidden=typeof window.showDirectoryPicker!=='function';
function stopDanfeWatch(){
 if(watch)clearTimeout(watch.timer);
 watch=null;
}
function resetDanfeFolder(){
 stopDanfeWatch();danfeFolder=null;
 $('forgetFolder').hidden=true;
 $('chooseFolder').textContent='Ativar anexo automático';
 $('folderInfo').textContent=folderHelp;
}
$('forgetFolder').onclick=resetDanfeFolder;
$('chooseFolder').onclick=async()=>{
 const sessionEpoch=epoch;
 try{
  const dir=await window.showDirectoryPicker({id:'fuel-danfe',startIn:'downloads',mode:'read'});
  if(sessionEpoch!==epoch||!$('dlg').open)return;
  danfeFolder=dir;
  $('chooseFolder').textContent='Trocar pasta';
  $('forgetFolder').hidden=false;
  $('folderInfo').textContent='Anexo automático ativo. Salve o DANFE em “'+dir.name+'” e volte a esta aba.';
 }catch(error){
  if(sessionEpoch===epoch&&error.name!=='AbortError')$('folderInfo').textContent='Não foi possível abrir a pasta. Escolha uma subpasta para DANFEs ou anexe manualmente.';
 }
};
async function copyDanfeKey(){
 const input=$('danfeKey'),key=input.value,attempt=++copyAttempt;
 if(!keyOK(key)||!$('danfeDialog').open)return false;
 $('copyState').textContent='Copiando chave…';
 try{
  await navigator.clipboard.writeText(key);
  if(attempt!==copyAttempt||!$('danfeDialog').open)return false;
  $('copyState').textContent='Chave copiada.';
  return true;
 }catch{
  if(attempt!==copyAttempt||!$('danfeDialog').open)return false;
  input.focus();input.select();
  $('copyState').textContent='Copie os 44 dígitos acima e abra o DANFEOnline abaixo.';
  return false;
 }
}
function isCurrent(w){
 return watch===w&&w.epoch===epoch&&w.rev===revision&&$('dlg').open&&$('danfeDialog').open&&cleanKey()===w.key;
}
function watchMessage(w,msg){
 if(isCurrent(w))$('watchState').textContent=msg;
}
async function scanDownloads(w){
 if(!isCurrent(w)||w.running)return;
 clearTimeout(w.timer);
 if(Date.now()>=w.until){
  watchMessage(w,'O prazo de 15 minutos terminou. Anexe o PDF manualmente.');stopDanfeWatch();return;
 }
 w.running=true;
 try{
  for await(const entry of w.dir.values()){
   if(!isCurrent(w))return;
   if(entry.kind!=='file'||!entry.name.toLowerCase().endsWith('.pdf'))continue;
   let file;
   try{file=await entry.getFile()}catch(error){if(error.name==='NotFoundError')continue;throw error}
   if(!isCurrent(w))return;
   if(file.lastModified<w.since||!file.size)continue;
   const stamp=file.size+'-'+file.lastModified;
   if(w.seen.get(file.name)===stamp)continue;
   if(file.size>14999980){
    watchMessage(w,'Um PDF excede o limite de 15 MB. Aguardando outro arquivo.');continue;
   }
   try{
    // Snapshot the bytes so the file saved later is exactly the one verified here.
    const pdf=new File([await file.arrayBuffer()],file.name,{type:'application/pdf'});
    if(!isCurrent(w))return;
    const fields=await readDanfe(pdf);
    if(!isCurrent(w))return;
    w.seen.set(file.name,stamp);
    if(fields.key!==w.key){
     watchMessage(w,fields.key?'O último PDF tem outra chave. Aguardando o DANFE correto.':'Não foi possível conferir a chave. Aguardando outro PDF.');
     continue;
    }
    const data=await fileData(pdf);
    if(!isCurrent(w)||Date.now()>=w.until)return;
    if(!data.startsWith('data:application/pdf;base64,JVBER'))throw Error('PDF');
    const transfer=new DataTransfer();transfer.items.add(pdf);
    $('doc').files=transfer.files;
    revision++;detected=fields.key;fillDanfe(fields);
    stopDanfeWatch();$('danfeDialog').close();
    $('hint').textContent='DANFE anexado automaticamente. Chave conferida. Revise os dados e salve o abastecimento.';
    inspectKey();
    await previewAttachment(data,'DANFE',Number(fields.key.slice(25,34)));
    return;
   }catch{
    w.seen.set(file.name,stamp);
    watchMessage(w,'Não foi possível ler o PDF. Tente anexar manualmente ou salve outro arquivo.');
   }
  }
 }catch{
  if(isCurrent(w)){
   watchMessage(w,'Sem acesso à pasta. Anexe o PDF manualmente ou selecione a pasta novamente.');
   stopDanfeWatch();
  }
 }finally{
  w.running=false;
  if(isCurrent(w))w.timer=setTimeout(()=>scanDownloads(w),document.hidden?5000:2000);
 }
}
function checkDanfeOnReturn(){
 if(watch&&!document.hidden)scanDownloads(watch);
}
document.addEventListener('visibilitychange',checkDanfeOnReturn);
window.addEventListener('focus',checkDanfeOnReturn);
async function showDanfe(key){
 if(!keyOK(key)||$('danfeDialog').open)return;
 if($('dlg').open&&$('save').disabled){scanMessage('Aguarde a leitura do documento antes de gerar outro DANFE.');return}
 stopCamera();stopDanfeWatch();
 const form=$('dlg').open;
 $('danfeKey').value=key;
 $('danfeImport').hidden=!form;
 $('danfeHistory').hidden=form;
 $('danfeDialog').showModal();$('danfeDialog').scrollTop=0;
 $('watchState').textContent='Depois de baixar o PDF, volte a esta aba para anexá-lo.';
 if(form&&danfeFolder){
  const since=Date.now();
  watch={dir:danfeFolder,key,epoch,rev:revision,since,until:since+900000,seen:new Map()};
  watchMessage(watch,'Aguardando o PDF em “'+danfeFolder.name+'”. Salve nessa pasta e volte a esta aba.');
  scanDownloads(watch);
 }
 if(await copyDanfeKey())$('openDanfe').click();
}
$('makeDanfe').onclick=()=>showDanfe(cleanKey());
$('copyDanfe').onclick=copyDanfeKey;
$('closeDanfe').onclick=()=>$('danfeDialog').close();
$('danfeDialog').onclose=()=>{
 if($('danfeDialog').open)return;
 stopDanfeWatch();copyAttempt++;$('danfeKey').value='';$('copyState').textContent='';
};
$('attachDanfe').onclick=()=>{
 stopDanfeWatch();$('danfeDialog').close();
 if($('dlg').open)$('doc').click();
};
// Decode 22 digit pairs in Code 128 C, checking both bar-code and fiscal check digits.
function readRuns(r){
 function error(i,p){
  let sum=0;for(let j=0;j<p.length;j++)sum+=r[i+j];let unit=sum/(p.length===6?11:13);if(unit<.95)return Infinity;
  let e=0;for(let j=0;j<p.length;j++){let v=r[i+j]/unit-p[j];if(Math.abs(v)>1)return Infinity;e+=v*v}return e
 }
 for(let i=0;i+151<=r.length;i+=2){
  if(error(i,widths[105])>1.65||error(i+144,widths[106])>1.95)continue;
  let k='',sum=105;
  for(let n=1;n<=23;n++){
   let best=1.95,value=-1;
   for(let b=0;b<(n===23?103:100);b++){let e=error(i+n*6,widths[b]);if(e<best){best=e;value=b;if(e===0)break}}
   if(value<0)break;
   if(n===23){if(sum%103===value&&keyOK(k))return k;break}
   sum+=n*value;k+=String(value).padStart(2,'0')
  }
 }
}
function readFrame(canvas,photo){
 let w=canvas.width,h=canvas.height,data=canvas.getContext('2d',{willReadFrequently:true}).getImageData(0,0,w,h).data;
 for(let vertical of [false,true]){
  let len=vertical?h:w,height=vertical?w:h;if(len<270)continue;
  let count=photo?Math.min(230,Math.ceil(height/4)):19,gray=new Uint8Array(len);
  for(let angle of (photo?[0,.055,-.055,.115,-.115]:[0])){
   for(let j=0;j<count;j++){
    let mid=height*(.5+(j%2?-1:1)*Math.ceil(j/2)/count),lo=255,hi=0;
    for(let x=0;x<len;x++){let y=Math.round(mid+(x-len/2)*angle),p=(vertical?x*w+y:y*w+x)*4;let a=y<0||y>=height?255:(data[p]+2*data[p+1]+data[p+2])>>2;gray[x]=a;if(a<lo)lo=a;if(a>hi)hi=a}
    if(hi-lo<45)continue;
    for(let level of (photo?[.5,.36,.64]:[.5])){
     let threshold=lo+(hi-lo)*level,r=[],start=-1,black=false;
     for(let x=0;x<len;x++){let bit=gray[x]<threshold;if(bit!==black){if(start>=0)r.push(x-start);start=x;black=bit}}
     if(black)r.push(len-start);
     if(r.length>=151){let result=readRuns(r)||readRuns(r.reverse());if(result)return result}
    }
   }
  }
 }
}
let nativeReader,stream,session=0,scanning=false;
async function decode(source,photo){
 if(window.BarcodeDetector){
  try{nativeReader??=new BarcodeDetector({formats:['code_128']});for(let item of await nativeReader.detect(source))if(keyOK(item.rawValue))return item.rawValue}catch{}
 }
 let w=source.videoWidth||source.width,h=source.videoHeight||source.height;if(!w||!h)return;
 let c=document.createElement('canvas'),scale=Math.min(1,(photo?3200:1600)/Math.max(w,h));c.width=Math.round(w*scale);c.height=Math.round(h*scale);
 let ctx=c.getContext('2d',{willReadFrequently:true});ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(source,0,0,c.width,c.height);
 return readFrame(c,photo)
}
function stopCamera(){
 session++;scanning=false;stream?.getTracks().forEach(t=>t.stop());stream=null;$('live').srcObject=null;$('cameraBox').hidden=true;$('camera').textContent='Ler com a câmera'
}
function acceptKey(k){
 stopCamera();if(editing&&editing.key!==k){scanMessage('O código não corresponde a este registro.');return}
 $('key').value=k;inspectKey()
}
$('camera').onclick=async()=>{
 if(scanning){stopCamera();inspectKey();return}
 let token=++session;scanning=true;$('camera').textContent='Parar câmera';scanMessage('Permita o acesso à câmera.');
 try{
  let media=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:1920},height:{ideal:1080}}});
  if(token!==session){media.getTracks().forEach(t=>t.stop());return}
  stream=media;$('cameraBox').hidden=false;let video=$('live');video.srcObject=media;await video.play();
  if(token!==session)return;scanMessage('Alinhe as barras com a linha e mantenha o celular firme.');
  while(token===session){
   let k=await decode(video,false);if(token!==session)return;if(k){acceptKey(k);return}
   await new Promise(resolve=>setTimeout(resolve,230))
  }
 }catch{if(token===session){stopCamera();scanMessage('Câmera indisponível. Confira a permissão, escolha uma foto ou digite a chave.')}}
};
$('dlg').addEventListener('close',stopCamera);window.addEventListener('pagehide',stopCamera);document.addEventListener('visibilitychange',()=>{if(document.hidden&&scanning)stopCamera()});
$('pic').onclick=()=>{stopCamera();$('scanPhoto').click()};
$('scanPhoto').onchange=async e=>{
 let f=e.target.files[0];if(!f)return;e.target.value='';let token=++session,im;
 try{scanMessage('Lendo as barras da foto…');im=await createImageBitmap(f);let k=await decode(im,true);if(token!==session)return;if(k)acceptKey(k);else scanMessage('Código não identificado. Recorte a foto em torno das barras, sem cortar as pontas, ou digite a chave.')}
 catch{if(token===session)scanMessage('Não foi possível ler a imagem. Use uma foto JPG ou PNG.')}finally{im?.close()}
};
