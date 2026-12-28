'use strict';
// OCR runs in the browser, outside the app's UI thread. No document upload.
const cdn='https://cdn.jsdelivr.net/npm/';
importScripts(cdn+'tesseract.js@6.0.1/dist/tesseract.min.js');
self.onmessage=async({data})=>{
 let engine;
 try{
  engine=await Tesseract.createWorker('por',1,{
   workerPath:cdn+'tesseract.js@6.0.1/dist/worker.min.js',
   corePath:cdn+'tesseract.js-core@6.0.0',
   langPath:cdn+'@tesseract.js-data/por@1.0.0/4.0.0_best_int',
   logger:e=>{if(e.status==='recognizing text')postMessage({progress:Math.round(e.progress*100)})},
   errorHandler:()=>postMessage({error:true})
  });
  await engine.setParameters({tessedit_pageseg_mode:data.receipt?'6':'3',preserve_interword_spaces:'1'});
  const result=await engine.recognize(data.png);
  postMessage({text:result.data.text});
 }catch{postMessage({error:true})}
 finally{if(engine)await engine.terminate()}
};
