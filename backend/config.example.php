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

    // Куда слать код «Забыли пароль?», если у администратора в базе не указана почта.
    // Лучше задать почту самому админу: php bin/set-email.php <логин> <почта>
    'admin_email' => '',

    // Письма (код сброса пароля).
    'mail' => [
        // log — письма пишутся в data/mail.log (локально); smtp — настоящая отправка.
        'transport' => 'log',
        'from' => '',              // no-reply@ваш-домен — ящик из cPanel → Email Accounts
        'from_name' => 'Sophie Roman',

        // Namecheap: cPanel → Email Accounts → Connect Devices покажет эти данные.
        'host' => 'mail.ваш-домен',
        'port' => 465,
        'secure' => 'ssl',         // ssl для 465, tls для 587
        'user' => '',              // обычно полный адрес ящика
        'pass' => '',
    ],

    // Демо-копия сайта (например, demo.ваш-домен.com с отдельной базой).
    // enabled: плашка «Demo» в админке и разрешён сброс данных (php bin/seed.php --reset).
    // login_hint: текст под заголовком формы входа — например, демо-логин и пароль для заказчика.
    // На боевом сайте оставь enabled = false.
    'demo' => [
        'enabled' => false,
        'login_hint' => '',
    ],

    // Google reCAPTCHA v2 («Я не робот») на входе и в «Забыли пароль?».
    // Ключи: https://www.google.com/recaptcha/admin → тип «reCAPTCHA v2, флажок», домен сайта.
    // Пустой secret — капча выключена.
    // Для локальной разработки Google даёт тестовые ключи (капча всегда проходит):
    //   site_key 6LeIxAcTAAAAAJcZVRqyHh71UMIEGNQ_MXjiZKhI
    //   secret   6LeIxAcTAAAAAGG-vFI1TnRWxMZNFuojJ4WifJWe
    'recaptcha' => [
        'site_key' => '',
        'secret' => '',
    ],
];
