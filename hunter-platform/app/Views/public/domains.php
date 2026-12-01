<?php $pageTitle = __('nav.domains'); ?>
<section class="hero" style="padding-bottom:10px">
  <div class="hero-orb"></div>
  <div class="container">
    <div class="eyebrow"><?= icon('globe', 'ic-sm') ?> <?= e(__('nav.domains')) ?></div>
    <h1><?= e(__('domain.title')) ?></h1>
    <p class="lead"><?= e(__('domain.lead')) ?></p>
    <form id="domain-search" class="card card-glow" style="max-width:640px;margin:0 auto;padding:10px" data-check="<?= e(url('/domains/check')) ?>" data-order="<?= e(url('/domains/order')) ?>" data-auth="<?= auth_user() ? '1' : '0' ?>" data-login="<?= e(url('/login')) ?>">
      <div class="row">
        <div class="input-group" style="flex:1"><?= icon('search') ?><input class="input" name="q" value="<?= e($q) ?>" placeholder="mybrand.uz" autocomplete="off" autocapitalize="off" aria-label="<?= e(__('domain.search')) ?>"></div>
        <button class="btn btn-primary"><?= e(__('domain.search')) ?></button>
      </div>
    </form>
  </div>
</section>
<section class="section" style="padding-top:20px">
  <div class="container" style="max-width:760px">
    <div id="domain-results"></div>
    <div class="card mt-3 card-pad-0">
      <div class="card-head" style="padding:18px 18px 0"><h3><?= e(__('domain.prices')) ?></h3></div>
      <div class="table-wrap"><table class="table table-cards">
        <thead><tr><th><?= e(__('fields.tld')) ?></th><th><?= e(__('domain.register')) ?></th><th><?= e(__('domain.renew')) ?></th><th><?= e(__('domain.transfer')) ?></th></tr></thead>
        <tbody>
        <?php foreach ($tlds as $t): ?>
          <tr><td class="td-main" data-label=""><b>.<?= e($t['tld']) ?></b> <?php if ($t['is_featured']): ?><span class="badge badge-primary badge-plain">HOT</span><?php endif; ?></td>
          <td data-label="<?= e(__('domain.register')) ?>"><?= money($t['register_price']) ?></td>
          <td data-label="<?= e(__('domain.renew')) ?>"><?= money($t['renew_price']) ?></td>
          <td data-label="<?= e(__('domain.transfer')) ?>"><?= $t['transfer_price'] !== null ? money($t['transfer_price']) : '—' ?></td></tr>
        <?php endforeach; ?>
        </tbody>
      </table></div>
    </div>
    <?php if (auth_user()): ?>
    <div class="card mt-3">
      <h3><?= e(__('domain.transfer_title')) ?></h3>
      <form method="post" action="<?= e(url('/domains/order')) ?>" data-confirm="<?= e(__('domain.transfer_confirm')) ?>">
        <?= csrf_field() ?><input type="hidden" name="action" value="transfer"><input type="hidden" name="years" value="1">
        <div class="form-grid">
          <div class="field"><label for="tdomain"><?= e(__('fields.domain')) ?></label><input id="tdomain" class="input" name="domain" placeholder="example.com" required></div>
          <div class="field"><label for="epp"><?= e(__('fields.epp')) ?></label><input id="epp" class="input" name="epp" required autocomplete="off"></div>
        </div>
        <button class="btn btn-outline"><?= icon('refresh') ?> <?= e(__('domain.transfer')) ?></button>
      </form>
    </div>
    <?php endif; ?>
  </div>
</section>
