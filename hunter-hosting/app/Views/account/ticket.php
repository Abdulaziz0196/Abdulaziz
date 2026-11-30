<div class="page-head"><h1>#<?= (int) $ticket['id'] ?> <?= e($ticket['subject']) ?></h1><?= status_badge($ticket['status']) ?></div>
<?php foreach ($messages as $m): ?><div class="bubble <?= $m['is_staff'] ? 'staff' : '' ?>"><div class="who"><?= e($m['is_staff'] ? t('ticket.staff') : $m['name']) ?> · <?= e(fmt_date($m['created_at'], true)) ?></div><div class="body"><?= e($m['body']) ?></div></div><?php endforeach; ?>
<?php if ($ticket['status'] !== 'closed'): ?>
<form method="post" action="<?= e(url('/account/tickets/' . $ticket['id'])) ?>" class="card mt"><?= csrf_field() ?>
  <div class="field"><label for="body"><?= e(t('ticket.reply')) ?></label><textarea id="body" name="body" required maxlength="10000"></textarea></div>
  <button class="btn"><?= e(t('ticket.send')) ?></button>
  <button class="btn btn-ghost" name="do" value="close" formnovalidate><?= e(t('ticket.close')) ?></button></form>
<?php else: ?><p class="muted"><?= e(t('ticket.closed_note')) ?></p><?php endif; ?>
