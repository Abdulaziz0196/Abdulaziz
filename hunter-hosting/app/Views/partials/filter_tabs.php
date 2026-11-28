<?php /** @var string $basePath @var array $values @var string $current @var string $prefix */ ?>
<div class="tabs"><a href="<?= e(url($basePath)) ?>" class="<?= $current === '' ? 'on' : '' ?>"><?= e(t('common.all')) ?></a>
<?php foreach ($values as $v): ?><a href="<?= e(url($basePath . '?status=' . $v)) ?>" class="<?= $current === $v ? 'on' : '' ?>"><?= e(t('status.' . $v)) ?></a><?php endforeach; ?></div>
