<?php
declare(strict_types=1);

final class Db
{
    private static ?PDO $pdo = null;

    public static function get(): PDO
    {
        if (self::$pdo === null) {
            $cfg = config()['db'];
            $pdo = new PDO($cfg['dsn'], $cfg['user'], $cfg['pass'], [
                PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
                PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
                PDO::ATTR_EMULATE_PREPARES => false,
            ]);
            if (self::driver($pdo) === 'sqlite') {
                $pdo->exec('PRAGMA foreign_keys = ON');
            }
            self::$pdo = $pdo;
            self::ensureSchema($pdo);
        }
        return self::$pdo;
    }

    private static function driver(PDO $pdo): string
    {
        return $pdo->getAttribute(PDO::ATTR_DRIVER_NAME);
    }

    /**
     * Создаёт таблицы при первом запуске и докатывает изменения схемы на старых базах.
     * Все CREATE в schema/*.sql — IF NOT EXISTS, поэтому повторный прогон безопасен.
     * Признак актуальной схемы — самая новая таблица (password_resets).
     */
    private static function ensureSchema(PDO $pdo): void
    {
        $driver = self::driver($pdo);
        if (self::tableExists($pdo, 'password_resets')) {
            return;
        }
        $hadUsers = self::tableExists($pdo, 'users');
        $sql = file_get_contents(BACKEND_DIR . "/schema/{$driver}.sql");
        foreach (array_filter(array_map('trim', explode(';', $sql))) as $statement) {
            $pdo->exec($statement);
        }
        // Базы, созданные до появления сброса пароля: у users ещё нет email.
        if ($hadUsers && !self::columnExists($pdo, 'users', 'email')) {
            $pdo->exec($driver === 'sqlite'
                ? "ALTER TABLE users ADD COLUMN email TEXT NOT NULL DEFAULT ''"
                : "ALTER TABLE users ADD COLUMN email VARCHAR(255) NOT NULL DEFAULT ''");
        }
    }

    private static function tableExists(PDO $pdo, string $table): bool
    {
        $stmt = self::driver($pdo) === 'sqlite'
            ? $pdo->prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?")
            : $pdo->prepare('SHOW TABLES LIKE ?');
        $stmt->execute([$table]);
        return (bool) $stmt->fetch();
    }

    private static function columnExists(PDO $pdo, string $table, string $column): bool
    {
        if (self::driver($pdo) === 'sqlite') {
            $columns = $pdo->query("PRAGMA table_info({$table})")->fetchAll();
            return in_array($column, array_column($columns, 'name'), true);
        }
        $stmt = $pdo->prepare("SHOW COLUMNS FROM {$table} LIKE ?");
        $stmt->execute([$column]);
        return (bool) $stmt->fetch();
    }

    public static function one(string $sql, array $params = []): ?array
    {
        $stmt = self::get()->prepare($sql);
        $stmt->execute($params);
        $row = $stmt->fetch();
        return $row === false ? null : $row;
    }

    public static function all(string $sql, array $params = []): array
    {
        $stmt = self::get()->prepare($sql);
        $stmt->execute($params);
        return $stmt->fetchAll();
    }

    public static function run(string $sql, array $params = []): int
    {
        $stmt = self::get()->prepare($sql);
        $stmt->execute($params);
        return $stmt->rowCount();
    }

    public static function insert(string $sql, array $params = []): int
    {
        self::run($sql, $params);
        return (int) self::get()->lastInsertId();
    }

    public static function transaction(callable $fn): mixed
    {
        $pdo = self::get();
        $pdo->beginTransaction();
        try {
            $result = $fn();
            $pdo->commit();
            return $result;
        } catch (Throwable $e) {
            $pdo->rollBack();
            throw $e;
        }
    }
}
