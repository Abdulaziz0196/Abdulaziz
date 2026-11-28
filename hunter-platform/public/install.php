<?php
declare(strict_types=1);
// Web installer entry. Disabled automatically after a successful install (storage/installed.lock).
// You may delete this file after installation.
define('PUBLIC_PATH', __DIR__);
foreach ([__DIR__ . '/../install/Installer.php', __DIR__ . '/../hunter-platform/install/Installer.php'] as $f) {
    if (is_file($f)) {
        require $f;
        exit;
    }
}
http_response_code(500);
echo 'Installer files not found.';
