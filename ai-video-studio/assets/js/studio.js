(function () {
  var appEl = document.getElementById('studioApp');
  if (!appEl) return;

  var csrfMeta = document.querySelector('meta[name="csrf-token"]');
  var csrfToken = csrfMeta ? csrfMeta.getAttribute('content') : '';
  var ffmpegAvailable = appEl.getAttribute('data-ffmpeg') === '1';
  var initialProject = JSON.parse(appEl.getAttribute('data-project') || '{}');
  var projectId = Number(initialProject.id || 0);

  // Controls
  var titleInput = document.getElementById('projectTitle');
  var modeSelect = document.getElementById('projectMode');
  var aspectSelect = document.getElementById('aspectRatio');
  var durationInput = document.getElementById('durationSeconds');
  var themeSelect = document.getElementById('templateTheme');
  var colorFilterSelect = document.getElementById('colorFilter');
  var headlineInput = document.getElementById('headlineText');
  var bodyInput = document.getElementById('bodyText');
  var motionSelect = document.getElementById('motionStyle');
  var audioSelect = document.getElementById('audioPathSelect');
  var voiceSelect = document.getElementById('voicePathSelect');
  var volumeInput = document.getElementById('musicVolume');
  var voiceVolumeInput = document.getElementById('voiceVolume');
  var musicVolReadout = document.getElementById('musicVolReadout');
  var voiceVolReadout = document.getElementById('voiceVolReadout');
  var subtitlesTextarea = document.getElementById('subtitlesSrt');
  var subFontInput = document.getElementById('subtitleFontSize');
  var subWordsInput = document.getElementById('subtitleWordsPerCue');
  var subPosInput = document.getElementById('subtitlePosPercent');

  var imageInput = document.getElementById('imageFileInput');
  var videoInput = document.getElementById('videoFileInput');
  var visualAssetList = document.getElementById('visualAssetList');
  var audioInput = document.getElementById('audioFileInput');
  var voiceInput = document.getElementById('voiceFileInput');
  var importSrtInput = document.getElementById('importSrtInput');
  var autoSplitSubsBtn = document.getElementById('autoSplitSubsBtn');
  var applySubsBtn = document.getElementById('applySubsBtn');

  var saveBtn = document.getElementById('saveProjectBtn');
  var renderBtn = document.getElementById('renderMp4Btn');
  var statusBox = document.getElementById('studioStatusBox');
  var downloadWrap = document.getElementById('downloadResultWrap');

  // Export dropdown & Modal
  var exportMenuBtn = document.getElementById('exportMenuBtn');
  var exportMenuPop = document.getElementById('exportMenuPop');
  var subTableModal = document.getElementById('subTableModal');
  var subTableRows = document.getElementById('subTableRows');

  // Monitor & Timeline
  var canvas = document.getElementById('previewCanvas');
  var ctx = canvas.getContext('2d');
  var playPauseBtn = document.getElementById('playPauseBtn');
  var resetPlayBtn = document.getElementById('resetPlayBtn');
  var scrubber = document.getElementById('timelineScrubber');
  var timecodeEl = document.getElementById('timecodeReadout');
  var timelinePlayheadReadout = document.getElementById('timelinePlayheadReadout');
  var trackCapLane = document.getElementById('trackCapLane');
  var trackV1Lane = document.getElementById('trackV1Lane');
  var trackTextLabel = document.getElementById('trackTextLabel');
  var trackAudioLabel = document.getElementById('trackAudioLabel');
  var trackVoiceLabel = document.getElementById('trackVoiceLabel');

  var isPlaying = false;
  var currentTime = 0;
  var lastRafTs = 0;
  var mediaCache = {};
  var bgAudioEl = new Audio();
  bgAudioEl.loop = true;
  var voiceAudioEl = new Audio();

  // Left & Right Pane Tabs
  document.querySelectorAll('[data-left-tab]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var target = btn.getAttribute('data-left-tab');
      document.querySelectorAll('[data-left-tab]').forEach(function (b) { b.classList.toggle('is-active', b === btn); });
      document.querySelectorAll('[data-left-panel]').forEach(function (p) {
        p.classList.toggle('is-hidden', p.getAttribute('data-left-panel') !== target);
      });
    });
  });

  document.querySelectorAll('[data-right-tab]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var target = btn.getAttribute('data-right-tab');
      document.querySelectorAll('[data-right-tab]').forEach(function (b) { b.classList.toggle('is-active', b === btn); });
      document.querySelectorAll('[data-right-panel]').forEach(function (p) {
        p.classList.toggle('is-hidden', p.getAttribute('data-right-panel') !== target);
      });
    });
  });

  function showStatus(msg, isError) {
    statusBox.textContent = msg;
    statusBox.classList.remove('is-hidden');
    statusBox.style.borderColor = isError ? 'rgba(220,38,38,0.65)' : 'rgba(56,189,248,0.65)';
  }

  function getSelectedClips() {
    var list = [];
    document.querySelectorAll('.visual-select-cb:checked').forEach(function (cb) {
      list.push({
        path: cb.value,
        type: cb.getAttribute('data-type') === 'video' ? 'video' : 'image',
        label: cb.getAttribute('data-name') || cb.value.split('/').pop(),
      });
    });
    return list;
  }

  try {
    var parsedTl = JSON.parse(initialProject.timeline_json || '{}');
    var savedPaths = [];
    if (Array.isArray(parsedTl.clips) && parsedTl.clips.length) {
      savedPaths = parsedTl.clips.map(function (c) { return c.path; });
    } else if (Array.isArray(parsedTl.images)) {
      savedPaths = parsedTl.images;
    }
    if (savedPaths.length) {
      document.querySelectorAll('.visual-select-cb').forEach(function (cb) {
        if (savedPaths.indexOf(cb.value) !== -1) cb.checked = true;
      });
    }
  } catch (e) {}

  function preloadMedia() {
    getSelectedClips().forEach(function (clip) {
      if (!mediaCache[clip.path]) {
        if (clip.type === 'video') {
          var vid = document.createElement('video');
          vid.src = clip.path;
          vid.muted = true;
          vid.playsInline = true;
          vid.loop = true;
          vid.preload = 'auto';
          mediaCache[clip.path] = { kind: 'video', el: vid };
        } else {
          var img = new Image();
          img.src = clip.path;
          mediaCache[clip.path] = { kind: 'image', el: img };
        }
      }
    });
  }

  function parseSrtTime(ts) {
    var m = ts.trim().match(/(\d+):(\d+):(\d+)[,.](\d+)/);
    if (!m) return 0;
    return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) + Number(m[4]) / 1000;
  }

  function formatSrtTime(sec) {
    var s = Math.max(0, sec);
    var h = Math.floor(s / 3600);
    var m = Math.floor((s % 3600) / 60);
    var r = Math.floor(s % 60);
    var ms = Math.round((s - Math.floor(s)) * 1000);
    var pad = function (n, l) { return String(n).padStart(l || 2, '0'); };
    return pad(h) + ':' + pad(m) + ':' + pad(r) + ',' + pad(ms, 3);
  }

  function parseSrt(srtText) {
    var blocks = (srtText || '').replace(/\r/g, '').trim().split(/\n\s*\n/);
    var cues = [];
    blocks.forEach(function (blk) {
      var lines = blk.split('\n').map(function (l) { return l.trim(); }).filter(Boolean);
      var timeIdx = lines.findIndex(function (l) { return l.indexOf('-->') !== -1; });
      if (timeIdx === -1) return;
      var parts = lines[timeIdx].split('-->');
      var text = lines.slice(timeIdx + 1).join(' ');
      if (parts.length === 2 && text) {
        cues.push({
          start: parseSrtTime(parts[0]),
          end: parseSrtTime(parts[1]),
          text: text,
        });
      }
    });
    return cues;
  }

  function formatSecShort(sec) {
    var s = Math.max(0, sec);
    var mm = String(Math.floor(s / 60)).padStart(2, '0');
    var ss = String(Math.floor(s % 60)).padStart(2, '0');
    var cs = String(Math.floor((s - Math.floor(s)) * 100)).padStart(2, '0');
    return mm + ':' + ss + '.' + cs;
  }

  function getCanvasSize() {
    var ratio = aspectSelect.value;
    if (ratio === '9:16') return { w: 720, h: 1280 };
    if (ratio === '1:1') return { w: 720, h: 720 };
    return { w: 1280, h: 720 };
  }

  function getThemeColors(theme) {
    if (theme === 'emerald_studio') return ['#052e23', '#0f4c3a'];
    if (theme === 'amber_cinema') return ['#2c1808', '#522c0c'];
    if (theme === 'crimson_stage') return ['#2b0a14', '#4f1426'];
    return ['#0b1324', '#162544'];
  }

  function drawTwoTierSubtitle(text, w, h) {
    var fontSizeSetting = Number(subFontInput.value || 44);
    var posPercent = Number(subPosInput.value || 80);
    var scaleFactor = w / 1080;
    var baseFont = Math.max(18, Math.round(fontSizeSetting * scaleFactor));
    var bigFont = Math.round(baseFont * 1.24);
    var lines = text.split('/').map(function (l) { return l.trim(); }).filter(Boolean);
    if (!lines.length) return;

    var lineHeight = Math.round(bigFont * 1.26);
    var totalH = lines.length * lineHeight;
    var centerY = Math.round((Math.max(15, Math.min(92, posPercent)) / 100) * h);
    var startY = centerY - totalH / 2 + lineHeight * 0.7;

    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';

    lines.forEach(function (line, lineIdx) {
      var tokens = line.split(/(\*[^*]+\*)/g).filter(Boolean);
      var measured = tokens.map(function (tok) {
        var isEm = tok.charAt(0) === '*' && tok.charAt(tok.length - 1) === '*' && tok.length > 2;
        var clean = isEm ? tok.slice(1, -1) : tok;
        var fs = isEm ? bigFont : baseFont;
        ctx.font = '700 ' + fs + 'px "Plus Jakarta Sans", sans-serif';
        return { clean: clean, isEm: isEm, fs: fs, width: ctx.measureText(clean).width };
      });
      var totalW = measured.reduce(function (a, b) { return a + b.width; }, 0);
      var cx = (w - totalW) / 2;
      var y = startY + lineIdx * lineHeight;

      ctx.fillStyle = 'rgba(4, 7, 13, 0.74)';
      ctx.fillRect(cx - 14, y - lineHeight * 0.48, totalW + 28, lineHeight * 0.94);

      measured.forEach(function (part) {
        ctx.font = '700 ' + part.fs + 'px "Plus Jakarta Sans", sans-serif';
        ctx.lineWidth = Math.max(3, Math.round(part.fs * 0.14));
        ctx.strokeStyle = '#04070D';
        ctx.strokeText(part.clean, cx, y);
        ctx.fillStyle = part.isEm ? '#38BDF8' : '#F8FAFC';
        ctx.fillText(part.clean, cx, y);
        cx += part.width;
      });
    });

    ctx.restore();
  }

  function updateTimelineTracks() {
    var clips = getSelectedClips();
    var cues = parseSrt(subtitlesTextarea.value);
    var dur = Math.max(3, Number(durationInput.value || 10));

    // CAP track
    trackCapLane.innerHTML = '';
    if (!cues.length) {
      trackCapLane.innerHTML = '<div class="track-bar track-cap">Chưa có phụ đề SRT</div>';
    } else {
      cues.slice(0, 12).forEach(function (cue) {
        var chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'track-cue-chip';
        chip.textContent = cue.text.replace(/\*/g, '').replace(/\//g, ' ');
        chip.title = formatSrtTime(cue.start) + ' → ' + formatSrtTime(cue.end);
        chip.addEventListener('click', function () {
          currentTime = cue.start;
          drawFrame(currentTime);
        });
        trackCapLane.appendChild(chip);
      });
    }

    // V1 track
    trackV1Lane.innerHTML = '';
    if (modeSelect.value === 'text_template' || !clips.length) {
      var bar = document.createElement('div');
      bar.className = 'track-bar track-video';
      bar.textContent = modeSelect.value === 'text_template'
        ? 'Phông nền: ' + themeSelect.options[themeSelect.selectedIndex].text
        : 'Chưa chọn video/ảnh (đang dùng nền mẫu)';
      trackV1Lane.appendChild(bar);
    } else {
      clips.forEach(function (c, i) {
        var chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'track-clip-chip';
        chip.textContent = (c.type === 'video' ? '[MP4] ' : '[Ảnh] ') + c.label;
        chip.addEventListener('click', function () {
          currentTime = (dur / clips.length) * i;
          drawFrame(currentTime);
        });
        trackV1Lane.appendChild(chip);
      });
    }

    trackTextLabel.textContent = (headlineInput.value || 'Chữ động') + ' · ' + motionSelect.value;
    trackAudioLabel.textContent = audioSelect.value
      ? audioSelect.options[audioSelect.selectedIndex].text + ' (' + Math.round(Number(volumeInput.value) * 100) + '%)'
      : 'Chưa chọn nhạc nền';
    trackVoiceLabel.textContent = voiceSelect.value
      ? voiceSelect.options[voiceSelect.selectedIndex].text + ' (' + Math.round(Number(voiceVolumeInput.value) * 100) + '%)'
      : 'Chưa chọn giọng đọc';

    musicVolReadout.textContent = Math.round(Number(volumeInput.value) * 100) + '%';
    voiceVolReadout.textContent = Math.round(Number(voiceVolumeInput.value) * 100) + '%';
    document.getElementById('footerProjName').textContent = titleInput.value || 'Dự án mới';
    document.getElementById('footerRatio').textContent = aspectSelect.value;
    document.getElementById('footerDuration').textContent = dur + 's';
    document.getElementById('headerStats').textContent = aspectSelect.value + ' · ' + dur + 's';
  }

  function drawFrame(t) {
    var dims = getCanvasSize();
    if (canvas.width !== dims.w || canvas.height !== dims.h) {
      canvas.width = dims.w;
      canvas.height = dims.h;
    }

    var duration = Math.max(3, Number(durationInput.value || 10));
    scrubber.max = String(duration);
    scrubber.value = String(t);
    var tcText = formatSecShort(t) + ' / ' + formatSecShort(duration);
    timecodeEl.textContent = tcText;
    timelinePlayheadReadout.textContent = formatSecShort(t);

    var colors = getThemeColors(themeSelect.value);
    var grad = ctx.createLinearGradient(0, 0, dims.w, dims.h);
    grad.addColorStop(0, colors[0]);
    grad.addColorStop(1, colors[1]);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, dims.w, dims.h);

    var cssFilter = 'none';
    if (colorFilterSelect.value === 'warm_cinema') cssFilter = 'contrast(1.08) saturate(1.18) sepia(0.14)';
    else if (colorFilterSelect.value === 'high_contrast') cssFilter = 'contrast(1.22) saturate(1.12)';
    else if (colorFilterSelect.value === 'cool_tone') cssFilter = 'contrast(1.05) saturate(0.92) hue-rotate(8deg)';

    if (modeSelect.value === 'image_slideshow') {
      var clips = getSelectedClips();
      if (clips.length > 0) {
        var perClip = duration / clips.length;
        var idx = Math.min(clips.length - 1, Math.floor(t / perClip));
        var activeClip = clips[idx];
        var cached = mediaCache[activeClip.path];
        if (cached) {
          ctx.save();
          ctx.filter = cssFilter;
          if (cached.kind === 'video') {
            var vid = cached.el;
            if (vid.readyState >= 2 && vid.videoWidth > 0) {
              var localTime = Math.max(0, t - idx * perClip);
              if (!isPlaying && Math.abs(vid.currentTime - localTime) > 0.2) {
                try { vid.currentTime = localTime % (vid.duration || 10); } catch (e) {}
              }
              var sv = Math.max(dims.w / vid.videoWidth, dims.h / vid.videoHeight);
              var vdw = vid.videoWidth * sv;
              var vdh = vid.videoHeight * sv;
              ctx.drawImage(vid, (dims.w - vdw) / 2, (dims.h - vdh) / 2, vdw, vdh);
            }
          } else if (cached.el.complete && cached.el.naturalWidth > 0) {
            var imgObj = cached.el;
            var si = Math.max(dims.w / imgObj.naturalWidth, dims.h / imgObj.naturalHeight);
            var idw = imgObj.naturalWidth * si;
            var idh = imgObj.naturalHeight * si;
            ctx.drawImage(imgObj, (dims.w - idw) / 2, (dims.h - idh) / 2, idw, idh);
          }
          ctx.restore();
          ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
          ctx.fillRect(0, 0, dims.w, dims.h);
        }
      }
    }

    // Track T1 headline
    var motion = motionSelect.value;
    var alpha = 1;
    var offsetY = 0;
    if (motion === 'fade') alpha = Math.min(1, t / 1.1);
    else if (motion === 'slide_up') { offsetY = Math.max(0, 1 - t / 1.1) * 55; alpha = Math.min(1, t / 0.8 + 0.15); }
    else if (motion === 'pulse') offsetY = Math.sin(t * 3.2) * 10;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = '#F8FAFC';
    ctx.textAlign = 'center';
    ctx.font = '700 ' + Math.round(dims.w * 0.046) + 'px "Plus Jakarta Sans", sans-serif';
    ctx.fillText((headlineInput.value || '').replace(/\*/g, ''), dims.w / 2, dims.h * 0.36 + offsetY, dims.w * 0.86);
    ctx.fillStyle = '#CBD5E1';
    ctx.font = '400 ' + Math.round(dims.w * 0.025) + 'px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(bodyInput.value || '', dims.w / 2, dims.h * 0.45 + offsetY, dims.w * 0.82);
    ctx.restore();

    // Track CAP 2-tier subtitles
    var cues = parseSrt(subtitlesTextarea.value);
    var activeCue = cues.find(function (c) { return t >= c.start && t <= c.end; });
    if (activeCue) {
      drawTwoTierSubtitle(activeCue.text, dims.w, dims.h);
    }
  }

  function loop(ts) {
    if (!isPlaying) return;
    if (!lastRafTs) lastRafTs = ts;
    var dt = Math.min(0.05, (ts - lastRafTs) / 1000);
    lastRafTs = ts;
    var duration = Math.max(3, Number(durationInput.value || 10));
    currentTime += dt;
    if (currentTime >= duration) {
      currentTime = 0;
      stopPlayback();
      drawFrame(0);
      return;
    }
    drawFrame(currentTime);
    requestAnimationFrame(loop);
  }

  function startPlayback() {
    preloadMedia();
    isPlaying = true;
    lastRafTs = 0;
    playPauseBtn.textContent = 'Tạm dừng';
    Object.keys(mediaCache).forEach(function (k) {
      if (mediaCache[k].kind === 'video') {
        mediaCache[k].el.play().catch(function () {});
      }
    });
    if (audioSelect.value) {
      if (bgAudioEl.getAttribute('data-src') !== audioSelect.value) {
        bgAudioEl.src = audioSelect.value;
        bgAudioEl.setAttribute('data-src', audioSelect.value);
      }
      bgAudioEl.volume = Math.max(0, Math.min(1, Number(volumeInput.value || 0.5)));
      bgAudioEl.currentTime = currentTime;
      bgAudioEl.play().catch(function () {});
    }
    if (voiceSelect.value) {
      if (voiceAudioEl.getAttribute('data-src') !== voiceSelect.value) {
        voiceAudioEl.src = voiceSelect.value;
        voiceAudioEl.setAttribute('data-src', voiceSelect.value);
      }
      voiceAudioEl.volume = Math.max(0, Math.min(1, Number(voiceVolumeInput.value || 0.95)));
      voiceAudioEl.currentTime = currentTime;
      voiceAudioEl.play().catch(function () {});
    }
    requestAnimationFrame(loop);
  }

  function stopPlayback() {
    isPlaying = false;
    playPauseBtn.textContent = 'Phát xem trước';
    bgAudioEl.pause();
    voiceAudioEl.pause();
    Object.keys(mediaCache).forEach(function (k) {
      if (mediaCache[k].kind === 'video') mediaCache[k].el.pause();
    });
  }

  playPauseBtn.addEventListener('click', function () { isPlaying ? stopPlayback() : startPlayback(); });
  resetPlayBtn.addEventListener('click', function () { stopPlayback(); currentTime = 0; drawFrame(0); });
  scrubber.addEventListener('input', function () { currentTime = Number(scrubber.value || 0); drawFrame(currentTime); });

  [
    titleInput, modeSelect, aspectSelect, durationInput, themeSelect, colorFilterSelect,
    headlineInput, bodyInput, motionSelect, audioSelect, voiceSelect, volumeInput, voiceVolumeInput,
    subtitlesTextarea, subFontInput, subWordsInput, subPosInput
  ].forEach(function (el) {
    el.addEventListener('input', function () { updateTimelineTracks(); drawFrame(currentTime); });
  });

  visualAssetList.addEventListener('change', function () {
    preloadMedia();
    updateTimelineTracks();
    drawFrame(currentTime);
  });

  async function uploadVisualFiles(files, assetType) {
    if (!files || !files.length) return;
    showStatus('Đang tải tệp lên máy chủ...', false);
    for (var i = 0; i < files.length; i++) {
      var fd = new FormData();
      fd.append('csrf_token', csrfToken);
      fd.append('asset_type', assetType);
      fd.append('file', files[i]);
      var res = await fetch('api/upload_media.php', { method: 'POST', body: fd });
      var data = await res.json();
      if (!data.ok) {
        showStatus(data.error || 'Tải tệp thất bại.', true);
        return;
      }
      var emptyMsg = visualAssetList.querySelector('p');
      if (emptyMsg) emptyMsg.remove();
      var label = document.createElement('label');
      label.className = 'asset-item';
      var previewHtml = data.asset.asset_type === 'video'
        ? '<span class="asset-video-badge mono">MP4</span>'
        : '<img src="' + data.asset.file_path + '" alt="" class="asset-thumb">';
      label.innerHTML =
        '<input type="checkbox" class="visual-select-cb" checked value="' + data.asset.file_path + '" data-type="' + data.asset.asset_type + '">' +
        previewHtml +
        '<span class="truncate small-text"></span>';
      label.querySelector('input').setAttribute('data-name', data.asset.original_name);
      label.querySelector('span:last-child').textContent = data.asset.original_name;
      visualAssetList.prepend(label);
    }
    preloadMedia();
    updateTimelineTracks();
    drawFrame(currentTime);
    showStatus('Đã tải tệp media lên Track V1.', false);
  }

  imageInput.addEventListener('change', function () { uploadVisualFiles(imageInput.files, 'image'); });
  videoInput.addEventListener('change', function () { uploadVisualFiles(videoInput.files, 'video'); });

  async function uploadAudioFile(file, assetType, targetSelect) {
    if (!file) return;
    showStatus('Đang tải âm thanh lên máy chủ...', false);
    var fd = new FormData();
    fd.append('csrf_token', csrfToken);
    fd.append('asset_type', assetType);
    fd.append('file', file);
    var res = await fetch('api/upload_media.php', { method: 'POST', body: fd });
    var data = await res.json();
    if (!data.ok) { showStatus(data.error || 'Tải âm thanh thất bại.', true); return; }
    var opt = document.createElement('option');
    opt.value = data.asset.file_path;
    opt.textContent = data.asset.original_name;
    opt.selected = true;
    targetSelect.appendChild(opt);
    updateTimelineTracks();
    showStatus('Đã thêm âm thanh vào Timeline.', false);
  }

  audioInput.addEventListener('change', function () { uploadAudioFile(audioInput.files[0], 'audio', audioSelect); });
  voiceInput.addEventListener('change', function () { uploadAudioFile(voiceInput.files[0], 'voice', voiceSelect); });

  document.querySelectorAll('.sfx-preset-btn').forEach(function (btn) {
    btn.addEventListener('click', async function () {
      var preset = btn.getAttribute('data-preset');
      showStatus('Đang tạo tệp WAV mẫu...', false);
      var res = await fetch('api/sfx_preset.php', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ csrf_token: csrfToken, preset: preset }),
      });
      var data = await res.json();
      if (!data.ok) { showStatus(data.error || 'Không tạo được SFX.', true); return; }
      var opt = document.createElement('option');
      opt.value = data.asset.file_path;
      opt.textContent = data.asset.original_name;
      opt.selected = true;
      audioSelect.appendChild(opt);
      updateTimelineTracks();
      showStatus('Đã tạo và gắn "' + data.asset.original_name + '" vào Track A1.', false);
    });
  });

  importSrtInput.addEventListener('change', function () {
    var f = importSrtInput.files && importSrtInput.files[0];
    if (!f) return;
    var reader = new FileReader();
    reader.onload = function () {
      subtitlesTextarea.value = String(reader.result || '');
      updateTimelineTracks();
      drawFrame(currentTime);
      showStatus('Đã nhập file phụ đề .SRT.', false);
    };
    reader.readAsText(f);
  });

  autoSplitSubsBtn.addEventListener('click', function () {
    var dur = Math.max(4, Number(durationInput.value || 10));
    var half = Math.floor(dur / 2);
    var h = headlineInput.value.trim() || 'Chào mừng đến với / *AI Video Studio*';
    var b = bodyInput.value.trim() || 'Dựng video nhanh gọn / *xuất MP4 chuẩn*';
    subtitlesTextarea.value =
      '1\n00:00:00,500 --> ' + formatSrtTime(half) + '\n' + h + '\n\n' +
      '2\n' + formatSrtTime(half + 0.2) + ' --> ' + formatSrtTime(dur) + '\n' + b + '\n';
    updateTimelineTracks();
    drawFrame(currentTime);
    showStatus('Đã tạo phụ đề 2 tầng từ tiêu đề và nội dung.', false);
  });

  applySubsBtn.addEventListener('click', function () {
    updateTimelineTracks();
    drawFrame(currentTime);
    showStatus('Đã áp dụng phụ đề lên khung hình và Track CAP.', false);
  });

  // Table Editor Modal
  function renderSubTableModal() {
    var cues = parseSrt(subtitlesTextarea.value);
    subTableRows.innerHTML = '';
    if (!cues.length) {
      cues = [{ start: 0.5, end: 4.5, text: 'Dòng trên / *từ nhấn mạnh*' }];
    }
    cues.forEach(function (cue, idx) {
      var row = document.createElement('div');
      row.className = 'sub-table-row';
      row.innerHTML =
        '<span class="mono small-text">#' + (idx + 1) + '</span>' +
        '<input type="text" class="st-start mono small-text" value="' + formatSrtTime(cue.start) + '">' +
        '<input type="text" class="st-end mono small-text" value="' + formatSrtTime(cue.end) + '">' +
        '<input type="text" class="st-text small-text" value="">';
      row.querySelector('.st-text').value = cue.text;
      subTableRows.appendChild(row);
    });
  }

  document.getElementById('openSubTableBtn').addEventListener('click', function () {
    renderSubTableModal();
    subTableModal.classList.remove('is-hidden');
  });
  document.getElementById('closeSubTableBtn').addEventListener('click', function () {
    subTableModal.classList.add('is-hidden');
  });
  document.getElementById('addSubRowBtn').addEventListener('click', function () {
    var row = document.createElement('div');
    row.className = 'sub-table-row';
    var idx = subTableRows.children.length + 1;
    row.innerHTML =
      '<span class="mono small-text">#' + idx + '</span>' +
      '<input type="text" class="st-start mono small-text" value="00:00:05,000">' +
      '<input type="text" class="st-end mono small-text" value="00:00:08,500">' +
      '<input type="text" class="st-text small-text" value="Nội dung mới / *từ khóa*">';
    subTableRows.appendChild(row);
  });
  document.getElementById('saveSubTableBtn').addEventListener('click', function () {
    var blocks = [];
    Array.from(subTableRows.children).forEach(function (row, idx) {
      var s = row.querySelector('.st-start').value.trim();
      var e = row.querySelector('.st-end').value.trim();
      var txt = row.querySelector('.st-text').value.trim();
      if (txt) blocks.push((idx + 1) + '\n' + s + ' --> ' + e + '\n' + txt);
    });
    subtitlesTextarea.value = blocks.join('\n\n');
    subTableModal.classList.add('is-hidden');
    updateTimelineTracks();
    drawFrame(currentTime);
    showStatus('Đã cập nhật bảng phụ đề 2 dòng.', false);
  });

  // Export Menu (.SRT, Premiere .XML, .JSON)
  exportMenuBtn.addEventListener('click', function () { exportMenuPop.classList.toggle('is-hidden'); });
  function downloadText(filename, text, mime) {
    var blob = new Blob([text], { type: mime || 'text/plain;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    exportMenuPop.classList.add('is-hidden');
  }
  document.getElementById('exportSrtBtn').addEventListener('click', function () {
    downloadText((titleInput.value || 'subtitles') + '.srt', subtitlesTextarea.value, 'text/plain;charset=utf-8');
  });
  document.getElementById('exportJsonBtn').addEventListener('click', function () {
    var bundle = {
      title: titleInput.value,
      aspect_ratio: aspectSelect.value,
      duration_seconds: Number(durationInput.value || 10),
      color_filter: colorFilterSelect.value,
      clips: getSelectedClips(),
      audio_path: audioSelect.value,
      voice_path: voiceSelect.value,
      subtitles_srt: subtitlesTextarea.value,
    };
    downloadText((titleInput.value || 'timeline') + '.json', JSON.stringify(bundle, null, 2), 'application/json');
  });
  document.getElementById('exportXmlBtn').addEventListener('click', function () {
    var clips = getSelectedClips();
    var dur = Number(durationInput.value || 10);
    var totalFrames = Math.round(dur * 30);
    var perClip = Math.max(30, Math.round(totalFrames / Math.max(1, clips.length)));
    var esc = function (s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); };
    var clipXml = clips.map(function (c, i) {
      var st = i * perClip;
      return '        <clipitem id="clip-' + (i + 1) + '"><name>' + esc(c.label) + '</name><duration>' + perClip + '</duration><start>' + st + '</start><end>' + (st + perClip) + '</end><file id="f-' + (i + 1) + '"><pathurl>' + esc(c.path) + '</pathurl></file></clipitem>';
    }).join('\n');
    var xml = '<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE xmeml>\n<xmeml version="4"><sequence><name>' + esc(titleInput.value) + '</name><duration>' + totalFrames + '</duration><rate><timebase>30</timebase></rate><media><video><track>\n' + clipXml + '\n</track></video></media></sequence></xmeml>';
    downloadText((titleInput.value || 'sequence') + '.xml', xml, 'application/xml');
  });

  async function saveProject() {
    var clips = getSelectedClips();
    var payload = {
      csrf_token: csrfToken,
      id: projectId,
      title: titleInput.value.trim() || 'Dự án mới',
      mode: modeSelect.value,
      aspect_ratio: aspectSelect.value,
      duration_seconds: Number(durationInput.value || 10),
      template_theme: themeSelect.value,
      color_filter: colorFilterSelect.value,
      headline_text: headlineInput.value,
      body_text: bodyInput.value,
      motion_style: motionSelect.value,
      timeline: {
        images: clips.filter(function (c) { return c.type === 'image'; }).map(function (c) { return c.path; }),
        clips: clips,
        music_volume: Number(volumeInput.value || 0.5),
        voice_volume: Number(voiceVolumeInput.value || 0.95),
        subtitle_font_size: Number(subFontInput.value || 44),
        subtitle_pos_percent: Number(subPosInput.value || 80),
        subtitle_words_per_cue: Number(subWordsInput.value || 7),
      },
      subtitles_srt: subtitlesTextarea.value,
      audio_path: audioSelect.value,
      voice_path: voiceSelect.value,
    };

    var res = await fetch('api/save_project.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    var data = await res.json();
    if (!data.ok) { showStatus(data.error || 'Không thể lưu dự án.', true); return null; }
    projectId = data.project_id;
    showStatus('Đã lưu dự án (ID #' + projectId + ') vào cơ sở dữ liệu.', false);
    return projectId;
  }

  saveBtn.addEventListener('click', saveProject);

  function recordCanvasInBrowser() {
    if (typeof MediaRecorder === 'undefined' || !canvas.captureStream) {
      showStatus('Trình duyệt không hỗ trợ ghi video. Hãy cài FFmpeg trên máy chủ.', true);
      return;
    }
    stopPlayback();
    currentTime = 0;
    var duration = Math.max(3, Number(durationInput.value || 10));
    var stream = canvas.captureStream(30);
    var recorder = new MediaRecorder(stream, { mimeType: 'video/webm' });
    var chunks = [];
    recorder.ondataavailable = function (ev) { if (ev.data.size > 0) chunks.push(ev.data); };
    recorder.onstop = function () {
      var blob = new Blob(chunks, { type: 'video/webm' });
      var url = URL.createObjectURL(blob);
      downloadWrap.innerHTML = '';
      var a = document.createElement('a');
      a.href = url;
      a.download = 'ai-video-studio-preview.webm';
      a.className = 'btn btn-success btn-sm';
      a.textContent = 'Tải video WebM';
      downloadWrap.appendChild(a);
      showStatus('Đã ghi xong video WebM trên trình duyệt.', false);
    };
    recorder.start();
    startPlayback();
    setTimeout(function () { stopPlayback(); recorder.stop(); }, duration * 1000);
  }

  renderBtn.addEventListener('click', async function () {
    var savedId = await saveProject();
    if (!savedId) return;
    if (!ffmpegAvailable) { recordCanvasInBrowser(); return; }
    renderBtn.disabled = true;
    showStatus('Đang xuất MP4 đa track bằng FFmpeg, vui lòng chờ...', false);
    try {
      var res = await fetch('api/render_mp4.php', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ csrf_token: csrfToken, project_id: savedId }),
      });
      var data = await res.json();
      if (!data.ok) {
        showStatus(data.error || 'Xuất MP4 thất bại.', true);
      } else {
        downloadWrap.innerHTML = '';
        var a = document.createElement('a');
        a.href = data.download_url;
        a.className = 'btn btn-success btn-sm';
        a.textContent = 'Tải video MP4';
        downloadWrap.appendChild(a);
        showStatus('Đã xuất file MP4 thành công!', false);
      }
    } catch (err) {
      showStatus('Lỗi kết nối khi xuất MP4.', true);
    } finally {
      renderBtn.disabled = false;
    }
  });

  preloadMedia();
  updateTimelineTracks();
  drawFrame(0);
})();
