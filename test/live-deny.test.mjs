// Read-only access checks against the user's live Firebase project.
// No account tokens, no writes and never log response bodies or invoice data.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const source=readFileSync('cloud.js','utf8');
const key=source.match(/apiKey:"([^"]+)"/)?.[1],project=source.match(/projectId:"([^"]+)"/)?.[1];
assert.ok(key&&project,'Firebase client config missing');
const base='https://firestore.googleapis.com/v1/projects/'+project+'/databases/(default)/documents/';
for(const path of ['settings/owner','users/test-no-auth/fuel','users/test-no-auth/fuel/'+'0'.repeat(44)]){
 const r=await fetch(base+path+'?key='+encodeURIComponent(key),{signal:AbortSignal.timeout(20000)});
 assert.ok([401,403].includes(r.status),'Expected denied HTTP access for test path; received '+r.status);
 const payload=await r.json();
 assert.ok(['PERMISSION_DENIED','UNAUTHENTICATED'].includes(payload?.error?.status),'Unexpected error category');
 console.log('Unauthenticated access denied:',path==='settings/owner'?'owner configuration':path.endsWith('fuel')?'record collection':'individual record','HTTP',r.status);
}
