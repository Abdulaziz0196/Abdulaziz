<!doctype html>
<html lang="<?= e(locale()) ?>">
<head><?php include APP_PATH . '/Views/partials/head.php'; ?></head>
<body>
<div class="auth-wrap">
  <div class="row-between mb-3">
    <?php include APP_PATH . '/Views/partials/logo.php'; ?>
    <?php include APP_PATH . '/Views/partials/lang.php'; ?>
  </div>
  <?= $content ?>
</div>
<?php include APP_PATH . '/Views/partials/scripts.php'; ?>
</body>
</html>
