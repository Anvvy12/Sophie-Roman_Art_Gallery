<?php
/**
 * Создать администратора или сменить ему пароль (и почту для «Забыли пароль?»).
 *   php backend/bin/create-admin.php <логин> <пароль> [почта]
 * На Namecheap — через cPanel → Terminal (или используй POST /api/setup, см. DEPLOY.md).
 */
declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    exit("Только из командной строки\n");
}
require __DIR__ . '/../src/bootstrap.php';

[$script, $username, $password, $email] = array_pad($argv, 4, null);
if (!$username || !$password) {
    fwrite(STDERR, "Использование: php {$script} <логин> <пароль> [почта]\n");
    exit(1);
}

try {
    Auth::setPassword($username, $password);
    if ($email !== null) {
        Auth::setEmail($username, $email);
    }
} catch (HttpError $e) {
    fwrite(STDERR, $e->getMessage() . "\n");
    exit(1);
}
echo "Готово: администратор «{$username}» может входить в /admin\n";
