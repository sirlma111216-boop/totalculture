import {isExpired,koreaToday} from './lifecycle.mjs';
export const categories = [
 { id:'park', label:'공원·소풍', short:'공원', color:'#438044', symbol:'♧', art:3 },
 { id:'science', label:'과학·기술', short:'과학', color:'#3577b5', symbol:'⚛', art:4 },
 { id:'performance', label:'공연·영화', short:'공연', color:'#c87559', symbol:'♪', art:0 },
 { id:'exhibition', label:'미술·전시', short:'전시', color:'#806caa', symbol:'◈', art:1 },
 { id:'museum', label:'박물관·역사', short:'박물관', color:'#bd923e', symbol:'▥', art:2 },
 { id:'sports', label:'체육시설', short:'체육', color:'#568a6c', symbol:'◉', art:3 },
 { id:'experience', label:'교육·체험', short:'체험', color:'#4b91a1', symbol:'✦', art:4 },
 { id:'space', label:'공간·대관', short:'대관', color:'#727f91', symbol:'▦', art:5 }
];
export const statuses = {unknown:'확인 필요', inquiry:'문의 후 이용', phone:'전화로만 문의', available:'예약 가능 · 직접 확인', closed:'현재 휴관', ended:'접수 종료', expired:'종료된 행사', recheck:'운영 재확인 필요'};
export function distance(a,b){ const rad=Math.PI/180; const dlat=(b.lat-a.lat)*rad, dlng=(b.lng-a.lng)*rad; const h=Math.sin(dlat/2)**2+Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin(dlng/2)**2; return 6371*2*Math.atan2(Math.sqrt(h),Math.sqrt(1-h)); }
export function safeUrl(value){try{const u=new URL(value);return ['https:','http:'].includes(u.protocol)?u.href:'';}catch{return '';}}
/** @param {any[]} places @param {{school:any,radius:number,query?:string,cats?:string[],status?:string,free?:boolean,date?:string,savedOnly?:boolean,saved?:string[],today?:string}} options */
export function filterPlaces(places,{school,radius,query='',cats=[],status='',free=false,date='',savedOnly=false,saved=[],today=koreaToday()}){
 const keyword=searchText(query);
 return places.map(p=>({...p,distance:distance(school,p)})).filter(p=>(savedOnly||!isExpired(p,today)) && (savedOnly||(radius===0?isSeoulPlace(p):p.distance<=radius)) && (!cats.length||cats.includes(p.category)) && (!keyword||[p.name,p.address,p.description,...(p.tags||[])].some(value=>searchText(value).includes(keyword))) && (!status||p.status===status) && (!free||p.price===0) && (!savedOnly||saved.includes(p.id)) && (!date||(!p.startDate||p.startDate<=date)&&(!p.endDate||p.endDate>=date))).sort((a,b)=>a.distance-b.distance);
}
export function validatePlace(p){ return !!p && typeof p.id==='string' && typeof p.name==='string' && p.name.trim().length>0 && categories.some(c=>c.id===p.category) && Number.isFinite(p.lat)&&p.lat>=33&&p.lat<=39&&Number.isFinite(p.lng)&&p.lng>=124&&p.lng<=132 && Object.hasOwn(statuses,p.status) && (p.price===null||(Number.isFinite(p.price)&&p.price>=0)); }
export function normalizeImport(data){
 if(data?.version!==1||!Array.isArray(data.places)||data.places.length>10000||!data.places.every(validatePlace))throw new Error('지원하지 않는 백업 또는 잘못된 시설 정보입니다.');
 const ids=new Set();for(const p of data.places){if(ids.has(p.id))throw new Error('중복된 시설 ID가 있습니다.');ids.add(p.id);}
 const clean=data.places.map(p=>({id:p.id.slice(0,100),name:p.name.slice(0,180),category:p.category,lat:p.lat,lng:p.lng,status:p.status,price:p.price,description:String(p.description||'').slice(0,5000),address:String(p.address||'').slice(0,300),phone:String(p.phone||'').slice(0,80),email:String(p.email||'').slice(0,150),imageUrl:safeUrl(p.imageUrl),imageSourceUrl:safeUrl(p.imageSourceUrl),imageCredit:String(p.imageCredit||'').slice(0,200),sourceUrl:safeUrl(p.sourceUrl),bookingUrl:safeUrl(p.bookingUrl),verifiedAt:String(p.verifiedAt||''),closureUntil:validClosureDay(p.closureUntil),statusCheckedAt:String(p.statusCheckedAt||''),statusEvidence:String(p.statusEvidence||'').slice(0,1000),tags:Array.isArray(p.tags)?p.tags.map(String).slice(0,20):[],notes:String(p.notes||'').slice(0,5000),relatedIds:Array.isArray(p.relatedIds)?p.relatedIds.filter(x=>typeof x==='string').slice(0,20):[],visitInfo:cleanVisitInfo(p.visitInfo),cinema:cleanCinema(p.cinema),performance:cleanPerformance(p.performance),coordinateSourceUrl:safeUrl(p.coordinateSourceUrl),coordinateNote:String(p.coordinateNote||''),startDate:String(p.startDate||''),endDate:String(p.endDate||''),sourceType:String(p.sourceType||'manual'),history:Array.isArray(p.history)?p.history.filter(h=>h&&typeof h.at==='string'&&typeof h.text==='string').slice(0,100):[]}));
 return {...data,places:clean,saved:Array.isArray(data.saved)?data.saved.filter(x=>typeof x==='string'):[],plan:Array.isArray(data.plan)?data.plan.filter(x=>typeof x==='string'):[]};
}
export function computeBudget(stops,people,transport,meal){ const known=stops.reduce((sum,p)=>sum+(p.price??0),0);return {total:known*people+transport+meal*people,perPerson:known+meal+(people?transport/people:0),unknown:stops.filter(p=>p.price===null).length}; }
/** Preserve personal edits; partial refreshes must not delete records from a failed/truncated source. */
export function mergeCatalog(existing,incoming,partial=false,source='seoul',retainIds=[]){const retained=new Set(retainIds);const protectedIds=new Set(existing.filter(p=>!(source==='seoul-culture'?p.sourceType==='seoul'&&p.id.startsWith('seoul-c-'):source==='seoul-reservation'?p.sourceType==='seoul'&&p.id.startsWith('seoul-r-'):p.sourceType===source)||p.history?.length).map(p=>p.id));const merged=new Map(existing.filter(p=>partial||protectedIds.has(p.id)||retained.has(p.id)).map(p=>[p.id,p]));for(const p of incoming){if(!protectedIds.has(p.id))merged.set(p.id,p);}return [...merged.values()];}
export const districts=['강남구','강동구','강북구','강서구','관악구','광진구','구로구','금천구','노원구','도봉구','동대문구','동작구','마포구','서대문구','서초구','성동구','성북구','송파구','양천구','영등포구','용산구','은평구','종로구','중구','중랑구'];
export function placeDistrict(p){if(p.tags?.includes('서울 밖')||/^(경기|인천)/.test(p.address||''))return '서울 밖';return [p.district,...(p.tags||[]),...(String(p.address||'').split(/[\s,>]+/))].find(v=>districts.includes(v))||'';}
function searchText(value){return String(value||'').normalize('NFKC').toLowerCase().replace(/[\s\p{P}]/gu,'');}
function isSeoulPlace(place){
 const district=placeDistrict(place);
 return district!=='서울 밖'&&(district!==''||/^서울(?:특별시|시)?(?:\s|$)/.test(place.address||'')||place.sourceType==='seoul');
}
/** @param {any[]} places @param {any} options */
export function filterDirectory(places,options){const rows=filterPlaces(places,{...options,radius:Infinity});return rows.filter(p=>(!options.district||placeDistrict(p)===options.district)&&(!options.source||p.sourceType===options.source)&&(!options.brand||(options.brand==='all'?p.tags?.includes('영화관')||!!p.cinema:p.cinema?.brand===options.brand))&&(!options.benefit||(p.cinema&&cinemaBenefitStatus(p.cinema,options.today)===options.benefit))).sort((a,b)=>options.sort==='distance'?a.distance-b.distance:options.sort==='updated'?String(b.verifiedAt||'').localeCompare(String(a.verifiedAt||''))||a.name.localeCompare(b.name,'ko'):a.name.localeCompare(b.name,'ko'));}

export function mergeSeedCatalog(existing,incoming){const seeds=new Map(incoming.map(p=>[p.id,p]));const rows=existing.map(p=>{const seed=seeds.get(p.id);seeds.delete(p.id);return seed&&p.sourceType==='curated'&&!p.history?.length?seed:p;});return [...rows,...seeds.values()];}
export function cinemaBenefitStatus(c,today=new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Seoul'})){return c.educationUntil&&c.educationUntil<today?'ended':c.educationStatus;}

export function cleanCinema(c){if(!c||typeof c!=='object')return undefined;return Object.fromEntries(['brand','groupStatus','groupText','groupSourceUrl','groupUrl','educationStatus','educationText','educationSource','educationUntil','contactLabel','contactNote','checkedAt'].map(k=>[k,k.endsWith('Url')?safeUrl(c[k]):String(c[k]||'').slice(0,3000)]));}

export function cleanPerformance(p){if(!p||typeof p!=="object")return undefined;return {...Object.fromEntries(["venue","age","runtime","schedule","priceText"].map(k=>[k,String(p[k]||"").slice(0,3000)])),links:Array.isArray(p.links)?p.links.slice(0,20).map(l=>({label:String(l?.label||"예매처").slice(0,150),url:safeUrl(l?.url)})).filter(l=>l.url):[]};}

export function cleanVisitInfo(v){if(!v||typeof v!=='object')return undefined;return {...Object.fromEntries(['checkedAt','admission','students','teachers','booking','documents','cautions'].map(k=>[k,String(v[k]||'').slice(0,4000)])),sources:Array.isArray(v.sources)?v.sources.filter(x=>x&&safeUrl(x.url)).slice(0,10).map(x=>({label:String(x.label||'공식 출처').slice(0,150),url:safeUrl(x.url)})):[]};}

function validClosureDay(v){return typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)?v:'';}
