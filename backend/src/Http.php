<?php
declare(strict_types=1);

final class HttpError extends RuntimeException
{
    public function __construct(public readonly int $status, string $message)
    {
        parent::__construct($message);
    }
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
        throw new HttpError(400, 'Некорректный JSON');
    }
    return $data;
}

/** Строковое поле: обрезает пробелы и проверяет длину. */
function str_field(array $data, string $key, int $max, bool $required = false): ?string
{
    if (!array_key_exists($key, $data)) {
        if ($required) {
            throw new HttpError(422, "Поле «{$key}» обязательно");
        }
        return null;
    }
    if (!is_string($data[$key])) {
        throw new HttpError(422, "Поле «{$key}» должно быть строкой");
    }
    $value = trim($data[$key]);
    if ($required && $value === '') {
        throw new HttpError(422, "Поле «{$key}» не может быть пустым");
    }
    if (mb_strlen($value) > $max) {
        throw new HttpError(422, "Поле «{$key}» длиннее {$max} символов");
    }
    return $value;
}

/** Массив целых id из тела запроса. */
function id_list(array $data, string $key): array
{
    $ids = $data[$key] ?? null;
    if (!is_array($ids)) {
        throw new HttpError(422, "Поле «{$key}» должно быть массивом id");
    }
    $result = [];
    foreach ($ids as $id) {
        if (!is_int($id)) {
            throw new HttpError(422, "Поле «{$key}» должно содержать только числа");
        }
        $result[] = $id;
    }
    if (count($result) !== count(array_unique($result))) {
        throw new HttpError(422, "В «{$key}» есть повторяющиеся id");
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
