# gAmepAd ColiTool v1.00

A browser-based controller diagnostic, authenticity check, and calibration tool built with plain HTML, CSS, and JavaScript — no frameworks, no build step, and no backend.

[![Live Demo](https://img.shields.io/badge/Live_Demo-GitHub_Pages-78C6FF?style=flat-square)](https://n10s-exe.github.io/gAmepAd-ColliTool/)
[![Stack](https://img.shields.io/badge/Stack-Plain_HTML_%2F_CSS_%2F_JS-0F172A?style=flat-square)](#running-locally)
[![APIs](https://img.shields.io/badge/APIs-WebHID_%2B_Gamepad_API-0284C7?style=flat-square)](#browser-support--requirements)
[![Open Source](https://img.shields.io/badge/Source-Open_Source-10B981?style=flat-square)](#credits--support)

**Try it live:** https://n10s-exe.github.io/gAmepAd-ColliTool/

---

## Why I Built This

I wanted a fast way to check whether a used or new controller (especially DualShock 4 and DualSense) is genuine, watch real battery levels and charging time, measure stick drift, and run guided calibration right inside a browser tab — without installing sketchy desktop drivers or bloated software.

---

## What's Inside

After connecting a controller, the interface opens into a clean 4-tab workspace:

| Tab | What it does |
| --- | --- |
| **Info** | Live interactive controller SVG map, authenticity checks (VID/PID, HID descriptor structure, IMU/touchpad sensors), battery percentage with estimated time to full charge, serial/MAC address, firmware version, board revision, and estimated manufacturing date. |
| **Calibration** | Guided 4-step calibration wizard with a safety gate, resting center sampling, 360° stick range mapping, L2/R2 trigger travel calibration, `localStorage` profile saving, and before/after drift comparison (plus Sony WebHID NVRAM hooks). |
| **Test** | Analog stick drift & circularity error %, live polling rate (Hz) sparkline, trigger pressure bars, button press log, dual-motor rumble tester, RGB lightbar color controls, and a speaker/microphone check. |
| **Fix Errors** | Scans current readings for resting drift, trigger offsets, polling jitter, or deadzone conflicts, with one-click software fixes (auto-zero deadzone, clear saved profiles, re-sync HID state, stop stuck rumble). |

The UI uses a Sky Blue Liquid Glass palette with Light and Dark modes, plus full English (LTR) and Arabic (RTL) localization.

---

## Browser Support & Requirements

- **Full WebHID diagnostics** (authenticity checks, battery/charging ETA, MAC/serial, firmware, RGB lightbar, and hardware calibration) require a desktop Chromium browser (**Chrome**, **Edge**, or **Brave**) over **HTTPS** (such as GitHub Pages) or `localhost`.
- **Wired USB** gives the most complete hardware metadata and is recommended for firmware reading and calibration. Bluetooth works for standard input and DualSense/DS4 battery telemetry where supported by the OS.
- **100% local:** Everything runs in your browser. Zero telemetry, serial numbers, or calibration data ever leaves your device.

---

## Hardware vs. Software

> **Important Note:** gAmepAd ColiTool v1.00 only performs software diagnostics and calibration. It cannot fix physically worn-out analog sticks, broken potentiometers, loose springs, or damaged internal board components.

---

## How It Was Built

This project was designed, directed, and iteratively tested by `n10s_exe` with the help of AI coding tools. The goal was to get a clean, reliable utility shipped quickly and spend the real time testing it against actual hardware rather than fighting boilerplate.

---

## Running Locally

There are no dependencies or build scripts — everything is plain static HTML, CSS, and classic JS files:

```bash
git clone https://github.com/n10s-exe/gAmepAd-ColliTool.git
cd gAmepAd-ColliTool
```

- **Quick preview:** Open `index.html` directly in your browser.
- **Full WebHID access:** Serve the folder over `localhost` (for example `npx serve .` or `python -m http.server 8080`) or host it on GitHub Pages over HTTPS.

---

## Credits & Support

Made with ❤️ by **n10s_exe**

- GitHub: https://github.com/n10s-exe
- X (Twitter): https://x.com/n10s_exe
- Optional support — BNB (BEP-20): `0x6D6637cbea1618AeBc626Bb3eBFa623fD55639C1`
