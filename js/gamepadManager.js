/**
 * gamepadManager.js — Controller Identification Database, Web Gamepad API & Virtual Demo Pad
 * Plain classic script attached to window.PadPulse
 */
((PadPulse) => {
  'use strict';

  const CONTROLLER_DB = {
    '054c:0ce6': { brand: 'playstation', model: 'Sony DualSense (PS5)', official: true, tier: 'official', era: '2020–Present', hasTouchpad: true, hasGyro: true, hasRgb: true },
    '054c:0df2': { brand: 'playstation', model: 'Sony DualSense Edge (PS5)', official: true, tier: 'official', era: '2023–Present', hasTouchpad: true, hasGyro: true, hasRgb: true },
    '054c:09cc': { brand: 'playstation', model: 'Sony DualShock 4 v2 (CUH-ZCT2)', official: true, tier: 'official', era: '2016–2023', hasTouchpad: true, hasGyro: true, hasRgb: true },
    '054c:05c4': { brand: 'playstation', model: 'Sony DualShock 4 v1 (CUH-ZCT1)', official: true, tier: 'official', era: '2013–2016', hasTouchpad: true, hasGyro: true, hasRgb: true },
    '054c:0ba0': { brand: 'playstation', model: 'DualShock 4 USB Wireless Adapter', official: true, tier: 'official', era: '2016–2020', hasTouchpad: true, hasGyro: true, hasRgb: true },
    '054c:0268': { brand: 'playstation', model: 'Sony DualShock 3 (PS3)', official: true, tier: 'official', era: '2007–2016', hasTouchpad: false, hasGyro: true, hasRgb: false },

    '045e:0b12': { brand: 'xbox', model: 'Xbox Series X|S Controller (USB)', official: true, tier: 'official', era: '2020–Present', transportHint: 'usb' },
    '045e:0b13': { brand: 'xbox', model: 'Xbox Series X|S Controller (Bluetooth)', official: true, tier: 'official', era: '2020–Present', transportHint: 'bluetooth' },
    '045e:0b00': { brand: 'xbox', model: 'Xbox Elite Wireless Series 2 (USB)', official: true, tier: 'official', era: '2019–Present', transportHint: 'usb' },
    '045e:0b05': { brand: 'xbox', model: 'Xbox Elite Wireless Series 2 (BT)', official: true, tier: 'official', era: '2019–Present', transportHint: 'bluetooth' },
    '045e:0b22': { brand: 'xbox', model: 'Xbox Elite Wireless Series 2 (BLE)', official: true, tier: 'official', era: '2021–Present', transportHint: 'bluetooth' },
    '045e:02ea': { brand: 'xbox', model: 'Xbox One S Controller (USB)', official: true, tier: 'official', era: '2016–2020', transportHint: 'usb' },
    '045e:02fd': { brand: 'xbox', model: 'Xbox One S Controller (Bluetooth)', official: true, tier: 'official', era: '2016–2020', transportHint: 'bluetooth' },
    '045e:02e0': { brand: 'xbox', model: 'Xbox One S Controller (BT Classic)', official: true, tier: 'official', era: '2016–2020', transportHint: 'bluetooth' },
    '045e:02dd': { brand: 'xbox', model: 'Xbox One Controller (2015)', official: true, tier: 'official', era: '2015–2016', transportHint: 'usb' },
    '045e:02d1': { brand: 'xbox', model: 'Xbox One Controller (2013)', official: true, tier: 'official', era: '2013–2015', transportHint: 'usb' },
    '045e:028e': { brand: 'xbox', model: 'Xbox 360 Wired Controller', official: true, tier: 'official', era: '2005–2016', transportHint: 'usb' },

    '057e:2009': { brand: 'nintendo', model: 'Nintendo Switch Pro Controller', official: true, tier: 'official', era: '2017–Present', hasGyro: true },
    '057e:2006': { brand: 'nintendo', model: 'Nintendo Switch Joy-Con (L)', official: true, tier: 'official', era: '2017–Present', hasGyro: true },
    '057e:2007': { brand: 'nintendo', model: 'Nintendo Switch Joy-Con (R)', official: true, tier: 'official', era: '2017–Present', hasGyro: true },
    '057e:200e': { brand: 'nintendo', model: 'Joy-Con Charging Grip', official: true, tier: 'official', era: '2017–Present' },

    '2dc8': { brand: 'generic', model: '8BitDo Controller', official: false, tier: 'licensed', era: 'Third-Party Licensed' },
    '0f0d': { brand: 'generic', model: 'HORI Controller', official: false, tier: 'licensed', era: 'Third-Party Licensed' },
    '20d6': { brand: 'xbox', model: 'PowerA Licensed Controller', official: false, tier: 'licensed', era: 'Third-Party Licensed' },
    '0e6f': { brand: 'xbox', model: 'PDP Licensed Controller', official: false, tier: 'licensed', era: 'Third-Party Licensed' },
    '1532': { brand: 'generic', model: 'Razer Controller', official: false, tier: 'licensed', era: 'Third-Party Licensed' },
    '046d': { brand: 'generic', model: 'Logitech Gamepad', official: false, tier: 'licensed', era: 'Third-Party Licensed' },
    '28de': { brand: 'generic', model: 'Valve Steam / Deck Controller', official: false, tier: 'licensed', era: 'Official Valve Hardware' },
  };

  const OFFICIAL_VENDOR_IDS = new Set(['054c', '045e', '057e']);

  function hex4(num) {
    if (typeof num !== 'number' || Number.isNaN(num)) return null;
    return num.toString(16).toLowerCase().padStart(4, '0');
  }

  function parseVidPidFromGamepadId(idStr = '') {
    const chromeMatch = idStr.match(/Vendor:\s*([0-9a-fA-F]{4})\s+Product:\s*([0-9a-fA-F]{4})/i);
    if (chromeMatch) {
      return { vid: chromeMatch[1].toLowerCase(), pid: chromeMatch[2].toLowerCase() };
    }
    const ffMatch = idStr.match(/^([0-9a-fA-F]{4})-([0-9a-fA-F]{4})-/);
    if (ffMatch) {
      return { vid: ffMatch[1].toLowerCase(), pid: ffMatch[2].toLowerCase() };
    }
    return { vid: null, pid: null };
  }

  function cleanDeviceName(name) {
    return name
      .replace(/\(STANDARD GAMEPAD.*?\)/gi, '')
      .replace(/^[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-/, '')
      .trim();
  }

  function identifyController({ vid, pid, name = '' }) {
    const v = vid ? vid.toLowerCase().padStart(4, '0') : null;
    const p = pid ? pid.toLowerCase().padStart(4, '0') : null;
    const key = v && p ? `${v}:${p}` : null;

    if (key && CONTROLLER_DB[key]) {
      return { ...CONTROLLER_DB[key], vid: v, pid: p };
    }
    if (v && CONTROLLER_DB[v]) {
      return {
        ...CONTROLLER_DB[v],
        model: name ? cleanDeviceName(name) : CONTROLLER_DB[v].model,
        vid: v,
        pid: p,
      };
    }

    const lower = name.toLowerCase();
    let brand = 'generic';
    if (lower.includes('dualsense') || lower.includes('dualshock') || lower.includes('playstation') || lower.includes('ps5') || lower.includes('ps4')) {
      brand = 'playstation';
    } else if (lower.includes('xbox') || lower.includes('xinput')) {
      brand = 'xbox';
    } else if (lower.includes('nintendo') || lower.includes('switch') || lower.includes('joy-con') || lower.includes('pro controller')) {
      brand = 'nintendo';
    }

    const isOfficialVid = v ? OFFICIAL_VENDOR_IDS.has(v) : false;

    return {
      brand,
      model: cleanDeviceName(name) || 'Generic / Third-Party Gamepad',
      official: isOfficialVid,
      tier: isOfficialVid ? 'official' : 'unknown',
      era: null,
      vid: v,
      pid: p,
      hasTouchpad: brand === 'playstation',
      hasGyro: brand === 'playstation' || brand === 'nintendo',
      hasRgb: brand === 'playstation',
    };
  }

  function getButtonLabels(brand) {
    if (brand === 'playstation') {
      return ['Cross ✕', 'Circle ◯', 'Square □', 'Triangle △', 'L1', 'R1', 'L2', 'R2', 'Create/Share', 'Options', 'L3', 'R3', 'D-Up', 'D-Down', 'D-Left', 'D-Right', 'PS', 'Touchpad'];
    }
    if (brand === 'nintendo') {
      return ['B', 'A', 'Y', 'X', 'L', 'R', 'ZL', 'ZR', 'Minus -', 'Plus +', 'LS', 'RS', 'D-Up', 'D-Down', 'D-Left', 'D-Right', 'Home', 'Capture'];
    }
    if (brand === 'xbox') {
      return ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', 'LS', 'RS', 'D-Up', 'D-Down', 'D-Left', 'D-Right', 'Xbox', 'Share'];
    }
    return ['B0 (South)', 'B1 (East)', 'B2 (West)', 'B3 (North)', 'L1', 'R1', 'L2', 'R2', 'Select', 'Start', 'L3', 'R3', 'D-Up', 'D-Down', 'D-Left', 'D-Right', 'Home', 'Extra'];
  }

  class GamepadManager {
    constructor() {
      this.activeIndex = null;
      this.simActive = false;
      this.simStartTime = 0;
      this.onChange = null;
      this.onDisconnect = null;
    }

    init(onChange, onDisconnect = null) {
      this.onChange = onChange;
      this.onDisconnect = onDisconnect;
      window.addEventListener('gamepadconnected', (e) => {
        if (this.activeIndex === null) {
          this.activeIndex = e.gamepad.index;
        }
        this.onChange?.(this.getConnectedList());
      });

      window.addEventListener('gamepaddisconnected', (e) => {
        const wasActive = this.activeIndex === e.gamepad.index || this.getConnectedList().length === 0;
        if (wasActive) {
          this.activeIndex = null;
        }
        this.onDisconnect?.(e.gamepad);
        this.onChange?.(this.getConnectedList());
      });
    }

    clearActiveSession() {
      this.activeIndex = null;
      this.simActive = false;
    }

    getConnectedList() {
      if (!navigator.getGamepads) return [];
      const raw = navigator.getGamepads();
      const list = [];
      for (let i = 0; i < raw.length; i++) {
        if (raw[i] && raw[i].connected) list.push(raw[i]);
      }
      return list;
    }

    setActiveIndex(idx) {
      this.activeIndex = Number(idx);
    }

    setSimulation(enabled) {
      this.simActive = Boolean(enabled);
      this.simStartTime = performance.now();
      this.onChange?.(this.getConnectedList());
    }

    getActiveGamepad() {
      const list = this.getConnectedList();
      if (!list.length) return null;
      const found = list.find((g) => g.index === this.activeIndex);
      if (found) return found;
      this.activeIndex = list[0].index;
      return list[0];
    }

    readNormalizedState() {
      const pad = this.getActiveGamepad();
      if (pad) {
        const buttons = [];
        for (let i = 0; i < 18; i++) {
          const b = pad.buttons[i];
          buttons.push({
            pressed: Boolean(b?.pressed),
            value: typeof b?.value === 'number' ? b.value : 0,
          });
        }
        return {
          source: 'gamepad',
          timestamp: pad.timestamp || performance.now(),
          pad,
          axes: {
            lx: pad.axes[0] ?? 0,
            ly: pad.axes[1] ?? 0,
            rx: pad.axes[2] ?? 0,
            ry: pad.axes[3] ?? 0,
          },
          triggers: {
            l2: buttons[6]?.value ?? 0,
            r2: buttons[7]?.value ?? 0,
          },
          buttons,
        };
      }

      if (this.simActive) {
        return this.generateSimulatedState();
      }

      return null;
    }

    generateSimulatedState() {
      const t = (performance.now() - this.simStartTime) / 1000;
      const lx = Math.cos(t * 2.1) * 0.92;
      const ly = Math.sin(t * 2.1) * 0.92;
      const rx = Math.cos(t * 1.4 + 0.8) * 0.65;
      const ry = Math.sin(t * 1.4 + 0.8) * 0.65;
      const l2 = (Math.sin(t * 2.4) + 1) / 2;
      const r2 = (Math.cos(t * 2.4) + 1) / 2;

      const activeBtn = Math.floor(t * 2.5) % 16;
      const buttons = Array.from({ length: 18 }, (_, i) => {
        if (i === 6) return { pressed: l2 > 0.15, value: l2 };
        if (i === 7) return { pressed: r2 > 0.15, value: r2 };
        return { pressed: i === activeBtn, value: i === activeBtn ? 1 : 0 };
      });

      return {
        source: 'simulation',
        timestamp: performance.now(),
        pad: {
          id: 'Virtual DualSense Simulator (Vendor: 054c Product: 0ce6)',
          index: 0,
          mapping: 'standard',
        },
        axes: { lx, ly, rx, ry },
        triggers: { l2, r2 },
        buttons,
      };
    }

    async playRumble(strongMagnitude, weakMagnitude, durationMs = 450) {
      const pad = this.getActiveGamepad();
      const actuator = pad?.vibrationActuator;
      if (!actuator || typeof actuator.playEffect !== 'function') {
        return false;
      }
      try {
        await actuator.playEffect('dual-rumble', {
          startDelay: 0,
          duration: durationMs,
          weakMagnitude: Math.max(0, Math.min(1, weakMagnitude)),
          strongMagnitude: Math.max(0, Math.min(1, strongMagnitude)),
        });
        return true;
      } catch {
        return false;
      }
    }

    async stopRumble() {
      const pad = this.getActiveGamepad();
      const actuator = pad?.vibrationActuator;
      if (!actuator) return false;
      try {
        if (typeof actuator.reset === 'function') {
          await actuator.reset();
          return true;
        }
        await actuator.playEffect('dual-rumble', {
          startDelay: 0,
          duration: 1,
          weakMagnitude: 0,
          strongMagnitude: 0,
        });
        return true;
      } catch {
        return false;
      }
    }
  }

  PadPulse.CONTROLLER_DB = CONTROLLER_DB;
  PadPulse.OFFICIAL_VENDOR_IDS = OFFICIAL_VENDOR_IDS;
  PadPulse.hex4 = hex4;
  PadPulse.parseVidPidFromGamepadId = parseVidPidFromGamepadId;
  PadPulse.identifyController = identifyController;
  PadPulse.getButtonLabels = getButtonLabels;
  PadPulse.GamepadManager = GamepadManager;
})(window.PadPulse = window.PadPulse || {});
