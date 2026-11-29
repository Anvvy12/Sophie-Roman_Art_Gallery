<?php
/**
 * Единая точка входа API. На хостинге лежит в public_html/api/, запросы
 * /api/* приходят сюда через .htaccess.
 *
 *   GET    /cards                     публичный список карточек
 *   GET    /auth/config               ключ reCAPTCHA (null — выключена), флаг демо и подсказка для входа
 *   GET    /auth/me                   кто вошёл (+ CSRF-токен)
 *   POST   /auth/login                {username, password, captcha}
 *   POST   /auth/forgot               {login, captcha} — код сброса на почту
 *   POST   /auth/reset                {login, code, password}
 *   POST   /auth/logout
 *   POST   /setup/db                  {password} — мастер настройки: пароль базы в config.php
 *   POST   /setup                     {username, password, email?, token?} — первый админ
 *   POST   /cards                     {title, location?, description?}
 *   PATCH  /cards/{id}                {title?, location?, description?}
 *   DELETE /cards/{id}
 *   PUT    /cards/order               {ids: [...]}
 *   POST   /cards/{id}/media          multipart: file, role=main|secondary, width?, height?
 *   PUT    /cards/{id}/media/order    {ids: [...]} — порядок ховер-галереи
 *   POST   /media/{id}/main           сделать файл основным
 *   DELETE /media/{id}
 */
declare(strict_types=1);

require __DIR__ . '/src/bootstrap.php';

set_exception_handler(function (Throwable $e) {
    if ($e instanceof HttpError) {
        json_response(['error' => $e->getMessage()], $e->status);
    }
    // Без трассировки с аргументами — в аргументах функций могут быть пароли.
    error_log(get_class($e) . ': ' . $e->getMessage() . ' at ' . $e->getFile() . ':' . $e->getLine());
    json_response(['error' => 'Internal server error'], 500);
});

// Заголовки безопасности для всех ответов API.
header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: DENY');
header('Referrer-Policy: no-referrer');
header('X-Robots-Tag: noindex, nofollow');
header("Content-Security-Policy: default-src 'none'; frame-ancestors 'none'");

apply_cors();
$method = $_SERVER['REQUEST_METHOD'];
if ($method === 'OPTIONS') {
    http_response_code(204);
    exit;
}

// Путь запроса относительно папки API (работает и в /api/, и в корне).
$base = rtrim(str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'])), '/');
$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH) ?: '/';
if ($base !== '' && str_starts_with($path, $base)) {
    $path = substr($path, strlen($base));
}
$path = '/' . trim($path, '/');

$routes = [
    // Публичный список — с ETag: при неизменных данных браузер получает короткий 304.
    ['GET', '#^/cards$#', fn () => Cards::list(), 'cache'],

    ['GET', '#^/auth/config$#', fn () => [
        'recaptchaSiteKey' => Captcha::siteKey(),
        'demo' => !empty(config()['demo']['enabled']),
        'loginHint' => (string) (config()['demo']['login_hint'] ?? ''),
        // Нужна ли первая настройка: пароль базы и/или первый админ.
        'setup' => Setup::state(),
    ]],
    ['POST', '#^/setup/db$#', function () {
        Setup::saveDbPassword((string) (read_json()['password'] ?? ''));
        return ['ok' => true];
    }],
    ['GET', '#^/auth/me$#', fn () => Auth::session()],
    ['POST', '#^/auth/login$#', function () {
        $data = read_json();
        Captcha::verify($data['captcha'] ?? null);
        return Auth::login(
            str_field($data, 'username', 100, true),
            (string) ($data['password'] ?? ''),
        );
    }],
    ['POST', '#^/auth/forgot$#', function () {
        $data = read_json();
        Captcha::verify($data['captcha'] ?? null);
        PasswordReset::request(str_field($data, 'login', 255, true));
        return ['message' => PasswordReset::SENT];
    }],
    ['POST', '#^/auth/reset$#', function () {
        $data = read_json();
        PasswordReset::confirm(
            str_field($data, 'login', 255, true),
            str_field($data, 'code', 20, true),
            (string) ($data['password'] ?? ''),
        );
        return ['ok' => true];
    }],
    ['POST', '#^/auth/logout$#', function () {
        Auth::logout();
        return ['ok' => true];
    }],
    ['POST', '#^/setup$#', function () {
        Setup::createAdmin(read_json());
        return ['ok' => true];
    }],

    ['PUT', '#^/cards/order$#', fn () => Cards::reorder(id_list(read_json(), 'ids')), 'admin'],
    ['POST', '#^/cards$#', fn () => Cards::create(read_json()), 'admin'],
    ['PATCH', '#^/cards/(\d+)$#', fn ($id) => Cards::update($id, read_json()), 'admin'],
    ['DELETE', '#^/cards/(\d+)$#', function ($id) {
        Cards::delete($id);
        return ['ok' => true];
    }, 'admin'],

    ['POST', '#^/cards/(\d+)/media$#', function ($id) {
        $dim = fn (string $key) => isset($_POST[$key]) && ctype_digit((string) $_POST[$key]) ? (int) $_POST[$key] : null;
        return Media::upload($id, $_FILES['file'] ?? [], (string) ($_POST['role'] ?? ''), $dim('width'), $dim('height'));
    }, 'admin'],
    ['PUT', '#^/cards/(\d+)/media/order$#', fn ($id) => Media::reorder($id, id_list(read_json(), 'ids')), 'admin'],
    ['POST', '#^/media/(\d+)/main$#', fn ($id) => Media::makeMain($id), 'admin'],
    ['DELETE', '#^/media/(\d+)$#', fn ($id) => Media::delete($id), 'admin'],
];

foreach ($routes as $route) {
    [$routeMethod, $pattern, $handler] = $route;
    if (!preg_match($pattern, $path, $m)) {
        continue;
    }
    if ($routeMethod !== $method) {
        continue;
    }
    if (($route[3] ?? null) === 'admin') {
        Auth::requireAdmin();
    }
    $args = array_map('intval', array_slice($m, 1));
    if (($route[3] ?? null) === 'cache') {
        json_cached_response($handler(...$args));
    }
    json_response($handler(...$args));
}

throw new HttpError(404, 'Not found');
