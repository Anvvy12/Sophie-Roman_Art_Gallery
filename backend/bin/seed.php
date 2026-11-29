<?php
/**
 * Заливает в базу текущие 15 проектов сайта вместе с фото и видео
 * из src/assets/projects (их собирает scripts/import_assets.py).
 *
 *   php bin/seed.php                    — только если карточек ещё нет
 *   php bin/seed.php --reset            — удалить ВСЕ карточки и файлы и залить заново.
 *                                         Работает только при demo.enabled = true в config.php
 *                                         (защита боевого сайта от случайного сброса из cron);
 *                                         локально можно добавить --force.
 *   php bin/seed.php --assets=/путь     — папка с фото (по умолчанию ../src/assets/projects).
 *
 * Демо-копия: cron раз в сутки запускает `php bin/seed.php --reset --assets=...`, и демо
 * возвращается к исходным работам.
 */
declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    exit("Только из командной строки\n");
}
require __DIR__ . '/../src/bootstrap.php';

// --assets=/путь — папка с фото (manifest.json + подпапки проектов).
$assetsArg = null;
foreach ($argv as $arg) {
    if (str_starts_with($arg, '--assets=')) {
        $assetsArg = substr($arg, strlen('--assets='));
    }
}
$assets = realpath($assetsArg ?? BACKEND_DIR . '/../src/assets/projects');
if ($assets === false || !is_file("{$assets}/manifest.json")) {
    fwrite(STDERR, "Нет manifest.json в папке с фото. Укажи её: --assets=/путь/к/projects (собирает scripts/import_assets.py)\n");
    exit(1);
}
$manifest = json_decode(file_get_contents("{$assets}/manifest.json"), true);

// Порядок и тексты — как на текущем сайте.
$projects = [
    ['dont-worry-its-private-here', 'Don’t Worry. It’s Private Here', '', 'Monumental stained-glass work in collaboration with Sub Rosa'],
    ['sculptural-lighting', 'Sculptural lighting design', '', 'Glass, epoxy resin'],
    ['the-5th-phase', 'The 5-th Phase', 'Zürich, Switzerland', 'Video installation, Architecture Festival Zürich 2026'],
    ['office-plankton', 'Office Plankton’s New Year', 'Kyiv, Ukraine', 'Personal art exhibition, TAM art space'],
    ['men', 'Men', '', 'Watercolors'],
    ['vyshnevyi-viter', 'Vyshnevyi Viter', '', 'Feature film, visual identity'],
    ['self', 'Self', 'Kyiv, Ukraine', 'Group exhibition, OctoTower Galerie'],
    ['women', 'Women', '', 'Ink drawings'],
    ['architecture', 'Architecture', 'Kyiv, Ukraine', 'Group exhibition × Harald Alff, Goethe-Institut in Ukraine'],
    ['my-life', 'My Life', 'Sumy, Ukraine', 'Personal art exhibition'],
    ['photo-scans', 'Photo scans', '', ''],
    ['adrum', 'ADRUM', 'Barcelona, Spain', 'Group exhibition'],
    ['mixed-media', 'Mixed media on paper', '', ''],
    ['drawings', 'Drawings', '', ''],
    ['sketches', 'Sketches', '', 'Drawings'],
];

$existing = (int) Db::one('SELECT COUNT(*) AS n FROM cards')['n'];
if ($existing > 0) {
    if (!in_array('--reset', $argv, true)) {
        echo "В базе уже {$existing} карточек. Чтобы перезалить, добавь --reset\n";
        exit(0);
    }
    if (empty(config()['demo']['enabled']) && !in_array('--force', $argv, true)) {
        fwrite(STDERR, "Сброс удалит все карточки и файлы. Он разрешён только на демо (demo.enabled = true в config.php).\n"
            . "Если это точно не боевой сайт — добавь --force.\n");
        exit(1);
    }
    foreach (Db::all('SELECT id FROM cards') as $card) {
        Cards::delete((int) $card['id']);
    }
}

$copy = function (string $slug, string $file) use ($assets): string {
    $ext = pathinfo($file, PATHINFO_EXTENSION);
    return Media::store(fn (string $target) => copy("{$assets}/{$slug}/{$file}", $target), $ext);
};

foreach ($projects as $position => [$slug, $title, $location, $description]) {
    $entry = $manifest[$slug] ?? null;
    if ($entry === null) {
        fwrite(STDERR, "!! нет ассетов для {$slug}, пропускаю\n");
        continue;
    }
    $cardId = Db::insert(
        'INSERT INTO cards (title, location, description, position, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
        [$title, $location, $description, $position, now(), now()],
    );

    $images = $entry['images'];
    // Основное медиа: видео, если есть, иначе первое фото (обложка).
    if ($entry['video']) {
        Media::attach($cardId, 'main', 'video', $copy($slug, $entry['video']), $entry['videoWidth'] ?? null, $entry['videoHeight'] ?? null);
    } else {
        $first = array_shift($images);
        [$w, $h] = getimagesize("{$assets}/{$slug}/{$first}");
        Media::attach($cardId, 'main', 'image', $copy($slug, $first), $w, $h);
    }
    foreach ($images as $file) {
        [$w, $h] = getimagesize("{$assets}/{$slug}/{$file}");
        Media::attach($cardId, 'secondary', 'image', $copy($slug, $file), $w, $h);
    }
    echo "{$title}: " . (count($entry['images']) + ($entry['video'] ? 1 : 0)) . " файлов\n";
}
echo "Готово\n";
