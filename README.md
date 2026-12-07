# Al Badr Mobile Store — متجر البدر للجوالات والإكسسوارات

نظام تجاري متكامل لإدارة محل بيع وصيانة الجوالات والإكسسوارات، مبني بقاعدة بيانات علائقية نظيفة تبدأ **فارغة تماماً بدون أي بيانات تجريبية أو وهمية**.

---

## 1. هيكل المشروع

- **التطبيق الحي الكامل (Live Web App)**:
  - الواجهة الأمامية: React + TypeScript + Tailwind CSS (تصميم عربي RTL بألوان الكحلي الداكن والذهبي والأبيض).
  - الخادم وواجهة البرمجة: Node.js + Express (`server.ts`, `server/routes.ts`, `server/db.ts`, `server/security.ts`) مع قاعدة بيانات SQLite علائقية (`./data/al_badr_store.sqlite`) وعمليات ذرية (`Transactions`).
- **حزمة PHP / MySQL / XAMPP الجاهزة للنشر**:
  - `php-mysql-package/database/al_badr_store.sql`: ملف إنشاء قاعدة البيانات `al_badr_store` بترميز `utf8mb4` وكافة المفاتيح والقيود لمنع تكرار `IMEI`.
  - `php-mysql-package/config/env.example.php` و`database.php`: فصل إعدادات التطوير عن الإنتاج مع اتصال `PDO` آمن.
  - `php-mysql-package/src/Security.php` و`public/api.php`: تطبيق التشفير، CSRF، الصلاحيات، Rate Limiting، التحقق من الملفات، وسجلات التدقيق.

---

## 2. التشغيل المحلي السريع (Live App)

```bash
npm install
npm run dev
```

يعمل الخادم على المنفذ `3000`.

---

## 3. تعليمات تشغيل XAMPP وإعداد قاعدة بيانات MySQL (`al_badr_store`)

1. ثبّت **XAMPP** وشغّل خدمتي **Apache** و**MySQL** من لوحة تحكم XAMPP.
2. افتح **phpMyAdmin** عبر المتصفح: `http://localhost/phpmyadmin`.
3. أنشئ قاعدة بيانات جديدة باسم `al_badr_store` بترميز `utf8mb4_unicode_ci` (أو استورد الملف مباشرة).
4. من تبويب **استيراد (Import)** اختر الملف:
   `php-mysql-package/database/al_badr_store.sql`
   ثم اضغط **تنفيذ (Go)**.
5. انسخ ملف الإعدادات النموذجي:
   `php-mysql-package/config/env.example.php` إلى `php-mysql-package/config/env.php`
   وعدّل بيانات الاتصال (`DB_HOST`, `DB_NAME`, `DB_USER`, `DB_PASS`) مع تعيين `APP_ENV => 'development'` محلياً.
6. ضع مجلد `php-mysql-package` داخل `C:\xampp\htdocs\albadr` واجعل مجلد `public` هو نقطة الدخول (DocumentRoot).

---

## 4. إنشاء حساب المالك الأول (First-Run Owner Setup)

يبدأ النظام بقاعدة بيانات أعمال فارغة تماماً (لا منتجات، لا عملاء، لا طلبات، لا فواتير):

1. عند فتح الموقع لأول مرة يظهر شريط ورابط **إعداد المالك**.
2. أدخل اسم المالك، البريد الإلكتروني، رقم الجوال، وكلمة مرور قوية (8 أحرف على الأقل).
3. بمجرد إنشاء أول حساب `OWNER`، يتم إغلاق صفحة الإعداد الأولى نهائياً على مستوى الخادم (`403 Forbidden`).
4. بعد دخول المالك يمكنه:
   - إضافة التصنيفات والشركات والمنتجات الحقيقية.
   - تسجيل أرقام `IMEI` الفريدة لكل جوال.
   - إنشاء حسابات `MANAGER` و`EMPLOYEE` وتحديد صلاحيات كل موظف بدقة.
   - ضبط روابط التواصل الاجتماعي وبيانات التحويل البنكي من **إعدادات المتجر**.

---

## 5. النشر على استضافة الإنتاج (Production Hosting)

1. أنشئ قاعدة بيانات MySQL على الاستضافة واستورد `php-mysql-package/database/al_badr_store.sql`.
2. أنشئ ملف `config/env.php` ببيانات قاعدة بيانات الإنتاج واضبط:
   `'APP_ENV' => 'production'`
   مع تفعيل **HTTPS (SSL/TLS)** لضمان عمل الكوكيز الآمنة (`Secure; HttpOnly; SameSite=Strict`) وحماية كلمات المرور وإيصالات التحويل.
3. تأكد من أن مجلد `storage/uploads/receipts` غير قابل لتنفيذ ملفات PHP أو الوصول المباشر من الويب؛ يتم عرض الإيصالات عبر مسار محمي بالصلاحيات فقط.
4. لتشغيل نسخة Node.js في الإنتاج:
   ```bash
   npm run build
   npm start
   ```

---

## 6. النسخ الاحتياطي والاستعادة (Backup & Restore)

### النسخ الاحتياطي لقاعدة MySQL:
```bash
mysqldump -u DB_USER -p --single-transaction --routines --triggers al_badr_store > al_badr_backup_$(date +%F).sql
```

### الاستعادة من نسخة احتياطية:
```bash
mysql -u DB_USER -p al_badr_store < al_badr_backup_YYYY-MM-DD.sql
```

### عبر phpMyAdmin:
- **النسخ الاحتياطي**: اختر قاعدة `al_badr_store` ← تبويب **تصدير (Export)** ← صيغة `SQL` ← تنفيذ.
- **الاستعادة**: اختر قاعدة `al_badr_store` ← تبويب **استيراد (Import)** ← اختر ملف `.sql` ← تنفيذ.
