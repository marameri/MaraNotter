const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');

const ROOT = __dirname;
const DATA_DIR = path.join(ROOT, 'data');
const DATA_FILE = path.join(DATA_DIR, 'leads.json');
const BRIDGE = path.join(ROOT, 'openleads_bridge.py');
const LOCAL_PYTHON = path.join(process.env.LOCALAPPDATA || '', 'Programs', 'Python', 'Python312', 'python.exe');
const PYTHON = process.env.OPENLEADS_PYTHON || (fs.existsSync(LOCAL_PYTHON) ? LOCAL_PYTHON : 'python');
const PORT = Number(process.env.PORT || 4177);
const mime = {'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8'};
fs.mkdirSync(DATA_DIR, {recursive:true});

let leads = new Map();
try {
  const saved = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  leads = new Map(saved.map(x => [x.id, x]));
} catch {}
function persist() {
  const tmp = DATA_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify([...leads.values()], null, 2), 'utf8');
  fs.renameSync(tmp, DATA_FILE);
}
const json = (res, status, data) => {
  res.writeHead(status, {'content-type':'application/json; charset=utf-8','cache-control':'no-store'});
  res.end(JSON.stringify(data));
};
const safe = v => String(v ?? '').trim().slice(0, 500);
const readBody = req => new Promise((resolve, reject) => {
  let s = '';
  req.on('data', c => {
    s += c;
    if (s.length > 1e6) { reject(new Error('İstek çok büyük')); req.destroy(); }
  });
  req.on('end', () => {
    try { resolve(s ? JSON.parse(s) : {}); }
    catch { reject(new Error('Geçersiz JSON')); }
  });
});
function auth(req, res) {
  if (!process.env.APP_PASSWORD) return true;
  const got = (req.headers.authorization || '').replace(/^Bearer /, '');
  const a = Buffer.from(got), b = Buffer.from(process.env.APP_PASSWORD);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    json(res, 401, {error:'Yetkisiz erişim'});
    return false;
  }
  return true;
}
function runBridge(payload, timeoutMs = 120000) {
  return new Promise((resolve, reject) => {
    const child = spawn(PYTHON, [BRIDGE], {windowsHide:true, stdio:['pipe','pipe','pipe']});
    let stdout = '', stderr = '', settled = false;
    const timer = setTimeout(() => {
      child.kill();
      if (!settled) { settled = true; reject(new Error('Araştırma zaman aşımına uğradı. Daha dar bir şehir veya sektör deneyin.')); }
    }, timeoutMs);
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', chunk => { stdout += chunk; });
    child.stderr.on('data', chunk => { stderr += chunk; });
    child.on('error', err => {
      clearTimeout(timer);
      if (!settled) { settled = true; reject(new Error('OpenLeads Python bağlantısı açılamadı: ' + err.message)); }
    });
    child.on('close', code => {
      clearTimeout(timer);
      if (settled) return;
      settled = true;
      try {
        const result = JSON.parse(stdout.trim() || '{}');
        if (code !== 0 || result.error) reject(new Error(result.error || stderr.trim() || 'OpenLeads araştırması başarısız.'));
        else resolve(result);
      } catch (err) {
        reject(new Error('OpenLeads yanıtı okunamadı: ' + (stderr.trim() || err.message)));
      }
    });
    child.stdin.end(JSON.stringify(payload));
  });
}

const server = http.createServer(async (req, res) => {
  const origin = req.headers.origin || '';
  const extensionOrigin = /^chrome-extension:\/\/[a-p]{32}$/.test(origin);
  if (extensionOrigin) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  }
  if (req.method === 'OPTIONS') {
    if (!extensionOrigin) return json(res, 403, {error:'Origin izinli değil'});
    res.writeHead(204); return res.end();
  }
  if (!auth(req, res)) return;
  const url = new URL(req.url, 'http://localhost');
  try {
    if (req.method === 'GET' && url.pathname === '/api/health') {
      const installed = fs.existsSync(BRIDGE) && (PYTHON === 'python' || fs.existsSync(PYTHON));
      return json(res, 200, {
        ok:true, engine:'OpenLeads 5.6.1', installed,
        sources:['OpenStreetMap','Wikidata','company websites'],
        leadCount:leads.size, persistence:'local JSON'
      });
    }
    if (req.method === 'POST' && url.pathname === '/api/search') {
      const b = await readBody(req);
      const result = await runBridge({
        action:'search',
        sector:safe(b.sector) || 'Diğer B2B',
        city:safe(b.city) || 'Türkiye',
        role:safe(b.role),
        query:safe(b.query),
        limit:Math.min(Math.max(Number(b.limit) || 15, 1), 25)
      });
      return json(res, 200, result);
    }
    if (req.method === 'POST' && url.pathname === '/api/enrich') {
      const b = await readBody(req);
      const result = await runBridge({
        action:'enrich', domain:safe(b.domain), person:safe(b.person)
      });
      return json(res, 200, result);
    }
    if (req.method === 'GET' && url.pathname === '/api/leads') return json(res, 200, [...leads.values()]);
    if (req.method === 'POST' && url.pathname === '/api/leads') {
      const b = await readBody(req);
      const id = safe(b.id) || crypto.randomUUID();
      const lead = {
        id, company:safe(b.company), website:safe(b.website), sector:safe(b.sector),
        person:safe(b.person), title:safe(b.title), linkedin:safe(b.linkedin),
        email:safe(b.email), phone:safe(b.phone), source:safe(b.source),
        verification:safe(b.verification) || 'Doğrulanmadı', notes:safe(b.notes),
        createdAt:b.createdAt || new Date().toISOString(), updatedAt:new Date().toISOString()
      };
      if (!lead.company) return json(res, 400, {error:'Firma adı zorunludur.'});
      leads.set(id, lead); persist(); return json(res, 200, lead);
    }
    if (req.method === 'DELETE' && url.pathname.startsWith('/api/leads/')) {
      leads.delete(decodeURIComponent(url.pathname.split('/').pop()));
      persist(); return json(res, 200, {ok:true});
    }
    if (req.method === 'GET' && url.pathname === '/api/export.csv') {
      const cols = ['company','website','sector','person','title','linkedin','email','phone','source','verification','notes'];
      const cell = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
      const csv = '\uFEFF' + [cols.join(';'), ...[...leads.values()].map(r => cols.map(k => cell(r[k])).join(';'))].join('\r\n');
      res.writeHead(200, {'content-type':'text/csv; charset=utf-8','content-disposition':'attachment; filename="sorsx-leads.csv"'});
      return res.end(csv);
    }
    if (req.method === 'GET') {
      const rel = decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname);
      const publicRoot = path.resolve(ROOT, 'public');
      const file = path.resolve(publicRoot, '.' + rel);
      if (!file.startsWith(publicRoot + path.sep)) return json(res, 403, {error:'Forbidden'});
      return fs.readFile(file, (err, data) => {
        if (err) return json(res, 404, {error:'Bulunamadı'});
        res.writeHead(200, {'content-type':mime[path.extname(file)] || 'application/octet-stream'});
        res.end(data);
      });
    }
    return json(res, 404, {error:'Not found'});
  } catch (err) {
    return json(res, 500, {error:err.message || 'Sunucu hatası'});
  }
});
server.listen(PORT, '127.0.0.1', () => console.log('SorsX Lead Finder + OpenLeads: http://localhost:' + PORT));
