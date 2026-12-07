<?php
declare(strict_types=1);

class Security
{
    public static function startSecureSession(bool $isProduction): void
    {
        if (session_status() === PHP_SESSION_NONE) {
            session_set_cookie_params([
                'lifetime' => 86400,
                'path'     => '/',
                'secure'   => $isProduction,
                'httponly' => true,
                'samesite' => 'Strict',
            ]);
            session_start();
        }
    }

    public static function getCsrfToken(): string
    {
        if (empty($_SESSION['csrf_token'])) {
            $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
        }
        return $_SESSION['csrf_token'];
    }

    public static function verifyCsrfToken(?string $token): bool
    {
        return !empty($_SESSION['csrf_token'])
            && is_string($token)
            && hash_equals($_SESSION['csrf_token'], $token);
    }

    public static function requirePermission(string $permission): array
    {
        if (empty($_SESSION['user'])) {
            http_response_code(401);
            exit(json_encode(['error' => 'يجب تسجيل الدخول أولاً.'], JSON_UNESCAPED_UNICODE));
        }

        $user = $_SESSION['user'];
        if ($user['role'] === 'OWNER') {
            return $user;
        }

        $perms = $user['permissions'] ?? [];
        if (!in_array($permission, $perms, true)) {
            http_response_code(403);
            exit(json_encode(['error' => 'ليس لديك صلاحية تنفيذ هذا الإجراء.'], JSON_UNESCAPED_UNICODE));
        }

        return $user;
    }

    public static function checkLoginRateLimit(PDO $pdo, string $email, string $ip): void
    {
        $cutoff = (time() - 900) * 1000;
        $stmt = $pdo->prepare(
            'SELECT COUNT(*) AS fail_count FROM login_attempts
             WHERE success = 0 AND attempted_at > :cutoff AND (email = :email OR ip_address = :ip)'
        );
        $stmt->execute([
            ':cutoff' => $cutoff,
            ':email'  => strtolower($email),
            ':ip'     => $ip,
        ]);
        $row = $stmt->fetch();
        if (($row['fail_count'] ?? 0) >= 5) {
            http_response_code(429);
            exit(json_encode(['error' => 'تم إيقاف المحاولات مؤقتاً لمدة 15 دقيقة.'], JSON_UNESCAPED_UNICODE));
        }
    }

    public static function saveValidatedReceipt(array $file, string $baseUploadDir): ?string
    {
        if (($file['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK || ($file['size'] ?? 0) > 5 * 1024 * 1024) {
            return null;
        }

        $finfo = new finfo(FILEINFO_MIME_TYPE);
        $mime = $finfo->file($file['tmp_name']);
        $allowed = [
            'image/jpeg' => '.jpg',
            'image/png'  => '.png',
            'image/webp' => '.webp',
        ];
        if (!isset($allowed[$mime])) {
            return null;
        }

        $receiptsDir = realpath($baseUploadDir) . DIRECTORY_SEPARATOR . 'receipts';
        if (!is_dir($receiptsDir)) {
            mkdir($receiptsDir, 0750, true);
        }
        $filename = bin2hex(random_bytes(16)) . $allowed[$mime];
        $target = $receiptsDir . DIRECTORY_SEPARATOR . $filename;
        if (!move_uploaded_file($file['tmp_name'], $target)) {
            return null;
        }
        return 'receipts/' . $filename;
    }

    public static function auditLog(PDO $pdo, ?int $userId, string $email, string $action, string $entity, string $entityId, array $details = []): void
    {
        $stmt = $pdo->prepare(
            'INSERT INTO audit_logs (user_id, user_email, action, entity_type, entity_id, details_json, ip_address)
             VALUES (:uid, :email, :action, :etype, :eid, :details, :ip)'
        );
        $stmt->execute([
            ':uid'     => $userId,
            ':email'   => $email,
            ':action'  => $action,
            ':etype'   => $entity,
            ':eid'     => $entityId,
            ':details' => json_encode($details, JSON_UNESCAPED_UNICODE),
            ':ip'      => $_SERVER['REMOTE_ADDR'] ?? '',
        ]);
    }
}
