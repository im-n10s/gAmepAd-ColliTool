/**
 * calibration.js — Software Calibration Profiles (localStorage), Circularity Error,
 * Resting Drift Analysis, and Before/After Transform Engine.
 * Plain classic script attached to window.PadPulse
 */
((PadPulse) => {
  'use strict';

  const STORAGE_KEY = 'padpulse_cal_profiles_v1';

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function cloneObj(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function createDefaultProfile() {
    return {
      left: { cx: 0, cy: 0, minX: -1, maxX: 1, minY: -1, maxY: 1 },
      right: { cx: 0, cy: 0, minX: -1, maxX: 1, minY: -1, maxY: 1 },
      innerDeadzone: 0.05,
      outerThreshold: 0.98,
      calibrated: false,
      updatedAt: null,
    };
  }

  class CalibrationManager {
    constructor() {
      this.profiles = this.loadAll();
      this.activeKey = 'default';
      this.currentProfile = createDefaultProfile();
      this.samplingRange = false;
      this.tempBounds = null;
    }

    loadAll() {
      try {
        const raw = PadPulse.safeGetStorage(STORAGE_KEY, null);
        return raw ? JSON.parse(raw) : {};
      } catch {
        return {};
      }
    }

    persistAll() {
      try {
        PadPulse.safeSetStorage(STORAGE_KEY, JSON.stringify(this.profiles));
      } catch {
        // Ignore storage quota issues
      }
    }

    setControllerKey(key) {
      this.activeKey = key || 'default';
      if (this.profiles[this.activeKey]) {
        this.currentProfile = cloneObj(this.profiles[this.activeKey]);
      } else {
        this.currentProfile = createDefaultProfile();
      }
      return this.currentProfile;
    }

    captureCenter(axes) {
      this.currentProfile.left.cx = clamp(axes.lx, -0.35, 0.35);
      this.currentProfile.left.cy = clamp(axes.ly, -0.35, 0.35);
      this.currentProfile.right.cx = clamp(axes.rx, -0.35, 0.35);
      this.currentProfile.right.cy = clamp(axes.ry, -0.35, 0.35);
      this.currentProfile.calibrated = true;
    }

    startRangeSampling() {
      this.samplingRange = true;
      this.tempBounds = {
        left: { minX: -0.5, maxX: 0.5, minY: -0.5, maxY: 0.5 },
        right: { minX: -0.5, maxX: 0.5, minY: -0.5, maxY: 0.5 },
      };
    }

    updateRangeSampling(axes) {
      if (!this.samplingRange || !this.tempBounds) return;
      const l = this.tempBounds.left;
      const r = this.tempBounds.right;
      l.minX = Math.min(l.minX, axes.lx);
      l.maxX = Math.max(l.maxX, axes.lx);
      l.minY = Math.min(l.minY, axes.ly);
      l.maxY = Math.max(l.maxY, axes.ly);
      r.minX = Math.min(r.minX, axes.rx);
      r.maxX = Math.max(r.maxX, axes.rx);
      r.minY = Math.min(r.minY, axes.ry);
      r.maxY = Math.max(r.maxY, axes.ry);
    }

    finishRangeSampling() {
      if (!this.samplingRange || !this.tempBounds) return;
      this.samplingRange = false;
      this.currentProfile.left.minX = this.tempBounds.left.minX;
      this.currentProfile.left.maxX = this.tempBounds.left.maxX;
      this.currentProfile.left.minY = this.tempBounds.left.minY;
      this.currentProfile.left.maxY = this.tempBounds.left.maxY;
      this.currentProfile.right.minX = this.tempBounds.right.minX;
      this.currentProfile.right.maxX = this.tempBounds.right.maxX;
      this.currentProfile.right.minY = this.tempBounds.right.minY;
      this.currentProfile.right.maxY = this.tempBounds.right.maxY;
      this.currentProfile.calibrated = true;
    }

    setDeadzones(inner, outer) {
      this.currentProfile.innerDeadzone = clamp(inner, 0, 0.3);
      this.currentProfile.outerThreshold = clamp(outer, 0.75, 1);
    }

    saveCurrentProfile() {
      this.currentProfile.calibrated = true;
      this.currentProfile.updatedAt = new Date().toISOString();
      this.profiles[this.activeKey] = cloneObj(this.currentProfile);
      this.persistAll();
    }

    resetCurrentProfile() {
      delete this.profiles[this.activeKey];
      this.persistAll();
      this.currentProfile = createDefaultProfile();
    }

    applyToAxes(rawAxes) {
      const left = this.transformStickPair(rawAxes.lx, rawAxes.ly, this.currentProfile.left);
      const right = this.transformStickPair(rawAxes.rx, rawAxes.ry, this.currentProfile.right);
      return {
        lx: left.x,
        ly: left.y,
        rx: right.x,
        ry: right.y,
      };
    }

    transformStickPair(rawX, rawY, stickCal) {
      const nx = this.transformSingle(rawX, stickCal, 'x');
      const ny = this.transformSingle(rawY, stickCal, 'y');
      const mag = Math.hypot(nx, ny);
      const dz = this.currentProfile.innerDeadzone;
      const outer = this.currentProfile.outerThreshold;

      if (mag <= dz) {
        return { x: 0, y: 0 };
      }
      const rescaled = Math.min(1, (mag - dz) / Math.max(0.01, outer - dz));
      const scale = rescaled / mag;
      return {
        x: clamp(nx * scale, -1, 1),
        y: clamp(ny * scale, -1, 1),
      };
    }

    transformSingle(val, cal, axis) {
      const center = axis === 'x' ? cal.cx : cal.cy;
      const minV = axis === 'x' ? cal.minX : cal.minY;
      const maxV = axis === 'x' ? cal.maxX : cal.maxY;
      const shifted = val - center;
      if (shifted >= 0) {
        const span = Math.max(0.25, maxV - center);
        return clamp(shifted / span, 0, 1);
      }
      const span = Math.max(0.25, center - minV);
      return clamp(shifted / span, -1, 0);
    }
  }

  class CircularityTracker {
    constructor(sectors = 72) {
      this.sectorCount = sectors;
      this.maxRadii = new Float32Array(sectors);
      this.trail = [];
    }

    reset() {
      this.maxRadii.fill(0);
      this.trail = [];
    }

    record(x, y) {
      const r = Math.hypot(x, y);
      if (r > 0.12) {
        this.trail.push({ x, y });
        if (this.trail.length > 420) this.trail.shift();
      }
      if (r > 0.65) {
        let angle = Math.atan2(y, x);
        if (angle < 0) angle += Math.PI * 2;
        const idx = Math.floor((angle / (Math.PI * 2)) * this.sectorCount) % this.sectorCount;
        if (r > this.maxRadii[idx]) {
          this.maxRadii[idx] = Math.min(1.45, r);
        }
      }
    }

    getErrorPercent() {
      let filled = 0;
      let totalErr = 0;
      for (let i = 0; i < this.sectorCount; i++) {
        if (this.maxRadii[i] > 0) {
          filled++;
          totalErr += Math.abs(this.maxRadii[i] - 1.0);
        }
      }
      if (filled < 18) return null;
      return (totalErr / filled) * 100;
    }
  }

  PadPulse.createDefaultProfile = createDefaultProfile;
  PadPulse.CalibrationManager = CalibrationManager;
  PadPulse.CircularityTracker = CircularityTracker;
})(window.PadPulse = window.PadPulse || {});
