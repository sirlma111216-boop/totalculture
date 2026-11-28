import {normalizeCulture,normalizeReservation} from '../../src/catalog.mjs';
export async function onRequestGet({request,env,waitUntil}){
 if(!env.SEOUL_API_KEY)return Response.json({configured:false,message:'서울시 인증키가 연결되지 않았습니다.',places:[]});
 const params=new URL(request.url).searchParams,serviceName=params.get('service')||'all',page=Number(params.get('page')||1);
 if(!['all','culture','reservation'].includes(serviceName)||!Number.isSafeInteger(page)||page<1)return Response.json({message:'잘못된 조회 조건입니다.'},{status:400});
 const today=new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Seoul'}),cache=caches.default;
 const key=new Request(new URL(`/api/catalog?v=7&day=${today}&service=${serviceName}&page=${page}`,request.url));
 const hit=await cache.match(key);if(hit&&params.get('refresh')!=='1')return hit;
 const services=[['culturalEventInfo',normalizeCulture],['tvYeyakCOllect',normalizeReservation]].filter(([name])=>serviceName==='all'||(serviceName==='culture'?name==='culturalEventInfo':name==='tvYeyakCOllect'));
 let places=[],failures=[],totals=0,read=0,hasMore=false;
 for(const [service,normalize] of services){try{
  const start=(page-1)*1000+1,end=page*1000;
  const r=await fetch(`http://openapi.seoul.go.kr:8088/${encodeURIComponent(env.SEOUL_API_KEY)}/json/${service}/${start}/${end}/`,{signal:AbortSignal.timeout(15000)});
  if(!r.ok)throw Error('upstream');const d=await r.json(),body=d[service];
  if(!body?.row){if(d.RESULT?.CODE==='INFO-200'||body?.RESULT?.CODE==='INFO-200')continue;throw Error('data');}
  const total=Number(body.list_total_count)||0;totals+=total;read+=body.row.length;hasMore=hasMore||end<total;
  places.push(...body.row.map(x=>normalize(x,today)).filter(Boolean));
 }catch{failures.push(service);}}
 if(failures.length===services.length)return Response.json({message:'서울시 자료를 읽지 못했습니다. 기존 자료는 유지합니다.'},{status:502});
 const unique=[...new Map(places.map(p=>[p.id,p])).values()];
 const res=Response.json({configured:true,places:unique,page,hasMore,totalSourceRows:totals,readRows:read,partial:!!failures.length,failedSources:failures,updatedAt:new Date().toISOString(),message:`${page}페이지 원자료 ${read}건 조회`},{headers:{'Cache-Control':'public, max-age=1800'}});
 if(!failures.length)waitUntil(cache.put(key,res.clone()));return res;
}
