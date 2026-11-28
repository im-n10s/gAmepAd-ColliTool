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
      this.calActive = false;
      this.calCenterTimer = null;
      this.calCenterSamples = [];
      this.calPreDriftPct = 0;
      this.calLeftRangeCirc = new PadPulse.CircularityTracker(72);
      this.calRightRangeCirc = new PadPulse.CircularityTracker(72);
      this.activeDashTab = 'info';
      this.lastRawAxes = { lx: 0, ly: 0, rx: 0, ry: 0 };
      this.lastTriggers = { l2: 0, r2: 0 };
      this.micStream = null;
      this.micContext = null;
      this.micRaf = null;
      this._boundBeforeUnload = (e) => {
        if (this.calActive && this.calStep >= 1 && this.calStep <= 3) {
          e.preventDefault();
          e.returnValue = '';
        }
      };
      window.addEventListener('beforeunload', this._boundBeforeUnload);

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

    toggleLangWithSpin() {
      const btn = document.getElementById('btnLangToggle');
      if (btn) {
        btn.classList.remove('is-spinning');
        void btn.offsetWidth;
        btn.classList.add('is-spinning');
        setTimeout(() => btn.classList.remove('is-spinning'), 640);
      }
      PadPulse.i18n.toggle();
    }

    initI18n() {
      PadPulse.i18n.applyToDOM();
      PadPulse.i18n.onChange(() => {
        this.refreshDeviceContext();
        this.updateCapabilityNotice();
        this.updateHardwareCalStatus();
        if (this.calActive) {
          const ind = document.getElementById('calStepIndicator');
          if (ind) ind.textContent = PadPulse.i18n.t('calibration.stepOf').replace('{step}', String(this.calStep));
        }
        if (this.activeDashTab === 'fix') {
          this.runDiagnosticScan();
        }
        requestAnimationFrame(() => this.positionTabGlider());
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
        this.stopMicTest();
        this.abortGuidedCalibration();
        this.switchDashboardTab('info');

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
      document.getElementById('btnLangToggle')?.addEventListener('click', () => this.toggleLangWithSpin());

      // Welcome Gate CTA
      document.getElementById('btnWelcomeWebHID')?.addEventListener('click', () => this.handleWebHIDConnect());

      // Dashboard WebHID controls
      document.getElementById('btnConnectWebHID')?.addEventListener('click', () => this.handleWebHIDConnect());
      document.getElementById('btnDisconnectWebHID')?.addEventListener('click', () => this.handleHardwareDisconnect());

      document.getElementById('padSelector')?.addEventListener('change', (e) => {
        this.gamepad.setActiveIndex(e.target.value);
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

      // Guided Calibration Start + Safety Modal
      const safetyModal = document.getElementById('calSafetyModal');
      const openSafetyModal = () => safetyModal?.classList.remove('hidden');
      const closeSafetyModal = () => safetyModal?.classList.add('hidden');

      document.getElementById('btnStartCalibration')?.addEventListener('click', openSafetyModal);
      document.getElementById('btnCancelCalSafety')?.addEventListener('click', closeSafetyModal);
      safetyModal?.addEventListener('click', (e) => {
        if (e.target === safetyModal) closeSafetyModal();
      });
      document.getElementById('btnConfirmCalSafety')?.addEventListener('click', () => {
        closeSafetyModal();
        this.startGuidedCalibration();
      });

      document.getElementById('btnAbortCalibration')?.addEventListener('click', () => this.abortGuidedCalibration());
      document.getElementById('btnResampleCenter')?.addEventListener('click', () => this.runCenterSampling());
      document.getElementById('btnNextToStep2')?.addEventListener('click', () => {
        this.calibration.startRangeSampling();
        this.calLeftRangeCirc.reset();
        this.calRightRangeCirc.reset();
        this.setCalStep(2);
      });
      document.getElementById('btnBackToStep1')?.addEventListener('click', () => {
        this.calibration.samplingRange = false;
        this.setCalStep(1);
        this.runCenterSampling();
      });
      document.getElementById('btnNextToStep3')?.addEventListener('click', () => {
        if (this.calibration.samplingRange) this.calibration.finishRangeSampling();
        this.calibration.captureTriggerRest(this.lastTriggers);
        this.setCalStep(3);
      });
      document.getElementById('btnBackToStep2')?.addEventListener('click', () => {
        this.calibration.startRangeSampling();
        this.setCalStep(2);
      });
      document.getElementById('btnCompleteCalibration')?.addEventListener('click', () => this.completeGuidedCalibration());
      document.getElementById('btnCalDone')?.addEventListener('click', () => this.abortGuidedCalibration());
      document.getElementById('btnCalRestart')?.addEventListener('click', () => this.startGuidedCalibration());
      document.getElementById('btnCalStep4HwWrite')?.addEventListener('click', async () => {
        const res = await this.webhid.sendHardwareCalibrationCommand('center');
        if (res.ok) {
          this.setFeedback('calStep4Feedback', PadPulse.i18n.t('calibration.hwSuccess'));
        } else if (res.reason === 'needSony') {
          this.setFeedback('calStep4Feedback', PadPulse.i18n.t('calibration.hwNeedSonyUsb'));
        } else {
          this.setFeedback('calStep4Feedback', `${PadPulse.i18n.t('calibration.hwRejected')} (${res.message || 'Rejected'})`);
        }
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
        if (e.key === 'Escape') {
          if (modal && !modal.classList.contains('hidden')) closeModal();
          if (safetyModal && !safetyModal.classList.contains('hidden')) closeSafetyModal();
        }
      });

      document.getElementById('btnCopyBnb')?.addEventListener('click', () => this.copyBnbAddress());

      // Dashboard 4-Tab Navigation
      document.querySelectorAll('.dash-tab').forEach((tabBtn) => {
        tabBtn.addEventListener('click', () => {
          const target = tabBtn.getAttribute('data-dash-tab');
          if (target) this.switchDashboardTab(target);
        });
      });
      window.addEventListener('resize', () => this.positionTabGlider());

      // Audio / Mic & Speaker Test
      document.getElementById('btnToneLeft')?.addEventListener('click', () => this.playSpeakerTone('left'));
      document.getElementById('btnToneRight')?.addEventListener('click', () => this.playSpeakerTone('right'));
      document.getElementById('btnToneStereo')?.addEventListener('click', () => this.playSpeakerTone('stereo'));
      document.getElementById('btnStartMicTest')?.addEventListener('click', () => this.startMicTest());
      document.getElementById('btnStopMicTest')?.addEventListener('click', () => this.stopMicTest());

      // Diagnostics & Fix Actions
      document.getElementById('btnRunDiagScan')?.addEventListener('click', () => this.runDiagnosticScan());
      document.getElementById('btnFixAutoZero')?.addEventListener('click', () => this.applyFixAutoZero());
      document.getElementById('btnFixResetProfiles')?.addEventListener('click', () => this.applyFixResetProfiles());
      document.getElementById('btnFixResync')?.addEventListener('click', () => this.applyFixResync());
      document.getElementById('btnFixStopRumbleLed')?.addEventListener('click', () => this.applyFixStopRumbleLed());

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
      const pad = !this.requireManualConnect ? this.gamepad.getActiveGamepad() : null;
      const isActive = Boolean(hidDevice || pad);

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
      }

      if (identity) {
        titleEl.textContent = identity.model;
        subEl.textContent = pad?.id || hidDevice?.productName || '';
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
      if (this.activeDashTab === 'fix') {
        this.runDiagnosticScan();
      }
      requestAnimationFrame(() => this.positionTabGlider());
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
        const allowRead = !this.requireManualConnect || Boolean(this.webhid.device);
        const state = allowRead ? this.gamepad.readNormalizedState() : null;
        const now = performance.now();

        if (state) {
          this.lastRawAxes = { ...state.axes };
          this.lastTriggers = { ...state.triggers };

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

          // Guided Calibration Live Telemetry
          if (this.calActive) {
            document.getElementById('calStep1Left').textContent = `${fmtAxis(state.axes.lx)}, ${fmtAxis(state.axes.ly)}`;
            document.getElementById('calStep1Right').textContent = `${fmtAxis(state.axes.rx)}, ${fmtAxis(state.axes.ry)}`;

            if (this.calStep === 2 && this.calibration.samplingRange) {
              this.calibration.updateRangeSampling(state.axes);
              this.calLeftRangeCirc.record(state.axes.lx, state.axes.ly);
              this.calRightRangeCirc.record(state.axes.rx, state.axes.ry);
              PadPulse.drawStickCanvas(document.getElementById('canvasCalRangeL'), state.axes.lx, state.axes.ly, 0, this.calLeftRangeCirc);
              PadPulse.drawStickCanvas(document.getElementById('canvasCalRangeR'), state.axes.rx, state.axes.ry, 0, this.calRightRangeCirc);
              document.getElementById('calLeftCoverage').textContent = `${this.calLeftRangeCirc.getCoveragePercent()}%`;
              document.getElementById('calRightCoverage').textContent = `${this.calRightRangeCirc.getCoveragePercent()}%`;
              const lb = this.calibration.tempBounds.left;
              const rb = this.calibration.tempBounds.right;
              document.getElementById('calStep2Left').textContent = `[${lb.minX.toFixed(2)}..${lb.maxX.toFixed(2)}]`;
              document.getElementById('calStep2Right').textContent = `[${rb.minX.toFixed(2)}..${rb.maxX.toFixed(2)}]`;
            }

            if (this.calStep === 3) {
              this.calibration.updateTriggerRange(state.triggers);
              const tLive = this.calibration.applyToTriggers(state.triggers);
              const curL2 = state.triggers.l2 * 100;
              const curR2 = state.triggers.r2 * 100;
              const peakL2 = (this.calibration.tempTriggers?.l2Max ?? state.triggers.l2) * 100;
              const peakR2 = (this.calibration.tempTriggers?.r2Max ?? state.triggers.r2) * 100;
              document.getElementById('calL2Bar').style.width = `${(tLive.l2 * 100).toFixed(1)}%`;
              document.getElementById('calR2Bar').style.width = `${(tLive.r2 * 100).toFixed(1)}%`;
              document.getElementById('calL2Peak').textContent = `${curL2.toFixed(1)}% (Peak: ${Math.round(peakL2)}%)`;
              document.getElementById('calR2Peak').textContent = `${curR2.toFixed(1)}% (Peak: ${Math.round(peakR2)}%)`;
            }

            if (this.calStep === 4) {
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
          }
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
      [1, 2, 3, 4].forEach((n) => {
        document.getElementById(`calStep${n}`)?.classList.toggle('hidden', n !== step);
      });
      document.querySelectorAll('.step-pill').forEach((pill) => {
        const s = Number(pill.dataset.step);
        pill.classList.toggle('active', s === step);
        pill.classList.toggle('done', s < step);
      });
      const ind = document.getElementById('calStepIndicator');
      if (ind) ind.textContent = PadPulse.i18n.t('calibration.stepOf').replace('{step}', String(step));
      const bar = document.getElementById('calOverallProgress');
      if (bar) bar.style.width = `${step * 25}%`;
    }

    startGuidedCalibration() {
      this.calActive = true;
      this.calPreDriftPct = Math.max(
        Math.hypot(this.lastRawAxes.lx, this.lastRawAxes.ly) * 100,
        Math.hypot(this.lastRawAxes.rx, this.lastRawAxes.ry) * 100
      );
      document.getElementById('calIntroView')?.classList.add('hidden');
      document.getElementById('calActiveWizard')?.classList.remove('hidden');
      this.setFeedback('calStep4Feedback', '');
      this.setCalStep(1);
      this.runCenterSampling();
    }

    abortGuidedCalibration() {
      this.calActive = false;
      this.calibration.samplingRange = false;
      if (this.calCenterTimer) {
        clearInterval(this.calCenterTimer);
        this.calCenterTimer = null;
      }
      document.getElementById('calActiveWizard')?.classList.add('hidden');
      document.getElementById('calIntroView')?.classList.remove('hidden');
    }

    runCenterSampling() {
      if (this.calCenterTimer) {
        clearInterval(this.calCenterTimer);
        this.calCenterTimer = null;
      }
      this.calCenterSamples = [];
      const nextBtn = document.getElementById('btnNextToStep2');
      const fill = document.getElementById('calCenterProgressFill');
      const pctEl = document.getElementById('calCenterPct');
      const statusEl = document.getElementById('calCenterStatusLabel');

      if (nextBtn) nextBtn.disabled = true;
      if (fill) fill.style.width = '0%';
      if (pctEl) pctEl.textContent = '0%';
      if (statusEl) statusEl.textContent = PadPulse.i18n.t('calibration.samplingCenter');

      let step = 0;
      const totalSteps = 20; // ~1.6s smooth sampling
      this.calCenterTimer = setInterval(() => {
        if (!this.calActive || this.calStep !== 1) {
          clearInterval(this.calCenterTimer);
          this.calCenterTimer = null;
          return;
        }
        this.calCenterSamples.push({ ...this.lastRawAxes });
        step++;
        const pct = Math.round((step / totalSteps) * 100);
        if (fill) fill.style.width = `${pct}%`;
        if (pctEl) pctEl.textContent = `${pct}%`;

        if (step >= totalSteps) {
          clearInterval(this.calCenterTimer);
          this.calCenterTimer = null;
          const n = this.calCenterSamples.length || 1;
          const avg = this.calCenterSamples.reduce(
            (acc, s) => ({ lx: acc.lx + s.lx, ly: acc.ly + s.ly, rx: acc.rx + s.rx, ry: acc.ry + s.ry }),
            { lx: 0, ly: 0, rx: 0, ry: 0 }
          );
          this.calibration.captureCenter({
            lx: avg.lx / n,
            ly: avg.ly / n,
            rx: avg.rx / n,
            ry: avg.ry / n,
          });
          if (statusEl) statusEl.textContent = PadPulse.i18n.t('calibration.centerCaptured');
          if (nextBtn) nextBtn.disabled = false;
        }
      }, 80);
    }

    completeGuidedCalibration() {
      this.calibration.finishTriggerCalibration();
      this.calibration.saveCurrentProfile();
      this.syncCalSlidersFromProfile();
      this.setCalStep(4);

      const postAxes = this.calibration.applyToAxes(this.lastRawAxes);
      const postDriftPct = Math.max(
        Math.hypot(postAxes.lx, postAxes.ly) * 100,
        Math.hypot(postAxes.rx, postAxes.ry) * 100
      );
      const driftSummary = document.getElementById('calDriftSummary');
      if (driftSummary) {
        driftSummary.textContent = `${this.calPreDriftPct.toFixed(1)}% → ${postDriftPct.toFixed(1)}%`;
      }
      const tr = this.calibration.currentProfile.triggers;
      const trigSummary = document.getElementById('calTriggerSummary');
      if (trigSummary && tr) {
        trigSummary.textContent = `L2 [${Math.round(tr.l2Min * 100)}–${Math.round(tr.l2Max * 100)}%] / R2 [${Math.round(tr.r2Min * 100)}–${Math.round(tr.r2Max * 100)}%]`;
      }

      const hwBtn = document.getElementById('btnCalStep4HwWrite');
      const isSonyHid = Boolean(this.webhid.device?.opened && this.webhid.identity?.vid === '054c');
      if (hwBtn) hwBtn.classList.toggle('hidden', !isSonyHid);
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

    /* ----------------------------------------------------------------------
       Dashboard Tabs & Sliding Liquid Glass Pill
       ---------------------------------------------------------------------- */
    switchDashboardTab(tabName) {
      const panelMap = {
        info: 'tabPanelInfo',
        calibration: 'tabPanelCalibration',
        test: 'tabPanelTest',
        fix: 'tabPanelFix',
      };
      if (!panelMap[tabName]) return;
      this.activeDashTab = tabName;

      document.querySelectorAll('.dash-tab').forEach((btn) => {
        const isActive = btn.getAttribute('data-dash-tab') === tabName;
        btn.classList.toggle('active', isActive);
        btn.setAttribute('aria-selected', String(isActive));
      });

      Object.entries(panelMap).forEach(([key, panelId]) => {
        const panel = document.getElementById(panelId);
        if (!panel) return;
        const isMatch = key === tabName;
        panel.classList.toggle('hidden', !isMatch);
        panel.classList.toggle('active', isMatch);
      });

      if (tabName === 'fix') {
        this.runDiagnosticScan();
      }
      requestAnimationFrame(() => this.positionTabGlider());
    }

    positionTabGlider() {
      const bar = document.getElementById('dashboardTabBar');
      const glider = document.getElementById('tabGlider');
      const activeBtn = bar?.querySelector('.dash-tab.active');
      if (!bar || !glider || !activeBtn || activeBtn.offsetWidth === 0) return;

      glider.style.width = `${activeBtn.offsetWidth}px`;
      glider.style.transform = `translateX(${activeBtn.offsetLeft}px)`;
    }

    /* ----------------------------------------------------------------------
       Audio / Mic & Speaker Test
       ---------------------------------------------------------------------- */
    playSpeakerTone(channel = 'stereo') {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      const msgEl = document.getElementById('audioStatusMsg');
      if (!AudioCtx) {
        if (msgEl) msgEl.textContent = PadPulse.i18n.t('audio.micUnsupported');
        return;
      }

      try {
        const ctx = new AudioCtx();
        const now = ctx.currentTime;
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.exponentialRampToValueAtTime(0.14, now + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);

        const panVal = channel === 'left' ? -1 : channel === 'right' ? 1 : 0;
        const panner = typeof ctx.createStereoPanner === 'function' ? ctx.createStereoPanner() : null;
        if (panner) {
          panner.pan.setValueAtTime(panVal, now);
          gain.connect(panner);
          panner.connect(ctx.destination);
        } else {
          gain.connect(ctx.destination);
        }

        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(440, now);
        osc.frequency.setValueAtTime(587.33, now + 0.16);
        osc.connect(gain);
        osc.start(now);
        osc.stop(now + 0.46);
        osc.onended = () => ctx.close().catch(() => {});

        if (msgEl) {
          msgEl.textContent = PadPulse.i18n.t('audio.tonePlayed').replace('{channel}', channel.toUpperCase());
        }
      } catch {
        // Ignore blocked autoplay
      }
    }

    async startMicTest() {
      const badge = document.getElementById('audioMicBadge');
      const msgEl = document.getElementById('audioStatusMsg');
      const btnStart = document.getElementById('btnStartMicTest');
      const btnStop = document.getElementById('btnStopMicTest');

      if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
        if (msgEl) msgEl.textContent = PadPulse.i18n.t('audio.micUnsupported');
        return;
      }

      try {
        this.stopMicTest();
        this.micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        this.micContext = new AudioCtx();
        const src = this.micContext.createMediaStreamSource(this.micStream);
        const analyser = this.micContext.createAnalyser();
        analyser.fftSize = 256;
        src.connect(analyser);

        const data = new Uint8Array(analyser.frequencyBinCount);
        btnStart?.classList.add('hidden');
        btnStop?.classList.remove('hidden');
        if (badge) {
          badge.className = 'status-chip chip-good';
          badge.textContent = PadPulse.i18n.t('audio.micActive');
        }
        if (msgEl) msgEl.textContent = '';

        const updateLevel = () => {
          if (!this.micStream) return;
          analyser.getByteTimeDomainData(data);
          let peak = 0;
          for (let i = 0; i < data.length; i++) {
            const dev = Math.abs(data[i] - 128) / 128;
            if (dev > peak) peak = dev;
          }
          const pct = Math.min(100, Math.round(peak * 180));
          const valEl = document.getElementById('micLevelVal');
          const fillEl = document.getElementById('micLevelFill');
          if (valEl) valEl.textContent = `${pct}%`;
          if (fillEl) fillEl.style.width = `${pct}%`;
          this.micRaf = requestAnimationFrame(updateLevel);
        };
        this.micRaf = requestAnimationFrame(updateLevel);
      } catch {
        if (badge) {
          badge.className = 'status-chip chip-bad';
          badge.textContent = PadPulse.i18n.t('audio.micBlocked');
        }
        if (msgEl) msgEl.textContent = PadPulse.i18n.t('audio.micPermissionDenied');
      }
    }

    stopMicTest() {
      if (this.micRaf) {
        cancelAnimationFrame(this.micRaf);
        this.micRaf = null;
      }
      if (this.micStream) {
        this.micStream.getTracks().forEach((t) => t.stop());
        this.micStream = null;
      }
      if (this.micContext) {
        this.micContext.close().catch(() => {});
        this.micContext = null;
      }
      document.getElementById('btnStartMicTest')?.classList.remove('hidden');
      document.getElementById('btnStopMicTest')?.classList.add('hidden');
      const valEl = document.getElementById('micLevelVal');
      const fillEl = document.getElementById('micLevelFill');
      if (valEl) valEl.textContent = '0%';
      if (fillEl) fillEl.style.width = '0%';
      const badge = document.getElementById('audioMicBadge');
      if (badge) {
        badge.className = 'status-chip chip-neutral';
        badge.textContent = PadPulse.i18n.t('audio.micIdle');
      }
    }

    /* ----------------------------------------------------------------------
       Diagnostics & Software Repair View
       ---------------------------------------------------------------------- */
    runDiagnosticScan() {
      const listEl = document.getElementById('fixIssuesList');
      const healthBadge = document.getElementById('fixHealthBadge');
      if (!listEl) return;

      const calAxes = this.calibration.applyToAxes(this.lastRawAxes);
      const lsRawDrift = Math.hypot(this.lastRawAxes.lx, this.lastRawAxes.ly) * 100;
      const lsCalDrift = Math.hypot(calAxes.lx, calAxes.ly) * 100;
      const rsRawDrift = Math.hypot(this.lastRawAxes.rx, this.lastRawAxes.ry) * 100;
      const rsCalDrift = Math.hypot(calAxes.rx, calAxes.ry) * 100;

      const trigLeak =
        (this.lastTriggers.l2 > 0.02 && this.lastTriggers.l2 < 0.25) ||
        (this.lastTriggers.r2 > 0.02 && this.lastTriggers.r2 < 0.25);

      let pollWarn = false;
      let pollDetail = '—';
      if (this.pollingIntervals.length >= 6) {
        const avg = this.pollingIntervals.reduce((a, b) => a + b, 0) / this.pollingIntervals.length;
        const jitter = Math.sqrt(this.pollingIntervals.reduce((s, v) => s + (v - avg) ** 2, 0) / this.pollingIntervals.length);
        pollWarn = jitter > 5.0;
        pollDetail = `${Math.round(1000 / avg)} Hz (σ ${jitter.toFixed(2)} ms)`;
      }

      const hidVerified = Boolean(this.webhid.device && this.webhid.authenticity.status === 'verified');
      const profile = this.calibration.currentProfile;
      const calConflict = profile.innerDeadzone > 0.18 || profile.outerThreshold < 0.85;

      const items = [
        {
          titleKey: 'fix.checkLeftDrift',
          detail: `Raw: ${lsRawDrift.toFixed(1)}% → Cal: ${lsCalDrift.toFixed(1)}%`,
          status: lsCalDrift >= 4.0 && lsRawDrift < 35 ? 'warn' : 'ok',
        },
        {
          titleKey: 'fix.checkRightDrift',
          detail: `Raw: ${rsRawDrift.toFixed(1)}% → Cal: ${rsCalDrift.toFixed(1)}%`,
          status: rsCalDrift >= 4.0 && rsRawDrift < 35 ? 'warn' : 'ok',
        },
        {
          titleKey: 'fix.checkTriggers',
          detail: `L2: ${(this.lastTriggers.l2 * 100).toFixed(1)}% / R2: ${(this.lastTriggers.r2 * 100).toFixed(1)}%`,
          status: trigLeak ? 'warn' : 'ok',
        },
        {
          titleKey: 'fix.checkPolling',
          detail: pollDetail,
          status: pollWarn ? 'warn' : 'ok',
        },
        {
          titleKey: 'fix.checkAuth',
          detail: this.webhid.device ? `${this.webhid.authenticity.status.toUpperCase()} (${this.webhid.authenticity.score}/100)` : 'Gamepad API',
          status: hidVerified ? 'ok' : this.webhid.authenticity.status === 'clone' ? 'warn' : 'info',
        },
        {
          titleKey: 'fix.checkCalConflict',
          detail: `DZ: ${Math.round(profile.innerDeadzone * 100)}% / Cap: ${Math.round(profile.outerThreshold * 100)}%`,
          status: calConflict ? 'warn' : 'ok',
        },
      ];

      const hasWarnings = items.some((it) => it.status === 'warn');
      if (healthBadge) {
        healthBadge.className = `status-chip ${hasWarnings ? 'chip-warn' : 'chip-good'}`;
        healthBadge.textContent = PadPulse.i18n.t(hasWarnings ? 'fix.attention' : 'fix.healthy');
      }

      listEl.innerHTML = items
        .map((it) => {
          const badgeCls = it.status === 'ok' ? 'chip-good' : it.status === 'warn' ? 'chip-warn' : 'chip-neutral';
          const labelKey = it.status === 'ok' ? 'fix.statusOk' : it.status === 'warn' ? 'fix.statusWarn' : 'fix.statusInfo';
          return `<li class="fix-issue-item">
            <div class="fix-issue-meta">
              <strong>${PadPulse.i18n.t(it.titleKey)}</strong>
              <span class="mono-val">${it.detail}</span>
            </div>
            <span class="status-chip ${badgeCls}">${PadPulse.i18n.t(labelKey)}</span>
          </li>`;
        })
        .join('');
    }

    applyFixAutoZero() {
      this.calibration.captureCenter(this.lastRawAxes);
      const maxDrift = Math.max(
        Math.hypot(this.lastRawAxes.lx, this.lastRawAxes.ly),
        Math.hypot(this.lastRawAxes.rx, this.lastRawAxes.ry)
      );
      const smartDz = Math.max(0.05, Math.min(0.16, Number(((maxDrift < 0.35 ? maxDrift : 0.02) + 0.03).toFixed(2))));
      this.calibration.setDeadzones(smartDz, this.calibration.currentProfile.outerThreshold);
      this.calibration.saveCurrentProfile();
      this.syncCalSlidersFromProfile();
      this.runDiagnosticScan();
      this.setFeedback('fixFeedbackMsg', PadPulse.i18n.t('fix.msgAutoZeroDone').replace('{dz}', String(Math.round(smartDz * 100))));
    }

    applyFixResetProfiles() {
      this.calibration.profiles = {};
      this.calibration.resetCurrentProfile();
      PadPulse.safeSetStorage('padpulse_cal_profiles_v1', '{}');
      this.syncCalSlidersFromProfile();
      this.runDiagnosticScan();
      this.setFeedback('fixFeedbackMsg', PadPulse.i18n.t('fix.msgResetDone'));
    }

    async applyFixResync() {
      this.leftCirc.reset();
      this.rightCirc.reset();
      this.resetPollingStats();
      this.historyEntries = [];
      this.prevButtonStates.fill(false);
      document.getElementById('buttonHistoryLog').innerHTML = '';
      document.getElementById('historyCount').textContent = '0';
      document.getElementById('leftCircErr').textContent = '—';
      document.getElementById('rightCircErr').textContent = '—';
      if (this.webhid.device?.opened) {
        await this.webhid.inspectFeatureReports();
        this.webhid.evaluateAuthenticity();
        this.refreshDeviceContext();
      }
      this.runDiagnosticScan();
      this.setFeedback('fixFeedbackMsg', PadPulse.i18n.t('fix.msgResyncDone'));
    }

    async applyFixStopRumbleLed() {
      this.stopRainbow();
      this.ledColor = { r: 120, g: 198, b: 255 };
      const picker = document.getElementById('ledColorPicker');
      if (picker) picker.value = '#78c6ff';
      await this.stopRumbleAll();
      this.runDiagnosticScan();
      this.setFeedback('fixFeedbackMsg', PadPulse.i18n.t('fix.msgStopRumbleDone'));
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
