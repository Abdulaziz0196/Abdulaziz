<?php $pageTitle = $type === 'shared' ? __('nav.hosting') : strtoupper($type); ?>
<section class="hero hero-split">
  <div class="container">
    <div class="hero-grid">
      <div>
        <h1 style="font-size:clamp(1.6rem,7.4vw,3.2rem)"><?= e(__('hosting.title_' . $type)) ?></h1>
        <p class="lead"><?= e(__('hosting.lead_' . $type)) ?></p>
      </div>
      <?php $art = 'hosting'; include APP_PATH . '/Views/partials/hero_art.php'; ?>
    </div>
    <div class="tabs mt-2" style="max-width:480px">
      <a href="<?= e(url('/hosting')) ?>" class="<?= $type === 'shared' ? 'active' : '' ?>">PHP Hosting</a>
      <a href="<?= e(url('/vps')) ?>" class="<?= $type === 'vps' ? 'active' : '' ?>">VPS</a>
      <a href="<?= e(url('/vds')) ?>" class="<?= $type === 'vds' ? 'active' : '' ?>">VDS</a>
      <a href="<?= e(url('/domains')) ?>"><?= e(__('nav.domains')) ?></a>
    </div>
  </div>
</section>
<section class="section" style="padding-top:24px">
  <div class="container">
    <?php if (!$plans): ?>
      <div class="card"><?php $icon = 'server'; $title = __('hosting.no_plans'); $text = __('hosting.no_plans_text'); include APP_PATH . '/Views/partials/empty.php'; ?></div>
    <?php else: ?>
      <div class="plans"><?php foreach ($plans as $plan) { include APP_PATH . '/Views/public/_plan.php'; } ?></div>
    <?php endif; ?>
    <div class="grid-3 mt-4">
      <?php foreach ($type === 'shared'
          ? [['lock', 'feat_ssl'], ['refresh', 'feat_backup'], ['zap', 'feat_nvme'], ['layers', 'feat_php'], ['shield', 'feat_ddos'], ['message', 'feat_support']]
          : [['cpu', 'feat_kvm'], ['monitor', 'feat_root'], ['activity', 'feat_net'], ['shield', 'feat_ddos'], ['refresh', 'feat_reinstall'], ['message', 'feat_support']] as [$ic, $k]): ?>
        <div class="card feature"><span class="icon-box"><?= icon($ic) ?></span><div><h3><?= e(__('hosting.' . $k . '_t')) ?></h3><p><?= e(__('hosting.' . $k . '_d')) ?></p></div></div>
      <?php endforeach; ?>
    </div>
  </div>
</section>
