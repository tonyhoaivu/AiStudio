<?php
declare(strict_types=1);

require_once dirname(__DIR__) . '/config/database.php';

function start_secure_session(): void
{
    if (session_status() === PHP_SESSION_ACTIVE) {
        return;
    }
    $isHttps = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
        || (isset($_SERVER['SERVER_PORT']) && (int)$_SERVER['SERVER_PORT'] === 443);

    session_set_cookie_params([
        'lifetime' => 0,
        'path' => '/',
        'httponly' => true,
        'secure' => $isHttps,
        'samesite' => 'Lax',
    ]);
    session_start();
}

function csrf_token(): string
{
    start_secure_session();
    if (empty($_SESSION['csrf_token'])) {
        $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
    }
    return $_SESSION['csrf_token'];
}

function verify_csrf(?string $token): bool
{
    start_secure_session();
    if (!$token || empty($_SESSION['csrf_token'])) {
        return false;
    }
    return hash_equals($_SESSION['csrf_token'], $token);
}

function e(?string $value): string
{
    return htmlspecialchars((string)$value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

function current_user(): ?array
{
    start_secure_session();
    if (empty($_SESSION['user_id'])) {
        return null;
    }

    static $cachedUser = null;
    if ($cachedUser !== null && (int)$cachedUser['id'] === (int)$_SESSION['user_id']) {
        return $cachedUser;
    }

    $pdo = get_db();
    $stmt = $pdo->prepare('SELECT id, username, full_name, email, role, is_demo, created_at FROM users WHERE id = ? LIMIT 1');
    $stmt->execute([(int)$_SESSION['user_id']]);
    $user = $stmt->fetch();

    if (!$user) {
        unset($_SESSION['user_id']);
        return null;
    }
    $cachedUser = $user;
    return $user;
}

function require_auth(): array
{
    $user = current_user();
    if (!$user) {
        header('Location: login.php');
        exit;
    }
    return $user;
}

function admin_exists(PDO $pdo): bool
{
    $stmt = $pdo->query("SELECT COUNT(*) FROM users WHERE role = 'admin'");
    return (int)$stmt->fetchColumn() > 0;
}

function admin_passcode_configured(): bool
{
    return trim((string)getenv('ADMIN_PASSCODE')) !== '';
}

function verify_env_admin_passcode(string $password): bool
{
    $envPass = trim((string)getenv('ADMIN_PASSCODE'));
    if ($envPass === '' || $password === '') {
        return false;
    }
    return hash_equals(hash('sha256', $envPass, true), hash('sha256', $password, true));
}

function require_admin(): array
{
    $user = require_auth();
    if (($user['role'] ?? 'user') !== 'admin') {
        http_response_code(403);
        exit('Chỉ quản trị viên (Admin) mới có quyền truy cập trang này.');
    }
    return $user;
}

function require_api_auth(): array
{
    $user = current_user();
    if (!$user) {
        http_response_code(401);
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode(['ok' => false, 'error' => 'Vui lòng đăng nhập để thực hiện thao tác này.'], JSON_UNESCAPED_UNICODE);
        exit;
    }
    return $user;
}

function seed_demo_data_for_user(PDO $pdo, int $userId): void
{
    $stmt = $pdo->prepare('SELECT COUNT(*) FROM video_projects WHERE user_id = ?');
    $stmt->execute([$userId]);
    if ((int)$stmt->fetchColumn() > 0) {
        return;
    }

    $demoTimeline = json_encode([
        'scenes' => [
            ['label' => 'Cảnh 1: Giới thiệu sản phẩm', 'start' => 0, 'duration' => 5],
            ['label' => 'Cảnh 2: Điểm nổi bật & Kêu gọi hành động', 'start' => 5, 'duration' => 5],
        ],
        'music_volume' => 0.45,
        'text_color' => '#F8FAFC',
    ], JSON_UNESCAPED_UNICODE);

    $demoSrt = "1\n00:00:00,500 --> 00:00:04,500\n[DỮ LIỆU DEMO] Chào mừng đến với AI Video Studio\n\n2\n00:00:05,000 --> 00:00:09,500\nTạo video từ ảnh, chữ chuyển động và phụ đề dễ dàng.\n";

    $ins = $pdo->prepare(
        'INSERT INTO video_projects
        (user_id, title, mode, aspect_ratio, duration_seconds, template_theme, headline_text, body_text, motion_style, timeline_json, subtitles_srt, render_engine, status, is_demo)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    );

    $ins->execute([
        $userId,
        '[DEMO] Video giới thiệu sản phẩm mẫu',
        'text_template',
        '16:9',
        10,
        'cobalt_night',
        'Ra mắt bộ sưu tập mới 2026',
        'Dựng video nhanh từ mẫu có sẵn, chữ chuyển động và nhạc nền.',
        'slide_up',
        $demoTimeline,
        $demoSrt,
        'demo_only',
        'draft',
        1,
    ]);
}
