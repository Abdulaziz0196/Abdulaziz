<?php $pageTitle = '#' . $t['id']; ?>
<div class="breadcrumb"><a href="<?= e(admin_url('/tickets')) ?>"><?= e(__('admin.nav.tickets')) ?></a> / #<?= (int) $t['id'] ?></div>
<div class="page-head"><div><h1 class="break"><?= e($t['subject']) ?></h1><p><a href="<?= e(admin_url('/users/' . $t['user_id'])) ?>"><?= e($t['user_name']) ?> (<?= e($t['email']) ?>)</a> · <?= e(__('tickets.dept_' . $t['department'])) ?> · <?= e(__('tickets.priority_' . $t['priority'])) ?><?php if ($t['order_id']): ?> · <a href="<?= e(admin_url('/orders/' . $t['order_id'])) ?>"><?= e(__('orders.order')) ?> #<?= (int) $t['order_id'] ?></a><?php endif; ?></p></div><?= status_badge($t['status']) ?></div>
<div class="card"><div class="thread">
  <?php foreach ($messages as $m): $staff = $m['admin_id'] !== null; ?>
    <div class="msg <?= $staff ? 'mine' : 'theirs' ?>"><?= e($m['message']) ?>
      <?php if ($m['attachment']): ?><div class="mt-1"><a class="btn btn-ghost btn-xs" href="<?= e(url('/files', ['f' => $m['attachment']])) ?>" target="_blank"><?= icon('file', 'ic-sm') ?> <?= e(__('fields.attachment')) ?></a></div><?php endif; ?>
      <div class="meta"><?= e($staff ? ($m['admin_name'] . ' · ' . __('tickets.staff')) : $m['user_name']) ?> · <?= e(fmt_date($m['created_at'])) ?></div></div>
  <?php endforeach; ?>
</div></div>
<div class="card mt-2">
  <form method="post" action="<?= e(admin_url('/tickets/' . $t['id'] . '/reply')) ?>" enctype="multipart/form-data">
    <?= csrf_field() ?>
    <div class="field"><label for="message"><?= e(__('tickets.reply')) ?></label><textarea id="message" class="input" name="message" rows="5"></textarea></div>
    <div class="form-grid">
      <div class="field"><label><?= e(__('fields.status')) ?></label><select class="input" name="status"><?php foreach (['answered', 'open', 'customer_reply', 'closed'] as $s): ?><option value="<?= $s ?>"><?= e(__('status.' . $s)) ?></option><?php endforeach; ?></select></div>
      <div class="field"><label><?= e(__('fields.attachment')) ?></label><input type="file" class="input" name="attachment" accept="image/jpeg,image/png,image/webp,application/pdf" style="padding:9px"></div>
    </div>
    <button class="btn btn-primary"><?= icon('send') ?> <?= e(__('tickets.send')) ?></button>
  </form>
</div>
