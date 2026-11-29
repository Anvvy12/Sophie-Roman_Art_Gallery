<?php
declare(strict_types=1);

/**
 * Google reCAPTCHA v2 («Я не робот»).
 * Ключи — в config.php → recaptcha. Если secret пустой, капча выключена.
 */
final class Captcha
{
    public static function siteKey(): ?string
    {
        $cfg = config()['recaptcha'] ?? [];
        return ($cfg['secret'] ?? '') !== '' ? (string) $cfg['site_key'] : null;
    }

    public static function verify(mixed $token): void
    {
        $secret = (string) (config()['recaptcha']['secret'] ?? '');
        if ($secret === '') {
            return;
        }
        if (!is_string($token) || $token === '') {
            throw new HttpError(422, 'Отметь «Я не робот»');
        }

        $body = http_build_query([
            'secret' => $secret,
            'response' => $token,
            'remoteip' => $_SERVER['REMOTE_ADDR'] ?? '',
        ]);
        $raw = self::post('https://www.google.com/recaptcha/api/siteverify', $body);
        $result = $raw === null ? null : json_decode($raw, true);
        if (!is_array($result)) {
            throw new HttpError(503, 'Не удалось проверить капчу, попробуй ещё раз');
        }
        if (empty($result['success'])) {
            throw new HttpError(422, 'Капча не пройдена, отметь «Я не робот» ещё раз');
        }
    }

    private static function post(string $url, string $body): ?string
    {
        if (function_exists('curl_init')) {
            $ch = curl_init($url);
            curl_setopt_array($ch, [
                CURLOPT_POST => true,
                CURLOPT_POSTFIELDS => $body,
                CURLOPT_RETURNTRANSFER => true,
                CURLOPT_TIMEOUT => 10,
            ]);
            $raw = curl_exec($ch);
            return is_string($raw) ? $raw : null;
        }
        $raw = @file_get_contents($url, false, stream_context_create(['http' => [
            'method' => 'POST',
            'header' => 'Content-Type: application/x-www-form-urlencoded',
            'content' => $body,
            'timeout' => 10,
        ]]));
        return $raw === false ? null : $raw;
    }
}
