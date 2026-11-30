<?php
/** Load the example catalogue (plans + TLD prices). Safe to run twice (INSERT IGNORE). */
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { exit(1); }
require dirname(__DIR__) . '/app/bootstrap.php';
Hunter\Services\Installer::seedDemoCatalog();
echo "Demo catalogue loaded.\n";
