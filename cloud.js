// Fuel Lab 1.5.1 — private cloud storage; no fiscal documents in GitHub.
import {initializeApp} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js';
import {initializeAuth,GoogleAuthProvider,signInWithPopup,signOut as logout,onAuthStateChanged,indexedDBLocalPersistence,browserLocalPersistence,browserPopupRedirectResolver} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js';
import {getFirestore,collection,doc,getDocFromServer,getDocsFromServer,onSnapshot,writeBatch,runTransaction,serverTimestamp} from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js';

const config={
 apiKey:"AIzaSyAQEBWXVOEW-sIVmYHomWmmBaiIlZpPzdk",
 authDomain:"fuel-lab-42cf5.firebaseapp.com",
 projectId:"fuel-lab-42cf5",
 storageBucket:"fuel-lab-42cf5.firebasestorage.app",
 messagingSenderId:"917600531359",
 appId:"1:917600531359:web:65d0cb62c6adc0fe8dc3aa"
};
const app=initializeApp(config);
// Restore the SDK-managed account before offering login. Both local persistence
// stores are supported so existing remembered accounts can be recovered.
const auth=initializeAuth(app,{
 persistence:[indexedDBLocalPersistence,browserLocalPersistence],
 popupRedirectResolver:browserPopupRedirectResolver
}),db=getFirestore(app);
const authReady=auth.authStateReady();
const CHUNK=240000,MAX=20000000, kinds=['doc','photo','portal'];
const fields=['key','station','date','fuel','vehicle','driver','km','liters','price','amount','ticketLiters','paid','fiscalKm','fiscalDriver','fiscalPlate','note'];
const cached=new Map();
function verify(uid){if(!uid||auth.currentUser?.uid!==uid||!auth.currentUser.emailVerified)throw Error('A sessão mudou. Entre novamente.')}
const records=uid=>collection(db,'users',uid,'fuel');
const record=(uid,key)=>doc(records(uid),key);
const counter=uid=>doc(db,'users',uid,'meta','sequence');
const chunk=(uid,key,kind,hash,i)=>doc(record(uid,key),'chunks',kind+'_'+hash+'_'+i);
function row(s){const x=s.data();return {...x.data,key:s.id,_revision:x.rev,_files:x.files}}
function clearCache(){cached.clear()}
export async function init(callback){
 await authReady;
 return onAuthStateChanged(auth,user=>{clearCache();callback(user)});
}
export async function login(){
 if(auth.currentUser)return;
 const provider=new GoogleAuthProvider();provider.setCustomParameters({prompt:'select_account'});
 await signInWithPopup(auth,provider);
}
export const signOut=()=>logout(auth);
export function subscribe(uid,change,fail){
 verify(uid);
 return onSnapshot(records(uid),{includeMetadataChanges:true},snap=>{
  if(auth.currentUser?.uid!==uid)return;
  if(!snap.metadata.hasPendingWrites)change(snap.docs.map(row),snap.metadata.fromCache);
 },fail);
}
export async function list(uid){verify(uid);const s=await getDocsFromServer(records(uid));verify(uid);return s.docs.map(row)}
async function digest(s){
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s));
 return [...new Uint8Array(bytes)].map(v=>v.toString(16).padStart(2,'0')).join('');
}
function validManifest(m){return m&&/^[a-f0-9]{64}$/.test(m.hash)&&Number.isInteger(m.count)&&m.count>0&&m.count<=Math.ceil(MAX/CHUNK)&&Number.isInteger(m.size)&&m.size>0&&m.size<=MAX&&m.count===Math.ceil(m.size/CHUNK)}
function dataType(k,s){return typeof s==='string'&&(k==='doc'?/^data:application\/pdf;base64,JVBER/.test(s):k==='photo'?/^data:image\/(jpeg|png|webp);base64,/.test(s):/^data:(application\/pdf|image\/(jpeg|png|webp));base64,/.test(s))}
async function putFile(uid,key,kind,value,old){
 if(!dataType(kind,value))throw Error('Anexo inválido: '+kind);
 if(value.length>MAX)throw Error('Anexo muito grande; preserve o original e reduza o arquivo para até aproximadamente 15 MB.');
 const hash=await digest(value),count=Math.ceil(value.length/CHUNK),manifest={hash,count,size:value.length};
 if(validManifest(old)&&old.hash===hash&&old.count===count&&old.size===value.length)return manifest;
 // Stage immutable parts first; never publish a record referencing a partial upload.
 for(let start=0;start<count;start+=10){
  verify(uid);const batch=writeBatch(db);
  for(let i=start;i<Math.min(count,start+10);i++)batch.set(chunk(uid,key,kind,hash,i),{data:value.slice(i*CHUNK,(i+1)*CHUNK)});
  await batch.commit();
 }
 verify(uid);return manifest;
}
export async function attachment(uid,r,kind){
 verify(uid);const m=r._files?.[kind];
 if(!validManifest(m))throw Error('Anexo não encontrado ou manifesto inválido.');
 const k=uid+':'+r.key+':'+kind+':'+m.hash;
 if(cached.has(k))return cached.get(k);
 let parts=[];
 for(let start=0;start<m.count;start+=8){
  verify(uid);
  const end=Math.min(m.count,start+8),group=await Promise.all(Array.from({length:end-start},(_,j)=>getDocFromServer(chunk(uid,r.key,kind,m.hash,start+j))));
  for(const s of group){if(!s.exists()||typeof s.data().data!=='string')throw Error('O anexo ainda não está completo. Tente novamente.');parts.push(s.data().data)}
 }
 const value=parts.join('');
 if(value.length!==m.size||await digest(value)!==m.hash||!dataType(kind,value))throw Error('Falha de integridade do anexo.');
 verify(uid);if(cached.size>=12)cached.delete(cached.keys().next().value);cached.set(k,value);return value;
}
export async function hydrate(uid,r){
 const out={...r};for(const kind of kinds)if(r._files?.[kind])out[kind]=await attachment(uid,r,kind);
 verify(uid);return out;
}
export async function save(uid,r,mode='new'){
 verify(uid);
 if(!/^[0-9]{44}$/.test(r.key))throw Error('Chave da NF-e inválida.');
 const ref=record(uid,r.key),old=await getDocFromServer(ref);verify(uid);
 if(old.exists()&&mode==='import')return {duplicate:true};
 if(old.exists()&&mode==='new')throw Error('Esta NF-e já existe na nuvem.');
 if(mode==='edit'&&(!old.exists()||old.data().rev!==r._revision))throw Error('Outro dispositivo revisou este registro. Feche e abra a versão atual antes de salvar.');
 const files={};for(const kind of kinds)if(r[kind])files[kind]=await putFile(uid,r.key,kind,r[kind],old.data()?.files?.[kind]);
 if(!files.doc||!files.photo)throw Error('DANFE e comprovante são obrigatórios.');
 const data={};for(const k of fields)data[k]=k==='fiscalKm'?(r[k]||null):(r[k]??'');
 // Transaction protects unique NF-e, revision and sequence across devices.
 return runTransaction(db,async tx=>{
  verify(uid);const current=await tx.get(ref);
  if(current.exists()){
   if(mode==='import')return {duplicate:true};
   if(mode!=='edit'||current.data().rev!==r._revision)throw Error('Registro já existente ou revisado em outro dispositivo. Atualize o histórico.');
   const seq=current.data().data.seq,rev=current.data().rev+1;
   tx.set(ref,{data:{...data,seq},files,rev,updatedAt:serverTimestamp()});return {seq};
  }
  if(mode==='edit')throw Error('Registro não encontrado.');
  const seqRef=counter(uid),seqSnap=await tx.get(seqRef),seq=(seqSnap.exists()?seqSnap.data().last:0)+1;
  tx.set(seqRef,{last:seq,key:r.key});
  tx.set(ref,{data:{...data,seq},files,rev:1,updatedAt:serverTimestamp()});return {seq};
 });
}
