<?php
/**
 * Только для локальной разработки: роутер встроенного сервера PHP
 * (php -S), повторяет то, что на хостинге делает .htaccess.
 */
$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH) ?: '/';

if (preg_match('#^/(src|schema|bin|data|dev)(/|$)|^/config#', $path)) {
    http_response_code(403);
    exit;
}
if (str_starts_with($path, '/uploads/') && is_file(__DIR__ . $path)) {
    return false; // отдать файл как есть
}

$_SERVER['SCRIPT_NAME'] = '/index.php';
require __DIR__ . '/index.php';
