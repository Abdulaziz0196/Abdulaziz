<?php $pageTitle = ''; $pnames = ['instagram' => 'Instagram', 'tiktok' => 'TikTok', 'youtube' => 'YouTube', 'telegram' => 'Telegram', 'other' => __('smm.other')]; ?>
<section class="hero">
  <div class="hero-orb"></div>
  <div class="container">
    <div class="hero-badge reveal"><b><?= e(__('home.badge_new')) ?></b> <?= e(__('home.badge')) ?></div>
    <h1 class="reveal reveal-2"><?= e(__('home.title_1')) ?> <span class="gradient-text"><?= e(__('home.title_2')) ?></span></h1>
    <p class="lead reveal reveal-3"><?= e(__('home.lead')) ?></p>
    <div class="hero-actions reveal reveal-4">
      <a href="<?= e(url('/nakrutka')) ?>" class="btn btn-primary btn-lg"><?= icon('trending') ?> <?= e(__('home.cta_smm')) ?></a>
      <a href="<?= e(url('/hosting')) ?>" class="btn btn-outline btn-lg"><?= icon('server') ?> <?= e(__('home.cta_hosting')) ?></a>
    </div>
    <div class="hero-stats">
      <div class="card"><b class="gradient-text"><?= number_format(max($stats['services'], 0)) ?>+</b><span><?= e(__('home.stat_services')) ?></span></div>
      <div class="card"><b class="gradient-text"><?= number_format($stats['orders']) ?></b><span><?= e(__('home.stat_orders')) ?></span></div>
      <div class="card"><b class="gradient-text">24/7</b><span><?= e(__('home.stat_support')) ?></span></div>
      <div class="card"><b class="gradient-text">99.9%</b><span><?= e(__('home.stat_uptime')) ?></span></div>
    </div>
  </div>
</section>

<section class="section" style="padding-top:20px">
  <div class="container">
    <div class="split-cards">
      <div class="card card-glow biz-card">
        <span class="icon-box solid lg"><?= icon('trending', 'ic-lg') ?></span>
        <h3>Hunter Nakrutka / SMM</h3>
        <p class="text-muted"><?= e(__('home.smm_text')) ?></p>
        <ul>
          <li><?= icon('check') ?> <?= e(__('home.smm_f1')) ?></li>
          <li><?= icon('check') ?> <?= e(__('home.smm_f2')) ?></li>
          <li><?= icon('check') ?> <?= e(__('home.smm_f3')) ?></li>
        </ul>
        <a href="<?= e(url('/smm')) ?>" class="btn btn-primary"><?= e(__('home.view_services')) ?> <?= icon('arrow-right', 'ic-sm') ?></a>
      </div>
      <div class="card biz-card">
        <span class="icon-box lg"><?= icon('server', 'ic-lg') ?></span>
        <h3>Hunter Hosting / Domains / VPS</h3>
        <p class="text-muted"><?= e(__('home.hosting_text')) ?></p>
        <ul>
          <li><?= icon('check') ?> <?= e(__('home.hosting_f1')) ?></li>
          <li><?= icon('check') ?> <?= e(__('home.hosting_f2')) ?></li>
          <li><?= icon('check') ?> <?= e(__('home.hosting_f3')) ?></li>
        </ul>
        <a href="<?= e(url('/hosting')) ?>" class="btn btn-outline"><?= e(__('home.view_plans')) ?> <?= icon('arrow-right', 'ic-sm') ?></a>
      </div>
    </div>
  </div>
</section>

<section class="section">
  <div class="container">
    <div class="section-head">
      <div class="eyebrow"><?= icon('zap', 'ic-sm') ?> <?= e(__('home.platforms_eyebrow')) ?></div>
      <h2><?= e(__('home.platforms_title')) ?></h2>
      <p><?= e(__('home.platforms_text')) ?></p>
    </div>
    <div class="grid-auto">
      <?php foreach (['instagram', 'tiktok', 'youtube', 'telegram', 'other'] as $pl):
          $row = current(array_filter($platforms, static fn ($r) => $r['platform'] === $pl)) ?: ['n' => 0, 'min_rate' => null]; ?>
        <a href="<?= e(url('/smm', ['platform' => $pl])) ?>" class="card card-link platform-tile">
          <span class="icon-box <?= e($pl) ?>"><?= platform_icon($pl) ?></span>
          <div>
            <div class="name"><?= e($pnames[$pl]) ?></div>
            <div class="meta"><?= (int) $row['n'] ?> <?= e(__('home.services_count')) ?><?php if ($row['min_rate'] !== null): ?> · <?= e(__('common.from')) ?> <?= money($row['min_rate']) ?><?php endif; ?></div>
          </div>
        </a>
      <?php endforeach; ?>
    </div>
  </div>
</section>

<?php if ($popular): ?>
<section class="section" style="padding-top:0">
  <div class="container">
    <div class="row-between mb-2"><h2 class="mb-0" style="font-size:1.3rem"><?= e(__('home.popular')) ?></h2><a href="<?= e(url('/smm')) ?>" class="small"><?= e(__('common.view_all')) ?> →</a></div>
    <div class="grid-2">
      <?php foreach ($popular as $s): ?>
        <a href="<?= e(url('/order', ['service' => $s['id']])) ?>" class="service-row card-link">
          <span class="icon-box sm <?= e($s['platform']) ?>"><?= platform_icon($s['platform']) ?></span>
          <div class="grow"><div class="name truncate"><?= e(tr($s['name'])) ?></div><div class="meta"><span><?= e(__('smm.min')) ?> <?= number_format((int) $s['min_qty']) ?></span><?php if ($s['avg_time']): ?><span>⏱ <?= e($s['avg_time']) ?></span><?php endif; ?></div></div>
          <div class="price"><?= money($s['rate_per_1000']) ?><small>/ 1000</small></div>
        </a>
      <?php endforeach; ?>
    </div>
  </div>
</section>
<?php endif; ?>

<section class="section">
  <div class="container">
    <div class="section-head">
      <div class="eyebrow"><?= icon('server', 'ic-sm') ?> <?= e(__('home.hosting_eyebrow')) ?></div>
      <h2><?= e(__('home.hosting_title')) ?></h2>
    </div>
    <div class="plans">
      <?php foreach ($plans as $plan) { include APP_PATH . '/Views/public/_plan.php'; } ?>
    </div>
    <div class="card mt-3">
      <div class="row-between wrap">
        <div><h3 class="mb-0"><?= e(__('home.domain_title')) ?></h3><p class="text-muted small mb-0"><?= e(__('home.domain_text')) ?></p></div>
      </div>
      <form action="<?= e(url('/domains')) ?>" method="get" class="row mt-2">
        <div class="input-group grow" style="flex:1"><?= icon('search') ?><input class="input" name="q" placeholder="example" aria-label="<?= e(__('domain.search')) ?>"></div>
        <button class="btn btn-primary"><?= e(__('domain.search')) ?></button>
      </form>
      <div class="chips mt-2">
        <?php foreach ($tlds as $t): ?><span class="chip">.<?= e($t['tld']) ?> <span class="count"><?= money($t['register_price']) ?></span></span><?php endforeach; ?>
      </div>
    </div>
  </div>
</section>

<section class="section">
  <div class="container">
    <div class="section-head"><h2><?= e(__('home.why_title')) ?></h2></div>
    <div class="grid-3">
      <?php foreach ([['zap', 'why_1'], ['shield', 'why_2'], ['wallet', 'why_3'], ['message', 'why_4'], ['globe', 'why_5'], ['activity', 'why_6']] as [$ic, $k]): ?>
        <div class="card feature"><span class="icon-box"><?= icon($ic) ?></span><div><h3><?= e(__('home.' . $k . '_t')) ?></h3><p><?= e(__('home.' . $k . '_d')) ?></p></div></div>
      <?php endforeach; ?>
    </div>
  </div>
</section>

<section class="section">
  <div class="container">
    <div class="card card-glow text-center" style="padding:32px 20px;background:radial-gradient(600px 200px at 50% 0%, rgba(168,85,247,.3), transparent 70%), var(--surface)">
      <h2><?= e(__('home.cta_title')) ?></h2>
      <p class="text-muted"><?= e(__('home.cta_text')) ?></p>
      <a href="<?= e(url(auth_user() ? '/order' : '/register')) ?>" class="btn btn-primary btn-lg"><?= icon('rocket') ?> <?= e(__('home.cta_button')) ?></a>
    </div>
  </div>
</section>
