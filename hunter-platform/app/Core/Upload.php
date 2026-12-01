<?php
declare(strict_types=1);

namespace App\Core;

/**
 * Secure uploads: size limit, extension + real MIME check (finfo), random names,
 * stored outside the web root in storage/uploads and served through a controller.
 */
final class Upload
{
    public const ALLOWED = [
        'jpg' => ['image/jpeg'],
        'jpeg' => ['image/jpeg'],
        'png' => ['image/png'],
        'webp' => ['image/webp'],
        'pdf' => ['application/pdf'],
    ];

    /** @return array{0:?string,1:?string} [storedName, error] */
    public static function store(string $field, int $maxBytes = 5242880): array
    {
        $f = $_FILES[$field] ?? null;
        if (!$f || ($f['error'] ?? UPLOAD_ERR_NO_FILE) === UPLOAD_ERR_NO_FILE) {
            return [null, null];
        }
        if ($f['error'] !== UPLOAD_ERR_OK || !is_uploaded_file($f['tmp_name'])) {
            return [null, __('errors.upload_failed')];
        }
        if ($f['size'] > $maxBytes) {
            return [null, __('errors.upload_too_large', ['size' => (int) ($maxBytes / 1048576)])];
        }
        $ext = strtolower(pathinfo((string) $f['name'], PATHINFO_EXTENSION));
        if (!isset(self::ALLOWED[$ext])) {
            return [null, __('errors.upload_type')];
        }
        $mime = (new \finfo(FILEINFO_MIME_TYPE))->file($f['tmp_name']);
        if (!in_array($mime, self::ALLOWED[$ext], true)) {
            return [null, __('errors.upload_type')];
        }
        if (str_starts_with((string) $mime, 'image/') && @getimagesize($f['tmp_name']) === false) {
            return [null, __('errors.upload_type')];
        }
        $dir = STORAGE_PATH . '/uploads/' . date('Y/m');
        if (!is_dir($dir) && !mkdir($dir, 0750, true) && !is_dir($dir)) {
            return [null, __('errors.upload_failed')];
        }
        $name = date('Y/m') . '/' . bin2hex(random_bytes(16)) . '.' . $ext;
        if (!move_uploaded_file($f['tmp_name'], STORAGE_PATH . '/uploads/' . $name)) {
            return [null, __('errors.upload_failed')];
        }
        @chmod(STORAGE_PATH . '/uploads/' . $name, 0640);
        return [$name, null];
    }

    public static function path(string $name): ?string
    {
        if (!preg_match('#^\d{4}/\d{2}/[a-f0-9]{32}\.(jpg|jpeg|png|webp|pdf)$#', $name)) {
            return null;
        }
        $p = STORAGE_PATH . '/uploads/' . $name;
        return is_file($p) ? $p : null;
    }
}
