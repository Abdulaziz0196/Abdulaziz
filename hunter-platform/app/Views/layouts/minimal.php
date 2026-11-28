<!doctype html>
<html lang="<?= e(function_exists('locale') ? locale() : 'uz') ?>">
<head><?php include APP_PATH . '/Views/partials/head.php'; ?></head>
<body>
<div class="auth-wrap text-center"><?= $content ?></div>
<?php include APP_PATH . '/Views/partials/scripts.php'; ?>
</body>
</html>
