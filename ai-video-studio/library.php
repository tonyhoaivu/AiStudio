<?php
declare(strict_types=1);

require_once __DIR__ . '/includes/layout.php';

$user = require_auth();
$pdo = get_db();

$filter = $_GET['filter'] ?? 'all';
$sql = 'SELECT * FROM video_projects WHERE user_id = ?';
$params = [(int)$user['id']];

if ($filter === 'real') {
    $sql .= ' AND is_demo = 0';
} elseif ($filter === 'demo') {
    $sql .= ' AND is_demo = 1';
}
$sql .= ' ORDER BY updated_at DESC';

$stmt = $pdo->prepare($sql);
$stmt->execute($params);
$projects = $stmt->fetchAll();
$csrf = csrf_token();

render_header('Thư viện Video', 'library', $user);
?>

<section class="panel">
  <div class="panel-header">
    <div>
      <h2>Danh sách video & dự án</h2>
      <p class="muted">Các tệp đã xuất bằng FFmpeg có thể tải trực tiếp dưới định dạng MP4.</p>
    </div>
    <div class="filter-group">
      <a href="library.php?filter=all" class="btn btn-sm <?= $filter === 'all' ? 'btn-primary' : 'btn-secondary' ?>">Tất cả</a>
      <a href="library.php?filter=real" class="btn btn-sm <?= $filter === 'real' ? 'btn-primary' : 'btn-secondary' ?>">Dự án của bạn</a>
      <a href="library.php?filter=demo" class="btn btn-sm <?= $filter === 'demo' ? 'btn-primary' : 'btn-secondary' ?>">Dữ liệu Demo</a>
    </div>
  </div>

  <?php if (empty($projects)): ?>
    <div class="empty-state">
      <p>Không có video nào trong mục này.</p>
      <a href="studio.php" class="btn btn-primary">Tạo video mới trong Studio</a>
    </div>
  <?php else: ?>
    <div class="library-grid">
      <?php foreach ($projects as $p): ?>
        <article class="library-card">
          <div class="library-preview">
            <?php if (!empty($p['output_mp4_path']) && file_exists(__DIR__ . '/' . $p['output_mp4_path'])): ?>
              <video controls preload="metadata" class="library-video">
                <source src="<?= e($p['output_mp4_path']) ?>" type="video/mp4">
              </video>
            <?php else: ?>
              <div class="library-placeholder">
                <span><?= $p['is_demo'] ? 'MẪU DEMO (Chưa xuất MP4)' : 'Bản nháp (Chưa xuất MP4)' ?></span>
              </div>
            <?php endif; ?>
          </div>

          <div class="library-meta">
            <h3><?= e($p['title']) ?></h3>
            <p class="muted small-text">
              <?= $p['mode'] === 'image_slideshow' ? 'Từ hình ảnh' : 'Văn bản theo mẫu' ?>
              · <span class="mono tabular-nums"><?= e($p['aspect_ratio']) ?></span>
              · <span class="mono tabular-nums"><?= (int)$p['duration_seconds'] ?>s</span>
              <?php if ((int)$p['is_demo'] === 1): ?>
                · <span class="demo-tag">DỮ LIỆU DEMO</span>
              <?php endif; ?>
            </p>
          </div>

          <div class="library-actions">
            <a href="studio.php?project_id=<?= (int)$p['id'] ?>" class="btn btn-secondary btn-sm">Chỉnh sửa</a>
            <?php if (!empty($p['output_mp4_path']) && file_exists(__DIR__ . '/' . $p['output_mp4_path'])): ?>
              <a href="api/download.php?project_id=<?= (int)$p['id'] ?>" class="btn btn-primary btn-sm">Tải MP4</a>
            <?php endif; ?>
            <button
              type="button"
              class="btn btn-danger btn-sm delete-video-btn"
              data-project-id="<?= (int)$p['id'] ?>"
              data-csrf="<?= e($csrf) ?>"
            >
              Xóa
            </button>
          </div>
        </article>
      <?php endforeach; ?>
    </div>
  <?php endif; ?>
</section>

<script>
document.querySelectorAll('.delete-video-btn').forEach(function(btn) {
  btn.addEventListener('click', async function() {
    if (!confirm('Bạn chắc chắn muốn xóa dự án video này?')) return;
    var projectId = btn.getAttribute('data-project-id');
    var csrf = btn.getAttribute('data-csrf');
    var res = await fetch('api/delete_video.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ project_id: Number(projectId), csrf_token: csrf })
    });
    var data = await res.json();
    if (data.ok) {
      window.location.reload();
    } else {
      alert(data.error || 'Không thể xóa video.');
    }
  });
});
</script>

<?php render_footer(false); ?>
