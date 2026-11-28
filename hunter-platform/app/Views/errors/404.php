<div class="card card-glow reveal" style="padding:36px 24px">
  <div class="icon-box solid lg" style="margin:0 auto 16px"><?= icon('search', 'ic-lg') ?></div>
  <div class="gradient-text" style="font-size:3.4rem;font-weight:800;line-height:1">404</div>
  <h1 style="font-size:1.4rem" class="mt-2"><?= e(__('errors.404')) ?></h1>
  <p class="text-muted"><?= e(__('errors.404_text')) ?></p>
  <a href="<?= e(url('/')) ?>" class="btn btn-primary mt-1"><?= icon('home') ?> <?= e(__('nav.home')) ?></a>
</div>
