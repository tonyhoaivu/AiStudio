<?php
declare(strict_types=1);

require_once __DIR__ . '/includes/layout.php';

$admin = require_admin();
$pdo = get_db();

$message = '';
$error = '';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    if (!verify_csrf($_POST['csrf_token'] ?? null)) {
        $error = 'CSRF token không hợp lệ.';
    } else {
        $action = $_POST['action'] ?? '';
        if ($action === 'delete_project') {
            $pid = (int)($_POST['project_id'] ?? 0);
            $stmt = $pdo->prepare('SELECT output_mp4_path FROM video_projects WHERE id = ? LIMIT 1');
            $stmt->execute([$pid]);
            $row = $stmt->fetch();
            if ($row) {
                if (!empty($row['output_mp4_path'])) {
                    $uploadRoot = realpath(get_app_config()['upload_dir']);
                    $target = realpath(__DIR__ . '/' . ltrim((string)$row['output_mp4_path'], '/\\'));
                    if ($uploadRoot && $target && str_starts_with($target, $uploadRoot . DIRECTORY_SEPARATOR) && is_file($target)) {
                        @unlink($target);
                    }
                }
                $del = $pdo->prepare('DELETE FROM video_projects WHERE id = ?');
                $del->execute([$pid]);
                $message = 'Đã xóa dự án #' . $pid . '.';
            }
        } elseif ($action === 'delete_user') {
            $uid = (int)($_POST['user_id'] ?? 0);
            if ($uid === (int)$admin['id']) {
                $error = 'Không thể xóa tài khoản Admin đang đăng nhập.';
            } else {
                $del = $pdo->prepare('DELETE FROM users WHERE id = ? AND role != "admin"');
                $del->execute([$uid]);
                $message = 'Đã xóa tài khoản #' . $uid . '.';
            }
        }
    }
}

$users = $pdo->query('SELECT u.id, u.username, u.full_name, u.email, u.role, u.created_at, COUNT(p.id) AS project_count FROM users u LEFT JOIN video_projects p ON p.user_id = u.id GROUP BY u.id ORDER BY u.created_at DESC')->fetchAll();
$projects = $pdo->query('SELECT p.id, p.title, p.mode, p.status, p.is_demo, p.updated_at, u.email AS owner_email FROM video_projects p JOIN users u ON u.id = p.user_id ORDER BY p.updated_at DESC LIMIT 50')->fetchAll();

$csrf = csrf_token();
render_header('Quản trị Admin', 'admin', $admin);
?>

<?php if ($message !== ''): ?>
  <div class="alert alert-success" role="status"><?= e($message) ?></div>
<?php endif; ?>
<?php if ($error !== ''): ?>
  <div class="alert alert-error" role="alert"><?= e($error) ?></div>
<?php endif; ?>

<section class="kpi-grid">
  <div class="panel kpi-card">
    <span class="muted">Tổng thành viên</span>
    <strong class="kpi-value tabular-nums"><?= count($users) ?></strong>
  </div>
  <div class="panel kpi-card">
    <span class="muted">Tổng dự án video</span>
    <strong class="kpi-value tabular-nums"><?= count($projects) ?></strong>
  </div>
  <div class="panel kpi-card">
    <span class="muted">Video đã xuất</span>
    <strong class="kpi-value tabular-nums"><?= count(array_filter($projects, fn($p) => $p['status'] === 'rendered')) ?></strong>
  </div>
  <div class="panel kpi-card">
    <span class="muted">Quyền hiện tại</span>
    <strong class="kpi-value">Admin</strong>
  </div>
</section>

<section class="panel">
  <div class="panel-header">
    <h2>Danh sách tài khoản</h2>
  </div>
  <div class="table-wrap">
    <table class="data-table">
      <thead>
        <tr>
          <th>Họ tên</th>
          <th>Email</th>
          <th>Vai trò</th>
          <th>Dự án</th>
          <th>Thao tác</th>
        </tr>
      </thead>
      <tbody>
        <?php foreach ($users as $u): ?>
          <tr>
            <td><?= e($u['full_name']) ?></td>
            <td class="mono small-text">
              <?php if (!empty($u['username'])): ?>
                <strong><?= e($u['username']) ?></strong> ·
              <?php endif; ?>
              <?= e($u['email']) ?>
            </td>
            <td><?= $u['role'] === 'admin' ? 'Admin' : 'Thành viên' ?></td>
            <td class="mono tabular-nums"><?= (int)$u['project_count'] ?></td>
            <td>
              <?php if ($u['role'] !== 'admin'): ?>
                <form method="post" action="admin.php" onsubmit="return confirm('Xóa tài khoản này?');">
                  <input type="hidden" name="csrf_token" value="<?= e($csrf) ?>">
                  <input type="hidden" name="action" value="delete_user">
                  <input type="hidden" name="user_id" value="<?= (int)$u['id'] ?>">
                  <button type="submit" class="btn btn-danger btn-sm">Xóa</button>
                </form>
              <?php else: ?>
                <span class="muted small-text">Đang hoạt động</span>
              <?php endif; ?>
            </td>
          </tr>
        <?php endforeach; ?>
      </tbody>
    </table>
  </div>
</section>

<section class="panel">
  <div class="panel-header">
    <h2>Toàn bộ dự án video</h2>
  </div>
  <div class="table-wrap">
    <table class="data-table">
      <thead>
        <tr>
          <th>Tên dự án</th>
          <th>Chủ sở hữu</th>
          <th>Trạng thái</th>
          <th>Thao tác</th>
        </tr>
      </thead>
      <tbody>
        <?php foreach ($projects as $p): ?>
          <tr>
            <td>
              <?= e($p['title']) ?>
              <?php if ((int)$p['is_demo'] === 1): ?>
                <span class="meta-sep">·</span>
                <span class="demo-tag">DỮ LIỆU DEMO</span>
              <?php endif; ?>
            </td>
            <td class="mono small-text"><?= e($p['owner_email']) ?></td>
            <td><?= e($p['status']) ?></td>
            <td>
              <form method="post" action="admin.php" onsubmit="return confirm('Xóa dự án này?');">
                <input type="hidden" name="csrf_token" value="<?= e($csrf) ?>">
                <input type="hidden" name="action" value="delete_project">
                <input type="hidden" name="project_id" value="<?= (int)$p['id'] ?>">
                <button type="submit" class="btn btn-danger btn-sm">Xóa</button>
              </form>
            </td>
          </tr>
        <?php endforeach; ?>
      </tbody>
    </table>
  </div>
</section>

<?php render_footer(false); ?>
