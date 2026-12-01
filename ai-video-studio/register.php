<?php
declare(strict_types=1);

require_once __DIR__ . '/includes/auth.php';

start_secure_session();
if (current_user()) {
    header('Location: index.php');
    exit;
}

$error = '';
$fullName = '';
$email = '';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    if (!verify_csrf($_POST['csrf_token'] ?? null)) {
        $error = 'Phiên làm việc đã hết hạn. Vui lòng thử lại.';
    } else {
        $fullName = trim((string)($_POST['full_name'] ?? ''));
        $email = trim((string)($_POST['email'] ?? ''));
        $password = (string)($_POST['password'] ?? '');
        $confirm = (string)($_POST['confirm_password'] ?? '');
        $includeDemo = isset($_POST['seed_demo']);

        if (mb_strlen($fullName) < 2) {
            $error = 'Họ tên phải có ít nhất 2 ký tự.';
        } elseif (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
            $error = 'Địa chỉ email không hợp lệ.';
        } elseif (strlen($password) < 8) {
            $error = 'Mật khẩu phải có tối thiểu 8 ký tự để đảm bảo an toàn.';
        } elseif ($password !== $confirm) {
            $error = 'Mật khẩu xác nhận không khớp.';
        } else {
            $pdo = get_db();
            $check = $pdo->prepare('SELECT id FROM users WHERE email = ? LIMIT 1');
            $check->execute([$email]);
            if ($check->fetch()) {
                $error = 'Email này đã được đăng ký. Vui lòng đăng nhập.';
            } else {
                $hash = password_hash($password, PASSWORD_BCRYPT);
                $ins = $pdo->prepare('INSERT INTO users (full_name, email, password_hash, role, is_demo) VALUES (?, ?, ?, "user", 0)');
                $ins->execute([$fullName, $email, $hash]);
                $newUserId = (int)$pdo->lastInsertId();

                if ($includeDemo) {
                    seed_demo_data_for_user($pdo, $newUserId);
                }

                session_regenerate_id(true);
                $_SESSION['user_id'] = $newUserId;
                header('Location: index.php');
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
  <title>Đăng ký · AI Video Studio</title>
  <link rel="stylesheet" href="assets/css/studio.css">
</head>
<body class="auth-body">
  <main class="auth-card">
    <div class="auth-header">
      <h1>Tạo tài khoản mới</h1>
      <p class="muted">Khởi tạo không gian AI Video Studio riêng của bạn.</p>
    </div>

    <?php if ($error !== ''): ?>
      <div class="alert alert-error" role="alert"><?= e($error) ?></div>
    <?php endif; ?>

    <form method="post" action="register.php" class="auth-form">
      <input type="hidden" name="csrf_token" value="<?= e($csrf) ?>">

      <label class="field">
        <span>Họ và tên</span>
        <input type="text" name="full_name" required value="<?= e($fullName) ?>" placeholder="Nguyễn Văn A">
      </label>

      <label class="field">
        <span>Email</span>
        <input type="email" name="email" required value="<?= e($email) ?>" placeholder="ban@example.com">
      </label>

      <label class="field">
        <span>Mật khẩu (tối thiểu 8 ký tự)</span>
        <input type="password" name="password" required minlength="8" placeholder="Tạo mật khẩu mạnh">
      </label>

      <label class="field">
        <span>Nhập lại mật khẩu</span>
        <input type="password" name="confirm_password" required minlength="8" placeholder="Nhập lại mật khẩu">
      </label>

      <label class="checkbox-field">
        <input type="checkbox" name="seed_demo" checked>
        <span>Tạo sẵn 1 dự án mẫu (được đánh dấu rõ DỮ LIỆU DEMO) để thử nghiệm nhanh</span>
      </label>

      <button type="submit" class="btn btn-primary btn-full">Đăng ký tài khoản</button>
    </form>

    <div class="auth-footer">
      <span class="muted">Đã có tài khoản?</span>
      <a href="login.php" class="text-link">Đăng nhập</a>
    </div>
  </main>
</body>
</html>
