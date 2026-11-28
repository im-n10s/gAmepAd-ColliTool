/**
 * controllerSVGs.js — Dynamic Brand Logos & Interactive Controller SVG Diagrams
 * Plain classic script attached to window.PadPulse
 */
((PadPulse) => {
  'use strict';

  function getBrandLogoSVG(brand) {
    switch (brand) {
      case 'playstation':
        return `
          <svg viewBox="0 0 64 48" fill="none" xmlns="http://www.w3.org/2000/svg">
            <!-- Upright P stem & curved upper loop -->
            <path d="M25.5 7.5V40.5L32.2 42.6V14.8C32.2 13.1 33.4 12.2 35.1 12.8C37.1 13.5 38.2 15.1 38.2 17.5V27.6C43.4 29.8 48.2 27.6 48.2 20.6C48.2 13.8 44.3 10.3 36.4 7.7C32.6 6.4 28.4 6.4 25.5 7.5Z" fill="currentColor"/>
            <!-- Left S wing -->
            <path d="M23.1 31.1L10.8 35.3C7.4 36.4 7.1 39.2 10.4 40.3C13.6 41.3 17.7 41.1 20.9 40.0L23.1 39.2V31.1Z" fill="currentColor" opacity="0.92"/>
            <!-- Right S tail -->
            <path d="M34.6 33.4L47.8 28.9C51.1 27.8 55.1 28.2 55.8 30.4C56.5 32.6 53.2 34.6 49.1 36.0L34.6 41.0V33.4Z" fill="currentColor" opacity="0.92"/>
          </svg>`;
      case 'xbox':
        return `
          <svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
            <circle cx="24" cy="24" r="18" stroke="currentColor" stroke-width="3"/>
            <path d="M13.5 12.5C17.5 14.8 21.3 18.6 24 22.4C26.7 18.6 30.5 14.8 34.5 12.5" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"/>
            <path d="M11.5 34.5C14.8 29.2 19.3 25 24 22.4C28.7 25 33.2 29.2 36.5 34.5" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"/>
          </svg>`;
      case 'nintendo':
        return `
          <svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
            <rect x="7" y="8" width="15" height="32" rx="6" stroke="currentColor" stroke-width="2.8"/>
            <circle cx="14.5" cy="18" r="2.8" fill="currentColor"/>
            <rect x="26" y="8" width="15" height="32" rx="6" fill="currentColor"/>
            <circle cx="33.5" cy="28" r="2.8" fill="#0B0E14"/>
          </svg>`;
      default:
        return `
          <svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
            <rect x="6" y="13" width="36" height="22" rx="11" stroke="currentColor" stroke-width="2.8"/>
            <path d="M16 19.5V28.5M11.5 24H20.5" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/>
            <circle cx="31.5" cy="20.5" r="2" fill="currentColor"/>
            <circle cx="36" cy="24" r="2" fill="currentColor"/>
            <circle cx="31.5" cy="27.5" r="2" fill="currentColor"/>
            <circle cx="27" cy="24" r="2" fill="currentColor"/>
          </svg>`;
    }
  }

  function getControllerDiagramSVG(brand = 'generic') {
    const isXbox = brand === 'xbox';
    const isNintendo = brand === 'nintendo';
    const isPS = brand === 'playstation';

    const lsBase = isXbox || isNintendo ? { x: 132, y: 122 } : { x: 175, y: 185 };
    const dpadBase = isXbox || isNintendo ? { x: 175, y: 185 } : { x: 128, y: 126 };
    const rsBase = { x: 305, y: 185 };

    const faceLabels = isPS
      ? { b0: '✕', b1: '◯', b2: '□', b3: '△' }
      : isNintendo
        ? { b0: 'B', b1: 'A', b2: 'Y', b3: 'X' }
        : { b0: 'A', b1: 'B', b2: 'X', b3: 'Y' };

    const touchpadMarkup = isPS
      ? `<rect data-btn="17" class="svg-pad-btn" x="184" y="68" width="112" height="58" rx="10" />
         <rect id="svgLightbarGlow" x="188" y="64" width="104" height="4" rx="2" fill="var(--sky-primary)" opacity="0.9" />`
      : '';

    const psHomeBtn = isPS
      ? `<circle data-btn="16" class="svg-pad-btn" cx="240" cy="160" r="12" />
         <text x="240" y="164" text-anchor="middle" font-size="9" fill="currentColor" pointer-events="none">PS</text>`
      : `<circle data-btn="16" class="svg-pad-btn" cx="240" cy="112" r="15" />`;

    return `
      <svg viewBox="0 0 480 300" xmlns="http://www.w3.org/2000/svg" data-layout="${brand}">
        <!-- Triggers L2 / R2 -->
        <g>
          <rect x="86" y="20" width="64" height="22" rx="8" fill="var(--svg-pad)" stroke="var(--svg-shell-stroke)" stroke-width="1.5"/>
          <rect data-trigger="6" class="svg-trigger-fill" x="86" y="20" width="64" height="22" rx="8" opacity="0"/>
          <text x="118" y="35" text-anchor="middle" font-size="10" font-weight="700" fill="var(--text-secondary)" pointer-events="none">${isXbox ? 'LT' : isNintendo ? 'ZL' : 'L2'}</text>

          <rect x="330" y="20" width="64" height="22" rx="8" fill="var(--svg-pad)" stroke="var(--svg-shell-stroke)" stroke-width="1.5"/>
          <rect data-trigger="7" class="svg-trigger-fill" x="330" y="20" width="64" height="22" rx="8" opacity="0"/>
          <text x="362" y="35" text-anchor="middle" font-size="10" font-weight="700" fill="var(--text-secondary)" pointer-events="none">${isXbox ? 'RT' : isNintendo ? 'ZR' : 'R2'}</text>
        </g>

        <!-- Bumpers L1 / R1 -->
        <path data-btn="4" class="svg-pad-btn" d="M84 58 C84 48, 152 46, 156 58 L156 70 L84 70 Z"/>
        <text x="120" y="62" text-anchor="middle" font-size="9.5" font-weight="700" fill="var(--text-secondary)" pointer-events="none">${isXbox ? 'LB' : isNintendo ? 'L' : 'L1'}</text>

        <path data-btn="5" class="svg-pad-btn" d="M324 58 C328 46, 396 48, 396 58 L396 70 L324 70 Z"/>
        <text x="360" y="62" text-anchor="middle" font-size="9.5" font-weight="700" fill="var(--text-secondary)" pointer-events="none">${isXbox ? 'RB' : isNintendo ? 'R' : 'R1'}</text>

        <!-- Main Ergonomic Shell -->
        <path d="M112 66 L368 66 C406 66, 434 108, 444 180 C452 234, 428 272, 392 268 C368 265, 344 226, 326 212 L154 212 C136 226, 112 265, 88 268 C52 272, 28 234, 36 180 C46 108, 74 66, 112 66 Z"
              fill="var(--svg-shell)" stroke="var(--svg-shell-stroke)" stroke-width="2.2"/>

        ${touchpadMarkup}
        ${psHomeBtn}

        <!-- View/Share (8) & Menu/Options (9) -->
        <rect data-btn="8" class="svg-pad-btn" x="158" y="88" width="16" height="24" rx="6"/>
        <rect data-btn="9" class="svg-pad-btn" x="306" y="88" width="16" height="24" rx="6"/>

        <!-- D-Pad -->
        <g transform="translate(${dpadBase.x}, ${dpadBase.y})">
          <circle cx="0" cy="0" r="34" fill="var(--svg-pad)" stroke="var(--svg-shell-stroke)" stroke-width="1.2"/>
          <rect data-btn="12" class="svg-pad-btn" x="-9" y="-30" width="18" height="21" rx="4"/>
          <rect data-btn="13" class="svg-pad-btn" x="-9" y="9" width="18" height="21" rx="4"/>
          <rect data-btn="14" class="svg-pad-btn" x="-30" y="-9" width="21" height="18" rx="4"/>
          <rect data-btn="15" class="svg-pad-btn" x="9" y="-9" width="21" height="18" rx="4"/>
          <circle cx="0" cy="0" r="6" fill="var(--svg-btn)" />
        </g>

        <!-- Face Buttons -->
        <g transform="translate(352, 126)">
          <circle cx="0" cy="0" r="38" fill="var(--svg-pad)" stroke="var(--svg-shell-stroke)" stroke-width="1.2"/>
          <circle data-btn="3" class="svg-pad-btn" cx="0" cy="-22" r="12.5"/>
          <text x="0" y="-18" text-anchor="middle" font-size="11" font-weight="800" fill="var(--text-primary)" pointer-events="none">${faceLabels.b3}</text>
          <circle data-btn="0" class="svg-pad-btn" cx="0" cy="22" r="12.5"/>
          <text x="0" y="26" text-anchor="middle" font-size="11" font-weight="800" fill="var(--text-primary)" pointer-events="none">${faceLabels.b0}</text>
          <circle data-btn="2" class="svg-pad-btn" cx="-22" cy="0" r="12.5"/>
          <text x="-22" y="4" text-anchor="middle" font-size="11" font-weight="800" fill="var(--text-primary)" pointer-events="none">${faceLabels.b2}</text>
          <circle data-btn="1" class="svg-pad-btn" cx="22" cy="0" r="12.5"/>
          <text x="22" y="4" text-anchor="middle" font-size="11" font-weight="800" fill="var(--text-primary)" pointer-events="none">${faceLabels.b1}</text>
        </g>

        <!-- Left Analog Stick -->
        <g transform="translate(${lsBase.x}, ${lsBase.y})">
          <circle cx="0" cy="0" r="30" fill="var(--svg-pad)" stroke="var(--svg-shell-stroke)" stroke-width="1.5"/>
          <circle id="svgStickLeft" data-btn="10" class="svg-pad-btn" cx="0" cy="0" r="18"/>
          <text x="0" y="4" text-anchor="middle" font-size="9" font-weight="700" fill="var(--text-secondary)" pointer-events="none">L3</text>
        </g>

        <!-- Right Analog Stick -->
        <g transform="translate(${rsBase.x}, ${rsBase.y})">
          <circle cx="0" cy="0" r="30" fill="var(--svg-pad)" stroke="var(--svg-shell-stroke)" stroke-width="1.5"/>
          <circle id="svgStickRight" data-btn="11" class="svg-pad-btn" cx="0" cy="0" r="18"/>
          <text x="0" y="4" text-anchor="middle" font-size="9" font-weight="700" fill="var(--text-secondary)" pointer-events="none">R3</text>
        </g>
      </svg>
    `;
  }

  function updateControllerSVGState(container, state) {
    const svg = container.querySelector('svg');
    if (!svg) return;

    svg.querySelectorAll('[data-btn]').forEach((el) => {
      const idx = Number(el.getAttribute('data-btn'));
      el.classList.toggle('active', Boolean(state.buttons[idx]?.pressed));
    });

    const l2Fill = svg.querySelector('[data-trigger="6"]');
    const r2Fill = svg.querySelector('[data-trigger="7"]');
    if (l2Fill) l2Fill.setAttribute('opacity', String(Math.min(1, Math.max(0, state.triggers.l2))));
    if (r2Fill) r2Fill.setAttribute('opacity', String(Math.min(1, Math.max(0, state.triggers.r2))));

    const travel = 12;
    const lsEl = svg.querySelector('#svgStickLeft');
    const rsEl = svg.querySelector('#svgStickRight');
    if (lsEl) {
      lsEl.setAttribute('cx', (state.axes.lx * travel).toFixed(2));
      lsEl.setAttribute('cy', (state.axes.ly * travel).toFixed(2));
    }
    if (rsEl) {
      rsEl.setAttribute('cx', (state.axes.rx * travel).toFixed(2));
      rsEl.setAttribute('cy', (state.axes.ry * travel).toFixed(2));
    }
  }

  PadPulse.getBrandLogoSVG = getBrandLogoSVG;
  PadPulse.getControllerDiagramSVG = getControllerDiagramSVG;
  PadPulse.updateControllerSVGState = updateControllerSVGState;
})(window.PadPulse = window.PadPulse || {});
