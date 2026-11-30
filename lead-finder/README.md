# SorsX Lead Finder (MVP 0.2)

MaraNotter deposundaki `lead-finder/` klasöründe bağımsız çalışan Node.js modülüdür. Ana MaraNotter ses/not uygulamasının kaynak dosyalarına dokunmaz.

## Kurulum

Node.js 20+ gerekir.

```bash
cd lead-finder
cp .env.example .env
```

`.env` dosyasını düzenleyin. Ardından ortam değişkenlerini yükleyip başlatın:

**macOS / Linux**
```bash
set -a; source .env; set +a
npm start
```

**Windows PowerShell**
```powershell
$env:FIRECRAWL_API_KEY="..."
$env:HUNTER_API_KEY="..."
$env:APP_PASSWORD="uzun-rastgele-parola"
npm start
```

Tarayıcı: http://localhost:4177

## Sağlayıcılar

- **Firecrawl Search**: şirket araması için `FIRECRAWL_API_KEY` gerekir.
- **Hunter.io Domain Search**: kurumsal e-posta araştırması için `HUNTER_API_KEY` gerekir.
- **APP_PASSWORD**: isteğe bağlı API Bearer koruması. Bu basit koruma, internet üzerinde üretim kullanımı için tek başına yeterli değildir.

Anahtarlar sunucu ortamında tutulur; tarayıcıya gönderilmez. Anahtarları GitHub'a commit etmeyin.

## Bu sürümde olanlar

- Sektör, şehir, hedef unvan ve serbest ifadeyle şirket arama.
- Arama sonuçlarını kaynak URL'siyle forma aktarma.
- Firma, karar verici, LinkedIn profil bağlantısı ve iş iletişim alanlarını elle kaydetme.
- Domain üzerinden Hunter.io ile kurumsal e-posta bulma.
- Bulunan e-postayı forma aktarma; sağlayıcının doğrulama etiketini gösterme.
- Kayıtları yerel JSON dosyasına yazma (`data/leads.json`).
- Excel'de açılabilen UTF-8 CSV dışa aktarma ve kayıt silme.

## API

- `GET /api/health`
- `POST /api/search` — `{sector, city, role, query, limit}`
- `POST /api/enrich` — `{domain}`
- `GET /api/leads`
- `POST /api/leads`
- `DELETE /api/leads/:id`
- `GET /api/export.csv`

## Önemli sınırlar ve sonraki geliştirmeler

- Bu uygulama LinkedIn'in özel alanlarına veya tüm üye verilerine erişmez. LinkedIn profil URL'leri yalnızca izinli/resmî kaynaklar veya kullanıcı tarafından girilen bağlantılar üzerinden kullanılmalıdır. Oturum çerezi, şifre toplama, kısıt aşma veya izinsiz scraping yoktur.
- Firecrawl araması genel web sonuçları sunar; bu sürümde yapılandırılmış, garantili kişi/karar verici veri tabanı eşleştirmesi bulunmaz. Kişi adları ve görevleri kaynaklardan ayrıca doğrulanmalıdır.
- Hunter sonuçları sağlayıcının döndürdüğü iş e-postası kayıtlarıdır; teslim edilebilirlik veya iletişim izni garantisi değildir. Doğrulama durumunu aynen değerlendirin.
- E-posta gönderme özelliği henüz yoktur. İleride SorsX'in verdiği şablonla taslak oluşturulacak; alıcı, içerik ve uygunluk kontrollerinden sonra kullanıcı onayı olmadan gönderim yapılmayacaktır.
- Kişi iletişim verileri kişisel veri olabilir. KVKK, İYS ve ilgili pazarlama/iletişim mevzuatına uygun hukuki dayanak, aydınlatma, saklama/silme ve ret listesi süreçleri kurulmalıdır.
- JSON dosyası küçük, tek kullanıcılı yerel deneme içindir. Çok kullanıcılı/üretim ortamından önce PostgreSQL/Supabase, oturum yönetimi, rol tabanlı yetki, audit log, yedekleme, rate limit, HTTPS ve güvenli dağıtım eklenmelidir.

Bu sürüm temel MVP'dir; API anahtarları olmadan gerçek sağlayıcı aramaları çalışmaz. Canlı sağlayıcı anahtarları eklenmeden ve uçtan uca test edilmeden üretime hazır kabul edilmemelidir.
