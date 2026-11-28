<div class="page-head"><h1>#<?= (int) $ticket['id'] ?> <?= e($ticket['subject']) ?></h1><?= status_badge($ticket['status']) ?></div>
<p class="muted"><a href="<?= e(url('/admin/users/' . $ticket['user_id'])) ?>"><?= e($ticket['user_name']) ?></a> · <?= e($ticket['email']) ?></p>
<?php foreach ($messages as $m): ?><div class="bubble <?= $m['is_staff'] ? 'staff' : '' ?>"><div class="who"><?= e($m['name']) ?> · <?= e(fmt_date($m['created_at'], true)) ?></div><div class="body"><?= e($m['body']) ?></div></div><?php endforeach; ?>
<form method="post" action="<?= e(url('/admin/tickets/' . $ticket['id'])) ?>" class="card mt"><?= csrf_field() ?>
  <div class="field"><label><?= e(t('ticket.reply')) ?></label><textarea name="body" required maxlength="10000"></textarea></div>
  <button class="btn"><?= e(t('ticket.send')) ?></button> <button class="btn btn-ghost" name="do" value="close" formnovalidate><?= e(t('ticket.close')) ?></button></form>
