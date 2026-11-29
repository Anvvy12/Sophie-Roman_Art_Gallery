<?php
/**
 * Почта администратора — на неё приходит код «Забыли пароль?».
 *   php backend/bin/set-email.php <логин> <почта>
 */
declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    exit("Только из командной строки\n");
}
require __DIR__ . '/../src/bootstrap.php';

[$script, $username, $email] = array_pad($argv, 3, null);
if (!$username || !$email) {
    fwrite(STDERR, "Использование: php {$script} <логин> <почта>\n");
    exit(1);
}

try {
    Auth::setEmail($username, $email);
} catch (HttpError $e) {
    fwrite(STDERR, $e->getMessage() . "\n");
    exit(1);
}
echo "Готово: коды сброса пароля для «{$username}» будут приходить на {$email}\n";
