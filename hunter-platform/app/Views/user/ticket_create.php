<?php $pageTitle = __('tickets.new'); $pre = \App\Core\Request::int('order'); ?>
<div class="breadcrumb"><a href="<?= e(url('/tickets')) ?>"><?= e(__('nav.tickets')) ?></a> / <?= e(__('tickets.new')) ?></div>
<div class="page-head"><div><h1><?= e(__('tickets.new')) ?></h1><p><?= e(__('tickets.new_text')) ?></p></div></div>
<div class="card" style="max-width:760px">
  <form method="post" action="<?= e(url('/tickets')) ?>" enctype="multipart/form-data">
    <?= csrf_field() ?>
    <div class="field"><label for="subject"><?= e(__('fields.subject')) ?></label><input id="subject" class="input" name="subject" value="<?= e(old('subject')) ?>" required maxlength="190"></div>
    <div class="form-grid">
      <div class="field"><label for="department"><?= e(__('fields.department')) ?></label><select id="department" class="input" name="department"><?php foreach (\App\Controllers\User\TicketController::DEPARTMENTS as $d): ?><option value="<?= e($d) ?>" <?= old('department', $pre ? 'smm' : '') === $d ? 'selected' : '' ?>><?= e(__('tickets.dept_' . $d)) ?></option><?php endforeach; ?></select></div>
      <div class="field"><label for="priority"><?= e(__('fields.priority')) ?></label><select id="priority" class="input" name="priority"><?php foreach (['low', 'normal', 'high'] as $pr): ?><option value="<?= $pr ?>" <?= old('priority', 'normal') === $pr ? 'selected' : '' ?>><?= e(__('tickets.priority_' . $pr)) ?></option><?php endforeach; ?></select></div>
      <div class="field full"><label for="order_id"><?= e(__('tickets.related_order')) ?></label><select id="order_id" class="input" name="order_id"><option value=""><?= e(__('common.none')) ?></option><?php foreach ($orders as $o): ?><option value="<?= (int) $o['id'] ?>" <?= (int) old('order_id', (string) $pre) === (int) $o['id'] ? 'selected' : '' ?>>#<?= (int) $o['id'] ?></option><?php endforeach; ?></select></div>
    </div>
    <div class="field"><label for="message"><?= e(__('fields.message')) ?></label><textarea id="message" class="input" name="message" required minlength="5" rows="6"><?= e(old('message')) ?></textarea></div>
    <div class="field"><label for="attachment"><?= e(__('fields.attachment')) ?> <span class="text-muted">(<?= e(__('common.optional')) ?>)</span></label><input id="attachment" type="file" class="input" name="attachment" accept="image/jpeg,image/png,image/webp,application/pdf"><span class="hint"><?= e(__('wallet.receipt_hint')) ?></span></div>
    <button class="btn btn-primary"><?= icon('send') ?> <?= e(__('tickets.submit')) ?></button>
  </form>
</div>
