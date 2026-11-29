# Выкладка на Namecheap (shared hosting, cPanel)

Сайт — статический фронтенд (React, папка `dist/`) + PHP API (папка `backend/`) + база MySQL.
Всё живёт на одном домене:

```
public_html/            ← содержимое dist/ (сайт)
public_html/api/        ← содержимое backend/ (API, загрузки)
```

Админка: `https://ваш-домен/admin`.

## 1. PHP

cPanel → **Select PHP Version**:

- версия **8.1 или новее**;
- включены расширения `pdo_mysql`, `fileinfo`, `mbstring`;
- во вкладке **Options**: `upload_max_filesize = 100M`, `post_max_size = 110M`
  (в `backend/.user.ini` это уже прописано, но не на всех тарифах он подхватывается).

## 2. База данных

cPanel → **MySQL Databases**:

1. Создай базу, например `gallery` (полное имя будет `cpaneluser_gallery`).
2. Создай пользователя с длинным паролем.
3. **Add User To Database** → права **ALL PRIVILEGES**.

Таблицы создадутся сами при первом запросе к API. Если хочется вручную — импортируй
`backend/schema/mysql.sql` через phpMyAdmin.

## 3. Сборка и загрузка файлов

Локально:

```powershell
npm.cmd run build
```

Через cPanel → **File Manager** (или FTP):

- всё из `dist/` → в `public_html/`, включая скрытый `.htaccess` — без него адрес `/admin`
  (и обновление страницы на нём) будет отдавать 404;
- всё из `backend/` → в `public_html/api/`, **кроме** `dev/`, `dev-router.php`, `data/app.sqlite`
  и содержимого `uploads/` (саму папку `uploads/` с её `.htaccess` — загрузить).
  Скрытые файлы `.htaccess` и `.user.ini` тоже нужны — в File Manager включи «Show Hidden Files».

## 4. Конфиг

В `public_html/api/` скопируй `config.example.php` в `config.php` и впиши:

```php
'db' => [
    'dsn'  => 'mysql:host=localhost;dbname=cpaneluser_gallery;charset=utf8mb4',
    'user' => 'cpaneluser_gallery',
    'pass' => 'пароль пользователя базы',
],
'setup_token' => 'длинная-случайная-строка',
```

Проверка: `https://ваш-домен/api/cards` должен вернуть `[]`.

### Почта (код «Забыли пароль?»)

1. cPanel → **Email Accounts** → создай ящик, например `no-reply@ваш-домен`.
2. У ящика нажми **Connect Devices** — там сервер и порт для исходящей почты (SMTP).
3. В `config.php`:

```php
'mail' => [
    'transport' => 'smtp',
    'from' => 'no-reply@ваш-домен',
    'from_name' => 'Sophie Roman',
    'host' => 'mail.ваш-домен',
    'port' => 465,
    'secure' => 'ssl',
    'user' => 'no-reply@ваш-домен',
    'pass' => 'пароль ящика',
],
```

Чтобы письма не уходили в спам, в cPanel → **Email Deliverability** включи SPF и DKIM для домена.
Проверка: на странице входа нажми «Забыли пароль?» — код должен прийти на почту администратора.

### Google reCAPTCHA

1. Открой https://www.google.com/recaptcha/admin → **Create**.
2. Тип — **reCAPTCHA v2 → «Я не робот» (флажок)**, домен — твой домен (без https://).
3. Скопируй ключи в `config.php`:

```php
'recaptcha' => [
    'site_key' => 'ключ сайта',
    'secret' => 'секретный ключ',
],
```

Тестовые ключи Google из `config.example.php` на боевом сайте не используй — с ними капча пропускает всех.

## 5. Администратор

Вариант А — cPanel → **Terminal**:

```bash
cd ~/public_html/api
php bin/create-admin.php sophie 'надёжный-пароль' почта-админа@example.com
```

Третий параметр — почта, на которую придёт код «Забыли пароль?». Сменить её потом:
`php bin/set-email.php sophie новая@почта`.

Вариант Б — без терминала, один раз, пока в базе нет ни одного админа:

```powershell
curl.exe -X POST https://ваш-домен/api/setup -H "Content-Type: application/json" -d '{\"token\":\"длинная-случайная-строка\",\"username\":\"sophie\",\"password\":\"надёжный-пароль\",\"email\":\"почта-админа@example.com\"}'
```

После этого **очисти `setup_token`** в `config.php`.

## 6. Перенос текущих 15 проектов (по желанию)

Можно завести карточки вручную в админке. Или залить те же, что на сайте сейчас:

1. Загрузи папку `src/assets/projects/` в `public_html/src/assets/projects/`.
2. В Terminal: `cd ~/public_html/api && php bin/seed.php`
3. Удали `public_html/src/` — она больше не нужна.

## 7. HTTPS

cPanel → **SSL/TLS Status** → включи AutoSSL для домена. Чтобы всегда открывался https,
добавь сразу после `RewriteEngine On` в `public_html/.htaccess`:

```apache
RewriteEngine On
RewriteCond %{HTTPS} off
RewriteRule ^ https://%{HTTP_HOST}%{REQUEST_URI} [L,R=301]
```

## Кеширование (уже настроено)

- Файлы сборки (`/assets/…`) — в кеше браузера на год: в имени хеш, после обновления сайта имена меняются.
- `index.html` всегда перепроверяется — посетители сразу получают новую версию после выкладки.
- Загруженные фото и видео (`/api/uploads/…`) — на год: имена случайные и не перезаписываются.
- Список работ (`/api/cards`) отдаётся с `ETag`: если ничего не менялось, браузер получает короткий ответ 304.
- На сайте работы показываются сразу из кеша прошлого визита, свежий список подтягивается фоном.
- Текстовые файлы сжимаются gzip (`mod_deflate`).

Проверка после выкладки: DevTools → Network → файл из `/assets/` должен иметь
`Cache-Control: public, max-age=31536000, immutable`, а повторный запрос `/api/cards` — статус 304.

## Обновление сайта

Пересобери (`npm.cmd run build`) и перезалей только содержимое `dist/` в `public_html/`.
Если менялся бэкенд — перезалей `backend/src`, `backend/index.php` и т.п.
**Не трогай** `public_html/api/config.php` и `public_html/api/uploads/` — там настройки и загруженные работы.

## Бэкап

- База: cPanel → **Backup** или phpMyAdmin → Export.
- Файлы работ: папка `public_html/api/uploads/`.

## Безопасность — что уже настроено и что проверить после выкладки

Уже в коде:

- вход: пароль хранится как bcrypt-хеш, 5 неверных попыток → пауза 15 минут, капча Google;
- сессия: cookie `httpOnly` + `SameSite=Lax` (+ `Secure` на https), выход после 12 часов бездействия
  и через 7 дней в любом случае; смена пароля завершает все старые сессии;
- все изменения в админке требуют CSRF-токен; SQL — только подготовленные запросы;
- загрузки: тип проверяется по содержимому файла, имя генерирует сервер, скрипты в `uploads/` не выполняются,
  у файлов `nosniff` и «песочница»;
- заголовки: CSP, `X-Frame-Options`, `nosniff`, `Referrer-Policy` (в `public_html/.htaccess` и в API);
- служебные файлы (`config.php`, `src/`, `bin/`, `data/`) снаружи закрыты.

После выкладки проверь:

1. `https://ваш-домен/api/config.php` и `https://ваш-домен/api/src/Db.php` → **403**.
2. В DevTools → Network у главной страницы есть заголовок `Content-Security-Policy`
   (если нет — на хостинге выключен `mod_headers`, напиши в поддержку Namecheap).
3. В консоли браузера на сайте и в админке нет ошибок «Content Security Policy».
4. Когда сайт стабильно открывается по https — раскомментируй `Strict-Transport-Security` в `public_html/.htaccess`.
5. В `config.php` очищен `setup_token`, стоят **свои** ключи reCAPTCHA (не тестовые).

Проверить CSP локально до выкладки: `npm.cmd run build`, затем `npm.cmd run preview` (при запущенном `npm.cmd run api`)
и открыть http://localhost:4173.

## Демо-копия на поддомене (demo.ваш-домен)

Отдельная копия сайта для показа заказчику: своя база, свои загрузки, свой админ. Код и сборка — те же,
отличается только `config.php`. Данные каждую ночь возвращаются к исходным 15 работам.

### 1. Поддомен

cPanel → **Domains** (или **Subdomains**) → создай `demo.ваш-домен`. cPanel покажет его папку,
например `~/demo.ваш-домен/`. AutoSSL выдаст сертификат и ему (проверь в **SSL/TLS Status**).

### 2. Отдельная база

cPanel → **MySQL Databases** → база `cpaneluser_demo` + свой пользователь (ALL PRIVILEGES).
Боевую базу демо не трогает.

### 3. Файлы

Та же сборка, что и для основного сайта (`npm.cmd run build`):

- всё из `dist/` (включая `.htaccess`) → `~/demo.ваш-домен/`;
- всё из `backend/` → `~/demo.ваш-домен/api/` (как в пункте 3 основной инструкции);
- папку с исходными фото `src/assets/projects/` → **вне веб-папки**, например `~/demo-seed/projects/`.

### 4. Конфиг демо

В `~/demo.ваш-домен/api/` создай `config.php` из `config.example.php`:

```php
'db' => [
    'dsn'  => 'mysql:host=localhost;dbname=cpaneluser_demo;charset=utf8mb4',
    'user' => 'cpaneluser_demo',
    'pass' => 'пароль пользователя демо-базы',
],
'demo' => [
    'enabled' => true,
    // Покажется на форме входа — удобно дать заказчику логин сразу:
    'login_hint' => "Demo access — username: demo, password: ваш-демо-пароль",
],
'recaptcha' => [ 'site_key' => '…', 'secret' => '…' ],  // в консоли reCAPTCHA добавь домен demo.ваш-домен
'mail' => [ … ],                                          // можно тот же ящик, что у основного сайта
```

С `demo.enabled = true` в админке видна плашка **Demo** и разрешён сброс данных.
Поисковики демо не индексируют — это делает `.htaccess` для любого поддомена `demo.*`.

### 5. Админ и данные

cPanel → **Terminal**:

```bash
cd ~/demo.ваш-домен/api
php bin/create-admin.php demo 'ваш-демо-пароль' почта-для-сброса@example.com
php bin/seed.php --assets=$HOME/demo-seed/projects
```

### 6. Ночной сброс

cPanel → **Cron Jobs** → «Once Per Day» (например, в 04:00), команда:

```bash
php $HOME/demo.ваш-домен/api/bin/seed.php --reset --assets=$HOME/demo-seed/projects >/dev/null 2>&1
```

Всё, что накликали за день (новые карточки, загрузки, порядок), удаляется и заменяется исходными работами.
Сброс сработает **только** там, где `demo.enabled = true`, — на боевом сайте команда откажется что-либо удалять.

Если в cron нужна конкретная версия PHP, путь к ней видно в cPanel → **Select PHP Version**
(например, `/opt/alt/php83/usr/bin/php` вместо `php`).

### По желанию: пароль на всё демо

cPanel → **Directory Privacy** → папка `~/demo.ваш-домен` → «Password protect». Браузер спросит логин
ещё до открытия сайта — демо увидит только тот, кому ты дашь этот пароль.
