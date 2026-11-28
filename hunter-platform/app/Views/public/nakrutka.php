<?php $pageTitle = __('nav.nakrutka'); $pnames = ['instagram' => 'Instagram', 'tiktok' => 'TikTok', 'youtube' => 'YouTube', 'telegram' => 'Telegram', 'other' => __('smm.other')]; ?>
<section class="hero" style="padding-bottom:10px">
  <div class="hero-orb"></div>
  <div class="container">
    <div class="eyebrow"><?= icon('trending', 'ic-sm') ?> Hunter Nakrutka</div>
    <h1><?= e(__('nakrutka.title')) ?></h1>
    <p class="lead"><?= e(__('nakrutka.lead')) ?></p>
    <div class="hero-actions"><a href="<?= e(url('/order')) ?>" class="btn btn-primary btn-lg"><?= icon('plus') ?> <?= e(__('nav.new_order')) ?></a><a href="<?= e(url('/smm')) ?>" class="btn btn-outline btn-lg"><?= icon('list') ?> <?= e(__('nakrutka.all_services')) ?></a></div>
  </div>
</section>
<section class="section" style="padding-top:24px">
  <div class="container stack">
    <?php foreach ($platforms as $pl => $cats): if (!$cats) continue; ?>
      <div class="card">
        <div class="card-head"><div class="row"><span class="icon-box <?= e($pl) ?>"><?= platform_icon($pl) ?></span><h2 class="mb-0" style="font-size:1.25rem"><?= e($pnames[$pl]) ?></h2></div><a class="btn btn-ghost btn-sm" href="<?= e(url('/smm', ['platform' => $pl])) ?>"><?= e(__('common.view_all')) ?></a></div>
        <div class="grid-3">
          <?php foreach ($cats as $c): ?>
            <a href="<?= e(url('/smm', ['category' => $c['id']])) ?>" class="service-row card-link">
              <div class="grow"><div class="name"><?= e(tr($c['name'])) ?></div><div class="meta"><span><?= (int) $c['n'] ?> <?= e(__('home.services_count')) ?></span></div></div>
              <?php if ($c['min_rate'] !== null): ?><div class="price"><?= money($c['min_rate']) ?><small><?= e(__('common.from')) ?> / 1000</small></div><?php endif; ?>
            </a>
          <?php endforeach; ?>
        </div>
      </div>
    <?php endforeach; ?>
    <div class="grid-3">
      <div class="card feature"><span class="icon-box"><?= icon('link') ?></span><div><h3><?= e(__('nakrutka.step1_t')) ?></h3><p><?= e(__('nakrutka.step1_d')) ?></p></div></div>
      <div class="card feature"><span class="icon-box"><?= icon('wallet') ?></span><div><h3><?= e(__('nakrutka.step2_t')) ?></h3><p><?= e(__('nakrutka.step2_d')) ?></p></div></div>
      <div class="card feature"><span class="icon-box"><?= icon('rocket') ?></span><div><h3><?= e(__('nakrutka.step3_t')) ?></h3><p><?= e(__('nakrutka.step3_d')) ?></p></div></div>
    </div>
  </div>
</section>
