<?php
declare(strict_types=1);

/**
 * Al Badr Mobile Store - First-Run Owner Setup & Transactional PDO Service Examples
 * Runs cleanly under PHP 8.2+ / XAMPP / Apache / MySQL (al_badr_store)
 */

$configFile = __DIR__ . '/../config/env.php';
$config = file_exists($configFile) ? require $configFile : require __DIR__ . '/../config/env.example.php';

require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../src/Security.php';

$isProd = ($config['APP_ENV'] ?? 'development') === 'production';
ini_set('display_errors', $isProd ? '0' : '1');
header('Content-Type: application/json; charset=utf-8');

Security::startSecureSession($isProd);
$pdo = Database::connect($config);

$action = $_GET['action'] ?? '';

if ($action === 'setup_owner' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $input = json_decode(file_get_contents('php://input'), true) ?? $_POST;
    $fullName = trim((string)($input['full_name'] ?? ''));
    $email = strtolower(trim((string)($input['email'] ?? '')));
    $phone = trim((string)($input['phone'] ?? ''));
    $password = (string)($input['password'] ?? '');

    if (strlen($fullName) < 2 || !filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($password) < 8) {
        http_response_code(400);
        exit(json_encode(['error' => 'بيانات المالك غير مكتملة أو كلمة المرور قصيرة.'], JSON_UNESCAPED_UNICODE));
    }

    $pdo->beginTransaction();
    try {
        $ownerCount = (int)$pdo->query("SELECT COUNT(*) FROM users WHERE role = 'OWNER' FOR UPDATE")->fetchColumn();
        if ($ownerCount > 0) {
            $pdo->rollBack();
            http_response_code(403);
            exit(json_encode(['error' => 'تم إعداد حساب المالك مسبقاً.'], JSON_UNESCAPED_UNICODE));
        }

        $hash = password_hash($password, PASSWORD_DEFAULT);
        $stmt = $pdo->prepare(
            "INSERT INTO users (full_name, email, phone, password_hash, role, permissions_json)
             VALUES (:name, :email, :phone, :hash, 'OWNER', JSON_ARRAY('manage_catalog','manage_imei','manage_orders','manage_sales','manage_debts','manage_repairs','view_reports','manage_settings','view_audit','manage_users'))"
        );
        $stmt->execute([
            ':name'  => $fullName,
            ':email' => $email,
            ':phone' => $phone,
            ':hash'  => $hash,
        ]);
        $ownerId = (int)$pdo->lastInsertId();
        Security::auditLog($pdo, $ownerId, $email, 'OWNER_BOOTSTRAP', 'user', (string)$ownerId);
        $pdo->commit();

        echo json_encode(['ok' => true, 'owner_id' => $ownerId], JSON_UNESCAPED_UNICODE);
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        http_response_code(500);
        echo json_encode(['error' => 'تعذر إنشاء حساب المالك.'], JSON_UNESCAPED_UNICODE);
    }
    exit;
}

if ($action === 'register_imei' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $user = Security::requirePermission('manage_imei');
    if (!Security::verifyCsrfToken($_SERVER['HTTP_X_CSRF_TOKEN'] ?? null)) {
        http_response_code(403);
        exit(json_encode(['error' => 'رمز CSRF غير صالح.'], JSON_UNESCAPED_UNICODE));
    }

    $input = json_decode(file_get_contents('php://input'), true) ?? [];
    $productId = (int)($input['product_id'] ?? 0);
    $imei1 = trim((string)($input['imei_1'] ?? ''));
    $imei2 = trim((string)($input['imei_2'] ?? ''));

    if (!preg_match('/^\d{15}$/', $imei1)) {
        http_response_code(400);
        exit(json_encode(['error' => 'رقم IMEI يجب أن يتكون من 15 رقماً.'], JSON_UNESCAPED_UNICODE));
    }

    $pdo->beginTransaction();
    try {
        $dup = $pdo->prepare('SELECT id FROM phone_imeis WHERE imei_1 = :i1 OR imei_2 = :i1b LIMIT 1');
        $dup->execute([':i1' => $imei1, ':i1b' => $imei1]);
        if ($dup->fetch()) {
            $pdo->rollBack();
            http_response_code(409);
            exit(json_encode(['error' => 'رقم IMEI مسجل مسبقاً.'], JSON_UNESCAPED_UNICODE));
        }

        $ins = $pdo->prepare(
            "INSERT INTO phone_imeis (product_id, imei_1, imei_2, status) VALUES (:pid, :i1, :i2, 'IN_STOCK')"
        );
        $ins->execute([':pid' => $productId, ':i1' => $imei1, ':i2' => $imei2 !== '' ? $imei2 : null]);
        $pdo->prepare('UPDATE products SET stock_qty = stock_qty + 1 WHERE id = :pid')->execute([':pid' => $productId]);

        Security::auditLog($pdo, (int)$user['id'], $user['email'], 'IMEI_REGISTERED', 'phone_imei', $imei1);
        $pdo->commit();
        echo json_encode(['ok' => true], JSON_UNESCAPED_UNICODE);
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        http_response_code(500);
        echo json_encode(['error' => 'تعذر تسجيل IMEI.'], JSON_UNESCAPED_UNICODE);
    }
    exit;
}

echo json_encode(['status' => 'Al Badr PHP PDO API Ready'], JSON_UNESCAPED_UNICODE);
