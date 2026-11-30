<?php $pageTitle = '#' . $t['id'] . ' ' . $t['subject']; ?>
<div class="breadcrumb"><a href="<?= e(url('/tickets')) ?>"><?= e(__('nav.tickets')) ?></a> / #<?= (int) $t['id'] ?></div>
<div class="page-head"><div><h1 class="break"><?= e($t['subject']) ?></h1><p><?= e(__('tickets.dept_' . $t['department'])) ?> · <?= e(__('tickets.priority_' . $t['priority'])) ?><?= $t['order_id'] ? ' · ' . e(__('orders.order')) . ' #' . (int) $t['order_id'] : '' ?></p></div><?= status_badge($t['status']) ?></div>
<div class="card">
  <div class="thread">
    <?php foreach ($messages as $m): $mine = $m['user_id'] !== null; ?>
      <div class="msg <?= $mine ? 'mine' : 'theirs' ?>"><?= e($m['message']) ?>
        <?php if ($m['attachment']): ?><div class="mt-1"><a class="btn btn-ghost btn-xs" href="<?= e(url('/files', ['f' => $m['attachment']])) ?>" target="_blank"><?= icon('file', 'ic-sm') ?> <?= e(__('fields.attachment')) ?></a></div><?php endif; ?>
        <div class="meta"><?= $mine ? e(__('tickets.you')) : e(($m['admin_name'] ?: __('tickets.support')) . ' · ' . __('tickets.staff')) ?> · <?= e(fmt_date($m['created_at'])) ?></div></div>
    <?php endforeach; ?>
  </div>
</div>
<?php if ($t['status'] !== 'closed'): ?>
<div class="card mt-2">
  <form method="post" action="<?= e(url('/tickets/' . $t['id'] . '/reply')) ?>" enctype="multipart/form-data">
    <?= csrf_field() ?>
    <div class="field"><label for="message"><?= e(__('tickets.reply')) ?></label><textarea id="message" class="input" name="message" required rows="4"></textarea></div>
    <div class="row-between wrap">
      <input type="file" name="attachment" class="input" style="max-width:280px;min-height:42px;padding:8px" accept="image/jpeg,image/png,image/webp,application/pdf" aria-label="<?= e(__('fields.attachment')) ?>">
      <button class="btn btn-primary"><?= icon('send') ?> <?= e(__('tickets.send')) ?></button>
    </div>
  </form>
  <form method="post" action="<?= e(url('/tickets/' . $t['id'] . '/close')) ?>" class="mt-2" data-confirm="<?= e(__('tickets.close_confirm')) ?>"><?= csrf_field() ?><button class="btn btn-ghost btn-sm"><?= icon('check', 'ic-sm') ?> <?= e(__('tickets.close')) ?></button></form>
</div>
<?php else: ?>
<div class="alert alert-info mt-2"><?= icon('info') ?><div><?= e(__('tickets.closed_note')) ?> <a href="<?= e(url('/tickets/new')) ?>"><?= e(__('tickets.new')) ?></a></div></div>
<?php endif; ?>
