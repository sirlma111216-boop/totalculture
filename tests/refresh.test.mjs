import {test} from 'node:test';
import assert from 'node:assert/strict';
import {onRequestGet} from '../functions/api/catalog.js';
import {pruneExpired} from '../src/lifecycle.mjs';
test('Seoul pagination continues past former 5000 and 10000 limits',async()=>{
 const originalFetch=globalThis.fetch,originalCaches=globalThis.caches;const requested=[];
 globalThis.caches={default:{match:async()=>undefined,put:async()=>{}}};
 globalThis.fetch=async url=>{requested.push(String(url));return Response.json({culturalEventInfo:{list_total_count:12001,row:[]}});};
 try{for(const [page,more] of [[6,true],[11,true],[13,false]]){const r=await onRequestGet({request:new Request('https://example.org/api/catalog?service=culture&page='+page),env:{SEOUL_API_KEY:'test'},waitUntil:()=>{}});const d=await r.json();assert.equal(d.hasMore,more);assert.equal(d.partial,false);}assert.match(requested[1],/11000/);}finally{globalThis.fetch=originalFetch;globalThis.caches=originalCaches;}
});
test('expiry cleanup removes old events but keeps saved plans, ongoing and permanent places',()=>{
 const rows=[{id:'past',endDate:'2026-11-27'},{id:'saved',endDate:'2026-10-01'},{id:'today',endDate:'2026-11-28'},{id:'permanent'}];
 const next=pruneExpired(rows,'2026-11-28',['saved']);assert.deepEqual(next.map(p=>p.id),['saved','today','permanent']);assert.equal(pruneExpired(next,'2026-11-28',['saved']),next);
});
