<?php $pageTitle = __('nav.pricing'); ?>
<section class="section" style="padding-top:32px">
  <div class="container">
    <div class="section-head"><h1><?= e(__('pricing.title')) ?></h1><p><?= e(__('pricing.lead')) ?></p></div>
    <div class="card card-pad-0 mb-3">
      <div class="card-head" style="padding:18px 18px 0"><h3><?= icon('zap') ?> SMM</h3><a class="btn btn-ghost btn-sm" href="<?= e(url('/smm')) ?>"><?= e(__('common.view_all')) ?></a></div>
      <div class="table-wrap"><table class="table table-cards">
        <thead><tr><th>#</th><th><?= e(__('fields.service')) ?></th><th><?= e(__('smm.per_1000')) ?></th><th><?= e(__('smm.min')) ?> / <?= e(__('smm.max')) ?></th><th></th></tr></thead>
        <tbody><?php foreach ($services as $s): ?>
          <tr><td data-label="#"><?= (int) $s['id'] ?></td><td class="td-main" data-label=""><span class="row"><span class="icon-box sm <?= e($s['platform']) ?>"><?= platform_icon($s['platform']) ?></span><span><?= e(tr($s['name'])) ?></span></span></td>
          <td data-label="<?= e(__('smm.per_1000')) ?>" class="bold"><?= money($s['rate_per_1000']) ?></td>
          <td data-label="<?= e(__('smm.min')) ?> / <?= e(__('smm.max')) ?>"><?= number_format((int) $s['min_qty']) ?> / <?= number_format((int) $s['max_qty']) ?></td>
          <td data-label=""><a class="btn btn-primary btn-xs" href="<?= e(url('/order', ['service' => $s['id']])) ?>"><?= e(__('smm.buy')) ?></a></td></tr>
        <?php endforeach; ?></tbody>
      </table></div>
    </div>
    <div class="card card-pad-0 mb-3">
      <div class="card-head" style="padding:18px 18px 0"><h3><?= icon('server') ?> <?= e(__('nav.hosting')) ?> / VPS / VDS</h3></div>
      <div class="table-wrap"><table class="table table-cards">
        <thead><tr><th><?= e(__('fields.plan')) ?></th><th><?= e(__('fields.type')) ?></th><th><?= e(__('hosting.resources')) ?></th><th><?= e(__('hosting.month')) ?></th><th><?= e(__('hosting.annual')) ?></th><th></th></tr></thead>
        <tbody><?php foreach ($plans as $p): ?>
          <tr><td class="td-main" data-label=""><?= e(tr($p['name'])) ?></td><td data-label="<?= e(__('fields.type')) ?>"><?= e(strtoupper($p['type'])) ?></td>
          <td data-label="<?= e(__('hosting.resources')) ?>"><?= (int) $p['disk_gb'] ?> GB<?= $p['ram_mb'] ? ' · ' . round($p['ram_mb'] / 1024, 1) . ' GB RAM' : '' ?><?= $p['cpu_cores'] ? ' · ' . (int) $p['cpu_cores'] . ' CPU' : '' ?></td>
          <td data-label="<?= e(__('hosting.month')) ?>" class="bold"><?= money($p['price_monthly']) ?></td><td data-label="<?= e(__('hosting.annual')) ?>"><?= $p['price_annual'] ? money($p['price_annual']) : '—' ?></td>
          <td data-label=""><a class="btn btn-outline btn-xs" href="<?= e(url('/hosting/order/' . $p['id'])) ?>"><?= e(__('hosting.order')) ?></a></td></tr>
        <?php endforeach; ?></tbody>
      </table></div>
    </div>
    <div class="card card-pad-0">
      <div class="card-head" style="padding:18px 18px 0"><h3><?= icon('globe') ?> <?= e(__('nav.domains')) ?></h3></div>
      <div class="table-wrap"><table class="table table-cards">
        <thead><tr><th><?= e(__('fields.tld')) ?></th><th><?= e(__('domain.register')) ?></th><th><?= e(__('domain.renew')) ?></th><th><?= e(__('domain.transfer')) ?></th></tr></thead>
        <tbody><?php foreach ($tlds as $t): ?>
          <tr><td class="td-main" data-label="">.<?= e($t['tld']) ?></td><td data-label="<?= e(__('domain.register')) ?>"><?= money($t['register_price']) ?></td><td data-label="<?= e(__('domain.renew')) ?>"><?= money($t['renew_price']) ?></td><td data-label="<?= e(__('domain.transfer')) ?>"><?= $t['transfer_price'] !== null ? money($t['transfer_price']) : '—' ?></td></tr>
        <?php endforeach; ?></tbody>
      </table></div>
    </div>
  </div>
</section>
