<?php $pageTitle = __('nav.about'); ?>
<section class="hero"><div class="hero-orb"></div><div class="container">
  <div class="eyebrow"><?= icon('info', 'ic-sm') ?> <?= e(__('nav.about')) ?></div>
  <h1><?= e(__('about.title')) ?></h1><p class="lead"><?= e(__('about.lead')) ?></p>
</div></section>
<section class="section" style="padding-top:10px"><div class="container">
  <div class="grid-3">
    <?php foreach ([['rocket', 'mission'], ['shield', 'trust'], ['users', 'team']] as [$ic, $k]): ?>
      <div class="card"><span class="icon-box"><?= icon($ic) ?></span><h3 class="mt-2"><?= e(__('about.' . $k . '_t')) ?></h3><p class="text-muted mb-0"><?= e(__('about.' . $k . '_d')) ?></p></div>
    <?php endforeach; ?>
  </div>
  <div class="card mt-3 prose" style="max-width:none"><p><?= e(__('about.body_1')) ?></p><p class="mb-0"><?= e(__('about.body_2')) ?></p></div>
</div></section>
