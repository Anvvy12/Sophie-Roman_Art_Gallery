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

## 5. Администратор

Вариант А — cPanel → **Terminal**:

```bash
cd ~/public_html/api
php bin/create-admin.php sophie 'надёжный-пароль'
```

Вариант Б — без терминала, один раз, пока в базе нет ни одного админа:

```powershell
curl.exe -X POST https://ваш-домен/api/setup -H "Content-Type: application/json" -d '{\"token\":\"длинная-случайная-строка\",\"username\":\"sophie\",\"password\":\"надёжный-пароль\"}'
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

## Обновление сайта

Пересобери (`npm.cmd run build`) и перезалей только содержимое `dist/` в `public_html/`.
Если менялся бэкенд — перезалей `backend/src`, `backend/index.php` и т.п.
**Не трогай** `public_html/api/config.php` и `public_html/api/uploads/` — там настройки и загруженные работы.

## Бэкап

- База: cPanel → **Backup** или phpMyAdmin → Export.
- Файлы работ: папка `public_html/api/uploads/`.
