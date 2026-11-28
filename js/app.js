/**
 * app.js — Main Application Controller
 * Runs as a standard script attached to window.PadPulse (works on file://, GitHub Pages, and localhost).
 */
((PadPulse) => {
  'use strict';

  const BNB_ADDRESS = '0x6D6637cbea1618AeBc626Bb3eBFa623fD55639C1';

  function fmtAxis(v) {
    const n = Number(v || 0);
    return `${n >= 0 ? '+' : ''}${n.toFixed(3)}`;
  }

  function hslToRgb(h, s, l) {
    const hue2rgb = (p, q, t) => {
      if (t < 0) t += 1;
      if (t > 1) t -= 1;
      if (t < 1 / 6) return p + (q - p) * 6 * t;
      if (t < 1 / 2) return q;
      if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
      return p;
    };
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    return {
      r: Math.round(hue2rgb(p, q, h + 1 / 3) * 255),
      g: Math.round(hue2rgb(p, q, h) * 255),
      b: Math.round(hue2rgb(p, q, h - 1 / 3) * 255),
    };
  }

  class PadPulseApp {
    constructor() {
      this.gamepad = new PadPulse.GamepadManager();
      this.webhid = new PadPulse.WebHIDManager();
      this.calibration = new PadPulse.CalibrationManager();

      this.leftCirc = new PadPulse.CircularityTracker(72);
      this.rightCirc = new PadPulse.CircularityTracker(72);

      this.currentBrand = 'generic';
      this.currentIdentity = null;
      this.previewDeadzone = 0.05;
      // Require explicit user click + WebHID selection whenever WebHID is supported (or after any disconnect)
      this.requireManualConnect = PadPulse.WebHIDManager.isSupported();
      this._handlingDisconnect = false;

      this.pollingIntervals = [];
      this.lastPollTimestamp = null;
      this.lastPadStateSignature = '';
      this.lastSparklineRedraw = 0;

      this.prevButtonStates = new Array(18).fill(false);
      this.historyEntries = [];

      this.ledColor = { r: 120, g: 198, b: 255 };
      this.rainbowTimer = null;

      this.calStep = 1;
      this.lastRawAxes = { lx: 0, ly: 0, rx: 0, ry: 0 };

      this.initTheme();
      this.initI18n();
      this.bindUIEvents();
      this.initHardwareManagers();
      this.refreshDeviceContext();
      this.startLoop();
    }

    initTheme() {
      const saved = PadPulse.safeGetStorage('padpulse_theme', 'light');
      const theme = saved === 'dark' ? 'dark' : 'light';
      document.documentElement.setAttribute('data-theme', theme);
    }

    toggleTheme() {
      const btn = document.getElementById('btnThemeToggle');
      const html = document.documentElement;
      const current = html.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
      const next = current === 'dark' ? 'light' : 'dark';

      if (btn) {
        btn.classList.remove('is-animating');
        void btn.offsetWidth;
        btn.classList.add('is-animating');
      }

      html.setAttribute('data-theme', next);
      PadPulse.safeSetStorage('padpulse_theme', next);
    }

    initI18n() {
      PadPulse.i18n.applyToDOM();
      PadPulse.i18n.onChange(() => {
        this.refreshDeviceContext();
        this.updateCapabilityNotice();
        this.updateHardwareCalStatus();
      });
    }

    async handleWebHIDConnect() {
      if (!PadPulse.WebHIDManager.isSupported()) {
        this.updateCapabilityNotice('noWebHID');
        // On non-WebHID environments (e.g., file:// or Firefox), allow explicit click to enter Gamepad API if plugged in
        if (this.gamepad.getActiveGamepad()) {
          this.requireManualConnect = false;
          this.resetPollingStats();
          this.refreshDeviceContext();
        }
        return;
      }

      const res = await this.webhid.connectInteractive();
      if (!res.ok) {
        if (res.reason === 'cancelled' || res.reason === 'denied') {
          this.updateCapabilityNotice('hidDenied');
        }
      } else {
        this.requireManualConnect = false;
        this.resetPollingStats();
        this.refreshDeviceContext();
      }
    }

    async handleHardwareDisconnect() {
      if (this._handlingDisconnect) return;
      this._handlingDisconnect = true;
      try {
        this.requireManualConnect = true;
        await this.webhid.disconnect(false);
        this.gamepad.clearActiveSession();
        this.stopRainbow();

        this.leftCirc.reset();
        this.rightCirc.reset();
        this.resetPollingStats();
        this.historyEntries = [];
        this.prevButtonStates.fill(false);
        this.lastPadStateSignature = '';
        this.lastRawAxes = { lx: 0, ly: 0, rx: 0, ry: 0 };
        this.currentBrand = 'generic';
        this.currentIdentity = null;

        // Wipe DOM session state cleanly
        const clearText = (id, val = '—') => {
          const el = document.getElementById(id);
          if (el) el.textContent = val;
        };
        clearText('metaVidPid');
        clearText('metaSerial');
        clearText('metaFirmware');
        clearText('metaBoard');
        clearText('metaMfgDate');
        clearText('leftCircErr');
        clearText('rightCircErr');
        clearText('leftDriftVal', '0.0%');
        clearText('rightDriftVal', '0.0%');
        clearText('l2PercentVal', '0.0%');
        clearText('r2PercentVal', '0.0%');
        clearText('historyCount', '0');

        const l2Bar = document.getElementById('l2BarFill');
        const r2Bar = document.getElementById('r2BarFill');
        if (l2Bar) l2Bar.style.width = '0%';
        if (r2Bar) r2Bar.style.width = '0%';

        const logEl = document.getElementById('buttonHistoryLog');
        if (logEl) logEl.innerHTML = '';
        const svgEl = document.getElementById('controllerSvgContainer');
        if (svgEl) svgEl.innerHTML = '';
        const matrixEl = document.getElementById('buttonMatrix');
        if (matrixEl) matrixEl.innerHTML = '';

        const hwOut = document.getElementById('hwCalReportOutput');
        if (hwOut) hwOut.textContent = PadPulse.i18n.t('calibration.hwWaiting');
        const hwLog = document.getElementById('hwCalStatusLog');
        if (hwLog) hwLog.textContent = '';

        PadPulse.renderBatteryWidget(null, null);
        PadPulse.renderAuthenticityPanel({
          hasDevice: false,
          hasWebHID: false,
          identity: null,
          authenticity: this.webhid.authenticity,
        });

        this.refreshPadSelector();
        this.refreshDeviceContext();
      } finally {
        this._handlingDisconnect = false;
      }
    }

    bindUIEvents() {
      document.getElementById('btnThemeToggle')?.addEventListener('click', () => this.toggleTheme());
      document.getElementById('btnLangToggle')?.addEventListener('click', () => PadPulse.i18n.toggle());

      // Welcome Gate CTAs
      document.getElementById('btnWelcomeWebHID')?.addEventListener('click', () => this.handleWebHIDConnect());
      document.getElementById('btnWelcomeSim')?.addEventListener('click', () => {
        this.gamepad.setSimulation(true);
        this.resetPollingStats();
        this.refreshDeviceContext();
      });

      // Dashboard WebHID & Demo toggles
      document.getElementById('btnConnectWebHID')?.addEventListener('click', () => this.handleWebHIDConnect());
      document.getElementById('btnDisconnectWebHID')?.addEventListener('click', () => this.handleHardwareDisconnect());

      document.getElementById('padSelector')?.addEventListener('change', (e) => {
        this.gamepad.setActiveIndex(e.target.value);
        this.resetPollingStats();
        this.refreshDeviceContext();
      });

      document.getElementById('btnToggleSim')?.addEventListener('click', () => {
        const next = !this.gamepad.simActive;
        this.gamepad.setSimulation(next);
        this.resetPollingStats();
        this.refreshDeviceContext();
      });

      const dzSlider = document.getElementById('deadzonePreviewSlider');
      dzSlider?.addEventListener('input', (e) => {
        this.previewDeadzone = Number(e.target.value);
        const valEl = document.getElementById('deadzonePreviewVal');
        if (valEl) valEl.textContent = `${Math.round(this.previewDeadzone * 100)}%`;
      });

      document.getElementById('btnResetCircularity')?.addEventListener('click', () => {
        this.leftCirc.reset();
        this.rightCirc.reset();
        document.getElementById('leftCircErr').textContent = '—';
        document.getElementById('rightCircErr').textContent = '—';
      });

      document.getElementById('btnResetPolling')?.addEventListener('click', () => this.resetPollingStats());

      document.getElementById('btnClearLog')?.addEventListener('click', () => {
        this.historyEntries = [];
        document.getElementById('buttonHistoryLog').innerHTML = '';
        document.getElementById('historyCount').textContent = '0';
      });

      const strongSlider = document.getElementById('rumbleStrongSlider');
      const weakSlider = document.getElementById('rumbleWeakSlider');
      strongSlider?.addEventListener('input', () => {
        document.getElementById('rumbleStrongVal').textContent = `${strongSlider.value}%`;
      });
      weakSlider?.addEventListener('input', () => {
        document.getElementById('rumbleWeakVal').textContent = `${weakSlider.value}%`;
      });

      document.getElementById('btnTestLeftRumble')?.addEventListener('click', () =>
        this.triggerRumble(Number(strongSlider.value) / 100, 0, 500)
      );
      document.getElementById('btnTestRightRumble')?.addEventListener('click', () =>
        this.triggerRumble(0, Number(weakSlider.value) / 100, 500)
      );
      document.getElementById('btnTestDualRumble')?.addEventListener('click', () =>
        this.triggerRumble(Number(strongSlider.value) / 100, Number(weakSlider.value) / 100, 650)
      );
      document.getElementById('btnStopRumble')?.addEventListener('click', () => this.stopRumbleAll());

      const picker = document.getElementById('ledColorPicker');
      picker?.addEventListener('input', (e) => {
        this.stopRainbow();
        this.applyHexLed(e.target.value);
      });
      document.querySelectorAll('.swatch').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.stopRainbow();
          const hex = btn.dataset.color;
          if (picker && hex) picker.value = hex;
          if (hex) this.applyHexLed(hex);
        });
      });
      document.getElementById('btnLedRainbow')?.addEventListener('click', () => this.startRainbow());
      document.getElementById('btnLedOff')?.addEventListener('click', () => {
        this.stopRainbow();
        this.ledColor = { r: 0, g: 0, b: 0 };
        this.webhid.sendSonyOutput({ r: 0, g: 0, b: 0 });
      });

      document.getElementById('tabSoftCal')?.addEventListener('click', () => this.switchCalTab('soft'));
      document.getElementById('tabHardCal')?.addEventListener('click', () => this.switchCalTab('hard'));

      document.getElementById('btnCaptureCenter')?.addEventListener('click', () => {
        this.calibration.captureCenter(this.lastRawAxes);
        this.syncCalSlidersFromProfile();
        this.setFeedback('calSaveFeedback', PadPulse.i18n.t('calibration.centerCaptured'));
      });
      document.getElementById('btnNextToStep2')?.addEventListener('click', () => this.setCalStep(2));
      document.getElementById('btnBackToStep1')?.addEventListener('click', () => this.setCalStep(1));
      document.getElementById('btnNextToStep3')?.addEventListener('click', () => {
        if (this.calibration.samplingRange) this.calibration.finishRangeSampling();
        this.setCalStep(3);
      });
      document.getElementById('btnBackToStep2')?.addEventListener('click', () => this.setCalStep(2));

      document.getElementById('btnStartRangeSample')?.addEventListener('click', () => {
        this.calibration.startRangeSampling();
        document.getElementById('btnStartRangeSample').classList.add('hidden');
        document.getElementById('btnFinishRangeSample').classList.remove('hidden');
      });
      document.getElementById('btnFinishRangeSample')?.addEventListener('click', () => {
        this.calibration.finishRangeSampling();
        document.getElementById('btnStartRangeSample').classList.remove('hidden');
        document.getElementById('btnFinishRangeSample').classList.add('hidden');
        this.setFeedback('calSaveFeedback', PadPulse.i18n.t('calibration.rangeApplied'));
      });

      const innerDz = document.getElementById('calInnerDeadzone');
      const outerCap = document.getElementById('calOuterThreshold');
      const updateCalDz = () => {
        const inner = Number(innerDz.value);
        const outer = Number(outerCap.value);
        document.getElementById('calInnerDzVal').textContent = inner.toFixed(2);
        document.getElementById('calOuterThresholdVal').textContent = outer.toFixed(2);
        this.calibration.setDeadzones(inner, outer);
      };
      innerDz?.addEventListener('input', updateCalDz);
      outerCap?.addEventListener('input', updateCalDz);

      document.getElementById('btnSaveCalProfile')?.addEventListener('click', () => {
        this.calibration.saveCurrentProfile();
        this.syncCalSlidersFromProfile();
        this.setFeedback('calSaveFeedback', PadPulse.i18n.t('calibration.profileSaved'));
      });
      document.getElementById('btnResetCalProfile')?.addEventListener('click', () => {
        this.calibration.resetCurrentProfile();
        this.syncCalSlidersFromProfile();
        this.setFeedback('calSaveFeedback', PadPulse.i18n.t('calibration.profileReset'));
      });

      document.getElementById('chkHwConfirm')?.addEventListener('change', () => this.updateHardwareCalStatus());

      document.getElementById('btnHwReadCal')?.addEventListener('click', async () => {
        const out = document.getElementById('hwCalReportOutput');
        const res = await this.webhid.readCalibrationReport05();
        if (res.ok) {
          out.textContent = `Report 0x05 (${res.byteLength} bytes):\n${res.hexDump}`;
        } else {
          out.textContent = res.error;
        }
      });

      const runHwCmd = async (action) => {
        const res = await this.webhid.sendHardwareCalibrationCommand(action);
        if (res.ok) {
          this.setFeedback('hwCalStatusLog', PadPulse.i18n.t('calibration.hwSuccess'));
        } else if (res.reason === 'needSony') {
          this.setFeedback('hwCalStatusLog', PadPulse.i18n.t('calibration.hwNeedSonyUsb'));
        } else {
          this.setFeedback('hwCalStatusLog', `${PadPulse.i18n.t('calibration.hwRejected')} (${res.message || 'Rejected'})`);
        }
      };

      document.getElementById('btnHwCalCenter')?.addEventListener('click', () => runHwCmd('center'));
      document.getElementById('btnHwCalRangeStart')?.addEventListener('click', () => runHwCmd('rangeStart'));
      document.getElementById('btnHwCalRangeSave')?.addEventListener('click', () => runHwCmd('rangeCommit'));

      document.getElementById('btnExportJson')?.addEventListener('click', () => this.exportJsonReport());
      document.getElementById('btnPrintSummary')?.addEventListener('click', () => window.print());

      const modal = document.getElementById('donateModal');
      const openModal = () => modal?.classList.remove('hidden');
      const closeModal = () => modal?.classList.add('hidden');

      document.getElementById('btnOpenDonate')?.addEventListener('click', openModal);
      document.getElementById('btnHeaderDonate')?.addEventListener('click', openModal);
      document.getElementById('btnCloseDonate')?.addEventListener('click', closeModal);
      modal?.addEventListener('click', (e) => {
        if (e.target === modal) closeModal();
      });
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && modal && !modal.classList.contains('hidden')) {
          closeModal();
        }
      });

      document.getElementById('btnCopyBnb')?.addEventListener('click', () => this.copyBnbAddress());

      // FAQ Accordion toggles
      document.querySelectorAll('.faq-trigger').forEach((btn) => {
        btn.addEventListener('click', () => {
          const item = btn.closest('.faq-item');
          const panelId = btn.getAttribute('aria-controls');
          const panel = panelId ? document.getElementById(panelId) : null;
          if (!item || !panel) return;
          const willOpen = !item.classList.contains('open');
          item.classList.toggle('open', willOpen);
          btn.setAttribute('aria-expanded', String(willOpen));
          if (willOpen) {
            panel.hidden = false;
          } else {
            setTimeout(() => {
              if (!item.classList.contains('open')) panel.hidden = true;
            }, 300);
          }
        });
      });
    }

    initHardwareManagers() {
      this.gamepad.init(
        () => {
          this.refreshPadSelector();
          this.refreshDeviceContext();
        },
        () => {
          this.handleHardwareDisconnect();
        }
      );

      this.webhid.onUpdate = () => this.refreshDeviceContext();
      this.webhid.onDisconnect = () => this.handleHardwareDisconnect();
      this.webhid.onInputTiming = (ts) => this.recordPollTimestamp(ts);
      this.updateCapabilityNotice();
    }

    refreshPadSelector() {
      const list = this.gamepad.getConnectedList();
      const wrap = document.getElementById('padSelectorWrap');
      const select = document.getElementById('padSelector');

      if (list.length > 1) {
        wrap.classList.remove('hidden');
        select.innerHTML = list
          .map((g) => `<option value="${g.index}" ${g.index === this.gamepad.activeIndex ? 'selected' : ''}>#${g.index}: ${g.id.slice(0, 32)}</option>`)
          .join('');
      } else {
        wrap.classList.add('hidden');
      }
    }

    refreshDeviceContext() {
      const hidDevice = this.webhid.device;
      const isSim = !hidDevice && this.gamepad.simActive;
      const pad = !this.requireManualConnect ? this.gamepad.getActiveGamepad() : null;
      const isActive = Boolean(hidDevice || pad || isSim);

      // Clean Welcome Gate vs. Active Dashboard Gate
      document.getElementById('welcomeGate')?.classList.toggle('hidden', isActive);
      document.getElementById('dashboardView')?.classList.toggle('hidden', !isActive);
      document.getElementById('exportGroup')?.classList.toggle('hidden', !isActive);

      if (!isActive) {
        this.stopRainbow();
        document.documentElement.setAttribute('data-brand', 'generic');
        this.currentIdentity = null;
        return;
      }

      let identity = null;
      if (hidDevice && this.webhid.identity) {
        identity = this.webhid.identity;
      } else if (pad) {
        const { vid, pid } = PadPulse.parseVidPidFromGamepadId(pad.id);
        identity = PadPulse.identifyController({ vid, pid, name: pad.id });
      } else if (isSim) {
        identity = PadPulse.identifyController({ vid: '054c', pid: '0ce6', name: 'Virtual DualSense Simulator' });
      }

      const brand = identity?.brand || 'generic';
      if (brand !== this.currentBrand || !document.getElementById('controllerSvgContainer').innerHTML) {
        this.currentBrand = brand;
        document.documentElement.setAttribute('data-brand', brand);
        document.getElementById('brandLogoBox').innerHTML = PadPulse.getBrandLogoSVG(brand);
        document.getElementById('controllerSvgContainer').innerHTML = PadPulse.getControllerDiagramSVG(brand);
        PadPulse.buildButtonMatrix(document.getElementById('buttonMatrix'), PadPulse.getButtonLabels(brand));
      } else if (!document.getElementById('buttonMatrix').children.length) {
        PadPulse.buildButtonMatrix(document.getElementById('buttonMatrix'), PadPulse.getButtonLabels(brand));
      }

      this.currentIdentity = identity;

      const statusPill = document.getElementById('connectionStatusPill');
      const statusText = document.getElementById('connectionStatusText');
      const transportBadge = document.getElementById('transportBadge');
      const apiBadge = document.getElementById('apiModeBadge');
      const titleEl = document.getElementById('controllerModelName');
      const subEl = document.getElementById('controllerModelSub');
      const btnDisc = document.getElementById('btnDisconnectWebHID');
      const simBtnLabel = document.getElementById('simBtnLabel');
      const simBtn = document.getElementById('btnToggleSim');

      const simKey = this.gamepad.simActive ? 'actions.simStop' : 'actions.simStart';
      simBtnLabel.setAttribute('data-i18n', simKey);
      simBtnLabel.textContent = PadPulse.i18n.t(simKey);
      simBtn.classList.toggle('hidden', Boolean(pad || hidDevice) && !this.gamepad.simActive);
      btnDisc.classList.toggle('hidden', !hidDevice);

      statusPill.className = 'status-pill';
      if (hidDevice && pad) {
        statusPill.classList.add('status-connected');
        statusText.textContent = PadPulse.i18n.t('connection.hidConnected');
        apiBadge.textContent = PadPulse.i18n.t('connection.apiDual');
        apiBadge.classList.remove('hidden');
      } else if (hidDevice) {
        statusPill.classList.add('status-connected');
        statusText.textContent = PadPulse.i18n.t('connection.hidOnly');
        apiBadge.textContent = PadPulse.i18n.t('connection.apiWebHID');
        apiBadge.classList.remove('hidden');
      } else if (pad) {
        statusPill.classList.add('status-connected');
        statusText.textContent = PadPulse.i18n.t('connection.connected');
        apiBadge.textContent = PadPulse.i18n.t('connection.apiGamepad');
        apiBadge.classList.remove('hidden');
      } else if (isSim) {
        statusPill.classList.add('status-simulated');
        statusText.textContent = PadPulse.i18n.t('connection.simulated');
        apiBadge.textContent = PadPulse.i18n.t('connection.apiSim');
        apiBadge.classList.remove('hidden');
      }

      if (identity) {
        titleEl.textContent = identity.model;
        subEl.textContent = pad?.id || hidDevice?.productName || PadPulse.i18n.t('connection.simulated');
        const tr = hidDevice ? this.webhid.transport : identity.transportHint || 'unknown';
        if (tr === 'usb') transportBadge.textContent = PadPulse.i18n.t('connection.usb');
        else if (tr === 'bluetooth') transportBadge.textContent = PadPulse.i18n.t('connection.bluetooth');
        else transportBadge.textContent = PadPulse.i18n.t('connection.unknownTransport');
        transportBadge.classList.remove('hidden');

        const calKey = `${identity.vid || 'gen'}:${identity.pid || brand}`;
        if (this.calibration.activeKey !== calKey) {
          this.calibration.setControllerKey(calKey);
          this.syncCalSlidersFromProfile();
        }
      }

      const unavailable = PadPulse.i18n.t('hardware.unavailable');
      if (hidDevice) {
        document.getElementById('metaVidPid').textContent = this.webhid.metadata.vidPid || '—';
        document.getElementById('metaSerial').textContent = this.webhid.metadata.serialMac || unavailable;
        document.getElementById('metaFirmware').textContent = this.webhid.metadata.firmware || unavailable;
        document.getElementById('metaBoard').textContent = this.webhid.metadata.boardRev || unavailable;
        document.getElementById('metaMfgDate').textContent = this.webhid.metadata.mfgDate || unavailable;
      } else if (identity) {
        document.getElementById('metaVidPid').textContent =
          identity.vid && identity.pid ? `0x${identity.vid.toUpperCase()} / 0x${identity.pid.toUpperCase()}` : '—';
        document.getElementById('metaSerial').textContent = unavailable;
        document.getElementById('metaFirmware').textContent = unavailable;
        document.getElementById('metaBoard').textContent = unavailable;
        document.getElementById('metaMfgDate').textContent = identity.era || unavailable;
      }

      PadPulse.renderBatteryWidget(hidDevice ? this.webhid.battery : null, identity);
      PadPulse.renderAuthenticityPanel({
        hasDevice: Boolean(hidDevice || pad),
        hasWebHID: Boolean(hidDevice),
        identity,
        authenticity: this.webhid.authenticity,
      });

      const imuChip = document.getElementById('imuTelemetryChip');
      if (hidDevice && this.webhid.imu.active) {
        imuChip.classList.remove('hidden');
        const { gx, gy, gz } = this.webhid.imu;
        document.getElementById('vizGyro').textContent = `${gx}, ${gy}, ${gz}`;
      } else {
        imuChip.classList.add('hidden');
      }

      const ledBadge = document.getElementById('ledSupportBadge');
      if (this.webhid.supportsSonyOutput()) {
        ledBadge.className = 'status-chip chip-good';
        ledBadge.textContent = PadPulse.i18n.t('haptics.ledReady');
      } else if (hidDevice) {
        ledBadge.className = 'status-chip chip-neutral';
        ledBadge.textContent = PadPulse.i18n.t('haptics.ledUnsupported');
      } else {
        ledBadge.className = 'status-chip chip-neutral';
        ledBadge.textContent = PadPulse.i18n.t('haptics.ledRequiresHid');
      }

      const pollingDesc = document.getElementById('pollingSourceLabel');
      pollingDesc.textContent = hidDevice ? PadPulse.i18n.t('polling.descHid') : PadPulse.i18n.t('polling.descGamepad');

      this.updateHardwareCalStatus();
      this.updateCapabilityNotice(identity?.brand === 'xbox' ? 'xboxNote' : null);
    }

    updateCapabilityNotice(overrideMode = null) {
      const noticeEl = document.getElementById('capabilityNoticeText');
      if (!noticeEl) return;
      if (!PadPulse.WebHIDManager.isSupported() || overrideMode === 'noWebHID') {
        noticeEl.textContent = PadPulse.i18n.t('connection.noticeNoWebHID');
        return;
      }
      if (overrideMode === 'hidDenied') {
        noticeEl.textContent = PadPulse.i18n.t('connection.noticeHidDenied');
        return;
      }
      if (overrideMode === 'xboxNote') {
        noticeEl.textContent = PadPulse.i18n.t('connection.noticeHidBlockedNote');
        return;
      }
      noticeEl.textContent = PadPulse.i18n.t('connection.noticeSupported');
    }

    startLoop() {
      const tick = () => {
        const allowRead = !this.requireManualConnect || this.gamepad.simActive || Boolean(this.webhid.device);
        const state = allowRead ? this.gamepad.readNormalizedState() : null;
        const now = performance.now();

        if (state) {
          this.lastRawAxes = { ...state.axes };

          if (!this.webhid.device) {
            const sig = `${state.axes.lx.toFixed(4)}|${state.axes.ly.toFixed(4)}|${state.axes.rx.toFixed(4)}|${state.axes.ry.toFixed(4)}|${state.triggers.l2.toFixed(3)}|${state.triggers.r2.toFixed(3)}`;
            if (sig !== this.lastPadStateSignature) {
              this.lastPadStateSignature = sig;
              this.recordPollTimestamp(now);
            }
          }

          const svgContainer = document.getElementById('controllerSvgContainer');
          PadPulse.updateControllerSVGState(svgContainer, state);

          const activeCount = state.buttons.filter((b) => b.pressed).length;
          const activeNumEl = document.getElementById('activeInputsNum');
          if (activeNumEl) activeNumEl.textContent = String(activeCount);

          document.getElementById('vizLeftStick').textContent = `${fmtAxis(state.axes.lx)}, ${fmtAxis(state.axes.ly)}`;
          document.getElementById('vizRightStick').textContent = `${fmtAxis(state.axes.rx)}, ${fmtAxis(state.axes.ry)}`;
          document.getElementById('vizTriggers').textContent = `${Math.round(state.triggers.l2 * 100)}% / ${Math.round(state.triggers.r2 * 100)}%`;

          this.leftCirc.record(state.axes.lx, state.axes.ly);
          this.rightCirc.record(state.axes.rx, state.axes.ry);

          PadPulse.drawStickCanvas(document.getElementById('canvasLeftStick'), state.axes.lx, state.axes.ly, this.previewDeadzone, this.leftCirc);
          PadPulse.drawStickCanvas(document.getElementById('canvasRightStick'), state.axes.rx, state.axes.ry, this.previewDeadzone, this.rightCirc);

          this.updateStickMetrics('left', state.axes.lx, state.axes.ly, this.leftCirc);
          this.updateStickMetrics('right', state.axes.rx, state.axes.ry, this.rightCirc);

          const l2Pct = (state.triggers.l2 * 100).toFixed(1);
          const r2Pct = (state.triggers.r2 * 100).toFixed(1);
          document.getElementById('l2PercentVal').textContent = `${l2Pct}%`;
          document.getElementById('r2PercentVal').textContent = `${r2Pct}%`;
          document.getElementById('l2BarFill').style.width = `${l2Pct}%`;
          document.getElementById('r2BarFill').style.width = `${r2Pct}%`;

          PadPulse.updateButtonMatrix(document.getElementById('buttonMatrix'), state.buttons);
          this.trackButtonHistory(state.buttons);

          if (this.calibration.samplingRange) {
            this.calibration.updateRangeSampling(state.axes);
            const lb = this.calibration.tempBounds.left;
            const rb = this.calibration.tempBounds.right;
            document.getElementById('calStep2Left').textContent = `[${lb.minX.toFixed(2)}..${lb.maxX.toFixed(2)}]`;
            document.getElementById('calStep2Right').textContent = `[${rb.minX.toFixed(2)}..${rb.maxX.toFixed(2)}]`;
          }

          document.getElementById('calStep1Left').textContent = `${fmtAxis(state.axes.lx)}, ${fmtAxis(state.axes.ly)}`;
          document.getElementById('calStep1Right').textContent = `${fmtAxis(state.axes.rx)}, ${fmtAxis(state.axes.ry)}`;

          const calibrated = this.calibration.applyToAxes(state.axes);
          PadPulse.drawCalCompareCanvas(document.getElementById('canvasCalBefore'), state.axes.lx, state.axes.ly, 0);
          PadPulse.drawCalCompareCanvas(
            document.getElementById('canvasCalAfter'),
            calibrated.lx,
            calibrated.ly,
            this.calibration.currentProfile.innerDeadzone
          );
          document.getElementById('calBeforeVal').textContent = `${fmtAxis(state.axes.lx)}, ${fmtAxis(state.axes.ly)}`;
          document.getElementById('calAfterVal').textContent = `${fmtAxis(calibrated.lx)}, ${fmtAxis(calibrated.ly)}`;
        }

        if (now - this.lastSparklineRedraw > 120) {
          this.lastSparklineRedraw = now;
          this.updatePollingUI();
          if (this.webhid.device) {
            PadPulse.renderBatteryWidget(this.webhid.battery, this.currentIdentity);
            if (this.webhid.imu.active) {
              const imuChip = document.getElementById('imuTelemetryChip');
              imuChip.classList.remove('hidden');
              const { gx, gy, gz } = this.webhid.imu;
              document.getElementById('vizGyro').textContent = `${gx}, ${gy}, ${gz}`;
            }
          }
        }

        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }

    updateStickMetrics(side, x, y, tracker) {
      const mag = Math.hypot(x, y);
      document.getElementById(`${side}Coords`).textContent = `${fmtAxis(x)} / ${fmtAxis(y)}`;

      const driftEl = document.getElementById(`${side}DriftVal`);
      const badgeEl = document.getElementById(`${side}DriftBadge`);
      if (mag < 0.35) {
        const driftPct = mag * 100;
        driftEl.textContent = `${driftPct.toFixed(1)}%`;
        if (driftPct < 3.0) {
          badgeEl.className = 'status-chip chip-good';
          badgeEl.textContent = PadPulse.i18n.t('sticks.centered');
        } else if (driftPct < 8.0) {
          badgeEl.className = 'status-chip chip-warn';
          badgeEl.textContent = PadPulse.i18n.t('sticks.slightDrift');
        } else {
          badgeEl.className = 'status-chip chip-bad';
          badgeEl.textContent = PadPulse.i18n.t('sticks.highDrift');
        }
      }

      const err = tracker.getErrorPercent();
      document.getElementById(`${side}CircErr`).textContent = err === null ? '—' : `${err.toFixed(1)}%`;
    }

    trackButtonHistory(buttons) {
      const labels = PadPulse.getButtonLabels(this.currentBrand);
      const logContainer = document.getElementById('buttonHistoryLog');
      let changed = false;

      for (let i = 0; i < 18; i++) {
        const pressed = Boolean(buttons[i]?.pressed);
        if (pressed !== this.prevButtonStates[i]) {
          this.prevButtonStates[i] = pressed;
          if (pressed) {
            const ts = new Date().toLocaleTimeString([], { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });
            this.historyEntries.unshift({
              name: labels[i] || `B${i}`,
              ts,
            });
            if (this.historyEntries.length > 40) this.historyEntries.pop();
            changed = true;
          }
        }
      }

      if (changed) {
        document.getElementById('historyCount').textContent = String(this.historyEntries.length);
        logContainer.innerHTML = this.historyEntries
          .map((it) => `<div class="history-item"><strong>${it.name}</strong><span>${PadPulse.i18n.t('triggers.pressed')} • ${it.ts}</span></div>`)
          .join('');
      }
    }

    recordPollTimestamp(now) {
      if (this.lastPollTimestamp !== null) {
        const dt = now - this.lastPollTimestamp;
        if (dt > 0.25 && dt < 200) {
          this.pollingIntervals.push(dt);
          if (this.pollingIntervals.length > 90) this.pollingIntervals.shift();
        }
      }
      this.lastPollTimestamp = now;
    }

    resetPollingStats() {
      this.pollingIntervals = [];
      this.lastPollTimestamp = null;
      this.updatePollingUI();
    }

    updatePollingUI() {
      const hzEl = document.getElementById('pollingHzValue');
      const avgEl = document.getElementById('pollingAvgMs');
      const minMaxEl = document.getElementById('pollingMinMaxMs');
      const jitterEl = document.getElementById('pollingJitterMs');
      const canvas = document.getElementById('canvasPollingSparkline');

      if (this.pollingIntervals.length < 4) {
        hzEl.textContent = '—';
        avgEl.textContent = '— ms';
        minMaxEl.textContent = '— / — ms';
        jitterEl.textContent = '— ms';
        PadPulse.drawPollingSparkline(canvas, []);
        return;
      }

      const arr = this.pollingIntervals;
      const sum = arr.reduce((a, b) => a + b, 0);
      const avg = sum / arr.length;
      const min = Math.min(...arr);
      const max = Math.max(...arr);
      const variance = arr.reduce((acc, v) => acc + (v - avg) ** 2, 0) / arr.length;
      const jitter = Math.sqrt(variance);
      const hz = Math.round(1000 / avg);

      hzEl.textContent = String(hz);
      avgEl.textContent = `${avg.toFixed(2)} ms`;
      minMaxEl.textContent = `${min.toFixed(1)} / ${max.toFixed(1)} ms`;
      jitterEl.textContent = `${jitter.toFixed(2)} ms`;

      PadPulse.drawPollingSparkline(canvas, arr);
    }

    async triggerRumble(strong, weak, durationMs) {
      const okGamepad = await this.gamepad.playRumble(strong, weak, durationMs);
      if (!okGamepad && this.webhid.supportsSonyOutput()) {
        await this.webhid.sendSonyOutput({ strong, weak, ...this.ledColor });
        setTimeout(() => {
          this.webhid.sendSonyOutput({ strong: 0, weak: 0, ...this.ledColor });
        }, durationMs);
      }
    }

    async stopRumbleAll() {
      await this.gamepad.stopRumble();
      if (this.webhid.supportsSonyOutput()) {
        await this.webhid.sendSonyOutput({ strong: 0, weak: 0, ...this.ledColor });
      }
    }

    applyHexLed(hex) {
      const r = parseInt(hex.slice(1, 3), 16);
      const g = parseInt(hex.slice(3, 5), 16);
      const b = parseInt(hex.slice(5, 7), 16);
      this.ledColor = { r, g, b };
      this.webhid.sendSonyOutput(this.ledColor);
    }

    startRainbow() {
      this.stopRainbow();
      let hue = 0;
      this.rainbowTimer = setInterval(() => {
        hue = (hue + 10) % 360;
        const rgb = hslToRgb(hue / 360, 1, 0.5);
        this.ledColor = rgb;
        this.webhid.sendSonyOutput(rgb);
      }, 80);
    }

    stopRainbow() {
      if (this.rainbowTimer) {
        clearInterval(this.rainbowTimer);
        this.rainbowTimer = null;
      }
    }

    switchCalTab(mode) {
      const isSoft = mode === 'soft';
      document.getElementById('tabSoftCal').classList.toggle('active', isSoft);
      document.getElementById('tabHardCal').classList.toggle('active', !isSoft);
      document.getElementById('panelSoftCal').classList.toggle('hidden', !isSoft);
      document.getElementById('panelHardCal').classList.toggle('hidden', isSoft);
    }

    setCalStep(step) {
      this.calStep = step;
      [1, 2, 3].forEach((n) => {
        document.getElementById(`calStep${n}`).classList.toggle('hidden', n !== step);
      });
      document.querySelectorAll('.step-pill').forEach((pill) => {
        const s = Number(pill.dataset.step);
        pill.classList.toggle('active', s === step);
        pill.classList.toggle('done', s < step);
      });
    }

    syncCalSlidersFromProfile() {
      const p = this.calibration.currentProfile;
      document.getElementById('calInnerDeadzone').value = p.innerDeadzone;
      document.getElementById('calInnerDzVal').textContent = p.innerDeadzone.toFixed(2);
      document.getElementById('calOuterThreshold').value = p.outerThreshold;
      document.getElementById('calOuterThresholdVal').textContent = p.outerThreshold.toFixed(2);

      const badge = document.getElementById('profileActiveBadge');
      badge.className = `status-chip ${p.calibrated ? 'chip-good' : 'chip-neutral'}`;
      badge.textContent = PadPulse.i18n.t(p.calibrated ? 'calibration.activeProfile' : 'calibration.noProfile');
    }

    updateHardwareCalStatus() {
      const confirmed = document.getElementById('chkHwConfirm')?.checked;
      const isSonyHid = Boolean(this.webhid.device?.opened && this.webhid.identity?.vid === '054c');
      document.getElementById('btnHwReadCal').disabled = !isSonyHid;
      const canWrite = Boolean(confirmed && isSonyHid);
      document.getElementById('btnHwCalCenter').disabled = !canWrite;
      document.getElementById('btnHwCalRangeStart').disabled = !canWrite;
      document.getElementById('btnHwCalRangeSave').disabled = !canWrite;
    }

    setFeedback(id, msg) {
      const el = document.getElementById(id);
      if (el) el.textContent = msg;
    }

    exportJsonReport() {
      const arr = this.pollingIntervals;
      const avgMs = arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : null;
      const report = {
        generatedAt: new Date().toISOString(),
        tool: 'gAmepAd ColliTool',
        controller: this.currentIdentity,
        transport: this.webhid.device ? this.webhid.transport : this.currentIdentity?.transportHint || 'unknown',
        webhidConnected: Boolean(this.webhid.device),
        authenticity: this.webhid.authenticity,
        battery: this.webhid.battery,
        hardwareMetadata: this.webhid.metadata,
        diagnostics: {
          leftStickCircularityErrorPct: this.leftCirc.getErrorPercent(),
          rightStickCircularityErrorPct: this.rightCirc.getErrorPercent(),
          avgPollingIntervalMs: avgMs ? Number(avgMs.toFixed(2)) : null,
          estimatedPollingRateHz: avgMs ? Math.round(1000 / avgMs) : null,
        },
        calibrationProfile: this.calibration.currentProfile,
      };

      const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `padpulse-report-${Date.now()}.json`;
      a.click();
      URL.revokeObjectURL(url);
    }

    async copyBnbAddress() {
      const btn = document.getElementById('btnCopyBnb');
      const label = document.getElementById('copyBnbLabel');

      let copied = false;
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        try {
          await navigator.clipboard.writeText(BNB_ADDRESS);
          copied = true;
        } catch {
          copied = false;
        }
      }

      if (!copied) {
        const ta = document.createElement('textarea');
        ta.value = BNB_ADDRESS;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        ta.setSelectionRange(0, BNB_ADDRESS.length);
        try {
          document.execCommand('copy');
        } catch {
          // Ignore copy errors if blocked
        }
        ta.remove();
      }

      btn.classList.add('copied');
      label.textContent = PadPulse.i18n.t('donate.copied');
      setTimeout(() => {
        btn.classList.remove('copied');
        label.textContent = PadPulse.i18n.t('donate.copy');
      }, 2000);
    }
  }

  function bootApp() {
    if (!window.__padPulseApp) {
      window.__padPulseApp = new PadPulseApp();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootApp, { once: true });
  } else {
    bootApp();
  }
})(window.PadPulse = window.PadPulse || {});
