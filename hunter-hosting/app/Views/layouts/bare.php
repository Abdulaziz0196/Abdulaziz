<!doctype html><html lang="<?= e(\Hunter\Core\I18n::lang()) ?>"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title><?= e($title ?? 'Error') ?></title><link rel="stylesheet" href="<?= e(asset('css/app.css')) ?>"></head><body><div class="container"><?= $content ?></div></body></html>
