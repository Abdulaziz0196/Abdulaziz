<div class="page-head"><h1><?= e(t('ticket.new')) ?></h1></div>
<div class="card"><form method="post" action="<?= e(url('/account/tickets/new')) ?>"><?= csrf_field() ?>
  <div class="field"><label for="subject"><?= e(t('ticket.subject')) ?></label><input id="subject" type="text" name="subject" value="<?= old('subject') ?>" required maxlength="180"></div>
  <div class="row two"><div class="field"><label for="department"><?= e(t('ticket.department')) ?></label><select id="department" name="department"><?php foreach (['technical', 'billing', 'sales'] as $d): ?><option value="<?= $d ?>"><?= e(t('ticket.d.' . $d)) ?></option><?php endforeach; ?></select></div>
  <div class="field"><label for="priority"><?= e(t('ticket.priority')) ?></label><select id="priority" name="priority"><?php foreach (['normal', 'low', 'high'] as $p): ?><option value="<?= $p ?>"><?= e(t('ticket.p.' . $p)) ?></option><?php endforeach; ?></select></div></div>
  <div class="field"><label for="body"><?= e(t('ticket.message')) ?></label><textarea id="body" name="body" required maxlength="10000"><?= old('body') ?></textarea></div>
  <button class="btn"><?= e(t('ticket.send')) ?></button></form></div>
