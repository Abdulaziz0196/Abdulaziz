<?php $pageTitle = $u['name']; ?>
<div class="breadcrumb"><a href="<?= e(admin_url('/users')) ?>"><?= e(__('admin.nav.users')) ?></a> / #<?= (int) $u['id'] ?></div>
<div class="page-head"><div class="row"><div class="avatar lg"><?= e(mb_strtoupper(mb_substr($u['name'], 0, 1))) ?></div><div><h1><?= e($u['name']) ?></h1><p class="break"><?= e($u['email']) ?> · <?= e($u['phone'] ?: '—') ?></p></div></div><?= status_badge($u['status']) ?></div>
<div class="grid-4 mb-2">
  <div class="card balance-card stat"><span class="label"><?= e(__('wallet.balance')) ?></span><span class="value"><?= money($u['balance']) ?></span></div>
  <div class="card stat"><span class="label"><?= e(__('admin.deposited')) ?></span><span class="value" style="font-size:1.15rem"><?= money($totals['deposited']) ?></span></div>
  <div class="card stat"><span class="label"><?= e(__('dashboard.spent')) ?></span><span class="value" style="font-size:1.15rem"><?= money($totals['spent']) ?></span></div>
  <div class="card stat"><span class="label"><?= e(__('admin.last_login')) ?></span><span class="value" style="font-size:.95rem"><?= e(fmt_date($u['last_login_at'])) ?></span><span class="tiny text-muted"><?= e($u['last_login_ip'] ?: '') ?></span></div>
</div>
<div class="layout-2">
  <div class="stack">
    <div class="card card-pad-0"><div class="card-head" style="padding:18px 18px 0"><h3><?= e(__('admin.nav.orders')) ?></h3><a class="small" href="<?= e(admin_url('/orders', ['q' => $u['email']])) ?>"><?= e(__('common.view_all')) ?></a></div>
      <div class="table-wrap"><table class="table table-cards"><tbody><?php foreach ($orders as $o): ?><tr><td data-label="#"><a href="<?= e(admin_url('/orders/' . $o['id'])) ?>">#<?= (int) $o['id'] ?></a></td><td class="td-main" data-label=""><?= e(tr($o['service_name'])) ?></td><td data-label="<?= e(__('orders.charge')) ?>"><?= money($o['charge']) ?></td><td data-label="<?= e(__('fields.status')) ?>"><?= status_badge($o['status']) ?></td></tr><?php endforeach; ?></tbody></table></div>
      <?php if (!$orders): ?><p class="text-muted small" style="padding:0 18px 18px"><?= e(__('orders.empty')) ?></p><?php endif; ?></div>
    <div class="card card-pad-0"><div class="card-head" style="padding:18px 18px 0"><h3><?= e(__('nav.transactions')) ?></h3><a class="small" href="<?= e(admin_url('/transactions', ['q' => $u['id']])) ?>"><?= e(__('common.view_all')) ?></a></div>
      <div class="table-wrap"><table class="table table-cards"><tbody><?php foreach ($tx as $t): ?><tr><td data-label="<?= e(__('fields.date')) ?>" class="nowrap"><?= e(fmt_date($t['created_at'])) ?></td><td class="td-main" data-label=""><?= e($t['description']) ?></td><td data-label="<?= e(__('fields.amount')) ?>" class="bold <?= (float) $t['amount'] >= 0 ? 'text-success' : '' ?>"><?= money($t['amount']) ?></td><td data-label="<?= e(__('wallet.balance')) ?>" class="text-muted"><?= money($t['balance_after']) ?></td></tr><?php endforeach; ?></tbody></table></div></div>
    <div class="card"><h3><?= e(__('admin.subscriptions')) ?></h3><div class="divider-list"><?php foreach ($subs as $s): ?><div class="list-item"><span class="icon-box sm"><?= icon($s['type'] === 'domain' ? 'globe' : 'server') ?></span><div class="grow"><div class="title small"><?= e(\App\Services\SubscriptionService::label($s)) ?></div><div class="sub"><?= e(strtoupper($s['type'])) ?> · <?= e(fmt_date($s['expires_at'], false)) ?></div></div><?= status_badge($s['status']) ?></div><?php endforeach; ?></div><?php if (!$subs): ?><p class="text-muted small mb-0">—</p><?php endif; ?></div>
  </div>
  <div class="stack">
    <?php if (can('users.balance')): ?>
    <div class="card">
      <h3><?= e(__('admin.adjust_balance')) ?></h3>
      <form method="post" action="<?= e(admin_url('/users/' . $u['id'] . '/balance')) ?>" data-confirm="<?= e(__('admin.adjust_confirm')) ?>">
        <?= csrf_field() ?>
        <div class="radio-cards mb-2" style="grid-template-columns:1fr 1fr"><label class="radio-card"><input type="radio" name="direction" value="credit" checked><span class="rc-body"><b class="text-success">+ <?= e(__('admin.credit')) ?></b></span></label><label class="radio-card"><input type="radio" name="direction" value="debit"><span class="rc-body"><b class="text-danger">− <?= e(__('admin.debit')) ?></b></span></label></div>
        <div class="field"><label for="amt"><?= e(__('fields.amount')) ?></label><input id="amt" class="input" type="number" step="0.01" min="0.01" name="amount" required></div>
        <div class="field"><label for="note"><?= e(__('fields.reason')) ?></label><input id="note" class="input" name="note" required minlength="3" maxlength="200"></div>
        <button class="btn btn-primary btn-block"><?= e(__('common.save')) ?></button>
      </form>
    </div>
    <?php endif; ?>
    <?php if (can('users')): ?>
    <div class="card">
      <h3><?= e(__('admin.edit_user')) ?></h3>
      <form method="post" action="<?= e(admin_url('/users/' . $u['id'])) ?>">
        <?= csrf_field() ?>
        <div class="field"><label><?= e(__('fields.name')) ?></label><input class="input" name="name" value="<?= e($u['name']) ?>" required></div>
        <div class="field"><label><?= e(__('fields.email')) ?></label><input class="input" type="email" name="email" value="<?= e($u['email']) ?>" required></div>
        <div class="field"><label><?= e(__('fields.phone')) ?></label><input class="input" name="phone" value="<?= e($u['phone']) ?>"></div>
        <div class="form-grid">
          <div class="field"><label><?= e(__('fields.status')) ?></label><select class="input" name="status"><option value="active" <?= $u['status'] === 'active' ? 'selected' : '' ?>><?= e(__('status.active')) ?></option><option value="blocked" <?= $u['status'] === 'blocked' ? 'selected' : '' ?>><?= e(__('status.blocked')) ?></option></select></div>
          <div class="field"><label><?= e(__('common.language')) ?></label><select class="input" name="lang"><?php foreach (\App\Core\Lang::NAMES as $c => $n): ?><option value="<?= e($c) ?>" <?= $u['lang'] === $c ? 'selected' : '' ?>><?= e($n) ?></option><?php endforeach; ?></select></div>
        </div>
        <div class="field"><label><?= e(__('fields.discount_percent')) ?></label><input class="input" type="number" step="0.01" min="0" max="90" name="discount_percent" value="<?= e($u['discount_percent']) ?>"></div>
        <div class="field"><label><?= e(__('fields.new_password')) ?></label><input class="input" type="password" name="password" autocomplete="new-password"><span class="hint"><?= e(__('admin.help.password')) ?></span></div>
        <label class="check mb-2"><input type="checkbox" name="logout_all" value="1"> <?= e(__('admin.logout_all_sessions')) ?> (<?= count($sessions) ?>)</label>
        <button class="btn btn-primary btn-block"><?= e(__('common.save')) ?></button>
      </form>
    </div>
    <?php endif; ?>
  </div>
</div>
