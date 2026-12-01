<?php use Hunter\Core\I18n; ?>
<!doctype html>
<html lang="<?= e(I18n::lang()) ?>" data-base="">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex">
<title>Hunter Hosting — <?= e(t('install.title')) ?></title>
<link rel="icon" href="<?= e(asset('img/favicon.svg')) ?>" type="image/svg+xml">
<link rel="stylesheet" href="<?= e(asset('css/app.css')) ?>"></head>
<body style="padding-bottom:30px">
<div class="container" style="max-width:720px">
  <div class="nav"><a class="brand" href="#"><?= \Hunter\Core\View::partial('partials/logo', ['gid' => 1]) ?><span>Hunter<b>Hosting</b></span></a>
    <div class="nav-right"><div class="lang"><?php foreach (['uz', 'ru', 'en'] as $c): ?><a href="<?= e(url('/install?lang=' . $c)) ?>" class="<?= I18n::lang() === $c ? 'on' : '' ?>"><?= strtoupper($c) ?></a><?php endforeach; ?></div></div></div>
  <?= \Hunter\Core\View::partial('partials/flash') ?>
  <?= $content ?>
</div></body></html>
