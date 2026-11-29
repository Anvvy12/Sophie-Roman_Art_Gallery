<?php
declare(strict_types=1);

/**
 * Мастер первой настройки на хостинге — чтобы не править config.php руками.
 *
 *  1. Пароль базы: работает, только пока в config.php стоит заглушка PLACEHOLDER.
 *     Пароль записывается в config.php, только если с ним реально удалось подключиться к MySQL.
 *     После 10 неверных попыток — пауза 15 минут (защита от подбора).
 *  2. Первый администратор: только пока в базе нет ни одного админа и только в той же
 *     сессии браузера, где прошёл шаг 1 (или с setup_token из config.php).
 */
final class Setup
{
    public const PLACEHOLDER = 'PASTE_DB_PASSWORD_HERE';
    private const MAX_FAILS = 10;
    private const LOCK_SECONDS = 15 * 60;

    public static function needsDbPassword(): bool
    {
        return (config()['db']['pass'] ?? null) === self::PLACEHOLDER;
    }

    public static function needsAdmin(): bool
    {
        if (self::needsDbPassword()) {
            return true;
        }
        try {
            return Db::one('SELECT id FROM users LIMIT 1') === null;
        } catch (Throwable) {
            return false; // база недоступна — об этом скажет сам API
        }
    }

    /** Состояние для фронтенда (GET /auth/config). */
    public static function state(): array
    {
        return ['db' => self::needsDbPassword(), 'admin' => self::needsAdmin()];
    }

    public static function saveDbPassword(string $password): void
    {
        if (!self::needsDbPassword()) {
            throw new HttpError(409, 'The database password is already set');
        }
        self::checkLock();

        $cfg = config()['db'];
        try {
            new PDO($cfg['dsn'], $cfg['user'], $password, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
        } catch (PDOException) {
            self::registerFail();
            throw new HttpError(422, 'MySQL rejected this password for user ' . $cfg['user'] . '. Check it in cPanel → Manage My Databases');
        }

        $file = BACKEND_DIR . '/config.php';
        $source = (string) file_get_contents($file);
        $quoted = "'" . self::PLACEHOLDER . "'";
        if (substr_count($source, $quoted) !== 1) {
            throw new HttpError(500, 'Could not find the password placeholder in config.php');
        }
        // Строка в одинарных кавычках PHP: экранируем только \ и '.
        $escaped = "'" . str_replace(['\\', "'"], ['\\\\', "\\'"], $password) . "'";
        if (file_put_contents($file, str_replace($quoted, $escaped, $source), LOCK_EX) === false) {
            throw new HttpError(500, 'Could not write config.php — check the file permissions');
        }
        if (function_exists('opcache_invalidate')) {
            opcache_invalidate($file, true);
        }
        @unlink(self::lockFile());

        // Право создать первого админа — у того, кто только что доказал знание пароля базы.
        Auth::startSession();
        $_SESSION['setup_ok'] = time();
    }

    public static function createAdmin(array $data): void
    {
        if (self::needsDbPassword()) {
            throw new HttpError(409, 'Set the database password first');
        }
        if (Db::one('SELECT id FROM users LIMIT 1')) {
            throw new HttpError(409, 'An admin already exists — sign in instead');
        }
        Auth::startSession();
        $token = (string) (config()['setup_token'] ?? '');
        $bySession = time() - (int) ($_SESSION['setup_ok'] ?? 0) < 3600;
        $byToken = $token !== '' && hash_equals($token, (string) ($data['token'] ?? ''));
        if (!$bySession && !$byToken) {
            throw new HttpError(403, 'Open the setup in the same browser where you entered the database password');
        }
        $username = str_field($data, 'username', 100, true);
        Auth::setPassword($username, (string) ($data['password'] ?? ''));
        Auth::setEmail($username, str_field($data, 'email', 255) ?? '');
        unset($_SESSION['setup_ok']);
    }

    private static function lockFile(): string
    {
        return BACKEND_DIR . '/data/setup-fails.json';
    }

    private static function checkLock(): void
    {
        $state = json_decode((string) @file_get_contents(self::lockFile()), true) ?: [];
        if (($state['fails'] ?? 0) >= self::MAX_FAILS && time() - ($state['at'] ?? 0) < self::LOCK_SECONDS) {
            throw new HttpError(429, 'Too many wrong passwords. Try again in 15 minutes');
        }
    }

    private static function registerFail(): void
    {
        $state = json_decode((string) @file_get_contents(self::lockFile()), true) ?: [];
        if (time() - ($state['at'] ?? 0) >= self::LOCK_SECONDS) {
            $state = ['fails' => 0];
        }
        $state = ['fails' => ($state['fails'] ?? 0) + 1, 'at' => time()];
        @file_put_contents(self::lockFile(), json_encode($state), LOCK_EX);
        sleep(1); // замедляем подбор
    }
}
