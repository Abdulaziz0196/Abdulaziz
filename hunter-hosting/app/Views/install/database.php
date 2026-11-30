<div class="card mt"><h1><?= e(t('install.db')) ?></h1><p class="muted"><?= e(t('install.db_hint')) ?></p>
  <form method="post" action="<?= e(url('/install/database')) ?>"><?= csrf_field() ?>
    <div class="row two">
      <div class="field"><label for="host"><?= e(t('install.db_host')) ?></label><input id="host" type="text" name="host" value="<?= e($db['host'] ?? 'localhost') ?>" required></div>
      <div class="field"><label for="port"><?= e(t('install.db_port')) ?></label><input id="port" type="number" name="port" value="<?= e($db['port'] ?? 3306) ?>"></div>
      <div class="field"><label for="name"><?= e(t('install.db_name')) ?></label><input id="name" type="text" name="name" value="<?= e($db['name'] ?? '') ?>" required autocomplete="off"></div>
      <div class="field"><label for="user"><?= e(t('install.db_user')) ?></label><input id="user" type="text" name="user" value="<?= e($db['user'] ?? '') ?>" required autocomplete="off"></div>
    </div>
    <div class="field"><label for="pass"><?= e(t('install.db_pass')) ?></label><input id="pass" type="password" name="pass" autocomplete="new-password"></div>
    <button class="btn"><?= e(t('install.test_db')) ?> →</button></form></div>
