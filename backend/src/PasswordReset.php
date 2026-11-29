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
    public const SENT = 'Если такой пользователь есть, мы отправили код на его почту. Код действует 15 минут.';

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
            throw new HttpError(429, 'Код уже отправляли несколько раз. Попробуй через 15 минут');
        }
        Db::insert('INSERT INTO login_attempts (ip, attempted_at) VALUES (?, ?)', [$ip, time()]);

        $user = self::findUser($login);
        if ($user === null) {
            return;
        }
        $email = $user['email'] !== '' ? $user['email'] : (string) (config()['admin_email'] ?? '');
        if ($email === '') {
            error_log("Сброс пароля: у пользователя {$user['username']} не указана почта");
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
                "Код для сброса пароля: {$code}",
                "Код для сброса пароля в админке Sophie Roman: {$code}\n\n"
                . "Логин: {$user['username']}\n"
                . "Код действует 15 минут.\n\n"
                . "Если вы не запрашивали сброс пароля — просто проигнорируйте это письмо.\n",
            );
        } catch (Throwable $e) {
            error_log('Сброс пароля: письмо не отправлено — ' . $e->getMessage());
            throw new HttpError(500, 'Не удалось отправить письмо. Проверь настройки почты на сервере');
        }
    }

    public static function confirm(string $login, string $code, string $password): void
    {
        $invalid = new HttpError(422, 'Неверный или просроченный код');
        $user = self::findUser($login);
        if ($user === null) {
            throw $invalid;
        }
        $reset = Db::one('SELECT * FROM password_resets WHERE user_id = ? ORDER BY id DESC LIMIT 1', [$user['id']]);
        if ($reset === null || (int) $reset['expires_at'] < time()) {
            throw $invalid;
        }
        if ((int) $reset['attempts'] >= self::MAX_CODE_ATTEMPTS) {
            throw new HttpError(429, 'Слишком много неверных попыток. Запроси новый код');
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
