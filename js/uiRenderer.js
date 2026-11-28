/**
 * uiRenderer.js — High-DPI Canvas Plotters (Sticks, Circularity, Polling Sparkline)
 * and DOM Telemetry Updaters.
 * Plain classic script attached to window.PadPulse
 */
((PadPulse) => {
  'use strict';

  function getThemeColors() {
    const styles = getComputedStyle(document.documentElement);
    return {
      accent: styles.getPropertyValue('--sky-primary').trim() || '#78C6FF',
      accentStrong: styles.getPropertyValue('--accent-strong').trim() || '#0284C7',
      ring: styles.getPropertyValue('--canvas-ring').trim() || 'rgba(120,198,255,0.22)',
      textMuted: styles.getPropertyValue('--text-muted').trim() || '#64748b',
      success: styles.getPropertyValue('--success').trim() || '#10b981',
      warning: styles.getPropertyValue('--warning').trim() || '#f59e0b',
      danger: styles.getPropertyValue('--danger').trim() || '#ef4444',
    };
  }

  function drawStickCanvas(canvas, x, y, deadzone, tracker) {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    const cx = w / 2;
    const cy = h / 2;
    const radius = Math.min(w, h) * 0.41;
    const colors = getThemeColors();

    ctx.clearRect(0, 0, w, h);

    ctx.strokeStyle = colors.ring;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.stroke();

    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.beginPath();
    ctx.moveTo(cx - radius - 8, cy);
    ctx.lineTo(cx + radius + 8, cy);
    ctx.moveTo(cx, cy - radius - 8);
    ctx.lineTo(cx, cy + radius + 8);
    ctx.stroke();

    if (deadzone > 0) {
      ctx.fillStyle = 'rgba(245, 158, 11, 0.12)';
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.55)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(cx, cy, radius * deadzone, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    if (tracker) {
      const sectors = tracker.sectorCount;
      let hasAny = false;
      ctx.beginPath();
      for (let i = 0; i < sectors; i++) {
        const r = tracker.maxRadii[i];
        if (r <= 0) continue;
        const angle = ((i + 0.5) / sectors) * Math.PI * 2;
        const px = cx + Math.cos(angle) * r * radius;
        const py = cy + Math.sin(angle) * r * radius;
        if (!hasAny) {
          ctx.moveTo(px, py);
          hasAny = true;
        } else {
          ctx.lineTo(px, py);
        }
      }
      if (hasAny) {
        ctx.closePath();
        ctx.fillStyle = 'rgba(16, 185, 129, 0.14)';
        ctx.strokeStyle = colors.success;
        ctx.lineWidth = 1.6;
        ctx.fill();
        ctx.stroke();
      }

      if (tracker.trail.length > 1) {
        ctx.beginPath();
        tracker.trail.forEach((pt, idx) => {
          const px = cx + pt.x * radius;
          const py = cy + pt.y * radius;
          if (idx === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        });
        ctx.strokeStyle = 'rgba(120, 198, 255, 0.45)';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }
    }

    const dotX = cx + x * radius;
    const dotY = cy + y * radius;

    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(dotX, dotY);
    ctx.strokeStyle = colors.accentStrong;
    ctx.lineWidth = 2.2;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(dotX, dotY, 6.8, 0, Math.PI * 2);
    ctx.fillStyle = colors.accent;
    ctx.shadowColor = colors.accent;
    ctx.shadowBlur = 12;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
  }

  function drawCalCompareCanvas(canvas, x, y, deadzone = 0) {
    drawStickCanvas(canvas, x, y, deadzone, null);
  }

  function drawPollingSparkline(canvas, intervalsMs) {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    const colors = getThemeColors();

    ctx.clearRect(0, 0, w, h);

    const maxMs = 20;
    ctx.font = '11px JetBrains Mono, monospace';
    ctx.fillStyle = colors.textMuted;
    ctx.strokeStyle = colors.ring;
    ctx.lineWidth = 1;

    [4, 8, 16].forEach((ms) => {
      const yPos = h - (ms / maxMs) * (h - 18) - 8;
      ctx.beginPath();
      ctx.setLineDash([3, 4]);
      ctx.moveTo(0, yPos);
      ctx.lineTo(w, yPos);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillText(`${ms}ms`, 6, yPos - 3);
    });

    if (!intervalsMs.length) return;

    const stepX = w / Math.max(1, intervalsMs.length - 1);
    ctx.beginPath();
    intervalsMs.forEach((ms, i) => {
      const clamped = Math.min(maxMs, Math.max(0.2, ms));
      const xPos = i * stepX;
      const yPos = h - (clamped / maxMs) * (h - 18) - 8;
      if (i === 0) ctx.moveTo(xPos, yPos);
      else ctx.lineTo(xPos, yPos);
    });
    ctx.strokeStyle = colors.accentStrong;
    ctx.lineWidth = 2.4;
    ctx.stroke();

    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, 'rgba(120, 198, 255, 0.32)');
    grad.addColorStop(1, 'rgba(120, 198, 255, 0.0)');
    ctx.fillStyle = grad;
    ctx.fill();
  }

  function formatEtaDuration(totalMinutes) {
    const isAr = PadPulse.i18n.getLang() === 'ar';
    const hrs = Math.floor(totalMinutes / 60);
    const mins = totalMinutes % 60;
    if (hrs > 0) {
      if (isAr) {
        return mins > 0 ? `${hrs} س ${mins} د` : `${hrs} س`;
      }
      return mins > 0 ? `${hrs}h ${mins}m` : `${hrs}h`;
    }
    return isAr ? `${mins} دقيقة` : `${mins} min`;
  }

  function renderBatteryWidget(battery, identity = null) {
    const widget = document.getElementById('batteryWidget');
    const fill = document.getElementById('batteryFillRect');
    const bolt = document.getElementById('batteryBolt');
    const pctEl = document.getElementById('batteryPercent');
    const stateEl = document.getElementById('batteryState');
    const etaEl = document.getElementById('batteryEta');

    widget.classList.remove('charging', 'low');

    if (!battery || !battery.available || battery.percent === null) {
      fill.setAttribute('width', '0');
      bolt.classList.add('hidden');
      pctEl.textContent = '—';
      stateEl.textContent = PadPulse.i18n.t('hardware.batteryNA');
      if (etaEl) {
        etaEl.textContent = '';
        etaEl.classList.add('hidden');
      }
      return;
    }

    const pct = Math.max(0, Math.min(100, battery.percent));
    fill.setAttribute('width', ((pct / 100) * 25).toFixed(1));
    pctEl.textContent = `${pct}%`;

    if (battery.state === 'full' || (battery.state === 'charging' && pct >= 100)) {
      widget.classList.add('charging');
      bolt.classList.add('hidden');
      stateEl.textContent = PadPulse.i18n.t('hardware.batteryFull');
      if (etaEl) {
        etaEl.textContent = PadPulse.i18n.t('hardware.batteryFullyCharged');
        etaEl.classList.remove('hidden');
      }
    } else if (battery.state === 'charging') {
      widget.classList.add('charging');
      bolt.classList.remove('hidden');
      stateEl.textContent = PadPulse.i18n.t('hardware.batteryCharging');
      if (etaEl) {
        const isDualSense = identity?.pid === '0ce6' || identity?.pid === '0df2';
        const fullChargeMinutes = isDualSense ? 150 : 120;
        const remainingMin = Math.max(1, Math.round(((100 - pct) / 100) * fullChargeMinutes));
        const durationStr = formatEtaDuration(remainingMin);
        etaEl.textContent = PadPulse.i18n.t('hardware.batteryEta').replace('{time}', durationStr);
        etaEl.classList.remove('hidden');
      }
    } else {
      bolt.classList.add('hidden');
      if (pct <= 20) widget.classList.add('low');
      stateEl.textContent = PadPulse.i18n.t('hardware.batteryDischarging');
      if (etaEl) {
        etaEl.textContent = '';
        etaEl.classList.add('hidden');
      }
    }
  }

  function shieldSvg(kind) {
    if (kind === 'pass') {
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M12 3l7 3v5c0 5-3.5 9-7 10-3.5-1-7-5-7-10V6l7-3z"/><path d="M9 12l2 2 4-4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    }
    if (kind === 'fail') {
      return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M12 3l7 3v5c0 5-3.5 9-7 10-3.5-1-7-5-7-10V6l7-3z"/><path d="M9.5 9.5l5 5m0-5l-5 5" stroke-linecap="round"/></svg>`;
    }
    return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M12 3l7 3v5c0 5-3.5 9-7 10-3.5-1-7-5-7-10V6l7-3z"/><path d="M12 8.5v4m0 3h.01" stroke-linecap="round"/></svg>`;
  }

  function renderCheckItem(c) {
    const statusLabelKey =
      c.result === 'pass'
        ? 'hardware.checkPass'
        : c.result === 'warn'
          ? 'hardware.checkWarn'
          : c.result === 'fail'
            ? 'hardware.checkFail'
            : 'hardware.checkPending';
    return `<li class="auth-check-item check-${c.result}">
      <span class="check-dot"></span>
      <span>${PadPulse.i18n.t(`hardware.${c.key}`)}: <strong>${PadPulse.i18n.t(statusLabelKey)}</strong></span>
    </li>`;
  }

  function renderAuthenticityPanel({ hasDevice, hasWebHID, identity, authenticity }) {
    const box = document.getElementById('authenticityBox');
    const iconEl = document.getElementById('authStatusIcon');
    const titleEl = document.getElementById('authStatusTitle');
    const scoreEl = document.getElementById('authScorePill');
    const summaryEl = document.getElementById('authSummaryText');
    const listEl = document.getElementById('authChecksList');

    box.className = 'auth-verdict';
    listEl.innerHTML = '';

    if (!hasDevice) {
      box.classList.add('auth-unverified');
      iconEl.innerHTML = shieldSvg('warn');
      titleEl.textContent = PadPulse.i18n.t('hardware.authUnverified');
      scoreEl.textContent = '—';
      summaryEl.textContent = PadPulse.i18n.t('hardware.authSummaryIdle');
      return;
    }

    if (!hasWebHID) {
      box.classList.add('auth-unverified');
      iconEl.innerHTML = shieldSvg('warn');
      titleEl.textContent = PadPulse.i18n.t('hardware.authUnverified');
      scoreEl.textContent = identity?.official ? 'VID OK' : 'HID?';
      summaryEl.textContent = PadPulse.i18n.t('hardware.authSummaryGamepadOnly');
      const checks = [
        { key: 'checkVidPid', result: identity?.official ? 'pass' : identity?.tier === 'licensed' ? 'warn' : 'pending' },
        { key: 'checkDescriptor', result: 'pending' },
        { key: 'checkFeatureResp', result: 'pending' },
        { key: 'checkSensors', result: 'pending' },
      ];
      listEl.innerHTML = checks.map(renderCheckItem).join('');
      return;
    }

    const statusMap = {
      verified: { cls: 'auth-verified', icon: 'pass', title: 'hardware.authVerified', summary: 'hardware.authSummaryVerified' },
      licensed: { cls: 'auth-licensed', icon: 'pass', title: 'hardware.authLicensed', summary: 'hardware.authSummaryLicensed' },
      clone: { cls: 'auth-clone', icon: 'fail', title: 'hardware.authClone', summary: 'hardware.authSummaryClone' },
      unverified: { cls: 'auth-unverified', icon: 'warn', title: 'hardware.authUnverified', summary: 'hardware.authSummaryIdle' },
    };

    const cfg = statusMap[authenticity.status] || statusMap.unverified;
    box.classList.add(cfg.cls);
    iconEl.innerHTML = shieldSvg(cfg.icon);
    titleEl.textContent = PadPulse.i18n.t(cfg.title);
    scoreEl.textContent = `${authenticity.score}/100`;
    summaryEl.textContent = PadPulse.i18n.t(cfg.summary);
    listEl.innerHTML = authenticity.checks.map(renderCheckItem).join('');
  }

  function buildButtonMatrix(container, labels) {
    container.innerHTML = labels
      .map((label, idx) => `<div class="btn-cell" data-btn-cell="${idx}" title="${label}">${label}</div>`)
      .join('');
  }

  function updateButtonMatrix(container, buttons) {
    const cells = container.querySelectorAll('[data-btn-cell]');
    cells.forEach((cell) => {
      const idx = Number(cell.getAttribute('data-btn-cell'));
      cell.classList.toggle('pressed', Boolean(buttons[idx]?.pressed));
    });
  }

  PadPulse.drawStickCanvas = drawStickCanvas;
  PadPulse.drawCalCompareCanvas = drawCalCompareCanvas;
  PadPulse.drawPollingSparkline = drawPollingSparkline;
  PadPulse.renderBatteryWidget = renderBatteryWidget;
  PadPulse.renderAuthenticityPanel = renderAuthenticityPanel;
  PadPulse.buildButtonMatrix = buildButtonMatrix;
  PadPulse.updateButtonMatrix = updateButtonMatrix;
})(window.PadPulse = window.PadPulse || {});
