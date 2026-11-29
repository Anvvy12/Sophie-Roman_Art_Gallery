<?php
declare(strict_types=1);

/**
 * Отправка писем без сторонних библиотек.
 *   transport = smtp — через почтовый ящик (на Namecheap: создай ящик в cPanel → Email Accounts);
 *   transport = mail — встроенная mail() хостинга (хуже доходит до Gmail);
 *   transport = log  — письмо пишется в data/mail.log (локальная разработка).
 */
final class Mailer
{
    public static function send(string $to, string $subject, string $text): void
    {
        $cfg = config()['mail'] ?? ['transport' => 'log'];
        $from = (string) ($cfg['from'] ?? '');
        if (!filter_var($to, FILTER_VALIDATE_EMAIL)) {
            throw new RuntimeException("Некорректный адрес получателя: {$to}");
        }
        if ($cfg['transport'] !== 'log' && !filter_var($from, FILTER_VALIDATE_EMAIL)) {
            throw new RuntimeException('В config.php не указан mail.from');
        }

        $message = self::build($from ?: 'no-reply@localhost', (string) ($cfg['from_name'] ?? 'Sophie Roman'), $to, $subject, $text);

        match ($cfg['transport']) {
            'log' => self::log($message),
            'mail' => self::mail($from, $to, $subject, $message),
            'smtp' => self::smtp($cfg, $from, $to, $message),
            default => throw new RuntimeException('Неизвестный mail.transport: ' . $cfg['transport']),
        };
    }

    /** Полное письмо: заголовки + тело в base64 (UTF-8). */
    private static function build(string $from, string $fromName, string $to, string $subject, string $text): string
    {
        $domain = substr(strrchr($from, '@') ?: '@localhost', 1);
        $headers = [
            'Date: ' . date(DATE_RFC2822),
            'From: ' . self::encode($fromName) . " <{$from}>",
            "To: <{$to}>",
            'Subject: ' . self::encode($subject),
            'Message-ID: <' . bin2hex(random_bytes(12)) . "@{$domain}>",
            'MIME-Version: 1.0',
            'Content-Type: text/plain; charset=UTF-8',
            'Content-Transfer-Encoding: base64',
        ];
        return implode("\r\n", $headers) . "\r\n\r\n" . rtrim(chunk_split(base64_encode($text), 76, "\r\n"));
    }

    private static function encode(string $value): string
    {
        return '=?UTF-8?B?' . base64_encode($value) . '?=';
    }

    private static function log(string $message): void
    {
        $file = BACKEND_DIR . '/data/mail.log';
        $decoded = preg_replace_callback(
            '/\r\n\r\n(.+)$/s',
            fn ($m) => "\n\n" . base64_decode(str_replace("\r\n", '', $m[1])),
            $message,
        );
        file_put_contents($file, str_repeat('=', 60) . "\n" . $decoded . "\n", FILE_APPEND | LOCK_EX);
    }

    private static function mail(string $from, string $to, string $subject, string $message): void
    {
        [$headers, $body] = explode("\r\n\r\n", $message, 2);
        // To и Subject mail() добавляет сама — убираем их из заголовков.
        $headers = preg_replace('/^(To|Subject): .*\r\n/m', '', $headers . "\r\n");
        if (!mail($to, self::encode($subject), $body, rtrim($headers), "-f{$from}")) {
            throw new RuntimeException('mail() не смогла отправить письмо');
        }
    }

    private static function smtp(array $cfg, string $from, string $to, string $message): void
    {
        $secure = $cfg['secure'] ?? 'ssl'; // ssl (порт 465) | tls (порт 587, STARTTLS) | ''
        $host = (string) $cfg['host'];
        $port = (int) ($cfg['port'] ?? 465);
        $fp = stream_socket_client(($secure === 'ssl' ? 'ssl://' : 'tcp://') . "{$host}:{$port}", $errno, $errstr, 15);
        if (!$fp) {
            throw new RuntimeException("SMTP: не удалось подключиться к {$host}:{$port} — {$errstr}");
        }
        stream_set_timeout($fp, 20);

        $command = function (?string $line, array $expect) use ($fp): string {
            if ($line !== null) {
                fwrite($fp, $line . "\r\n");
            }
            $response = '';
            while (($row = fgets($fp, 1024)) !== false) {
                $response .= $row;
                if (strlen($row) < 4 || $row[3] === ' ') {
                    break;
                }
            }
            if (!in_array((int) substr($response, 0, 3), $expect, true)) {
                throw new RuntimeException('SMTP: ' . trim($response));
            }
            return $response;
        };

        try {
            $ehlo = 'EHLO ' . (gethostname() ?: 'localhost');
            $command(null, [220]);
            $command($ehlo, [250]);
            if ($secure === 'tls') {
                $command('STARTTLS', [220]);
                if (!stream_socket_enable_crypto($fp, true, STREAM_CRYPTO_METHOD_TLS_CLIENT)) {
                    throw new RuntimeException('SMTP: не удалось включить TLS');
                }
                $command($ehlo, [250]);
            }
            if (($cfg['user'] ?? '') !== '') {
                $command('AUTH LOGIN', [334]);
                $command(base64_encode((string) $cfg['user']), [334]);
                $command(base64_encode((string) $cfg['pass']), [235]);
            }
            $command("MAIL FROM:<{$from}>", [250]);
            $command("RCPT TO:<{$to}>", [250, 251]);
            $command('DATA', [354]);
            // Тело в base64 — строк, начинающихся с точки, в нём не бывает.
            $command($message . "\r\n.", [250]);
            $command('QUIT', [221]);
        } finally {
            fclose($fp);
        }
    }
}
