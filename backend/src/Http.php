<?php
declare(strict_types=1);

final class HttpError extends RuntimeException
{
    public function __construct(public readonly int $status, string $message)
    {
        parent::__construct($message);
    }
}

/**
 * Ответ, который браузер может кешировать: отдаём ETag (отпечаток содержимого).
 * В следующий раз браузер пришлёт If-None-Match, и если данные не менялись —
 * ответим 304 без тела. Cache-Control: no-cache = «храни, но перед показом перепроверь».
 */
function json_cached_response(mixed $data): never
{
    $body = json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    $etag = 'W/"' . substr(sha1($body), 0, 20) . '"';
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-cache');
    header("ETag: {$etag}");
    $sent = array_map('trim', explode(',', (string) ($_SERVER['HTTP_IF_NONE_MATCH'] ?? '')));
    if (in_array($etag, $sent, true)) {
        http_response_code(304);
        exit;
    }
    echo $body;
    exit;
}

function json_response(mixed $data, int $status = 200): never
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

/** Тело запроса в JSON. */
function read_json(): array
{
    $raw = file_get_contents('php://input') ?: '';
    if ($raw === '') {
        return [];
    }
    $data = json_decode($raw, true);
    if (!is_array($data)) {
        throw new HttpError(400, 'Invalid JSON');
    }
    return $data;
}

/** Строковое поле: обрезает пробелы и проверяет длину. */
function str_field(array $data, string $key, int $max, bool $required = false): ?string
{
    if (!array_key_exists($key, $data)) {
        if ($required) {
            throw new HttpError(422, "Field \"{$key}\" is required");
        }
        return null;
    }
    if (!is_string($data[$key])) {
        throw new HttpError(422, "Field \"{$key}\" must be text");
    }
    $value = trim($data[$key]);
    if ($required && $value === '') {
        throw new HttpError(422, "Field \"{$key}\" can’t be empty");
    }
    if (mb_strlen($value) > $max) {
        throw new HttpError(422, "Field \"{$key}\" is longer than {$max} characters");
    }
    return $value;
}

/** Массив целых id из тела запроса. */
function id_list(array $data, string $key): array
{
    $ids = $data[$key] ?? null;
    if (!is_array($ids)) {
        throw new HttpError(422, "Field \"{$key}\" must be a list of ids");
    }
    $result = [];
    foreach ($ids as $id) {
        if (!is_int($id)) {
            throw new HttpError(422, "Field \"{$key}\" must contain only numbers");
        }
        $result[] = $id;
    }
    if (count($result) !== count(array_unique($result))) {
        throw new HttpError(422, "Field \"{$key}\" has duplicate ids");
    }
    return $result;
}

function apply_cors(): void
{
    $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
    if ($origin !== '' && in_array($origin, config()['allowed_origins'], true)) {
        header("Access-Control-Allow-Origin: {$origin}");
        header('Access-Control-Allow-Credentials: true');
        header('Access-Control-Allow-Headers: Content-Type, X-CSRF-Token');
        header('Access-Control-Allow-Methods: GET, POST, PATCH, PUT, DELETE, OPTIONS');
        header('Vary: Origin');
    }
}
