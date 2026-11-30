# SorsX Lead Finder (OpenLeads integration)

MaraNotter deposundaki lead-finder klasöründe bağımsız çalışan yerel Node.js arayüzüdür. Ana MaraNotter uygulamasının kaynak dosyalarına dokunmaz.

## Kullanılan açık kaynak motoru

- OpenLeads 5.6.1 — https://github.com/Samyrrrrrr990/openleads
- Lisans: AGPL-3.0-or-later. OpenLeads ayrı bir yerel Python bileşeni olarak çağrılır. OpenLeads kaynak kodunu kapalı bir ürüne gömmeyin. Şirket içi kullanım ve değiştirilmiş sürümlerin dağıtımı için lisans koşullarını okuyun.
- Ücretsiz açık kaynaklar: OpenStreetMap / Overpass, Wikidata ve şirketlerin kendi herkese açık web siteleri. Firecrawl, Hunter veya ücretli arama API anahtarı gerekmez.

## Windows kurulumu

Python 3.8+ ve Node.js 20+ gerekir.

    python -m pip install --user "openleads[all]"

.env dosyasını oluşturun (örnek dosyayı kopyalayın) ve gerekirse Python yolunu ayarlayın:

    PORT=4177
    OPENLEADS_PYTHON=C:\Users\<kullanıcı>\AppData\Local\Programs\Python\Python312\python.exe
    APP_PASSWORD=

Masaüstündeki Start-SorsX.bat dosyasını çalıştırın. Tarayıcı: http://localhost:4177

## Neler yapar?

- Türkiye geneli için Wikidata'da sektör + ülke filtresiyle şirket arar.
- Şehir bazında OpenStreetMap kayıtlarından işletme, web sitesi ve varsa yayımlanmış telefon/e-posta bilgilerini bulur.
- Şirket web sitelerinin ekip/yönetim sayfalarında herkese açık kişi ve unvanları arar.
- Şirket alan adında yayımlanmış e-postaları çıkarır; kişi adı verilirse olası iş e-postasını ayrıca etiketler.
- Kişi/şirket kayıtlarını yerel JSON dosyasına yazar ve Excel uyumlu CSV dışa aktarır.
- E-posta göndermez; iletişim taslakları ve gönderim için kullanıcı onayı ayrı bir sonraki aşama olarak kalır.

## API

- GET /api/health
- POST /api/search — {sector, city, role, query, limit}
- POST /api/enrich — {domain, person?}
- GET /api/leads
- POST /api/leads
- DELETE /api/leads/:id
- GET /api/export.csv

## Sınırlar

- Açık kaynaklar ücretsizdir ancak sınırsız veya kesintisiz değildir; Overpass gibi herkese açık servisler yoğunluk nedeniyle yavaşlayabilir veya geçici hata verebilir.
- Wikidata kapsamı şirketlerin orada kayıtlı olmasına ve sektör/ülke alanlarının doğru işaretlenmesine bağlıdır. OpenStreetMap kapsamı şehir ve işletme kategorisine göre değişir.
- Her şirkette karar verici, doğrudan e-posta veya LinkedIn URL bulunmaz. Bulunamayan alanlar boş bırakılır; tahmin edilen e-postalar doğrulanmış olarak gösterilmez.
- LinkedIn'in özel alanlarına, oturum arkasındaki verilere veya tüm üye veritabanına erişim yoktur. Profil bağlantıları yalnızca herkese açık/izinli kaynaklardan alınır.
- Kişi iletişim verileri kişisel veri olabilir. KVKK, İYS ve ilgili iletişim mevzuatına uygun hukuki dayanak, aydınlatma, saklama/silme ve ret listesi süreçleri gerekir.
- OpenLeads AGPL-3.0-or-later lisanslıdır. Şirket içi kullanım ve kaynak kodunu dağıtma/servis olarak sunma durumları için lisans metnini inceleyin.

Kayıtlar data/leads.json içinde yerel olarak saklanır. Üretim ortamı için ayrıca kimlik doğrulama, veritabanı, yedekleme, erişim kontrolleri ve audit log gerekir.

[executed on device: DESKTOP-EABMJVJ (e3a3e5b1-07e1-4735-80c1-80ecbf10261f)]