'use strict';
// OCR runs in the browser, outside the app's UI thread. No document upload.
const cdn='https://cdn.jsdelivr.net/npm/';
importScripts(cdn+'tesseract.js@6.0.1/dist/tesseract.min.js');
self.onmessage=async({data})=>{
 let engine;
 try{
  const lang=data.receipt?'eng':'por';
  engine=await Tesseract.createWorker(lang,1,{
   workerPath:cdn+'tesseract.js@6.0.1/dist/worker.min.js',
   corePath:cdn+'tesseract.js-core@6.0.0',
   langPath:data.receipt?'https://cdn.jsdelivr.net/gh/tesseract-ocr/tessdata_fast@65727574dfcd264acbb0c3e07860e4e9e9b22185':cdn+'@tesseract.js-data/por@1.0.0/4.0.0_best_int',
   gzip:!data.receipt,cachePath:'fuel-ocr-171',
   logger:e=>{if(e.status==='recognizing text')postMessage({progress:Math.round(e.progress*100)})},
   errorHandler:()=>postMessage({error:true})
  });
  await engine.setParameters({tessedit_pageseg_mode:data.receipt?'6':'3',preserve_interword_spaces:'1'});
  const result=await engine.recognize(data.png);
  postMessage({text:result.data.text});
 }catch{postMessage({error:true})}
 finally{if(engine)await engine.terminate()}
};
