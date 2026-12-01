<?php
declare(strict_types=1);

require_once __DIR__ . '/includes/auth.php';

start_secure_session();
if (current_user()) {
    header('Location: index.php');
    exit;
}

$error = '';
$identifierValue = '';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    if (!verify_csrf($_POST['csrf_token'] ?? null)) {
        $error = 'Phiên làm việc đã hết hạn. Vui lòng tải lại trang và thử lại.';
    } else {
        $identifierValue = trim((string)($_POST['identifier'] ?? $_POST['email'] ?? ''));
        $identLower = strtolower($identifierValue);
        $password = (string)($_POST['password'] ?? '');

        if ($identLower === '' || $password === '') {
            $error = 'Vui lòng nhập tên đăng nhập hoặc email và mật khẩu.';
        } else {
            $pdo = get_db();

            if (admin_passcode_configured() && ($identLower === 'admin' || $identLower === 'admin@aivideostudio.local') && verify_env_admin_passcode($password)) {
                $stmt = $pdo->query("SELECT id FROM users WHERE role = 'admin' LIMIT 1");
                $adminRow = $stmt->fetch();
                if ($adminRow) {
                    $adminId = (int)$adminRow['id'];
                } else {
                    $hash = password_hash($password, PASSWORD_BCRYPT);
                    $ins = $pdo->prepare('INSERT INTO users (username, full_name, email, password_hash, role, is_demo) VALUES (?, ?, ?, ?, "admin", 0)');
                    $ins->execute(['admin', 'Quản trị viên', 'admin@aivideostudio.local', $hash]);
                    $adminId = (int)$pdo->lastInsertId();
                    seed_demo_data_for_user($pdo, $adminId);
                }
                session_regenerate_id(true);
                $_SESSION['user_id'] = $adminId;
                header('Location: admin.php');
                exit;
            }

            $stmt = $pdo->prepare('SELECT id, password_hash, role FROM users WHERE email = ? OR LOWER(username) = ? LIMIT 1');
            $stmt->execute([$identLower, $identLower]);
            $row = $stmt->fetch();

            if (!$row || !password_verify($password, $row['password_hash'])) {
                $error = 'Tên đăng nhập/Email hoặc mật khẩu không chính xác.';
            } else {
                session_regenerate_id(true);
                $_SESSION['user_id'] = (int)$row['id'];
                header('Location: ' . (($row['role'] ?? 'user') === 'admin' ? 'admin.php' : 'index.php'));
                exit;
            }
        }
    }
}

$csrf = csrf_token();
?>
<!doctype html>
<html lang="vi" class="dark">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Đăng nhập · AI Video Studio</title>
  <link rel="stylesheet" href="assets/css/studio.css">
</head>
<body class="auth-body">
  <main class="auth-card">
    <div class="auth-header">
      <h1>AI Video Studio</h1>
      <p class="muted">Đăng nhập để quản lý dự án và xuất video MP4.</p>
    </div>

    <?php if ($error !== ''): ?>
      <div class="alert alert-error" role="alert"><?= e($error) ?></div>
    <?php endif; ?>

    <form method="post" action="login.php" class="auth-form">
      <input type="hidden" name="csrf_token" value="<?= e($csrf) ?>">

      <label class="field">
        <span>Tên đăng nhập hoặc Email</span>
        <input type="text" name="identifier" required value="<?= e($identifierValue) ?>" placeholder="admin hoặc ban@example.com" autocomplete="username">
      </label>

      <label class="field">
        <span>Mật khẩu</span>
        <input type="password" name="password" required placeholder="Nhập mật khẩu của bạn">
      </label>

      <button type="submit" class="btn btn-primary btn-full">Đăng nhập</button>
    </form>

    <div class="auth-footer">
      <span class="muted">Chưa có tài khoản?</span>
      <a href="register.php" class="text-link">Đăng ký ngay (tự động kèm 1 mẫu Demo)</a>
      <?php if (!admin_exists(get_db()) && !admin_passcode_configured()): ?>
        <span class="meta-sep">·</span>
        <a href="admin_setup.php" class="text-link">Thiết lập Admin lần đầu</a>
      <?php endif; ?>
    </div>
  </main>
</body>
</html>
