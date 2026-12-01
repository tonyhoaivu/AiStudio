<?php
declare(strict_types=1);

require_once __DIR__ . '/includes/layout.php';

$user = require_auth();
$pdo = get_db();

$message = '';
$error = '';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    if (!verify_csrf($_POST['csrf_token'] ?? null)) {
        $error = 'Phiên làm việc không hợp lệ. Vui lòng tải lại trang.';
    } else {
        $action = $_POST['action'] ?? '';
        if ($action === 'update_profile') {
            $newName = trim((string)($_POST['full_name'] ?? ''));
            if (mb_strlen($newName) < 2) {
                $error = 'Họ tên phải có ít nhất 2 ký tự.';
            } else {
                $stmt = $pdo->prepare('UPDATE users SET full_name = ? WHERE id = ?');
                $stmt->execute([$newName, (int)$user['id']]);
                $user['full_name'] = $newName;
                $message = 'Đã cập nhật thông tin tài khoản.';
            }
        } elseif ($action === 'change_password') {
            $oldPass = (string)($_POST['current_password'] ?? '');
            $newPass = (string)($_POST['new_password'] ?? '');
            $confirmPass = (string)($_POST['confirm_password'] ?? '');

            $stmt = $pdo->prepare('SELECT password_hash FROM users WHERE id = ? LIMIT 1');
            $stmt->execute([(int)$user['id']]);
            $row = $stmt->fetch();

            if (!$row || !password_verify($oldPass, $row['password_hash'])) {
                $error = 'Mật khẩu hiện tại không đúng.';
            } elseif (strlen($newPass) < 8) {
                $error = 'Mật khẩu mới phải từ 8 ký tự trở lên.';
            } elseif ($newPass !== $confirmPass) {
                $error = 'Mật khẩu xác nhận không khớp.';
            } else {
                $newHash = password_hash($newPass, PASSWORD_BCRYPT);
                $upd = $pdo->prepare('UPDATE users SET password_hash = ? WHERE id = ?');
                $upd->execute([$newHash, (int)$user['id']]);
                $message = 'Đã đổi mật khẩu thành công.';
            }
        }
    }
}

$ffmpegBin = detect_ffmpeg_binary();
$csrf = csrf_token();

render_header('Quản lý tài khoản', 'account', $user);
?>

<?php if ($message !== ''): ?>
  <div class="alert alert-success" role="status"><?= e($message) ?></div>
<?php endif; ?>
<?php if ($error !== ''): ?>
  <div class="alert alert-error" role="alert"><?= e($error) ?></div>
<?php endif; ?>

<div class="two-col-grid">
  <section class="panel">
    <div class="panel-header">
      <h2>Thông tin cá nhân</h2>
    </div>
    <form method="post" action="account.php" class="stack-form">
      <input type="hidden" name="csrf_token" value="<?= e($csrf) ?>">
      <input type="hidden" name="action" value="update_profile">

      <label class="field">
        <span>Email tài khoản</span>
        <input type="email" value="<?= e($user['email']) ?>" disabled>
      </label>

      <label class="field">
        <span>Họ và tên hiển thị</span>
        <input type="text" name="full_name" required value="<?= e($user['full_name']) ?>">
      </label>

      <label class="field">
        <span>Ngày tham gia</span>
        <input type="text" value="<?= e($user['created_at']) ?>" disabled>
      </label>

      <button type="submit" class="btn btn-primary">Lưu thông tin</button>
    </form>
  </section>

  <section class="panel">
    <div class="panel-header">
      <h2>Đổi mật khẩu</h2>
    </div>
    <form method="post" action="account.php" class="stack-form">
      <input type="hidden" name="csrf_token" value="<?= e($csrf) ?>">
      <input type="hidden" name="action" value="change_password">

      <label class="field">
        <span>Mật khẩu hiện tại</span>
        <input type="password" name="current_password" required>
      </label>

      <label class="field">
        <span>Mật khẩu mới (tối thiểu 8 ký tự)</span>
        <input type="password" name="new_password" required minlength="8">
      </label>

      <label class="field">
        <span>Nhập lại mật khẩu mới</span>
        <input type="password" name="confirm_password" required minlength="8">
      </label>

      <button type="submit" class="btn btn-secondary">Cập nhật mật khẩu</button>
    </form>
  </section>
</div>

<section class="panel">
  <div class="panel-header">
    <h2>Kiểm tra môi trường máy chủ (XAMPP / Shared Hosting)</h2>
  </div>
  <div class="table-wrap">
    <table class="data-table">
      <tbody>
        <tr>
          <td>Phiên bản PHP</td>
          <td class="mono"><?= e(PHP_VERSION) ?> (Yêu cầu &ge; 8.2)</td>
        </tr>
        <tr>
          <td>FFmpeg xuất MP4</td>
          <td class="mono"><?= $ffmpegBin ? e($ffmpegBin) . ' (Hoạt động)' : 'Chưa phát hiện (Dùng chế độ ghi trình duyệt)' ?></td>
        </tr>
        <tr>
          <td>Giới hạn upload PHP</td>
          <td class="mono"><?= e(ini_get('upload_max_filesize') ?: 'unknown') ?> / POST max: <?= e(ini_get('post_max_size') ?: 'unknown') ?></td>
        </tr>
      </tbody>
    </table>
  </div>
</section>

<?php render_footer(false); ?>
