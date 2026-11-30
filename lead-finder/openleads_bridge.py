"""Local OpenLeads bridge: JSON stdin -> JSON stdout."""
from __future__ import annotations
import json, re, sys, unicodedata
from concurrent.futures import ThreadPoolExecutor, as_completed
from openleads.models import Query
from openleads.sources import get_registry
from openleads import _concurrency

SECTORS = {
    "insaat": ("construction industry", "construction companies"),
    "imalat": ("manufacturing industry", "factory"),
    "lojistik": ("logistics industry", "logistics companies"),
    "teknoloji": ("information technology industry", "IT companies"),
    "enerji": ("energy industry", "energy companies"),
    "otomotiv": ("automotive industry", "car dealerships"),
    "gida": ("food industry", "food manufacturers"),
    "saglik": ("healthcare industry", "clinics"),
    "diger b2b": ("business industry", "business companies"),
}
HINTS = {
    "insaat": ["insaat","construction","proje","yapi","taahhut","mimarlik","muhendislik","izolasyon"],
    "imalat": ["sanayi","imalat","uretim","fabrika","factory","metal","plastik","tekstil","makina","kimya"],
    "lojistik": ["lojistik","logistics","nakliye","tasimacilik","transport","kargo","depo","warehouse"],
    "teknoloji": ["yazilim","teknoloji","software","bilisim","it ","digital","siber","bulut"],
    "enerji": ["enerji","energy","elektrik","solar","gunes","power"],
    "otomotiv": ["otomotiv","automotive","oto","motor","arac","vehicle"],
    "gida": ["gida","food","icecek","meşrubat","tarim","tarim"],
    "saglik": ["saglik","health","medikal","klinik","medical"],
    "diger b2b": [],
}
def clean(v,n=300): return str(v or "").strip()[:n]
def norm(v):
    v=v.lower().replace("ı","i")
    return "".join(c for c in unicodedata.normalize("NFKD",v) if not unicodedata.combining(c))

def as_result(e, people=None, sector=""):
    x,links=e.extra or {},e.links or {}
    socials=x.get("socials") or {}
    return {
        "title":e.organization or e.domain,"company":e.organization or e.domain,
        "url":e.website or ("https://"+e.domain if e.domain else ""),
        "description":" • ".join(v for v in [
            e.title,e.location,x.get("address",""),
            ("Kategori: "+str(x.get("category"))) if x.get("category") else ""
        ] if v),
        "sector":sector,"person":"","position":"","people":people or [],
        "email":x.get("public_email",""),"phone":links.get("phone",""),
        "linkedin":socials.get("linkedin","") or links.get("linkedin",""),
        "source":"OpenLeads / "+("OpenStreetMap" if e.source=="local" else "Wikidata"),
        "sourceUrl":links.get("wikidata","") or e.website or "",
        "verification":"Kaynakta yayınlanmış" if x.get("public_email") else "Doğrulanmadı",
        "domain":e.domain,
    }

def relevant(e, sector_key):
    extra=e.extra or {}
    category=norm(extra.get("category",""))
    if category not in ("company","business","office"):
        return True
    name=norm(e.organization or "")
    hints=HINTS.get(sector_key,[])
    return not hints or any(h in name for h in hints)

def search(p):
    sector=clean(p.get("sector"),80) or "Diğer B2B"
    city=clean(p.get("city"),100) or "Türkiye"
    query=clean(p.get("query"),250)
    limit=max(1,min(int(p.get("limit") or 15),20))
    sector_key=norm(sector)
    industry,local_term=SECTORS.get(sector_key,SECTORS["diger b2b"])
    registry=get_registry()
    country_wide=norm(city) in ("turkiye","turkey","tum turkiye","all turkey")
    entities,warnings=[],[]

    if country_wide:
        try:
            q=Query(source="companies",industry=industry,location="Turkey",count=limit,budget=20,discover=False)
            with _concurrency.window(20):
                entities.extend(list(registry["companies"].search(q)))
        except Exception as exc: warnings.append("Wikidata: "+str(exc)[:150])
    else:
        keyword=local_term+((" "+query) if query else "")
        try:
            q=Query(source="local",keyword=keyword,location=city+", Turkey",count=limit,budget=20,discover=False)
            with _concurrency.window(20):
                local_rows=list(registry["local"].search(q))
            entities.extend(e for e in local_rows if relevant(e,sector_key))
        except Exception as exc: warnings.append("OpenStreetMap: "+str(exc)[:150])

    unique={}
    for e in entities:
        key=(e.domain or e.organization or "").lower()
        if key and key not in unique: unique[key]=e
    entities=list(unique.values())[:limit]

    def people_for(e):
        if not e.domain:return e.domain,[]
        try:
            from openleads.discover.people import find_people
            found=find_people(e.domain,timeout=4,limit=5)
            return e.domain,[{"name":clean(a.get("name"),100),"title":clean(a.get("title"),100)}
                             for a in found if a.get("name")]
        except Exception:return e.domain,[]

    people_map={}
    with ThreadPoolExecutor(max_workers=5) as pool:
        futures=[pool.submit(people_for,e) for e in entities[:5]]
        for f in as_completed(futures):
            domain,people=f.result()
            people_map[domain]=people

    results=[as_result(e,people_map.get(e.domain,[]),sector) for e in entities]
    return {
        "results":results,"query":query or f"{sector} şirketleri • {city}",
        "sources":["Wikidata" if country_wide else "OpenStreetMap","company websites"],
        "message":f"{len(results)} şirket bulundu." if results else
                  "Bu aramada açık kaynaklarda eşleşen şirket bulunamadı. Şehir veya arama ifadesini genişletin.",
        "warnings":warnings
    }

def enrich(p):
    domain=clean(p.get("domain"),253).lower()
    domain=re.sub(r"^https?://","",domain).split("/")[0].split(":")[0]
    if not re.fullmatch(r"(?=.{3,253}$)[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+",domain):
        raise ValueError("Geçerli bir firma alan adı girin (ör. firma.com.tr).")
    emails=[]
    try:
        from openleads.emails.groundtruth import harvest_from_site
        for a in harvest_from_site(domain,timeout=8):
            emails.append({"email":a,"firstName":"","lastName":"",
                "position":"Web sitesinde yayımlanmış adres","verification":"Kaynakta yayınlanmış",
                "evidence":"found","confidence":"Yüksek","source":"OpenLeads / şirket web sitesi"})
    except Exception:pass
    person=clean(p.get("person"),120)
    if person:
        try:
            from openleads.api import find_email
            r=find_email(person,domain)
            if r.email and all(x["email"].lower()!=r.email.lower() for x in emails):
                emails.append({"email":r.email,"firstName":person,"lastName":"",
                    "position":"Kişi adına bulunan/oluşturulan iş adresi",
                    "verification":"Tahmini — ayrıca kontrol edilmeli","evidence":"pattern/guess",
                    "confidence":str(r.confidence_pct)+"%","source":"OpenLeads / e-posta örüntüsü",
                    "tier":r.tier,"reasons":r.reasons})
        except Exception:pass
    return {"emails":emails,"message":f"{len(emails)} adres bulundu. Yayımlanmış ve tahmini adresler ayrı etiketlenir."}

def main():
    try:
        p=json.load(sys.stdin)
        a=p.get("action","search")
        out=search(p) if a=="search" else enrich(p) if a=="enrich" else {"error":"Bilinmeyen işlem"}
        print(json.dumps(out,ensure_ascii=False))
    except Exception as e:
        print(json.dumps({"error":str(e)},ensure_ascii=False));sys.exit(1)
if __name__=="__main__":main()

[executed on device: DESKTOP-EABMJVJ (e3a3e5b1-07e1-4735-80c1-80ecbf10261f)]