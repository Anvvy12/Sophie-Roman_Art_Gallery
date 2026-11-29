<?php
declare(strict_types=1);

final class Cards
{
    /** Все карточки по порядку, с медиа. Это же отдаётся публичному сайту. */
    public static function list(): array
    {
        $cards = Db::all('SELECT * FROM cards ORDER BY position, id');
        $media = Db::all('SELECT * FROM media ORDER BY position, id');
        $byCard = [];
        foreach ($media as $m) {
            $byCard[(int) $m['card_id']][] = $m;
        }
        return array_map(fn ($c) => self::present($c, $byCard[(int) $c['id']] ?? []), $cards);
    }

    public static function get(int $id): array
    {
        $card = Db::one('SELECT * FROM cards WHERE id = ?', [$id]);
        if ($card === null) {
            throw new HttpError(404, 'Card not found');
        }
        $media = Db::all('SELECT * FROM media WHERE card_id = ? ORDER BY position, id', [$id]);
        return self::present($card, $media);
    }

    private static function present(array $card, array $media): array
    {
        $main = null;
        $secondary = [];
        foreach ($media as $m) {
            $item = Media::present($m);
            if ($m['role'] === 'main') {
                $main = $item;
            } else {
                $secondary[] = $item;
            }
        }
        return [
            'id' => (int) $card['id'],
            'title' => $card['title'],
            'location' => $card['location'],
            'description' => $card['description'],
            'main' => $main,
            'secondary' => $secondary,
        ];
    }

    public static function create(array $data): array
    {
        $title = str_field($data, 'title', 200, true);
        $location = str_field($data, 'location', 200) ?? '';
        $description = str_field($data, 'description', 2000) ?? '';
        // Новая карточка встаёт последней — туда, где в админке плейсхолдер «+ Новая работа».
        $last = (int) (Db::one('SELECT MAX(position) AS p FROM cards')['p'] ?? 0);
        $id = Db::insert(
            'INSERT INTO cards (title, location, description, position, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?)',
            [$title, $location, $description, $last + 1, now(), now()],
        );
        return self::get($id);
    }

    public static function update(int $id, array $data): array
    {
        self::get($id);
        $fields = [
            'title' => str_field($data, 'title', 200, array_key_exists('title', $data)),
            'location' => str_field($data, 'location', 200),
            'description' => str_field($data, 'description', 2000),
        ];
        foreach ($fields as $column => $value) {
            if ($value !== null) {
                Db::run("UPDATE cards SET {$column} = ?, updated_at = ? WHERE id = ?", [$value, now(), $id]);
            }
        }
        return self::get($id);
    }

    public static function delete(int $id): void
    {
        self::get($id);
        $files = Db::all('SELECT path FROM media WHERE card_id = ?', [$id]);
        Db::transaction(function () use ($id) {
            Db::run('DELETE FROM media WHERE card_id = ?', [$id]);
            Db::run('DELETE FROM cards WHERE id = ?', [$id]);
        });
        foreach ($files as $f) {
            Media::deleteFile($f['path']);
        }
    }

    /** Новый порядок карточек: массив всех id сверху вниз. */
    public static function reorder(array $ids): array
    {
        $all = array_map('intval', array_column(Db::all('SELECT id FROM cards'), 'id'));
        sort($all);
        $given = $ids;
        sort($given);
        if ($all !== $given) {
            throw new HttpError(422, 'The order must list every card exactly once — reload the page and try again');
        }
        Db::transaction(function () use ($ids) {
            foreach ($ids as $position => $id) {
                Db::run('UPDATE cards SET position = ? WHERE id = ?', [$position, $id]);
            }
        });
        return self::list();
    }
}
