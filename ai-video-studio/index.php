<?php
declare(strict_types=1);

require_once __DIR__ . '/includes/layout.php';

$user = require_auth();
$pdo = get_db();

$stmt = $pdo->prepare('SELECT COUNT(*) AS total, SUM(CASE WHEN status = "rendered" THEN 1 ELSE 0 END) AS rendered_count, SUM(CASE WHEN is_demo = 1 THEN 1 ELSE 0 END) AS demo_count FROM video_projects WHERE user_id = ?');
$stmt->execute([(int)$user['id']]);
$stats = $stmt->fetch() ?: ['total' => 0, 'rendered_count' => 0, 'demo_count' => 0];

$recentStmt = $pdo->prepare('SELECT id, title, mode, aspect_ratio, duration_seconds, status, render_engine, is_demo, updated_at FROM video_projects WHERE user_id = ? ORDER BY updated_at DESC LIMIT 6');
$recentStmt->execute([(int)$user['id']]);
$recentProjects = $recentStmt->fetchAll();

$ffmpegBin = detect_ffmpeg_binary();

render_header('Bảng điều khiển', 'dashboard', $user);
?>

<section class="panel notice-panel">
  <div>
    <h2>Trạng thái phiên bản 1 — Trình dựng video Template & Slideshow</h2>
    <p class="muted">
      Hệ thống hiện tại dựng video thực tế từ <strong>hình ảnh, mẫu văn bản, chữ chuyển động, nhạc nền và phụ đề .srt</strong> bằng HTML5 Canvas kết hợp <?= $ffmpegBin ? '<strong>FFmpeg trên máy chủ</strong> để xuất file MP4' : '<strong>chế độ ghi trên trình duyệt</strong> (chưa phát hiện FFmpeg trên máy chủ)' ?>. Phiên bản này chưa tích hợp mô hình AI tự sinh cảnh quay từ prompt tự do.
    </p>
  </div>
</section>

<section class="kpi-grid">
  <div class="panel kpi-card">
    <span class="muted">Tổng dự án của bạn</span>
    <strong class="kpi-value tabular-nums"><?= (int)($stats['total'] ?? 0) ?></strong>
  </div>
  <div class="panel kpi-card">
    <span class="muted">Video đã xuất</span>
    <strong class="kpi-value tabular-nums"><?= (int)($stats['rendered_count'] ?? 0) ?></strong>
  </div>
  <div class="panel kpi-card">
    <span class="muted">Mẫu dữ liệu Demo</span>
    <strong class="kpi-value tabular-nums"><?= (int)($stats['demo_count'] ?? 0) ?></strong>
  </div>
  <div class="panel kpi-card">
    <span class="muted">FFmpeg máy chủ</span>
    <strong class="kpi-value"><?= $ffmpegBin ? 'Sẵn sàng (MP4)' : 'Chưa bật' ?></strong>
  </div>
</section>

<section class="panel">
  <div class="panel-header">
    <div>
      <h2>Khởi tạo nhanh theo chế độ</h2>
      <p class="muted">Chọn luồng dựng video phù hợp với nội dung bạn đã chuẩn bị.</p>
    </div>
  </div>
  <div class="quick-grid">
    <a href="studio.php?mode=image_slideshow" class="quick-card">
      <h3>Tạo video từ hình ảnh</h3>
      <p class="muted">Tải lên nhiều ảnh JPG/PNG/WebP, thêm hiệu ứng chữ chuyển động, nhạc nền và phụ đề.</p>
    </a>
    <a href="studio.php?mode=text_template" class="quick-card">
      <h3>Tạo video từ văn bản theo mẫu</h3>
      <p class="muted">Chọn phông nền màu studio, nhập tiêu đề + nội dung, chỉnh kiểu chuyển động chữ và xuất video.</p>
    </a>
    <a href="library.php" class="quick-card">
      <h3>Quản lý thư viện & Tải MP4</h3>
      <p class="muted">Xem lại video đã dựng, phân biệt mẫu Demo với dự án thật và tải file MP4 về máy.</p>
    </a>
  </div>
</section>

<section class="panel">
  <div class="panel-header">
    <div>
      <h2>Dự án gần đây</h2>
      <p class="muted">Các dự án đánh dấu [DỮ LIỆU DEMO] chỉ là mẫu minh họa ban đầu.</p>
    </div>
    <a href="library.php" class="btn btn-secondary">Xem tất cả</a>
  </div>

  <?php if (empty($recentProjects)): ?>
    <div class="empty-state">
      <p>Bạn chưa có dự án video nào.</p>
      <a href="studio.php" class="btn btn-primary">Mở Studio tạo video đầu tiên</a>
    </div>
  <?php else: ?>
    <div class="table-wrap">
      <table class="data-table">
        <thead>
          <tr>
            <th>Tên dự án</th>
            <th>Chế độ</th>
            <th>Tỷ lệ</th>
            <th>Thời lượng</th>
            <th>Trạng thái</th>
            <th>Thao tác</th>
          </tr>
        </thead>
        <tbody>
          <?php foreach ($recentProjects as $proj): ?>
            <tr>
              <td>
                <strong><?= e($proj['title']) ?></strong>
                <?php if ((int)$proj['is_demo'] === 1): ?>
                  <span class="meta-sep">·</span>
                  <span class="demo-tag">DỮ LIỆU DEMO</span>
                <?php endif; ?>
              </td>
              <td><?= $proj['mode'] === 'image_slideshow' ? 'Từ hình ảnh' : 'Văn bản theo mẫu' ?></td>
              <td class="mono tabular-nums"><?= e($proj['aspect_ratio']) ?></td>
              <td class="mono tabular-nums"><?= (int)$proj['duration_seconds'] ?> giây</td>
              <td><?= $proj['status'] === 'rendered' ? 'Đã xuất' : ($proj['status'] === 'failed' ? 'Lỗi' : 'Bản nháp') ?></td>
              <td>
                <a href="studio.php?project_id=<?= (int)$proj['id'] ?>" class="text-link">Mở trong Studio</a>
              </td>
            </tr>
          <?php endforeach; ?>
        </tbody>
      </table>
    </div>
  <?php endif; ?>
</section>

<?php render_footer(false); ?>
