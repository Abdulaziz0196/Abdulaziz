<?php
declare(strict_types=1);

/*
 * Hunter front controller.
 * Standard layout: this file lives in hunter-platform/public/ (set it as the document root).
 * Shared-hosting layout: copy the contents of public/ into public_html/ and upload the
 * rest of the project to a folder NEXT TO public_html named "hunter-platform".
 */
define('PUBLIC_PATH', __DIR__);
foreach ([__DIR__ . '/../app/bootstrap.php', __DIR__ . '/../hunter-platform/app/bootstrap.php'] as $boot) {
    if (is_file($boot)) {
        require $boot;
        App\App::run();
        return;
    }
}
http_response_code(500);
echo 'Hunter: application files not found. See README deployment section.';
