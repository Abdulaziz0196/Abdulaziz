<?php
/** Create or reset an administrator from the command line: php bin/create-admin.php "Name" email@example.com 'Password123' */
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { exit(1); }
require dirname(__DIR__) . '/app/bootstrap.php';
use Hunter\Core\{Auth, DB};
if ($argc < 4) { fwrite(STDERR, "Usage: php bin/create-admin.php \"Name\" email password\n"); exit(1); }
[, $name, $email, $pw] = $argv;
if (strlen($pw) < 10 || !preg_match('/[A-Za-z]/', $pw) || !preg_match('/\d/', $pw)) { fwrite(STDERR, "Password must be 10+ chars with letters and digits.\n"); exit(1); }
$email = strtolower($email);
$ex = DB::one('SELECT id FROM users WHERE email = ?', [$email]);
if ($ex) {
    DB::update('users', ['password_hash' => Auth::hashPassword($pw), 'role' => 'admin', 'status' => 'active', 'totp_enabled' => 0, 'totp_secret_enc' => null], 'id = ?', [$ex['id']]);
    echo "Updated existing user #{$ex['id']} as admin.\n";
} else {
    $id = DB::insert('users', ['name' => $name, 'email' => $email, 'password_hash' => Auth::hashPassword($pw), 'role' => 'admin', 'email_verified_at' => now(), 'created_at' => now()]);
    echo "Created admin #{$id}.\n";
}
