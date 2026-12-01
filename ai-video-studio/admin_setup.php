<?php
declare(strict_types=1);

require_once __DIR__ . '/includes/auth.php';

start_secure_session();
$pdo = get_db();

if (admin_exists($pdo) || admin_passcode_configured()) {
    header('Location: login.php');
    exit;
}

$error = '';
$usernameValue = 'admin';
$emailValue = 'admin@aivideostudio.local';
$fullNameValue = 'Quản trị viên';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    if (!verify_csrf($_POST['csrf_token'] ?? null)) {
        $error = 'Phiên làm việc đã hết hạn. Vui lòng tải lại trang.';
    } else {
        $usernameValue = strtolower(trim((string)($_POST['username'] ?? 'admin')));
        if ($usernameValue === '') {
            $usernameValue = 'admin';
        }
        $fullNameValue = trim((string)($_POST['full_name'] ?? 'Quản trị viên'));
        $emailValue = strtolower(trim((string)($_POST['email'] ?? '')));
        if ($emailValue === '') {
            $emailValue = 'admin@aivideostudio.local';
        }
        $password = (string)($_POST['password'] ?? '');
        $confirm = (string)($_POST['confirm_password'] ?? '');

        if (!preg_match('/^[a-z0-9_.-]{3,32}$/', $usernameValue)) {
            $error = 'Tên đăng nhập Admin chỉ gồm chữ thường, số, gạch dưới hoặc chấm (3–32 ký tự).';
        } elseif (mb_strlen($fullNameValue) < 2) {
            $error = 'Họ tên phải có ít nhất 2 ký tự.';
        } elseif (!filter_var($emailValue, FILTER_VALIDATE_EMAIL)) {
            $error = 'Email không hợp lệ.';
        } elseif (strlen($password) < 8) {
            $error = 'Mật khẩu Admin phải từ 8 ký tự trở lên.';
        } elseif ($password !== $confirm) {
            $error = 'Mật khẩu xác nhận không khớp.';
        } elseif (admin_exists($pdo)) {
            $error = 'Tài khoản Admin đã được thiết lập trước đó.';
        } else {
            $dup = $pdo->prepare('SELECT id FROM users WHERE email = ? OR LOWER(username) = ? LIMIT 1');
            $dup->execute([$emailValue, $usernameValue]);
            if ($dup->fetch()) {
                $error = 'Tên đăng nhập hoặc email này đã tồn tại.';
            } else {
                $hash = password_hash($password, PASSWORD_BCRYPT);
                $ins = $pdo->prepare('INSERT INTO users (username, full_name, email, password_hash, role, is_demo) VALUES (?, ?, ?, ?, "admin", 0)');
                $ins->execute([$usernameValue, $fullNameValue, $emailValue, $hash]);
                $adminId = (int)$pdo->lastInsertId();
                seed_demo_data_for_user($pdo, $adminId);

                session_regenerate_id(true);
                $_SESSION['user_id'] = $adminId;
                header('Location: admin.php');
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
  <title>Thiết lập Admin · AI Video Studio</title>
  <link rel="stylesheet" href="assets/css/studio.css">
</head>
<body class="auth-body">
  <main class="auth-card">
    <div class="auth-header">
      <h1>Thiết lập Admin lần đầu</h1>
      <p class="muted">Tạo tài khoản Quản trị viên duy nhất (mặc định tên đăng nhập là admin). Trang này sẽ tự khóa sau khi hoàn tất.</p>
    </div>

    <?php if ($error !== ''): ?>
      <div class="alert alert-error" role="alert"><?= e($error) ?></div>
    <?php endif; ?>

    <form method="post" action="admin_setup.php" class="auth-form">
      <input type="hidden" name="csrf_token" value="<?= e($csrf) ?>">

      <label class="field">
        <span>Tên đăng nhập Admin</span>
        <input type="text" name="username" required value="<?= e($usernameValue) ?>" placeholder="admin" autocomplete="username">
      </label>

      <label class="field">
        <span>Họ và tên Admin</span>
        <input type="text" name="full_name" required value="<?= e($fullNameValue) ?>">
      </label>

      <label class="field">
        <span>Email Admin (tùy chọn)</span>
        <input type="email" name="email" value="<?= e($emailValue) ?>" placeholder="admin@aivideostudio.local">
      </label>

      <label class="field">
        <span>Mật khẩu Admin (tối thiểu 8 ký tự)</span>
        <input type="password" name="password" required minlength="8">
      </label>

      <label class="field">
        <span>Nhập lại mật khẩu Admin</span>
        <input type="password" name="confirm_password" required minlength="8">
      </label>

      <button type="submit" class="btn btn-primary btn-full">Tạo &amp; Đăng nhập Admin</button>
    </form>

    <div class="auth-footer">
      <a href="login.php" class="text-link">Quay lại trang đăng nhập</a>
    </div>
  </main>
</body>
</html>
