<div class="card mt"><h1><?= e(t('install.welcome')) ?></h1><p class="muted"><?= e(t('install.step1')) ?></p>
  <ul class="ready"><?php foreach ($checks as $c): ?><li><span class="dot <?= $c['ok'] ? 'ok' : 'no' ?>"></span> <b><?= e($c['label']) ?></b> <span class="muted small"><?= e($c['detail']) ?></span><?= !$c['ok'] && !$c['required'] ? ' <span class="badge badge-mute">optional</span>' : '' ?></li><?php endforeach; ?></ul>
  <?php if ($ok): ?><a class="btn mt" href="<?= e(url('/install/database')) ?>"><?= e(t('install.next')) ?> →</a>
  <?php else: ?><div class="flash flash-error"><?= e(t('install.req_fail')) ?></div><a class="btn btn-ghost" href="<?= e(url('/install')) ?>"><?= e(t('install.recheck')) ?></a><?php endif; ?></div>
