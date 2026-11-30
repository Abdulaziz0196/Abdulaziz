<?php $pageTitle = ''; $pnames = ['instagram' => 'Instagram', 'tiktok' => 'TikTok', 'youtube' => 'YouTube', 'telegram' => 'Telegram', 'other' => __('smm.other')]; ?>
<section class="hero hero-split">
  <div class="container">
    <div class="hero-grid">
      <div class="reveal">
        <h1><?= e(site_name()) ?><br><?= e(__('home.hero_word')) ?></h1>
        <p class="lead-strong"><?= e(__('home.hero_strong_1')) ?> <span class="accent"><?= e(__('home.hero_strong_2')) ?></span></p>
        <p class="lead"><?= e(__('home.hero_small')) ?></p>
      </div>
      <?php $art = 'smm'; include APP_PATH . '/Views/partials/hero_art.php'; ?>
    </div>
    <div class="hero-actions reveal reveal-2">
      <a href="<?= e(url(auth_user() ? '/order' : '/register')) ?>" class="btn btn-primary"><?= e(__('home.order_now')) ?> <?= icon('arrow-right', 'ic-sm') ?></a>
      <a href="<?= e(url('/smm')) ?>" class="btn btn-outline"><?= icon('list', 'ic-sm') ?> <?= e(__('nav.smm')) ?></a>
    </div>
    <div class="stat-trio reveal reveal-3">
      <div class="card"><?= icon('users') ?><b><?= number_format(max($stats['users'], 0)) ?>+</b><span><?= e(__('home.stat_clients')) ?></span></div>
      <div class="card"><?= icon('zap') ?><b>&lt; 1 min</b><span><?= e(__('home.stat_fast')) ?></span></div>
      <div class="card"><?= icon('message') ?><b>24/7</b><span><?= e(__('home.stat_support')) ?></span></div>
    </div>
  </div>
</section>

<section class="container">
  <div class="section-title"><h2><?= e(__('home.popular')) ?></h2><a href="<?= e(url('/smm')) ?>"><?= e(__('common.view_all')) ?> <?= icon('arrow-right', 'ic-sm') ?></a></div>
  <div class="tiles">
    <?php foreach (['instagram' => 'Instagram', 'tiktok' => 'TikTok', 'youtube' => 'YouTube', 'telegram' => 'Telegram'] as $pl => $pn): ?>
      <a class="tile" href="<?= e(url('/smm', ['platform' => $pl])) ?>"><span class="icon-box <?= e($pl) ?>"><?= platform_icon($pl) ?></span><b><?= e($pn) ?></b><small>Nakrutka</small></a>
    <?php endforeach; ?>
  </div>
  <a class="promo mt-2" href="<?= e(url(auth_user() ? '/order' : '/register')) ?>"><?php include APP_PATH . '/Views/partials/gift.php'; ?><div><b><?= e(tr(setting('promo_smm')) ?: __('home.promo_smm')) ?></b><span class="tiny" style="opacity:.8"><?= e(__('home.promo_cta')) ?> →</span></div></a>
</section>

<section class="hero hero-split" style="margin-top:28px">
  <div class="container">
    <div class="hero-grid">
      <div>
        <h1 style="font-size:clamp(1.6rem,7.4vw,3.2rem)">Hunter SMM<br>&amp; <span class="accent">Hosting</span></h1>
        <p class="lead-strong" style="color:var(--primary-3)"><?= e(__('home.hosting_strong')) ?></p>
        <p class="lead"><?= e(__('home.hosting_small')) ?></p>
      </div>
      <?php $art = 'hosting'; include APP_PATH . '/Views/partials/hero_art.php'; ?>
    </div>
    <div class="hero-actions">
      <a href="<?= e(url('/hosting')) ?>" class="btn btn-primary"><?= e(__('nav.services')) ?> <?= icon('arrow-right', 'ic-sm') ?></a>
      <a href="<?= e(url('/contact')) ?>" class="btn btn-outline"><?= e(__('nav.contact')) ?></a>
    </div>
    <div class="tiles mt-3">
      <a class="tile" href="<?= e(url('/smm')) ?>"><?= icon('users') ?><b><?= e(__('home.tile_smm')) ?></b></a>
      <a class="tile" href="<?= e(url('/hosting')) ?>"><?= icon('globe') ?><b><?= e(__('home.tile_hosting_domain')) ?></b></a>
      <a class="tile" href="<?= e(url('/vps')) ?>"><?= icon('cpu') ?><b><?= e(__('home.tile_servers')) ?></b></a>
      <a class="tile" href="<?= e(url('/contact')) ?>"><?= icon('message') ?><b>24/7</b><small><?= e(__('nav.support_long')) ?></small></a>
    </div>
    <div class="section-title"><h2><?= e(__('home.our_services')) ?></h2><a href="<?= e(url('/pricing')) ?>"><?= e(__('common.view_all')) ?> <?= icon('arrow-right', 'ic-sm') ?></a></div>
    <div class="tiles">
      <a class="tile" href="<?= e(url('/smm')) ?>"><?= icon('cart') ?><b><?= e(__('home.tile_smm')) ?></b></a>
      <a class="tile" href="<?= e(url('/hosting')) ?>"><?= icon('server') ?><b><?= e(__('nav.hosting')) ?></b><small><?= e(__('home.tile_plans')) ?></small></a>
      <a class="tile" href="<?= e(url('/domains')) ?>"><?= icon('globe') ?><b><?= e(__('home.tile_domains')) ?></b></a>
      <a class="tile" href="<?= e(url('/vps')) ?>"><?= icon('monitor') ?><b>VPS / VDS</b></a>
    </div>
    <a class="promo mt-2" href="<?= e(url('/hosting')) ?>"><?php include APP_PATH . '/Views/partials/gift.php'; ?><div><b><?= e(tr(setting('promo_hosting')) ?: __('home.promo_hosting')) ?></b><span class="tiny" style="opacity:.8"><?= e(__('home.view_plans')) ?> →</span></div></a>
  </div>
</section>

<?php if ($popular): ?>
<section class="section" style="padding-bottom:0">
  <div class="container">
    <div class="section-title"><h2><?= e(__('home.top_services')) ?></h2><a href="<?= e(url('/smm')) ?>"><?= e(__('common.view_all')) ?> <?= icon('arrow-right', 'ic-sm') ?></a></div>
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
