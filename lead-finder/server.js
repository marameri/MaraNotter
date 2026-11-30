const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const ROOT = __dirname;
const PORT = Number(process.env.PORT || 4177);
const leads = new Map();
const mime = {'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8'};
const json = (res, status, data) => { res.writeHead(status, {'content-type':'application/json; charset=utf-8','cache-control':'no-store'}); res.end(JSON.stringify(data)); };
const readBody = req => new Promise((resolve,reject)=>{let s='';req.on('data',c=>{s+=c;if(s.length>1e6) reject(new Error('İstek çok büyük'));});req.on('end',()=>{try{resolve(s?JSON.parse(s):{});}catch{reject(new Error('Geçersiz JSON'));}});});
const safe = v => String(v ?? '').trim().slice(0,500);
const auth = (req,res) => { if (!process.env.APP_PASSWORD) return true; const got=(req.headers.authorization||'').replace(/^Bearer /,''); const a=Buffer.from(got),b=Buffer.from(process.env.APP_PASSWORD); if(a.length!==b.length || !crypto.timingSafeEqual(a,b)){json(res,401,{error:'Yetkisiz erişim'});return false;} return true; };

async function firecrawlSearch(query, limit=10) {
  if (!process.env.FIRECRAWL_API_KEY) return {configured:false,results:[],message:'Şirket keşfi için FIRECRAWL_API_KEY gerekli.'};
  const r=await fetch('https://api.firecrawl.dev/v1/search',{method:'POST',headers:{'authorization':'Bearer '+process.env.FIRECRAWL_API_KEY,'content-type':'application/json'},body:JSON.stringify({query,limit,scrapeOptions:{formats:['markdown']}})});
  const data=await r.json(); if(!r.ok) throw new Error(data.error||'Arama sağlayıcısı hatası');
  return {configured:true,results:(data.data||[]).map(x=>({title:x.title||'',url:x.url||'',description:x.description||x.markdown?.slice(0,400)||'',source:'Firecrawl Search'}))};
}
async function hunterDomain(domain) {
  if (!process.env.HUNTER_API_KEY) return {configured:false,emails:[],message:'E-posta araştırması için HUNTER_API_KEY gerekli.'};
  const u=new URL('https://api.hunter.io/v2/domain-search');u.searchParams.set('domain',domain);u.searchParams.set('api_key',process.env.HUNTER_API_KEY);
  const r=await fetch(u);const d=await r.json();if(!r.ok)throw new Error(d.errors?.[0]?.details||'E-posta sağlayıcısı hatası');
  return {configured:true,emails:(d.data?.emails||[]).map(e=>({email:e.value,firstName:e.first_name,lastName:e.last_name,position:e.position,confidence:e.confidence,type:e.type,verification:e.verification?.status||'unknown',source:'Hunter.io'}))};
}

const server=http.createServer(async(req,res)=>{
  if(!auth(req,res))return;
  const url=new URL(req.url,'http://localhost');
  try {
    if(req.method==='GET'&&url.pathname==='/api/health') return json(res,200,{ok:true,providers:{firecrawl:!!process.env.FIRECRAWL_API_KEY,hunter:!!process.env.HUNTER_API_KEY},leadCount:leads.size});
    if(req.method==='POST'&&url.pathname==='/api/search'){
      const body=await readBody(req);const sector=safe(body.sector)||'B2B';const city=safe(body.city)||'Türkiye';const role=safe(body.role)||'Genel Müdür OR Satın Alma Müdürü OR İnsan Kaynakları Direktörü';const query=safe(body.query);
      const q=query||`Türkiye ${city} ${sector} şirketleri ${role} iletişim`;
      const result=await firecrawlSearch(q,Math.min(Math.max(Number(body.limit)||10,1),25));return json(res,200,{query:q,...result});
    }
    if(req.method==='POST'&&url.pathname==='/api/enrich'){
      const body=await readBody(req);const domain=safe(body.domain).replace(/^https?:\\/\\//,'').split('/')[0];if(!domain||!domain.includes('.'))return json(res,400,{error:'Geçerli firma alan adı girin.'});
      return json(res,200,await hunterDomain(domain));
    }
    if(req.method==='GET'&&url.pathname==='/api/leads') return json(res,200,[...leads.values()]);
    if(req.method==='POST'&&url.pathname==='/api/leads'){
      const b=await readBody(req);const id=safe(b.id)||crypto.randomUUID();const lead={id,company:safe(b.company),website:safe(b.website),sector:safe(b.sector),person:safe(b.person),title:safe(b.title),linkedin:safe(b.linkedin),email:safe(b.email),phone:safe(b.phone),source:safe(b.source),verification:safe(b.verification)||'Doğrulanmadı',notes:safe(b.notes),createdAt:new Date().toISOString()};if(!lead.company)return json(res,400,{error:'Firma adı zorunludur.'});leads.set(id,lead);return json(res,200,lead);
    }
    if(req.method==='DELETE'&&url.pathname.startsWith('/api/leads/')){leads.delete(decodeURIComponent(url.pathname.split('/').pop()));return json(res,200,{ok:true});}
    if(req.method==='GET'&&url.pathname==='/api/export.csv'){
      const rows=[...leads.values()];const cols=['company','website','sector','person','title','linkedin','email','phone','source','verification','notes'];const cell=v=>'"'+String(v??'').replace(/"/g,'""')+'"';const csv='\\uFEFF'+[cols.join(';'),...rows.map(r=>cols.map(k=>cell(r[k])).join(';'))].join('\\r\\n');res.writeHead(200,{'content-type':'text/csv; charset=utf-8','content-disposition':'attachment; filename="sorsx-leads.csv"'});return res.end(csv);
    }
    if(req.method==='GET') {const p=url.pathname==='/'?'/index.html':url.pathname;const file=path.join(ROOT,'public',path.normalize(p).replace(/^([.][.][/\\\\])+/,''));if(!file.startsWith(path.join(ROOT,'public')))return json(res,403,{error:'Forbidden'});fs.readFile(file,(e,b)=>{if(e)return json(res,404,{error:'Bulunamadı'});res.writeHead(200,{'content-type':mime[path.extname(file)]||'application/octet-stream'});res.end(b);});return;}
    json(res,404,{error:'Not found'});
  } catch(e){json(res,500,{error:e.message||'Sunucu hatası'});}
});
server.listen(PORT,()=>console.log(`SorsX Lead Finder: http://localhost:${PORT}`));
