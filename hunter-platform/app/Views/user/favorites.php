<?php $pageTitle = __('nav.favorites'); ?>
<div class="page-head"><div><h1><?= e(__('nav.favorites')) ?></h1><p><?= e(__('favorites.subtitle')) ?></p></div></div>
<div class="card">
<?php if (!$items): ?>
  <?php $icon = 'heart'; $title = __('favorites.empty'); $text = __('favorites.empty_text'); $action = '<a class="btn btn-primary" href="' . e(url('/smm')) . '">' . e(__('home.view_services')) . '</a>'; include APP_PATH . '/Views/partials/empty.php'; ?>
<?php else: foreach ($items as $s): ?>
  <div class="service-row">
    <button class="icon-btn fav-btn on" data-fav="<?= e(url('/favorites/' . $s['id'])) ?>" data-auth="1" aria-label="<?= e(__('nav.favorites')) ?>"><?= icon('heart', 'ic-sm') ?></button>
    <div class="grow"><div class="name"><?= e(tr($s['name'])) ?></div><div class="meta"><span><?= e(tr($s['category_name'])) ?></span><span><?= e(__('smm.min')) ?> <?= number_format((int) $s['min_qty']) ?></span></div></div>
    <div class="text-right"><div class="price"><?= money($s['rate_per_1000']) ?><small>/ 1000</small></div><?php if ($s['is_active']): ?><a class="btn btn-primary btn-xs mt-1" href="<?= e(url('/order', ['service' => $s['id']])) ?>"><?= e(__('smm.buy')) ?></a><?php else: ?><span class="badge badge-muted"><?= e(__('smm.unavailable')) ?></span><?php endif; ?></div>
  </div>
<?php endforeach; endif; ?>
</div>
