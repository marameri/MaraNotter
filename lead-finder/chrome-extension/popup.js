const $=id=>document.getElementById(id);
const status=s=>$('status').textContent=s;
function readVisibleProfile(){
 const vis=el=>{if(!el)return false;const r=el.getBoundingClientRect(),s=getComputedStyle(el);return r.width>0&&r.height>0&&s.visibility!=='hidden'&&s.display!=='none'};
 const main=document.querySelector('main')||document.body;
 const name=[...main.querySelectorAll('h1')].find(vis)?.innerText?.trim()||'';
 const headline=[...main.querySelectorAll('.text-body-medium, .pv-text-details__left-panel .text-body-medium')].find(vis)?.innerText?.trim()||'';
 const company=[...main.querySelectorAll('a[href*="/company/"]')].filter(vis).map(a=>a.innerText.trim()).find(Boolean)||'';
 const dialogs=[...document.querySelectorAll('[role="dialog"]')].filter(vis);
 const contactText=dialogs.map(d=>d.innerText||'').join('\n');
 const email=contactText.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)?.[0]||'';
 let phone=[...document.querySelectorAll('a[href^="tel:"]')].filter(vis)[0]?.getAttribute('href').replace(/^tel:/i,'').trim()||'';
 if(!phone)phone=contactText.match(/(?:\+?\d[\d\s().-]{7,}\d)/)?.[0]?.trim()||'';
 return {name,headline,company,email,phone,url:location.href.split('?')[0]};
}
(async()=>{
 try{
  const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
  if(!tab?.url?.startsWith('https://www.linkedin.com/in/')){status('Önce LinkedIn üzerinde tek bir kişi profili aç.');$('save').disabled=true;return}
  const [res]=await chrome.scripting.executeScript({target:{tabId:tab.id},func:readVisibleProfile});
  const p=res.result||{};
  $('person').value=p.name||'';$('title').value=p.headline||'';$('company').value=p.company||'';
  $('email').value=p.email||'';$('phone').value=p.phone||'';$('linkedin').value=p.url||tab.url;
  status(!p.email&&!p.phone?'Profil okundu. İletişim bilgileri görünmüyorsa LinkedIn’de kendin açıp eklentiyi yeniden çalıştır.':'Görünür bilgiler hazır. Kaydetmeden önce kontrol et.');
 }catch(e){status('Profil okunamadı: '+e.message)}
})();
$('save').onclick=async()=>{
 const b=$('save');b.disabled=true;status('SorsX listesine kaydediliyor…');
 try{
  const payload={company:$('company').value.trim(),person:$('person').value.trim(),title:$('title').value.trim(),email:$('email').value.trim(),phone:$('phone').value.trim(),linkedin:$('linkedin').value.trim(),source:'LinkedIn profilinde kullanıcı tarafından açılan görünür sayfa',sector:'LinkedIn adayı',verification:($('email').value||$('phone').value)?'LinkedIn üzerinde görünür — kullanıcı kontrolü gerekli':'Doğrulanmadı',notes:'Chrome eklentisi ile tek profil, kullanıcı tıklamasıyla aktarıldı.'};
  if(!payload.company){status('Firma adı zorunlu. Lütfen firma alanını doldur.');b.disabled=false;return}
  const r=await fetch('http://127.0.0.1:4177/api/leads',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
  const d=await r.json();if(!r.ok)throw new Error(d.error||'Kayıt başarısız');
  status('Kaydedildi! SorsX müşteri listesinde görebilirsin.');
 }catch(e){status('Hata: '+e.message+' • SorsX uygulamasının açık olduğunu kontrol et.')}
 finally{b.disabled=false}
};
