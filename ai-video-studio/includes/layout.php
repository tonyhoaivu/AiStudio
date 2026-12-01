<?php
declare(strict_types=1);

require_once __DIR__ . '/auth.php';
require_once __DIR__ . '/ffmpeg_helper.php';

function render_header(string $pageTitle, string $activeNav, array $user): void
{
    $csrf = csrf_token();
    $ffmpegBin = detect_ffmpeg_binary();
    $navItems = [
        ['id' => 'dashboard', 'href' => 'index.php', 'label' => 'Dashboard'],
        ['id' => 'studio', 'href' => 'studio.php', 'label' => 'Studio Dựng Video'],
        ['id' => 'library', 'href' => 'library.php', 'label' => 'Thư viện Video'],
        ['id' => 'account', 'href' => 'account.php', 'label' => 'Tài khoản'],
    ];
    if (($user['role'] ?? 'user') === 'admin') {
        $navItems[] = ['id' => 'admin', 'href' => 'admin.php', 'label' => 'Quản trị Admin'];
    }
    ?>
<!doctype html>
<html lang="vi" class="dark">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="csrf-token" content="<?= e($csrf) ?>">
  <title><?= e($pageTitle) ?> · AI Video Studio</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="assets/css/studio.css">
</head>
<body class="studio-body">
  <div class="studio-shell">
    <aside class="studio-sidebar" id="studioSidebar">
      <div class="sidebar-brand">
        <a href="index.php" class="brand-link">AI Video Studio</a>
        <button type="button" class="icon-btn mobile-only" id="closeSidebarBtn" aria-label="Đóng menu">&times;</button>
      </div>

      <nav class="sidebar-nav" aria-label="Điều hướng chính">
        <?php foreach ($navItems as $item): ?>
          <a href="<?= e($item['href']) ?>" class="nav-link <?= $activeNav === $item['id'] ? 'is-active' : '' ?>">
            <span><?= e($item['label']) ?></span>
          </a>
        <?php endforeach; ?>
      </nav>

      <div class="sidebar-footer">
        <div class="env-summary">
          <div class="env-row">
            <span class="muted">Động cơ render</span>
            <span><?= $ffmpegBin ? 'FFmpeg sẵn sàng' : 'Trình duyệt WebM' ?></span>
          </div>
          <div class="env-row">
            <span class="muted">Phiên bản</span>
            <span class="mono">v1.0 · PHP <?= e(PHP_VERSION) ?></span>
          </div>
        </div>
        <div class="user-card">
          <div class="user-meta">
            <strong class="truncate"><?= e($user['full_name']) ?></strong>
            <span class="muted truncate"><?= e($user['email']) ?></span>
          </div>
          <a href="logout.php" class="btn btn-secondary btn-sm">Đăng xuất</a>
        </div>
      </div>
    </aside>

    <div class="studio-main-wrap">
      <header class="topbar">
        <div class="topbar-left">
          <button type="button" class="icon-btn mobile-only" id="openSidebarBtn" aria-label="Mở menu">&#9776;</button>
          <h1 class="topbar-title"><?= e($pageTitle) ?></h1>
        </div>
        <div class="topbar-actions">
          <a href="studio.php" class="btn btn-primary">Tạo video mới</a>
        </div>
      </header>
      <main class="studio-content">
    <?php
}

function render_footer(bool $includeStudioScript = false): void
{
    ?>
      </main>
    </div>
  </div>
  <nav class="mobile-bottom-nav" aria-label="Điều hướng nhanh Android">
    <a href="index.php">Dashboard</a>
    <a href="studio.php">Studio</a>
    <a href="library.php">Thư viện</a>
    <a href="account.php">Tài khoản</a>
  </nav>
  <script>
    (function() {
      var sidebar = document.getElementById('studioSidebar');
      var openBtn = document.getElementById('openSidebarBtn');
      var closeBtn = document.getElementById('closeSidebarBtn');
      if (openBtn && sidebar) openBtn.addEventListener('click', function() { sidebar.classList.add('is-open'); });
      if (closeBtn && sidebar) closeBtn.addEventListener('click', function() { sidebar.classList.remove('is-open'); });
    })();
  </script>
  <?php if ($includeStudioScript): ?>
    <script src="assets/js/studio.js"></script>
  <?php endif; ?>
</body>
</html>
    <?php
}
