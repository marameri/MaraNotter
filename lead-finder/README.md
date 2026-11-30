# SorsX Lead Finder (MVP)

MaraNotter reposuna dokunmadan eklenmiş, bağımsız çalışan bir Node.js web modülüdür. Türkiye'de B2B firma keşfi, kaynak bağlantısı kaydı, karar verici/iletişim alanları ve CSV dışa aktarımı için ilk iskeleti sağlar.

## Çalıştırma

Node.js 20+ gerekir.

```bash
cd lead-finder
cp .env.example .env
# .env içindeki anahtarları doldurun
set -a; source .env; set +a
npm start
```

Windows PowerShell:

```powershell
Copy-Item .env.example .env
# .env dosyasını düzenleyin; ardından değişkenleri oturuma yükleyin veya dotenv benzeri
# bir ortam değişkeni yöneticisi kullanın.
npm start
```

Tarayıcı: http://localhost:4177

## Sağlayıcılar

- **Firecrawl Search**: firma keşfi için `FIRECRAWL_API_KEY` gerekir.
- **Hunter.io Domain Search**: iş e-postası araştırması için `HUNTER_API_KEY` gerekir. API sunucuda hazırdır; sonraki arayüz adımında domain üzerinden zenginleştirme düğmesi eklenecektir.
- `APP_PASSWORD`: isteğe bağlı API Bearer koruması. İnternete açık dağıtımda HTTPS, güçlü kimlik doğrulama, rate limit ve kalıcı veritabanı olmadan yayınlamayın.

## Önemli kapsam sınırları

- LinkedIn hesabına giriş yapıp tüm üye verilerini çekme, özel profil/iletişim alanlarına erişme veya platform kısıtlarını aşma özelliği yoktur. LinkedIn verileri yalnızca izinli/resmî erişim veya kullanıcı tarafından sağlanan profil URL'leri üzerinden işlenmelidir.
- Bu sürümde e-posta gönderimi yoktur. Daha sonra SorsX şablonu, onay ekranı, alıcı uygunluğu/opt-out kontrolü ve yetkili e-posta bağlantısı ile ayrı bir aşama olarak eklenecektir.
- İletişim verileri kişisel veri olabilir. KVKK, İYS ve ilgili pazarlama/iletişim kurallarına uygun hukuki dayanak ve kullanım kontrolü gerekir.
- Kayıtlar şu anda bellekte tutulur; sunucu yeniden başladığında silinir. Üretimden önce PostgreSQL/Supabase, kullanıcı yetkilendirme, audit log, veri saklama/silme politikası eklenmelidir.

## API

- `GET /api/health`
- `POST /api/search` body: `{sector, city, role, query, limit}`
- `POST /api/enrich` body: `{domain}` (Hunter domain search)
- `GET /api/leads`
- `POST /api/leads`
- `DELETE /api/leads/:id`
- `GET /api/export.csv`

Bu, bağımsız modülün ilk MVP temelidir; canlı sağlayıcı anahtarları ve üretim veritabanı kullanıcı tarafından yapılandırılmalıdır.
