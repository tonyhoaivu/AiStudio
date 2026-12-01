<?php
declare(strict_types=1);

require_once __DIR__ . '/includes/layout.php';

$user = require_auth();
$pdo = get_db();

$projectId = isset($_GET['project_id']) ? (int)$_GET['project_id'] : 0;
$initialMode = ($_GET['mode'] ?? '') === 'text_template' ? 'text_template' : 'image_slideshow';

$project = [
    'id' => 0,
    'title' => 'Dự án video mới',
    'mode' => $initialMode,
    'aspect_ratio' => '9:16',
    'duration_seconds' => 10,
    'template_theme' => 'cobalt_night',
    'color_filter' => 'none',
    'headline_text' => 'TIÊU ĐỀ *NỔI BẬT*',
    'body_text' => 'Mô tả ngắn hoặc thông điệp chính hiển thị trên video.',
    'motion_style' => 'slide_up',
    'timeline_json' => json_encode([
        'images' => [],
        'clips' => [],
        'music_volume' => 0.5,
        'voice_volume' => 0.95,
        'subtitle_font_size' => 44,
        'subtitle_pos_percent' => 80,
        'subtitle_words_per_cue' => 7,
    ], JSON_UNESCAPED_UNICODE),
    'subtitles_srt' => "1\n00:00:00,500 --> 00:00:04,500\nĐầu tiên là / phải chuẩn bị *ý tưởng rõ ràng*\n\n2\n00:00:05,000 --> 00:00:09,500\nChỉnh phụ đề 2 tầng / *ngay trên trình duyệt*\n",
    'audio_path' => '',
    'voice_path' => '',
    'output_mp4_path' => '',
    'is_demo' => 0,
];

if ($projectId > 0) {
    $stmt = $pdo->prepare('SELECT * FROM video_projects WHERE id = ? AND user_id = ? LIMIT 1');
    $stmt->execute([$projectId, (int)$user['id']]);
    $found = $stmt->fetch();
    if ($found) {
        $project = $found;
    }
}

$mediaStmt = $pdo->prepare('SELECT id, asset_type, original_name, file_path FROM media_assets WHERE user_id = ? AND asset_type IN ("image", "video") ORDER BY created_at DESC LIMIT 40');
$mediaStmt->execute([(int)$user['id']]);
$userVisuals = $mediaStmt->fetchAll();

$audStmt = $pdo->prepare('SELECT id, asset_type, original_name, file_path FROM media_assets WHERE user_id = ? AND asset_type IN ("audio", "voice") ORDER BY created_at DESC LIMIT 30');
$audStmt->execute([(int)$user['id']]);
$userAudios = $audStmt->fetchAll();

$ffmpegBin = detect_ffmpeg_binary();
$timelineMeta = json_decode((string)($project['timeline_json'] ?? '{}'), true) ?: [];

render_header('Studio Dựng Video NLE', 'studio', $user);
?>

<div
  id="studioApp"
  class="nle-workspace"
  data-ffmpeg="<?= $ffmpegBin ? '1' : '0' ?>"
  data-project='<?= e(json_encode($project, JSON_UNESCAPED_UNICODE)) ?>'
>
  <!-- Thanh cong cu tren cung -->
  <div class="nle-toolbar panel">
    <div class="nle-toolbar-left">
      <input type="text" id="projectTitle" class="nle-title-input" value="<?= e($project['title']) ?>" aria-label="Tên dự án">
      <span class="meta-sep">·</span>
      <span class="small-text muted mono tabular-nums" id="headerStats">
        <?= e($project['aspect_ratio']) ?> · <?= (int)$project['duration_seconds'] ?>s
      </span>
    </div>
    <div class="nle-toolbar-actions">
      <button type="button" id="saveProjectBtn" class="btn btn-secondary btn-sm">Lưu dự án</button>
      <div class="nle-export-dropdown">
        <button type="button" id="exportMenuBtn" class="btn btn-secondary btn-sm">Xuất sang ▾</button>
        <div id="exportMenuPop" class="nle-dropdown-menu is-hidden">
          <button type="button" id="exportSrtBtn">Xuất phụ đề (.SRT)</button>
          <button type="button" id="exportXmlBtn">Xuất Premiere (.XML)</button>
          <button type="button" id="exportJsonBtn">Xuất Timeline (.JSON)</button>
        </div>
      </div>
      <button type="button" id="renderMp4Btn" class="btn btn-primary btn-sm">
        <?= $ffmpegBin ? 'Xuất video MP4 (FFmpeg)' : 'Ghi video trên trình duyệt' ?>
      </button>
    </div>
  </div>

  <!-- Khong gian 3 cot kieu NLE -->
  <div class="nle-three-pane">
    <!-- Cot trai: Media & Am thanh / SFX -->
    <aside class="panel nle-bin">
      <div class="tab-strip tab-strip-2" role="tablist">
        <button type="button" class="tab-btn is-active" data-left-tab="media">Media</button>
        <button type="button" class="tab-btn" data-left-tab="audio">Âm thanh / SFX</button>
      </div>

      <div class="studio-tab-body" data-left-panel="media">
        <div class="two-col-inline">
          <label class="btn btn-primary btn-sm upload-label">
            <span>+ Ảnh</span>
            <input type="file" id="imageFileInput" accept="image/jpeg,image/png,image/webp" multiple hidden>
          </label>
          <label class="btn btn-secondary btn-sm upload-label">
            <span>+ Video MP4</span>
            <input type="file" id="videoFileInput" accept="video/mp4,video/webm,video/quicktime" multiple hidden>
          </label>
        </div>
        <p class="muted small-text">Tick chọn ảnh/video bên dưới để đưa vào Track V1 theo thứ tự dựng.</p>
        <div id="visualAssetList" class="asset-list nle-asset-list">
          <?php if (empty($userVisuals)): ?>
            <p class="muted small-text">Chưa có ảnh hoặc video. Hãy tải lên để ghép vào Track V1.</p>
          <?php else: ?>
            <?php foreach ($userVisuals as $item): ?>
              <label class="asset-item">
                <input
                  type="checkbox"
                  class="visual-select-cb"
                  value="<?= e($item['file_path']) ?>"
                  data-type="<?= e($item['asset_type']) ?>"
                  data-name="<?= e($item['original_name']) ?>"
                >
                <?php if ($item['asset_type'] === 'video'): ?>
                  <span class="asset-video-badge mono">MP4</span>
                <?php else: ?>
                  <img src="<?= e($item['file_path']) ?>" alt="<?= e($item['original_name']) ?>" class="asset-thumb">
                <?php endif; ?>
                <span class="truncate small-text"><?= e($item['original_name']) ?></span>
              </label>
            <?php endforeach; ?>
          <?php endif; ?>
        </div>
      </div>

      <div class="studio-tab-body is-hidden" data-left-panel="audio">
        <div class="two-col-inline">
          <label class="btn btn-secondary btn-sm upload-label">
            <span>+ Nhạc A1</span>
            <input type="file" id="audioFileInput" accept="audio/mpeg,audio/wav,audio/ogg,audio/mp4" hidden>
          </label>
          <label class="btn btn-secondary btn-sm upload-label">
            <span>+ Giọng A2</span>
            <input type="file" id="voiceFileInput" accept="audio/mpeg,audio/wav,audio/ogg,audio/mp4" hidden>
          </label>
        </div>

        <label class="field">
          <span>Nhạc nền (Track A1)</span>
          <select id="audioPathSelect">
            <option value="">-- Không dùng nhạc nền --</option>
            <?php foreach ($userAudios as $aud): ?>
              <?php if ($aud['asset_type'] === 'audio'): ?>
                <option value="<?= e($aud['file_path']) ?>" <?= ($project['audio_path'] ?? '') === $aud['file_path'] ? 'selected' : '' ?>>
                  <?= e($aud['original_name']) ?>
                </option>
              <?php endif; ?>
            <?php endforeach; ?>
          </select>
        </label>

        <label class="field">
          <span>Âm lượng A1 (<span id="musicVolReadout" class="mono">50%</span>)</span>
          <input type="range" id="musicVolume" min="0" max="1" step="0.05" value="<?= e((string)($timelineMeta['music_volume'] ?? 0.5)) ?>">
        </label>

        <label class="field">
          <span>Giọng đọc (Track A2)</span>
          <select id="voicePathSelect">
            <option value="">-- Chưa chọn giọng đọc --</option>
            <?php foreach ($userAudios as $aud): ?>
              <option value="<?= e($aud['file_path']) ?>" <?= ($project['voice_path'] ?? '') === $aud['file_path'] ? 'selected' : '' ?>>
                <?= e($aud['original_name']) ?>
              </option>
            <?php endforeach; ?>
          </select>
        </label>

        <label class="field">
          <span>Âm lượng A2 (<span id="voiceVolReadout" class="mono">95%</span>)</span>
          <input type="range" id="voiceVolume" min="0" max="1.4" step="0.05" value="<?= e((string)($timelineMeta['voice_volume'] ?? 0.95)) ?>">
        </label>

        <div class="upload-box">
          <strong class="small-text">Kho Nhạc & SFX tạo sẵn (WAV)</strong>
          <div class="two-col-inline">
            <button type="button" class="btn btn-secondary btn-sm sfx-preset-btn" data-preset="ambient_lofi">+ Lo-fi dịu</button>
            <button type="button" class="btn btn-secondary btn-sm sfx-preset-btn" data-preset="upbeat_tech">+ Nhịp Tech</button>
            <button type="button" class="btn btn-secondary btn-sm sfx-preset-btn" data-preset="chime_sfx">+ Chuông SFX</button>
            <button type="button" class="btn btn-secondary btn-sm sfx-preset-btn" data-preset="whoosh_sfx">+ Whoosh</button>
          </div>
        </div>
      </div>
    </aside>

    <!-- Cot giua: Man hinh Chuong trinh -->
    <section class="panel nle-monitor">
      <div class="nle-pane-head">
        <strong>Chương trình</strong>
        <span class="mono small-text tabular-nums" id="timecodeReadout">00:00.00 / 00:10.00</span>
      </div>
      <div class="canvas-stage nle-stage">
        <canvas id="previewCanvas" width="720" height="1280"></canvas>
      </div>
      <div class="transport-bar">
        <button type="button" id="resetPlayBtn" class="btn btn-secondary btn-sm">Về đầu</button>
        <button type="button" id="playPauseBtn" class="btn btn-primary btn-sm">Phát xem trước</button>
        <div id="downloadResultWrap">
          <?php if (!empty($project['output_mp4_path'])): ?>
            <a href="api/download.php?project_id=<?= (int)$project['id'] ?>" class="btn btn-success btn-sm">Tải video MP4</a>
          <?php endif; ?>
        </div>
      </div>
      <div id="studioStatusBox" class="status-box is-hidden" role="status"></div>
    </section>

    <!-- Cot phai: Phu de 2 tang & Thuoc tinh -->
    <aside class="panel nle-inspector">
      <div class="tab-strip tab-strip-2" role="tablist">
        <button type="button" class="tab-btn is-active" data-right-tab="subtitles">Phụ đề 2 tầng</button>
        <button type="button" class="tab-btn" data-right-tab="props">Thuộc tính & Màu</button>
      </div>

      <div class="studio-tab-body" data-right-panel="subtitles">
        <div class="two-col-inline">
          <label class="btn btn-secondary btn-sm upload-label">
            <span>Nhập .SRT</span>
            <input type="file" id="importSrtInput" accept=".srt,text/plain" hidden>
          </label>
          <button type="button" id="autoSplitSubsBtn" class="btn btn-secondary btn-sm">Chia từ tiêu đề</button>
        </div>

        <label class="field">
          <span>NỘI DUNG (SRT) — dùng <code class="mono">/</code> xuống dòng, <code class="mono">*chữ to*</code> nhấn mạnh</span>
          <textarea id="subtitlesSrt" rows="8" class="mono small-text"><?= e((string)$project['subtitles_srt']) ?></textarea>
        </label>

        <div class="two-col-inline">
          <button type="button" id="applySubsBtn" class="btn btn-primary btn-sm">Áp dụng phụ đề</button>
          <button type="button" id="openSubTableBtn" class="btn btn-secondary btn-sm">Sửa 2 dòng (bảng)</button>
        </div>

        <div class="three-col-inline">
          <label class="field">
            <span>Cỡ chữ</span>
            <input type="number" id="subtitleFontSize" min="24" max="96" value="<?= (int)($timelineMeta['subtitle_font_size'] ?? 44) ?>">
          </label>
          <label class="field">
            <span>Từ / cụm</span>
            <input type="number" id="subtitleWordsPerCue" min="3" max="12" value="<?= (int)($timelineMeta['subtitle_words_per_cue'] ?? 7) ?>">
          </label>
          <label class="field">
            <span>Vị trí (%)</span>
            <input type="number" id="subtitlePosPercent" min="18" max="92" value="<?= (int)($timelineMeta['subtitle_pos_percent'] ?? 80) ?>">
          </label>
        </div>
      </div>

      <div class="studio-tab-body is-hidden" data-right-panel="props">
        <div class="two-col-inline">
          <label class="field">
            <span>Chế độ dựng</span>
            <select id="projectMode">
              <option value="image_slideshow" <?= $project['mode'] === 'image_slideshow' ? 'selected' : '' ?>>Ảnh & Video</option>
              <option value="text_template" <?= $project['mode'] === 'text_template' ? 'selected' : '' ?>>Văn bản theo mẫu</option>
            </select>
          </label>
          <label class="field">
            <span>Tỷ lệ khung</span>
            <select id="aspectRatio">
              <option value="9:16" <?= $project['aspect_ratio'] === '9:16' ? 'selected' : '' ?>>9:16 (Dọc)</option>
              <option value="16:9" <?= $project['aspect_ratio'] === '16:9' ? 'selected' : '' ?>>16:9 (Ngang)</option>
              <option value="1:1" <?= $project['aspect_ratio'] === '1:1' ? 'selected' : '' ?>>1:1 (Vuông)</option>
            </select>
          </label>
        </div>

        <div class="two-col-inline">
          <label class="field">
            <span>Thời lượng (s)</span>
            <input type="number" id="durationSeconds" min="3" max="60" value="<?= (int)$project['duration_seconds'] ?>">
          </label>
          <label class="field">
            <span>Bộ lọc màu</span>
            <select id="colorFilter">
              <option value="none" <?= ($project['color_filter'] ?? 'none') === 'none' ? 'selected' : '' ?>>Nguyên bản</option>
              <option value="warm_cinema" <?= ($project['color_filter'] ?? '') === 'warm_cinema' ? 'selected' : '' ?>>Ấm điện ảnh</option>
              <option value="high_contrast" <?= ($project['color_filter'] ?? '') === 'high_contrast' ? 'selected' : '' ?>>Tương phản cao</option>
              <option value="cool_tone" <?= ($project['color_filter'] ?? '') === 'cool_tone' ? 'selected' : '' ?>>Lạnh hiện đại</option>
            </select>
          </label>
        </div>

        <label class="field">
          <span>Mẫu phông nền</span>
          <select id="templateTheme">
            <option value="cobalt_night" <?= $project['template_theme'] === 'cobalt_night' ? 'selected' : '' ?>>Cobalt Night</option>
            <option value="emerald_studio" <?= $project['template_theme'] === 'emerald_studio' ? 'selected' : '' ?>>Emerald Studio</option>
            <option value="amber_cinema" <?= $project['template_theme'] === 'amber_cinema' ? 'selected' : '' ?>>Amber Cinema</option>
            <option value="crimson_stage" <?= $project['template_theme'] === 'crimson_stage' ? 'selected' : '' ?>>Crimson Stage</option>
          </select>
        </label>

        <label class="field">
          <span>Tiêu đề Track T1</span>
          <input type="text" id="headlineText" value="<?= e($project['headline_text']) ?>">
        </label>

        <label class="field">
          <span>Nội dung phụ</span>
          <textarea id="bodyText" rows="2"><?= e((string)$project['body_text']) ?></textarea>
        </label>

        <label class="field">
          <span>Hiệu ứng chữ</span>
          <select id="motionStyle">
            <option value="slide_up" <?= $project['motion_style'] === 'slide_up' ? 'selected' : '' ?>>Trượt lên (Slide Up)</option>
            <option value="fade" <?= $project['motion_style'] === 'fade' ? 'selected' : '' ?>>Hiện dần (Fade)</option>
            <option value="pulse" <?= $project['motion_style'] === 'pulse' ? 'selected' : '' ?>>Nhấp nhô (Float)</option>
            <option value="none" <?= $project['motion_style'] === 'none' ? 'selected' : '' ?>>Đứng yên</option>
          </select>
        </label>
      </div>
    </aside>
  </div>

  <!-- Timeline 5 Track: CAP, T1, V1, A1, A2 -->
  <section class="panel timeline-panel nle-timeline">
    <div class="nle-timeline-head">
      <div class="nle-timeline-tc mono tabular-nums" id="timelinePlayheadReadout">00:00.00</div>
      <div class="timeline-scrubber-wrap">
        <input type="range" id="timelineScrubber" min="0" max="<?= (int)$project['duration_seconds'] ?>" step="0.05" value="0">
      </div>
    </div>

    <div class="timeline-tracks">
      <div class="track-row">
        <span class="track-label mono">CAP · Phụ đề</span>
        <div class="track-lane" id="trackCapLane"></div>
      </div>
      <div class="track-row">
        <span class="track-label mono">T1 · Chữ động</span>
        <div class="track-bar track-text" id="trackTextLabel">Chữ chuyển động</div>
      </div>
      <div class="track-row">
        <span class="track-label mono">V1 · Video / Ảnh</span>
        <div class="track-lane" id="trackV1Lane"></div>
      </div>
      <div class="track-row">
        <span class="track-label mono">A1 · Nhạc nền</span>
        <div class="track-bar track-audio" id="trackAudioLabel">Chưa chọn nhạc nền</div>
      </div>
      <div class="track-row">
        <span class="track-label mono">A2 · Giọng đọc</span>
        <div class="track-bar track-voice" id="trackVoiceLabel">Chưa chọn giọng đọc</div>
      </div>
    </div>

    <div class="nle-footer-meta small-text muted" id="nleFooterMeta">
      Dự án: <strong id="footerProjName"><?= e($project['title']) ?></strong>
      <span class="meta-sep">·</span>
      Tỷ lệ: <span id="footerRatio" class="mono"><?= e($project['aspect_ratio']) ?></span>
      <span class="meta-sep">·</span>
      FPS: <span class="mono">30</span>
      <span class="meta-sep">·</span>
      Tổng thời lượng: <span id="footerDuration" class="mono tabular-nums"><?= (int)$project['duration_seconds'] ?>s</span>
    </div>
  </section>
</div>

<!-- Modal Sua 2 dong (bang) -->
<div id="subTableModal" class="nle-modal is-hidden" role="dialog" aria-modal="true" aria-label="Sửa phụ đề 2 dòng dạng bảng">
  <div class="nle-modal-card panel">
    <div class="panel-header">
      <div>
        <h2>Sửa phụ đề 2 dòng (dạng bảng)</h2>
        <p class="muted small-text">Mỗi thẻ hỗ trợ dấu <code class="mono">/</code> xuống dòng và <code class="mono">*chữ to*</code> nhấn mạnh.</p>
      </div>
      <button type="button" id="closeSubTableBtn" class="btn btn-secondary btn-sm">Đóng</button>
    </div>
    <div id="subTableRows" class="sub-table-rows"></div>
    <div class="nle-modal-footer">
      <button type="button" id="addSubRowBtn" class="btn btn-secondary btn-sm">+ Thêm thẻ</button>
      <button type="button" id="saveSubTableBtn" class="btn btn-primary btn-sm">Lưu vào SRT</button>
    </div>
  </div>
</div>

<?php render_footer(true); ?>
