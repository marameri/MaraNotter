const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const ROOT = __dirname;
const DATA_DIR = path.join(ROOT, 'data');
const DATA_FILE = path.join(DATA_DIR, 'leads.json');
const PORT = Number(process.env.PORT || 4177);
const mime = {'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8'};
fs.mkdirSync(DATA_DIR, {recursive:true});
let leads = new Map();
try { const saved=JSON.parse(fs.readFileSync(DATA_FILE,'utf8')); leads=new Map(saved.map(x=>[x.id,x])); } catch {}
function persist(){const tmp=DATA_FILE+'.tmp';fs.writeFileSync(tmp,JSON.stringify([...leads.values()],null,2));fs.renameSync(tmp,DATA_FILE);}
const json=(res,status,data)=>{res.writeHead(status,{'content-type':'application/json; charset=utf-8','cache-control':'no-store'});res.end(JSON.stringify(data));};
const safe=v=>String(v??'').trim().slice(0,500);
const readBody=req=>new Promise((resolve,reject)=>{let s='';req.on('data',c=>{s+=c;if(s.length>1e6){reject(new Error('İstek çok büyük'));req.destroy();}});req.on('end',()=>{try{resolve(s?JSON.parse(s):{});}catch{reject(new Error('Geçersiz JSON'));}});});
function auth(req,res){if(!process.env.APP_PASSWORD)return true;const got=(req.headers.authorization||'').replace(/^Bearer /,'');const a=Buffer.from(got),b=Buffer.from(process.env.APP_PASSWORD);if(a.length!==b.length||!crypto.timingSafeEqual(a,b)){json(res,401,{error:'Yetkisiz erişim'});return false;}return true;}
async function firecrawlSearch(query,limit=10){
 if(!process.env.FIRECRAWL_API_KEY)return {configured:false,results:[],message:'Şirket keşfi için FIRECRAWL_API_KEY gerekli.'};
 const r=await fetch('https://api.firecrawl.dev/v1/search',{method:'POST',headers:{authorization:'Bearer '+process.env.FIRECRAWL_API_KEY,'content-type':'application/json'},body:JSON.stringify({query,limit,lang:'tr',country:'tr'})});
 const d=await r.json();if(!r.ok)throw new Error(d.error||'Arama sağlayıcısı hatası');
 const rows=d.data||d.results||[];
 return {configured:true,results:rows.map(x=>({title:x.title||'',url:x.url||'',description:x.description||'',source:'Firecrawl Search'}))};
}
async function hunterDomain(domain){
 if(!process.env.HUNTER_API_KEY)return {configured:false,emails:[],message:'E-posta araştırması için HUNTER_API_KEY gerekli.'};
 const u=new URL('https://api.hunter.io/v2/domain-search');u.searchParams.set('domain',domain);u.searchParams.set('api_key',process.env.HUNTER_API_KEY);
 const r=await fetch(u);const d=await r.json();if(!r.ok)throw new Error(d.errors?.[0]?.details||'Hunter.io hatası');
 return {configured:true,emails:(d.data?.emails||[]).map(e=>({email:e.value,firstName:e.first_name||'',lastName:e.last_name||'',position:e.position||'',confidence:e.confidence??null,type:e.type||'',verification:e.verification?.status||'unknown',source:'Hunter.io'}))};
}
const server=http.createServer(async(req,res)=>{
 if(!auth(req,res))return;
 const url=new URL(req.url,'http://localhost');
 try{
  if(req.method==='GET'&&url.pathname==='/api/health')return json(res,200,{ok:true,providers:{firecrawl:!!process.env.FIRECRAWL_API_KEY,hunter:!!process.env.HUNTER_API_KEY},leadCount:leads.size,persistence:'json'});
  if(req.method==='POST'&&url.pathname==='/api/search'){
   const b=await readBody(req);const sector=safe(b.sector)||'B2B';const city=safe(b.city)||'Türkiye';const role=safe(b.role)||'Genel Müdür OR Satın Alma Müdürü OR İnsan Kaynakları Direktörü';
   const q=safe(b.query)||(`Türkiye ${city} ${sector} şirketleri ${role} kurumsal iletişim`);
   return json(res,200,{query:q,...await firecrawlSearch(q,Math.min(Math.max(Number(b.limit)||10,1),25))});
  }
  if(req.method==='POST'&&url.pathname==='/api/enrich'){
   const b=await readBody(req);let domain=safe(b.domain).replace(/^https?:\\/\\//i,'').split('/')[0].split(':')[0].toLowerCase();
   if(!/^(?=.{3,253}$)[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/.test(domain))return json(res,400,{error:'Geçerli firma alan adı girin (ör. firma.com.tr).'});
   return json(res,200,await hunterDomain(domain));
  }
  if(req.method==='GET'&&url.pathname==='/api/leads')return json(res,200,[...leads.values()]);
  if(req.method==='POST'&&url.pathname==='/api/leads'){
   const b=await readBody(req);const id=safe(b.id)||crypto.randomUUID();const lead={id,company:safe(b.company),website:safe(b.website),sector:safe(b.sector),person:safe(b.person),title:safe(b.title),linkedin:safe(b.linkedin),email:safe(b.email),phone:safe(b.phone),source:safe(b.source),verification:safe(b.verification)||'Doğrulanmadı',notes:safe(b.notes),createdAt:b.createdAt||new Date().toISOString(),updatedAt:new Date().toISOString()};
   if(!lead.company)return json(res,400,{error:'Firma adı zorunludur.'});leads.set(id,lead);persist();return json(res,200,lead);
  }
  if(req.method==='DELETE'&&url.pathname.startsWith('/api/leads/')){leads.delete(decodeURIComponent(url.pathname.split('/').pop()));persist();return json(res,200,{ok:true});}
  if(req.method==='GET'&&url.pathname==='/api/export.csv'){
   const cols=['company','website','sector','person','title','linkedin','email','phone','source','verification','notes'];const cell=v=>'"'+String(v??'').replace(/"/g,'""')+'"';
   const csv='\uFEFF'+[cols.join(';'),...[...leads.values()].map(r=>cols.map(k=>cell(r[k])).join(';'))].join('\r\n');
   res.writeHead(200,{'content-type':'text/csv; charset=utf-8','content-disposition':'attachment; filename="sorsx-leads.csv"'});return res.end(csv);
  }
  if(req.method==='GET'){
   const rel=decodeURIComponent(url.pathname==='/'?'/index.html':url.pathname);const file=path.resolve(ROOT,'public','.'+rel);
   if(!file.startsWith(path.resolve(ROOT,'public')+path.sep))return json(res,403,{error:'Forbidden'});
   return fs.readFile(file,(e,b)=>{if(e)return json(res,404,{error:'Bulunamadı'});res.writeHead(200,{'content-type':mime[path.extname(file)]||'application/octet-stream'});res.end(b);});
  }
  json(res,404,{error:'Not found'});
 }catch(e){json(res,500,{error:e.message||'Sunucu hatası'});}
});
server.listen(PORT,()=>console.log(`SorsX Lead Finder: http://localhost:${PORT}`));
