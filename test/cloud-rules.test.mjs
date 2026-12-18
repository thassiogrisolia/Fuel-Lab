import {initializeTestEnvironment,assertSucceeds,assertFails} from '@firebase/rules-unit-testing';
import {doc,collection,getDoc,getDocs,setDoc,writeBatch,serverTimestamp,deleteDoc} from 'firebase/firestore';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';

const env=await initializeTestEnvironment({projectId:'demo-fuel-lab',firestore:{rules:readFileSync('firestore.rules','utf8')}});
try{
 await env.clearFirestore();
 await env.withSecurityRulesDisabled(async ctx=>setDoc(doc(ctx.firestore(),'settings','owner'),{email:'owner@example.test'}));
 const token={email:'owner@example.test',email_verified:true,firebase:{sign_in_provider:'google.com'}};
 const uid='test-owner',owner=env.authenticatedContext(uid,token).firestore();
 const stranger=env.authenticatedContext('other-user',{...token,email:'other@example.test'}).firestore();
 const unverified=env.authenticatedContext(uid,{...token,email_verified:false}).firestore();
 const anonymous=env.unauthenticatedContext().firestore();
 const col=x=>collection(x,'users',uid,'fuel');
 const key='1'.repeat(44),rec=x=>doc(x,'users',uid,'fuel',key),seq=x=>doc(x,'users',uid,'meta','sequence');
 const files={doc:{hash:'a'.repeat(64),count:1,size:40},photo:{hash:'b'.repeat(64),count:1,size:40}};
 const data={key,station:'Posto Teste',date:'2026-12-18',fuel:'DIESEL',vehicle:'ABC1D23',driver:'Teste',
  km:100,liters:10,price:5,amount:50,ticketLiters:10,paid:50,fiscalKm:null,fiscalDriver:'',fiscalPlate:'',note:'',seq:1};
 const value=(rev=1,overrides={})=>({data:{...data,...overrides},files,rev,updatedAt:serverTimestamp()});
 const part=doc(rec(owner),'chunks','doc_'+'a'.repeat(64)+'_0');
 await assertFails(getDocs(col(anonymous)));
 await assertFails(getDocs(col(stranger)));
 await assertFails(getDocs(col(unverified)));
 await assertFails(getDoc(doc(owner,'settings','owner')));
 await assertFails(setDoc(doc(stranger,'settings','owner'),{email:'other@example.test'}));
 await assertSucceeds(getDocs(col(owner)));
 await assertSucceeds(setDoc(part,{data:'sample'}));
 await assertSucceeds(setDoc(part,{data:'sample'}));
 await assertFails(setDoc(part,{data:'altered'}));
 await assertFails(setDoc(doc(rec(owner),'chunks','doc_'+'b'.repeat(64)+'_0'),{data:'x'.repeat(240001)}));
 await assertFails(getDoc(doc(rec(stranger),'chunks','doc_'+'a'.repeat(64)+'_0')));
 await assertFails(setDoc(rec(owner),value()));
 await assertFails(setDoc(seq(owner),{last:1,key}));
 const first=writeBatch(owner);first.set(rec(owner),value());first.set(seq(owner),{last:1,key});await assertSucceeds(first.commit());
 assert.equal((await assertSucceeds(getDoc(rec(owner)))).data().data.seq,1);
 await assertFails(getDoc(rec(stranger)));
 await assertFails(getDocs(collection(stranger,'users','other-user','fuel')));
 await assertFails(setDoc(rec(owner),value(2,{seq:2})));
 await assertFails(setDoc(rec(owner),value(2,{station:'x'.repeat(301)})));
 await assertFails(setDoc(rec(owner),value(2,{extra:true})));
 await assertFails(setDoc(rec(owner),value(2,{paid:-5})));
 await assertSucceeds(setDoc(rec(owner),value(2,{note:'Revisado'})));
 await assertFails(setDoc(rec(owner),value(2,{note:'stale'})));
 await assertFails(deleteDoc(rec(owner)));
 await assertFails(deleteDoc(part));
 await assertFails(setDoc(seq(owner),{last:2,key}));
 console.log('Firebase: authorization, schemas, unique sequence, revision and immutable chunks passed.');
}finally{await env.cleanup()}
