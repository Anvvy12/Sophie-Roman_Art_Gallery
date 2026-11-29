<?php
/**
 * Скопируй в config.php и заполни. config.php в git не попадает.
 * Если config.php нет, бэкенд берёт этот файл (удобно для локальной разработки).
 */
return [
    'db' => [
        // Локально — SQLite-файл, ничего ставить не нужно.
        'dsn'  => 'sqlite:' . __DIR__ . '/data/app.sqlite',
        'user' => null,
        'pass' => null,

        // Namecheap (cPanel → MySQL Databases): имя базы и пользователя с префиксом аккаунта.
        // 'dsn'  => 'mysql:host=localhost;dbname=cpaneluser_gallery;charset=utf8mb4',
        // 'user' => 'cpaneluser_gallery',
        // 'pass' => 'пароль-от-пользователя-базы',
    ],

    // Максимальный размер одного файла. На хостинге ещё нужно поднять
    // upload_max_filesize и post_max_size (см. backend/.user.ini и DEPLOY.md).
    'upload_max_mb' => 100,

    // Одноразовое создание администратора через POST /api/setup, пока в базе нет ни одного.
    // Придумай длинную случайную строку, создай админа и потом очисти значение.
    'setup_token' => '',

    // Если фронтенд и API на разных доменах — перечисли домены фронтенда.
    // На Namecheap всё на одном домене, оставь пустым.
    'allowed_origins' => [],
];
