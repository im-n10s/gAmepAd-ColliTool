/**
 * webhidManager.js — Deep WebHID Hardware Inspection, Battery/Firmware Parsing,
 * Authenticity Heuristics, Sony RGB/Rumble Output Reports & NVRAM Calibration Hooks.
 * Plain classic script attached to window.PadPulse
 */
((PadPulse) => {
  'use strict';

  const CRC32_TABLE = (() => {
    const table = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) {
        c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      }
      table[i] = c >>> 0;
    }
    return table;
  })();

  function computeSonyBtCrc32(reportId, payloadBytes, lengthWithoutCrc) {
    let crc = 0xffffffff;
    const feed = (byte) => {
      crc = CRC32_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
    };
    feed(0xa2);
    feed(reportId);
    for (let i = 0; i < lengthWithoutCrc; i++) {
      feed(payloadBytes[i]);
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  function readAscii(view, start, length) {
    let out = '';
    for (let i = start; i < Math.min(view.byteLength, start + length); i++) {
      const code = view.getUint8(i);
      if (code === 0) break;
      if (code >= 32 && code <= 126) out += String.fromCharCode(code);
    }
    return out.trim();
  }

  function mapDualSenseBoardRevision(boardCode, hwInfo) {
    const bdmMap = {
      0x00: 'BDM-010 (Early)',
      0x01: 'BDM-010',
      0x02: 'BDM-010 / BDM-020',
      0x03: 'BDM-020',
      0x04: 'BDM-030',
      0x05: 'BDM-040',
      0x06: 'BDM-050',
    };
    const label = bdmMap[boardCode] || `Sony Board (Rev 0x${boardCode.toString(16).toUpperCase().padStart(2, '0')})`;
    return `${label} [0x${hwInfo.toString(16).toUpperCase().padStart(8, '0')}]`;
  }

  class WebHIDManager {
    constructor() {
      this.device = null;
      this.identity = null;
      this.transport = 'unknown';
      this.battery = { available: false, percent: null, state: 'unavailable' };
      this.metadata = {
        vidPid: null,
        serialMac: null,
        firmware: null,
        boardRev: null,
        mfgDate: null,
      };
      this.imu = { gx: 0, gy: 0, gz: 0, ax: 0, ay: 0, az: 0, active: false };
      this.touchpadActive = false;
      this.sensorActivityScore = 0;
      this.lastRawAxes = null;
      this.featureSupport = { calReport05: null, macReport: null, fwReport20: null };
      this.authenticity = { status: 'unverified', score: 0, checks: [] };

      this.onUpdate = null;
      this.onDisconnect = null;
      this.onInputTiming = null;
      this._boundInputHandler = (e) => this.handleInputReport(e);
      this._boundDisconnectHandler = (ev) => {
        if (this.device && ev.device === this.device) {
          this.disconnect(true);
        }
      };
      this._hidDisconnectListening = false;
    }

    static isSupported() {
      return typeof navigator !== 'undefined' && 'hid' in navigator && window.isSecureContext;
    }

    async connectInteractive() {
      if (window.location.protocol === 'file:') {
        return { ok: false, reason: 'fileProtocol' };
      }
      if (!WebHIDManager.isSupported()) {
        return { ok: false, reason: 'unsupported' };
      }

      try {
        const devices = await navigator.hid.requestDevice({
          filters: [
            { usagePage: 0x01, usage: 0x05 },
            { usagePage: 0x01, usage: 0x04 },
            { vendorId: 0x054c },
            { vendorId: 0x045e },
            { vendorId: 0x057e },
            { vendorId: 0x2dc8 },
          ],
        });

        if (!devices || devices.length === 0) {
          return { ok: false, reason: 'cancelled' };
        }

        await this.attachDevice(devices[0]);
        return { ok: true, device: this.device };
      } catch (err) {
        return { ok: false, reason: err?.name === 'NotAllowedError' ? 'denied' : 'error', message: err?.message };
      }
    }

    async tryAutoReconnect() {
      if (!WebHIDManager.isSupported()) return false;
      try {
        const devices = await navigator.hid.getDevices();
        const padDevice = devices.find((d) =>
          d.collections?.some((c) => c.usagePage === 0x01 && (c.usage === 0x05 || c.usage === 0x04))
        );
        if (padDevice) {
          await this.attachDevice(padDevice);
          return true;
        }
      } catch {
        // Silent fallback
      }
      return false;
    }

    async attachDevice(device) {
      if (this.device && this.device !== device) {
        await this.disconnect();
      }

      this.device = device;
      if (!device.opened) {
        await device.open();
      }

      const vid = PadPulse.hex4(device.vendorId);
      const pid = PadPulse.hex4(device.productId);
      this.identity = PadPulse.identifyController({ vid, pid, name: device.productName || '' });
      this.metadata = {
        vidPid: `0x${vid?.toUpperCase()} / 0x${pid?.toUpperCase()}`,
        serialMac: device.serialNumber || null,
        firmware: null,
        boardRev: null,
        mfgDate: this.identity.era || null,
      };
      this.battery = { available: false, percent: null, state: 'unavailable' };
      this.sensorActivityScore = 0;
      this.touchpadActive = false;
      this.imu = { gx: 0, gy: 0, gz: 0, ax: 0, ay: 0, az: 0, active: false };
      this.featureSupport = { calReport05: null, macReport: null, fwReport20: null };

      this.detectTransportFromCollections();

      device.addEventListener('inputreport', this._boundInputHandler);
      if (navigator.hid && !this._hidDisconnectListening) {
        navigator.hid.addEventListener('disconnect', this._boundDisconnectHandler);
        this._hidDisconnectListening = true;
      }

      await this.inspectFeatureReports();
      this.evaluateAuthenticity();
      this.onUpdate?.();
    }

    async disconnect(notifyDisconnect = false) {
      if (this.device) {
        try {
          this.device.removeEventListener('inputreport', this._boundInputHandler);
          if (this.device.opened) {
            await this.device.close();
          }
        } catch {
          // Ignore already-closed device errors
        }
      }
      this.device = null;
      this.identity = null;
      this.transport = 'unknown';
      this.battery = { available: false, percent: null, state: 'unavailable' };
      this.metadata = {
        vidPid: null,
        serialMac: null,
        firmware: null,
        boardRev: null,
        mfgDate: null,
      };
      this.imu = { gx: 0, gy: 0, gz: 0, ax: 0, ay: 0, az: 0, active: false };
      this.touchpadActive = false;
      this.sensorActivityScore = 0;
      this.lastRawAxes = null;
      this.featureSupport = { calReport05: null, macReport: null, fwReport20: null };
      this.authenticity = { status: 'unverified', score: 0, checks: [] };
      if (notifyDisconnect) {
        this.onDisconnect?.();
      } else {
        this.onUpdate?.();
      }
    }

    detectTransportFromCollections() {
      if (!this.device) return;
      if (this.identity?.transportHint) {
        this.transport = this.identity.transportHint;
        return;
      }

      const inputIds = new Set();
      let maxInputBytes = 0;
      for (const col of this.device.collections || []) {
        for (const rep of col.inputReports || []) {
          inputIds.add(rep.reportId);
          const totalBits = (rep.items || []).reduce((acc, it) => acc + (it.reportSize || 0) * (it.reportCount || 0), 0);
          maxInputBytes = Math.max(maxInputBytes, Math.ceil(totalBits / 8));
        }
      }

      if (inputIds.has(0x31) || inputIds.has(0x11) || maxInputBytes >= 75) {
        this.transport = 'bluetooth';
      } else if (inputIds.has(0x01) || maxInputBytes > 0) {
        this.transport = 'usb';
      } else {
        this.transport = 'unknown';
      }
    }

    async inspectFeatureReports() {
      if (!this.device || !this.device.opened) return;
      const vid = this.identity?.vid;
      const pid = this.identity?.pid;

      if (vid !== '054c') return;

      const isDualSense = pid === '0ce6' || pid === '0df2';
      const isDS4 = pid === '05c4' || pid === '09cc' || pid === '0ba0';

      try {
        const cal = await this.device.receiveFeatureReport(0x05);
        this.featureSupport.calReport05 = cal && cal.byteLength >= 30;
      } catch {
        this.featureSupport.calReport05 = false;
      }

      try {
        const macReportId = isDualSense ? 0x09 : this.transport === 'bluetooth' ? 0x09 : 0x12;
        const macView = await this.device.receiveFeatureReport(macReportId);
        if (macView && macView.byteLength >= 7) {
          const bytes = [];
          for (let i = 6; i >= 1; i--) {
            bytes.push(macView.getUint8(i).toString(16).toUpperCase().padStart(2, '0'));
          }
          const macStr = bytes.join(':');
          if (macStr !== '00:00:00:00:00:00' && macStr !== 'FF:FF:FF:FF:FF:FF') {
            this.metadata.serialMac = macStr;
            this.featureSupport.macReport = true;
          }
        }
      } catch {
        this.featureSupport.macReport = false;
      }

      if (isDualSense) {
        try {
          const fwView = await this.device.receiveFeatureReport(0x20);
          if (fwView && fwView.byteLength >= 48) {
            this.featureSupport.fwReport20 = true;
            const dateStr = readAscii(fwView, 1, 11);
            const timeStr = readAscii(fwView, 12, 8);
            if (dateStr && /[A-Za-z]{3}\s+\d{1,2}\s+\d{4}/.test(dateStr)) {
              this.metadata.mfgDate = `${dateStr}${timeStr ? ` (${timeStr})` : ''}`;
            }

            const hwInfo = fwView.getUint32(25, true);
            const mainFw = fwView.getUint32(29, true);
            const boardCode = (hwInfo >>> 8) & 0xff;
            this.metadata.boardRev = mapDualSenseBoardRevision(boardCode, hwInfo);

            const fwMajor = (mainFw >>> 24) & 0xff;
            const fwMinor = (mainFw >>> 16) & 0xff;
            const fwBuild = mainFw & 0xffff;
            if (mainFw !== 0) {
              this.metadata.firmware = `${fwMajor}.${fwMinor}.${fwBuild.toString().padStart(4, '0')} (0x${mainFw.toString(16).toUpperCase()})`;
            }
          }
        } catch {
          this.featureSupport.fwReport20 = false;
        }
      } else if (isDS4) {
        try {
          const fwView = await this.device.receiveFeatureReport(0xa3);
          if (fwView && fwView.byteLength >= 36) {
            this.featureSupport.fwReport20 = true;
            const dateStr = readAscii(fwView, 1, 16);
            const timeStr = readAscii(fwView, 17, 8);
            if (dateStr) {
              this.metadata.mfgDate = `${dateStr}${timeStr ? ` (${timeStr})` : ''}`;
            }
            const hwRev = fwView.getUint16(33, true);
            const fwVer = fwView.getUint16(35, true);
            this.metadata.boardRev = `JDM-Series (0x${hwRev.toString(16).toUpperCase().padStart(4, '0')})`;
            this.metadata.firmware = `v${(fwVer >> 8) & 0xff}.${(fwVer & 0xff).toString().padStart(2, '0')} (0x${fwVer.toString(16).toUpperCase()})`;
          }
        } catch {
          this.featureSupport.fwReport20 = false;
        }
      }
    }

    handleInputReport(event) {
      const now = performance.now();
      this.onInputTiming?.(now);

      const { reportId, data } = event;
      const vid = this.identity?.vid;
      const pid = this.identity?.pid;

      const prevTransport = this.transport;
      const prevScore = this.sensorActivityScore;

      if (vid === '054c') {
        const isDualSense = pid === '0ce6' || pid === '0df2';
        if (isDualSense) {
          this.parseDualSenseInput(reportId, data);
        } else {
          this.parseDualShock4Input(reportId, data);
        }
      } else if (vid === '057e' && pid === '2009') {
        this.parseSwitchProInput(reportId, data);
      }

      if (prevScore < 2 && this.sensorActivityScore >= 1) {
        this.evaluateAuthenticity();
        this.onUpdate?.();
      } else if (prevTransport !== this.transport) {
        this.onUpdate?.();
      }
    }

    parseDualSenseInput(reportId, data) {
      let offset = 0;
      if (reportId === 0x31) {
        this.transport = 'bluetooth';
        offset = 1;
      } else if (reportId === 0x01) {
        this.transport = 'usb';
        offset = 0;
      } else {
        return;
      }

      if (data.byteLength < offset + 53) return;

      this.lastRawAxes = {
        lx: (data.getUint8(offset + 0) - 128) / 128,
        ly: (data.getUint8(offset + 1) - 128) / 128,
        rx: (data.getUint8(offset + 2) - 128) / 128,
        ry: (data.getUint8(offset + 3) - 128) / 128,
      };

      const gx = data.getInt16(offset + 15, true);
      const gy = data.getInt16(offset + 17, true);
      const gz = data.getInt16(offset + 19, true);
      const ax = data.getInt16(offset + 21, true);
      const ay = data.getInt16(offset + 23, true);
      const az = data.getInt16(offset + 25, true);
      if ((gx | gy | gz | ax | ay | az) !== 0) {
        this.imu = { gx, gy, gz, ax, ay, az, active: true };
        if (this.sensorActivityScore < 2) this.sensorActivityScore += 1;
      }

      const touch0 = data.getUint8(offset + 32);
      this.touchpadActive = (touch0 & 0x80) === 0;

      const batByte = data.getUint8(offset + 52);
      const levelNibble = batByte & 0x0f;
      const stateNibble = (batByte >> 4) & 0x0f;

      let state = 'discharging';
      if (stateNibble === 0x01) state = 'charging';
      else if (stateNibble === 0x02) state = 'full';

      const percent = state === 'full' ? 100 : Math.min(100, levelNibble * 10 + 5);
      this.battery = { available: true, percent, state };
    }

    parseDualShock4Input(reportId, data) {
      let offset = 0;
      if (reportId === 0x11) {
        this.transport = 'bluetooth';
        offset = 2;
      } else if (reportId === 0x01) {
        this.transport = 'usb';
        offset = 0;
      } else {
        return;
      }

      if (data.byteLength < offset + 30) return;

      const gx = data.getInt16(offset + 12, true);
      const gy = data.getInt16(offset + 14, true);
      const gz = data.getInt16(offset + 16, true);
      if ((gx | gy | gz) !== 0) {
        this.imu = { gx, gy, gz, ax: 0, ay: 0, az: 0, active: true };
        if (this.sensorActivityScore < 2) this.sensorActivityScore += 1;
      }

      const batByte = data.getUint8(offset + 29);
      const cable = (batByte & 0x10) !== 0;
      const level = batByte & 0x0f;
      const percent = cable ? Math.min(100, level * 10) : Math.min(100, (level + 1) * 10);
      const state = cable ? (percent >= 100 ? 'full' : 'charging') : 'discharging';
      this.battery = { available: true, percent, state };
    }

    parseSwitchProInput(reportId, data) {
      if (reportId !== 0x30 && reportId !== 0x21) return;
      if (data.byteLength < 2) return;
      const batByte = data.getUint8(1);
      const levelCode = (batByte >> 5) & 0x07;
      const charging = (batByte & 0x10) !== 0;
      const pctMap = [5, 25, 50, 75, 100];
      const percent = pctMap[Math.min(4, levelCode)] ?? 50;
      const state = charging ? (percent >= 100 ? 'full' : 'charging') : 'discharging';
      this.battery = { available: true, percent, state };
    }

    evaluateAuthenticity() {
      if (!this.device || !this.identity) {
        this.authenticity = { status: 'unverified', score: 0, checks: [] };
        return;
      }

      const checks = [];
      let points = 0;

      const isOfficialVid = PadPulse.OFFICIAL_VENDOR_IDS.has(this.identity.vid);
      const isKnownModel = this.identity.tier === 'official';
      if (isOfficialVid && isKnownModel) {
        checks.push({ key: 'checkVidPid', result: 'pass' });
        points += 35;
      } else if (this.identity.tier === 'licensed') {
        checks.push({ key: 'checkVidPid', result: 'warn' });
        points += 25;
      } else {
        checks.push({ key: 'checkVidPid', result: 'fail' });
      }

      const collections = this.device.collections || [];
      const hasGamepadUsage = collections.some(
        (c) => c.usagePage === 0x01 && (c.usage === 0x05 || c.usage === 0x04)
      );
      const maxInputBytes = collections.reduce((mx, c) => {
        for (const r of c.inputReports || []) {
          const b = Math.ceil((r.items || []).reduce((s, it) => s + (it.reportSize || 0) * (it.reportCount || 0), 0) / 8);
          if (b > mx) mx = b;
        }
        return mx;
      }, 0);

      const isSony = this.identity.vid === '054c';
      const descriptorPass = hasGamepadUsage && (!isSony || maxInputBytes >= 60);
      if (descriptorPass) {
        checks.push({ key: 'checkDescriptor', result: 'pass' });
        points += 25;
      } else {
        checks.push({ key: 'checkDescriptor', result: 'fail' });
      }

      if (isSony) {
        const featureOk = this.featureSupport.calReport05 || this.featureSupport.fwReport20 || this.featureSupport.macReport;
        if (featureOk) {
          checks.push({ key: 'checkFeatureResp', result: 'pass' });
          points += 25;
        } else {
          checks.push({ key: 'checkFeatureResp', result: 'fail' });
        }
      } else {
        checks.push({ key: 'checkFeatureResp', result: hasGamepadUsage ? 'warn' : 'fail' });
        if (hasGamepadUsage) points += 15;
      }

      if (this.identity.hasGyro) {
        if (this.imu.active) {
          checks.push({ key: 'checkSensors', result: 'pass' });
          points += 15;
        } else {
          checks.push({ key: 'checkSensors', result: 'warn' });
          points += 5;
        }
      } else {
        checks.push({ key: 'checkSensors', result: 'pass' });
        points += 15;
      }

      let status = 'clone';
      if (this.identity.tier === 'licensed' && points >= 55) {
        status = 'licensed';
      } else if (isOfficialVid && points >= 75) {
        status = 'verified';
      } else if (isOfficialVid && points >= 50) {
        status = 'licensed';
      }

      this.authenticity = { status, score: Math.min(100, points), checks };
    }

    supportsSonyOutput() {
      return Boolean(this.device?.opened && this.identity?.vid === '054c' && this.identity?.hasRgb);
    }

    async sendSonyOutput({ strong = 0, weak = 0, r = 120, g = 198, b = 255 } = {}) {
      if (!this.supportsSonyOutput()) return false;
      const isDualSense = this.identity.pid === '0ce6' || this.identity.pid === '0df2';
      const strongByte = Math.round(Math.max(0, Math.min(1, strong)) * 255);
      const weakByte = Math.round(Math.max(0, Math.min(1, weak)) * 255);

      try {
        if (isDualSense) {
          if (this.transport === 'bluetooth') {
            const out = new Uint8Array(77);
            out[0] = 0x02;
            out[1] = 0x03;
            out[2] = 0x04;
            out[3] = weakByte;
            out[4] = strongByte;
            out[45] = r;
            out[46] = g;
            out[47] = b;
            const crc = computeSonyBtCrc32(0x31, out, 73);
            new DataView(out.buffer).setUint32(73, crc, true);
            await this.device.sendReport(0x31, out);
          } else {
            const out = new Uint8Array(47);
            out[0] = 0x03;
            out[1] = 0x04;
            out[2] = weakByte;
            out[3] = strongByte;
            out[44] = r;
            out[45] = g;
            out[46] = b;
            await this.device.sendReport(0x02, out);
          }
        } else {
          if (this.transport === 'bluetooth') {
            const out = new Uint8Array(77);
            out[0] = 0x80;
            out[2] = 0xff;
            out[5] = weakByte;
            out[6] = strongByte;
            out[7] = r;
            out[8] = g;
            out[9] = b;
            const crc = computeSonyBtCrc32(0x11, out, 73);
            new DataView(out.buffer).setUint32(73, crc, true);
            await this.device.sendReport(0x11, out);
          } else {
            const out = new Uint8Array(31);
            out[0] = 0xff;
            out[3] = weakByte;
            out[4] = strongByte;
            out[5] = r;
            out[6] = g;
            out[7] = b;
            await this.device.sendReport(0x05, out);
          }
        }
        return true;
      } catch {
        return false;
      }
    }

    async readCalibrationReport05() {
      if (!this.device?.opened) return { ok: false, error: 'No WebHID device open.' };
      try {
        const view = await this.device.receiveFeatureReport(0x05);
        const hexBytes = [];
        for (let i = 0; i < Math.min(view.byteLength, 41); i++) {
          hexBytes.push(view.getUint8(i).toString(16).toUpperCase().padStart(2, '0'));
        }
        return {
          ok: true,
          byteLength: view.byteLength,
          hexDump: hexBytes.join(' '),
        };
      } catch (err) {
        return { ok: false, error: err?.message || 'Feature report 0x05 unavailable.' };
      }
    }

    async sendHardwareCalibrationCommand(action) {
      if (!this.device?.opened || this.identity?.vid !== '054c') {
        return { ok: false, reason: 'needSony' };
      }
      const isDualSense = this.identity.pid === '0ce6' || this.identity.pid === '0df2';

      try {
        if (isDualSense) {
          const buf = new Uint8Array(63);
          if (action === 'center') {
            buf[0] = 0x01;
            buf[1] = 0x01;
          } else if (action === 'rangeStart') {
            buf[0] = 0x01;
            buf[1] = 0x02;
          } else if (action === 'rangeCommit') {
            buf[0] = 0x01;
            buf[1] = 0x03;
          }
          await this.device.sendFeatureReport(0x80, buf);
        } else {
          const buf = new Uint8Array(47);
          if (action === 'center') {
            buf[0] = 0x01;
            buf[1] = 0x01;
          } else if (action === 'rangeStart') {
            buf[0] = 0x02;
            buf[1] = 0x01;
          } else if (action === 'rangeCommit') {
            buf[0] = 0x02;
            buf[1] = 0x02;
          }
          await this.device.sendFeatureReport(0x08, buf);
        }
        return { ok: true };
      } catch (err) {
        return { ok: false, reason: 'rejected', message: err?.message };
      }
    }
  }

  PadPulse.WebHIDManager = WebHIDManager;
})(window.PadPulse = window.PadPulse || {});
