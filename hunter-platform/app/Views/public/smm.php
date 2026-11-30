<?php $pageTitle = __('nav.smm'); $logged = auth_user() !== null; $pnames = ['instagram' => 'Instagram', 'tiktok' => 'TikTok', 'youtube' => 'YouTube', 'telegram' => 'Telegram', 'other' => __('smm.other')]; ?>
<section class="section" style="padding-top:28px">
  <div class="container">
    <div class="page-head"><div><h1><?= e(__('smm.catalog_title')) ?></h1><p><?= e(__('smm.catalog_text')) ?></p></div></div>
    <form method="get" class="toolbar">
      <?php if ($platform): ?><input type="hidden" name="platform" value="<?= e($platform) ?>"><?php endif; ?>
      <div class="input-group grow"><?= icon('search') ?><input class="input" type="search" name="q" value="<?= e($q) ?>" placeholder="<?= e(__('smm.search_placeholder')) ?>"></div>
      <button class="btn btn-primary"><?= e(__('common.search')) ?></button>
    </form>
    <div class="chips mb-3">
      <a class="chip <?= $platform === '' ? 'active' : '' ?>" href="<?= e(url('/smm')) ?>"><?= e(__('common.all')) ?></a>
      <?php foreach ($pnames as $k => $n): ?><a class="chip <?= $platform === $k ? 'active' : '' ?>" href="<?= e(url('/smm', ['platform' => $k])) ?>"><?= platform_icon($k) ?> <?= e($n) ?></a><?php endforeach; ?>
    </div>
    <?php if (!$grouped): ?>
      <div class="card"><?php $icon = 'search'; $title = __('smm.no_results'); $text = __('smm.no_results_text'); include APP_PATH . '/Views/partials/empty.php'; ?></div>
    <?php endif; ?>
    <div class="stack">
    <?php foreach ($grouped as $g): ?>
      <div class="card">
        <div class="card-head"><div class="row"><span class="icon-box sm <?= e($g['platform']) ?>"><?= platform_icon($g['platform']) ?></span><h3><?= e(tr($g['name'])) ?></h3></div><span class="badge badge-muted badge-plain"><?= count($g['items']) ?></span></div>
        <?php foreach ($g['items'] as $s): ?>
          <div class="service-row">
            <button class="icon-btn fav-btn <?= in_array((int) $s['id'], $favorites, true) ? 'on' : '' ?>" data-fav="<?= e(url('/favorites/' . $s['id'])) ?>" data-auth="<?= $logged ? '1' : '0' ?>" data-login="<?= e(url('/login')) ?>" aria-label="<?= e(__('nav.favorites')) ?>"><?= icon('heart', 'ic-sm') ?></button>
            <div class="grow">
              <div class="name"><span class="text-muted">#<?= (int) $s['id'] ?></span> <?= e(tr($s['name'])) ?></div>
              <div class="meta">
                <span><?= e(__('smm.min')) ?>: <?= number_format((int) $s['min_qty']) ?></span><span><?= e(__('smm.max')) ?>: <?= number_format((int) $s['max_qty']) ?></span>
                <?php if ($s['avg_time']): ?><span>⏱ <?= e($s['avg_time']) ?></span><?php endif; ?>
                <?php if ($s['refill']): ?><span class="text-success">♻ <?= e(__('smm.refill')) ?></span><?php endif; ?>
              </div>
              <?php if (tr($s['description'])): ?><div class="tiny text-muted mt-1"><?= e(tr($s['description'])) ?></div><?php endif; ?>
            </div>
            <div class="text-right">
              <div class="price"><?= money($s['rate_per_1000']) ?><small>/ 1000</small></div>
              <a href="<?= e(url('/order', ['service' => $s['id']])) ?>" class="btn btn-primary btn-xs mt-1"><?= e(__('smm.buy')) ?></a>
            </div>
          </div>
        <?php endforeach; ?>
      </div>
    <?php endforeach; ?>
    </div>
  </div>
</section>
