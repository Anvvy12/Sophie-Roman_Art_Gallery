# Sophie Roman — портфолио

Pinterest-сетка проектов художницы: основное фото или видео на карточке, при наведении листаются
дополнительные фото, GIF и видео. Карточки ведутся через админку.

- **Фронтенд:** React + Vite + TypeScript (`src/`), админка — `src/admin/`, открывается по `/admin`.
- **Бэкенд:** PHP 8.1+ без фреймворков (`backend/`), база — MySQL на хостинге, SQLite локально.
- **Выкладка на Namecheap:** см. [DEPLOY.md](DEPLOY.md).

## Локальный запуск

Нужны Node.js и PHP 8.1+ (`winget install PHP.PHP.8.4`). MySQL локально не нужен.

```powershell
npm.cmd install
npm.cmd run api:seed                       # залить 15 текущих проектов в локальную базу
npm.cmd run api:admin -- admin пароль123   # создать админа
```

Дальше в двух терминалах:

```powershell
npm.cmd run api   # PHP API на http://127.0.0.1:8000
```

```powershell
npm.cmd run dev   # сайт на http://localhost:3000, админка — http://localhost:3000/admin
```

Vite проксирует `/api` на PHP, поэтому локально всё работает на одном адресе, как на хостинге.

## API

Все маршруты описаны в шапке [backend/index.php](backend/index.php). Изменяющие запросы требуют
входа и заголовка `X-CSRF-Token` (токен приходит в ответе `/auth/login` и `/auth/me`).

## Фото проектов

`scripts/import_assets.py` собирает фото из выгрузки Google Drive в `src/assets/projects/`
(WebP, сжатое видео). `backend/bin/seed.php` заливает их в базу.

## GitHub Pages (демо без сервера)

Сайт на GitHub Pages собирается в демо-режиме: вместо PHP API работает имитация в браузере с теми же 15 проектами.
Вход в админку — `demo` / `demo1234` (подсказка есть на форме). Изменения живут во вкладке и сбрасываются
при перезагрузке. В обычную сборку для хостинга (`npm run build`) демо-код и фото не попадают.

```powershell
npm.cmd run deploy   # собрать в демо-режиме и выложить на GitHub Pages (ветка gh-pages целиком заменяется)
```

Сайт: https://anvvy12.github.io/Sophie-Roman_Art_Gallery/ · админка: https://anvvy12.github.io/Sophie-Roman_Art_Gallery/admin
