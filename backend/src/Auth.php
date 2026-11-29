<?php
declare(strict_types=1);

final class Auth
{
    private const MAX_ATTEMPTS = 5;
    private const WINDOW_SECONDS = 15 * 60;

    public static function startSession(): void
    {
        if (session_status() === PHP_SESSION_ACTIVE) {
            return;
        }
        $https = ($_SERVER['HTTPS'] ?? '') !== '' && $_SERVER['HTTPS'] !== 'off';
        session_name('sr_admin');
        session_set_cookie_params([
            'lifetime' => 0,
            'path' => '/',
            'httponly' => true,
            'secure' => $https,
            'samesite' => 'Lax',
        ]);
        session_start();
    }

    /** Текущий пользователь или null. */
    public static function user(): ?array
    {
        self::startSession();
        $id = $_SESSION['user_id'] ?? null;
        if (!is_int($id)) {
            return null;
        }
        return Db::one('SELECT id, username FROM users WHERE id = ?', [$id]);
    }

    /** Для изменяющих запросов: нужен вход и верный CSRF-токен. */
    public static function requireAdmin(): array
    {
        $user = self::user();
        if ($user === null) {
            throw new HttpError(401, 'Please sign in');
        }
        $token = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
        if (!is_string($token) || !hash_equals($_SESSION['csrf'] ?? '', $token)) {
            throw new HttpError(403, 'Your session token is out of date — please reload the page');
        }
        return $user;
    }

    public static function login(string $username, string $password): array
    {
        $ip = $_SERVER['REMOTE_ADDR'] ?? 'unknown';
        $since = time() - self::WINDOW_SECONDS;
        Db::run('DELETE FROM login_attempts WHERE attempted_at < ?', [$since]);
        $attempts = (int) Db::one(
            'SELECT COUNT(*) AS n FROM login_attempts WHERE ip = ? AND attempted_at >= ?',
            [$ip, $since],
        )['n'];
        if ($attempts >= self::MAX_ATTEMPTS) {
            throw new HttpError(429, 'Too many attempts. Try again in 15 minutes');
        }

        $user = Db::one('SELECT id, username, password_hash FROM users WHERE username = ?', [$username]);
        if ($user === null || !password_verify($password, $user['password_hash'])) {
            Db::insert('INSERT INTO login_attempts (ip, attempted_at) VALUES (?, ?)', [$ip, time()]);
            throw new HttpError(401, 'Wrong username or password');
        }
        Db::run('DELETE FROM login_attempts WHERE ip = ?', [$ip]);

        self::startSession();
        session_regenerate_id(true);
        $_SESSION['user_id'] = (int) $user['id'];
        $_SESSION['csrf'] = bin2hex(random_bytes(32));
        return self::session();
    }

    public static function logout(): void
    {
        self::startSession();
        $_SESSION = [];
        $params = session_get_cookie_params();
        setcookie(session_name(), '', [
            'expires' => time() - 3600,
            'path' => $params['path'],
            'httponly' => true,
            'secure' => $params['secure'],
            'samesite' => 'Lax',
        ]);
        session_destroy();
    }

    /** Ответ для фронтенда: кто вошёл и CSRF-токен для следующих запросов. */
    public static function session(): array
    {
        $user = self::user();
        return [
            'user' => $user === null ? null : ['id' => (int) $user['id'], 'username' => $user['username']],
            'csrfToken' => $user === null ? null : $_SESSION['csrf'],
        ];
    }

    public static function setEmail(string $username, string $email): void
    {
        if ($email !== '' && !filter_var($email, FILTER_VALIDATE_EMAIL)) {
            throw new HttpError(422, 'Invalid email address');
        }
        if (Db::run('UPDATE users SET email = ? WHERE username = ?', [$email, $username]) === 0
            && !Db::one('SELECT id FROM users WHERE username = ?', [$username])) {
            throw new HttpError(404, "User \"{$username}\" not found");
        }
    }

    public static function setPassword(string $username, string $password): void
    {
        if (mb_strlen($password) < 8) {
            throw new HttpError(422, 'Password must be at least 8 characters');
        }
        $hash = password_hash($password, PASSWORD_DEFAULT);
        $existing = Db::one('SELECT id FROM users WHERE username = ?', [$username]);
        if ($existing) {
            Db::run('UPDATE users SET password_hash = ? WHERE id = ?', [$hash, $existing['id']]);
        } else {
            Db::insert(
                'INSERT INTO users (username, password_hash, created_at) VALUES (?, ?, ?)',
                [$username, $hash, now()],
            );
        }
    }
}
