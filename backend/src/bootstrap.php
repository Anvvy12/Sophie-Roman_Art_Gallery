<?php
declare(strict_types=1);

require __DIR__ . '/Http.php';
require __DIR__ . '/Db.php';
require __DIR__ . '/Auth.php';
require __DIR__ . '/Cards.php';
require __DIR__ . '/Media.php';
require __DIR__ . '/Mailer.php';
require __DIR__ . '/Captcha.php';
require __DIR__ . '/PasswordReset.php';
require __DIR__ . '/Setup.php';

const BACKEND_DIR = __DIR__ . '/..';

function config(): array
{
    static $config = null;
    if ($config === null) {
        $file = is_file(BACKEND_DIR . '/config.php') ? 'config.php' : 'config.example.php';
        $config = require BACKEND_DIR . '/' . $file;
    }
    return $config;
}

function now(): string
{
    return gmdate('Y-m-d H:i:s');
}
