<?php $u = \Hunter\Core\Auth::user(); ?>
<div class="page-head"><h1><?= e(t('acc.hello', ['name' => explode(' ', $u['name'])[0]])) ?> 👋</h1></div>
<div class="card glow mb" style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap">
  <div class="stat"><span><?= e(t('acc.balance')) ?></span><b><?= e(money($u['balance'])) ?> <small class="muted"><?= e(t('currency')) ?></small></b></div>
  <a class="btn" href="<?= e(url('/account/balance')) ?>"><?= icon('plus', 18) ?> <?= e(t('balance.topup')) ?></a>
</div>
<div class="grid g4 mb">
  <?php foreach ([['services', 'server', 'acc.services', '/account/services'], ['domains', 'globe', 'acc.domains', '/account/domains'], ['invoices', 'file', 'acc.unpaid', '/account/invoices'], ['tickets', 'chat', 'acc.open_tickets', '/account/tickets']] as [$k, $ic, $label, $href]): ?>
    <a class="card" href="<?= e(url($href)) ?>" style="color:inherit;text-decoration:none"><div class="stat-ic"><?= icon($ic, 22) ?></div><div class="stat"><b><?= (int) $stats[$k] ?></b><span><?= e(t($label)) ?></span></div></a>
  <?php endforeach; ?>
</div>
<div class="page-head"><h2><?= e(t('acc.active_services')) ?></h2><a class="btn btn-sm" href="<?= e(url('/hosting')) ?>"><?= icon('plus', 16) ?> <?= e(t('acc.order_new')) ?></a></div>
<?php if (!$services): ?>
  <div class="card center"><p class="muted"><?= e(t('acc.no_services')) ?></p><a class="btn" href="<?= e(url('/hosting')) ?>"><?= e(t('home.cta_btn')) ?></a></div>
<?php else: foreach ($services as $s): ?>
  <a class="card mb" href="<?= e(url('/account/services/' . $s['id'])) ?>" style="display:flex;justify-content:space-between;gap:10px;align-items:center;color:inherit;text-decoration:none">
    <div><b><?= e($s['plan_name']) ?></b><div class="muted small"><?= e($s['domain'] ?: '—') ?> · <?= e(t('svc.due')) ?>: <?= e(fmt_date($s['next_due_at'])) ?></div></div><?= status_badge($s['status']) ?></a>
<?php endforeach; endif; ?>
