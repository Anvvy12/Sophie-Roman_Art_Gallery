<?php
declare(strict_types=1);

final class Media
{
    /** Разрешённые типы: MIME (по содержимому файла) → [расширение, тип для фронтенда]. */
    private const TYPES = [
        'image/jpeg' => ['jpg', 'image'],
        'image/png' => ['png', 'image'],
        'image/webp' => ['webp', 'image'],
        'image/gif' => ['gif', 'gif'],
        'video/mp4' => ['mp4', 'video'],
        'video/webm' => ['webm', 'video'],
        'video/quicktime' => ['mov', 'video'],
    ];

    public static function present(array $m): array
    {
        return [
            'id' => (int) $m['id'],
            'type' => $m['type'],
            // Путь относительно корня API: фронтенд сам добавляет адрес API.
            'path' => $m['path'],
            'width' => $m['width'] === null ? null : (int) $m['width'],
            'height' => $m['height'] === null ? null : (int) $m['height'],
        ];
    }

    private static function find(int $id): array
    {
        $m = Db::one('SELECT * FROM media WHERE id = ?', [$id]);
        if ($m === null) {
            throw new HttpError(404, 'File not found');
        }
        return $m;
    }

    /** Загрузка файла в карточку. role = main (основное) или secondary (при ховере). */
    public static function upload(int $cardId, array $file, string $role, ?int $width, ?int $height): array
    {
        Cards::get($cardId);
        if (!in_array($role, ['main', 'secondary'], true)) {
            throw new HttpError(422, 'role must be main or secondary');
        }
        $error = $file['error'] ?? UPLOAD_ERR_NO_FILE;
        if ($error === UPLOAD_ERR_INI_SIZE || $error === UPLOAD_ERR_FORM_SIZE) {
            throw new HttpError(413, 'The file is larger than the server allows (upload_max_filesize)');
        }
        if ($error !== UPLOAD_ERR_OK || !is_uploaded_file($file['tmp_name'] ?? '')) {
            throw new HttpError(422, 'The file didn’t upload');
        }
        $maxBytes = (int) config()['upload_max_mb'] * 1024 * 1024;
        if ($file['size'] > $maxBytes) {
            throw new HttpError(413, 'The file is larger than ' . config()['upload_max_mb'] . ' MB');
        }

        $mime = (new finfo(FILEINFO_MIME_TYPE))->file($file['tmp_name']);
        if (!isset(self::TYPES[$mime])) {
            throw new HttpError(415, "File type {$mime} isn’t supported — use JPG, PNG, WebP, GIF, MP4, WebM or MOV");
        }
        [$ext, $type] = self::TYPES[$mime];

        if ($type !== 'video') {
            $size = getimagesize($file['tmp_name']);
            if ($size === false) {
                throw new HttpError(422, 'Couldn’t read the image');
            }
            [$width, $height] = $size;
        }

        $path = self::store(fn (string $target) => move_uploaded_file($file['tmp_name'], $target), $ext);
        return self::attach($cardId, $role, $type, $path, $width, $height);
    }

    /** Сохраняет файл в uploads/ГГГГ/ММ/<случайное имя>.<ext>. Имя от пользователя не используется. */
    public static function store(callable $write, string $ext): string
    {
        $dir = 'uploads/' . gmdate('Y/m');
        $absDir = BACKEND_DIR . '/' . $dir;
        if (!is_dir($absDir) && !mkdir($absDir, 0755, true) && !is_dir($absDir)) {
            throw new HttpError(500, 'Couldn’t create the uploads folder');
        }
        $path = $dir . '/' . bin2hex(random_bytes(12)) . '.' . $ext;
        if (!$write(BACKEND_DIR . '/' . $path)) {
            throw new HttpError(500, 'Couldn’t save the file');
        }
        return $path;
    }

    public static function attach(int $cardId, string $role, string $type, string $path, ?int $width, ?int $height): array
    {
        Db::transaction(function () use ($cardId, $role, $type, $path, $width, $height) {
            if ($role === 'main') {
                self::demoteMain($cardId);
                $position = 0;
            } else {
                $position = 1 + (int) (Db::one(
                    "SELECT MAX(position) AS p FROM media WHERE card_id = ? AND role = 'secondary'",
                    [$cardId],
                )['p'] ?? 0);
            }
            Db::insert(
                'INSERT INTO media (card_id, role, type, path, width, height, position, created_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
                [$cardId, $role, $type, $path, $width, $height, $position, now()],
            );
        });
        return Cards::get($cardId);
    }

    /** Старое основное медиа не удаляем, а переносим первым в ховер-галерею. */
    private static function demoteMain(int $cardId): void
    {
        Db::run(
            "UPDATE media SET position = position + 1 WHERE card_id = ? AND role = 'secondary'",
            [$cardId],
        );
        Db::run(
            "UPDATE media SET role = 'secondary', position = 0 WHERE card_id = ? AND role = 'main'",
            [$cardId],
        );
    }

    /** Сделать файл основным для карточки. */
    public static function makeMain(int $id): array
    {
        $m = self::find($id);
        $cardId = (int) $m['card_id'];
        Db::transaction(function () use ($id, $cardId) {
            self::demoteMain($cardId);
            Db::run("UPDATE media SET role = 'main', position = 0 WHERE id = ?", [$id]);
        });
        return Cards::get($cardId);
    }

    public static function delete(int $id): array
    {
        $m = self::find($id);
        Db::run('DELETE FROM media WHERE id = ?', [$id]);
        self::deleteFile($m['path']);
        return Cards::get((int) $m['card_id']);
    }

    /** Новый порядок ховер-галереи: все id второстепенных медиа карточки. */
    public static function reorder(int $cardId, array $ids): array
    {
        Cards::get($cardId);
        $all = array_map('intval', array_column(
            Db::all("SELECT id FROM media WHERE card_id = ? AND role = 'secondary'", [$cardId]),
            'id',
        ));
        sort($all);
        $given = $ids;
        sort($given);
        if ($all !== $given) {
            throw new HttpError(422, 'The order must list every hover file of the card — reload and try again');
        }
        Db::transaction(function () use ($ids) {
            foreach ($ids as $position => $id) {
                Db::run('UPDATE media SET position = ? WHERE id = ?', [$position + 1, $id]);
            }
        });
        return Cards::get($cardId);
    }

    public static function deleteFile(string $path): void
    {
        // Удаляем только внутри uploads/, на случай кривой записи в базе.
        if (!str_starts_with($path, 'uploads/') || str_contains($path, '..')) {
            return;
        }
        $abs = BACKEND_DIR . '/' . $path;
        if (is_file($abs)) {
            unlink($abs);
        }
    }
}
