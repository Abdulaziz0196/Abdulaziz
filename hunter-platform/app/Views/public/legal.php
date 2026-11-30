<?php $pageTitle = __('legal.' . $doc . '_title'); ?>
<section class="section" style="padding-top:32px"><div class="container">
  <h1><?= e(__('legal.' . $doc . '_title')) ?></h1>
  <p class="text-muted small"><?= e(__('legal.updated')) ?>: <?= date('d.m.Y', filemtime(BASE_PATH . '/languages/' . locale() . '.php')) ?></p>
  <div class="card prose" style="max-width:none">
    <?php for ($i = 1; $i <= 8; $i++): if (!\App\Core\Lang::has('legal.' . $doc . '_h' . $i)) break; ?>
      <h2><?= $i ?>. <?= e(__('legal.' . $doc . '_h' . $i)) ?></h2>
      <p><?= e(__('legal.' . $doc . '_p' . $i, ['site' => site_name(), 'email' => (string) setting('support_email')])) ?></p>
    <?php endfor; ?>
  </div>
</div></section>
