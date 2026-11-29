<?php
declare(strict_types=1);

/** «Забыли пароль»: 6-значный код на почту администратора. */
final class PasswordReset
{
    private const CODE_TTL = 15 * 60;
    private const MAX_CODE_ATTEMPTS = 5;
    private const MAX_REQUESTS = 3;      // запросов кода
    private const REQUEST_WINDOW = 15 * 60;

    /** Ответ одинаковый, есть пользователь или нет — чтобы по форме нельзя было подбирать логины. */
    public const SENT = 'If that user exists, we’ve emailed them a code. It’s valid for 15 minutes.';

    private static function findUser(string $login): ?array
    {
        return Db::one('SELECT id, username, email FROM users WHERE username = ? OR (email <> \'\' AND email = ?)', [$login, $login]);
    }

    public static function request(string $login): void
    {
        $ip = 'reset:' . ($_SERVER['REMOTE_ADDR'] ?? 'unknown');
        $since = time() - self::REQUEST_WINDOW;
        $recent = (int) Db::one(
            'SELECT COUNT(*) AS n FROM login_attempts WHERE ip = ? AND attempted_at >= ?',
            [$ip, $since],
        )['n'];
        if ($recent >= self::MAX_REQUESTS) {
            throw new HttpError(429, 'A code was already sent several times. Try again in 15 minutes');
        }
        Db::insert('INSERT INTO login_attempts (ip, attempted_at) VALUES (?, ?)', [$ip, time()]);

        $user = self::findUser($login);
        if ($user === null) {
            return;
        }
        // Лимит и на пользователя, а не только на IP: с разных адресов коды тоже не заспамить.
        $userKey = 'reset-user:' . $user['id'];
        $perUser = (int) Db::one(
            'SELECT COUNT(*) AS n FROM login_attempts WHERE ip = ? AND attempted_at >= ?',
            [$userKey, $since],
        )['n'];
        if ($perUser >= self::MAX_REQUESTS) {
            return; // тот же ответ, что и всегда, — без подсказок
        }
        Db::insert('INSERT INTO login_attempts (ip, attempted_at) VALUES (?, ?)', [$userKey, time()]);
        $email = $user['email'] !== '' ? $user['email'] : (string) (config()['admin_email'] ?? '');
        if ($email === '') {
            error_log("Password reset: user {$user['username']} has no email");
            return;
        }

        $code = str_pad((string) random_int(0, 999999), 6, '0', STR_PAD_LEFT);
        Db::transaction(function () use ($user, $code) {
            Db::run('DELETE FROM password_resets WHERE user_id = ?', [$user['id']]);
            Db::insert(
                'INSERT INTO password_resets (user_id, code_hash, expires_at, attempts, created_at) VALUES (?, ?, ?, 0, ?)',
                [$user['id'], password_hash($code, PASSWORD_DEFAULT), time() + self::CODE_TTL, time()],
            );
        });

        try {
            Mailer::send(
                $email,
                "Your password reset code: {$code}",
                "Your code to reset the Sophie Roman admin password: {$code}\n\n"
                . "Username: {$user['username']}\n"
                . "The code is valid for 15 minutes.\n\n"
                . "If you didn’t ask to reset your password, just ignore this email.\n",
            );
        } catch (Throwable $e) {
            error_log('Password reset: email not sent — ' . $e->getMessage());
            throw new HttpError(500, 'Couldn’t send the email. Check the mail settings on the server');
        }
    }

    public static function confirm(string $login, string $code, string $password): void
    {
        $invalid = new HttpError(422, 'Wrong or expired code');
        $user = self::findUser($login);
        if ($user === null) {
            throw $invalid;
        }
        $reset = Db::one('SELECT * FROM password_resets WHERE user_id = ? ORDER BY id DESC LIMIT 1', [$user['id']]);
        if ($reset === null || (int) $reset['expires_at'] < time()) {
            throw $invalid;
        }
        if ((int) $reset['attempts'] >= self::MAX_CODE_ATTEMPTS) {
            throw new HttpError(429, 'Too many wrong attempts. Request a new code');
        }
        if (!password_verify(trim($code), $reset['code_hash'])) {
            Db::run('UPDATE password_resets SET attempts = attempts + 1 WHERE id = ?', [$reset['id']]);
            throw $invalid;
        }

        Auth::setPassword($user['username'], $password);
        Db::run('DELETE FROM password_resets WHERE user_id = ?', [$user['id']]);
        Db::run('DELETE FROM login_attempts WHERE ip = ?', [$_SERVER['REMOTE_ADDR'] ?? 'unknown']);
    }
}
