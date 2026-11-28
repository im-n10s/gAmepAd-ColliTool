/**
 * i18n.js — Complete English (LTR) & Arabic (RTL) Localization System
 * Plain classic script (zero ES6 module import/export for file:// & GitHub Pages compatibility)
 */
((PadPulse) => {
  'use strict';

  function safeGetStorage(key, fallback = null) {
    try {
      const val = window.localStorage.getItem(key);
      return val !== null ? val : fallback;
    } catch {
      return fallback;
    }
  }

  function safeSetStorage(key, value) {
    try {
      window.localStorage.setItem(key, value);
    } catch {
      // Ignore storage quota or private browsing errors
    }
  }

  const TRANSLATIONS = {
    en: {
      app: {
        title: 'gAmepAd ColliTool',
        subtitle: 'Controller Diagnostics & Calibration',
      },
      tabs: {
        info: 'Info',
        calibration: 'Calibration',
        test: 'Test',
        fix: 'Fix Errors',
      },
      welcome: {
        kicker: 'Web Gamepad & WebHID Studio',
        title: 'Connect Your Controller',
        subtitle:
          'Plug in via USB or pair over Bluetooth and press any button, or connect via WebHID for deep hardware, battery, and authenticity diagnostics.',
      },
      tooltips: {
        exportJson: 'Download full diagnostic telemetry as JSON',
        printSummary: 'Open printable hardware diagnostic summary',
        support: 'Support gAmepAd ColliTool (BNB)',
        langToggle: 'Switch Language (English / Arabic)',
        themeToggle: 'Switch Dark / Light Theme',
        battery: 'Real-time WebHID Battery Telemetry',
        deadzone: 'Preview inner deadzone radius on stick plots',
        xProfile: 'X (@n10s_exe)',
        githubProfile: 'GitHub (im-n10s)',
        closeModal: 'Close modal',
      },
      actions: {
        exportJson: 'Export JSON',
        printSummary: 'Print Summary',
        connectWebHID: 'Connect Controller (WebHID)',
        disconnectWebHID: 'Disconnect WebHID',
        reset: 'Reset',
      },
      connection: {
        waiting: 'Waiting for Controller...',
        connected: 'Controller Connected',
        hidConnected: 'WebHID + Gamepad Active',
        hidOnly: 'WebHID Connected (Press button for Gamepad API)',
        promptTitle: 'Connect or Press Any Button',
        promptSub:
          'Plug in via USB or pair via Bluetooth, then press any button for Gamepad API detection or click WebHID for deep hardware diagnostics.',
        usb: 'Wired USB',
        bluetooth: 'Bluetooth Wireless',
        wirelessAdapter: 'USB Wireless Adapter',
        unknownTransport: 'Unknown Transport',
        apiGamepad: 'Gamepad API',
        apiWebHID: 'WebHID Deep Mode',
        apiDual: 'Gamepad API + WebHID',
        noticeSupported:
          'WebHID & Gamepad API supported. For Sony firmware/serial extraction and hardware NVRAM calibration, Wired USB is recommended in Chrome or Edge.',
        noticeNoWebHID:
          'WebHID API is unavailable in this browser or context (file://, Firefox, or Safari). Standard Gamepad API diagnostics work normally; host on HTTPS (e.g., GitHub Pages) or localhost in Chrome/Edge for battery, firmware, and authenticity inspection.',
        noticeHidDenied:
          'WebHID device selection was cancelled or blocked by permissions. You can retry anytime.',
        noticeHidBlockedNote:
          'Note: On Windows, Xbox controllers use Microsoft Gaming Input (GIP) which restricts raw WebHID battery/firmware access; Gamepad API diagnostics and rumble remain fully operational.',
      },
      visualizer: {
        title: 'Live Interactive Map',
        desc: 'Real-time button, trigger pressure, D-pad, and stick telemetry',
        active: 'active',
        gyro: 'IMU Gyro',
      },
      hardware: {
        title: 'Hardware & Authenticity',
        desc: 'VID/PID verification, HID descriptor structure, battery & firmware inspection',
        batteryNA: 'Unavailable',
        batteryCharging: 'Charging',
        batteryDischarging: 'Discharging',
        batteryFull: 'Full',
        batteryFullyCharged: 'Fully Charged',
        batteryEta: '~{time} to full',
        authLabel: 'Authenticity Assessment',
        authVerified: 'Verified Original',
        authLicensed: 'Verified Licensed Third-Party',
        authClone: 'Likely Clone / Unofficial',
        authUnverified: 'Unverified — Connect via WebHID for deep check',
        authSummaryIdle:
          'Connect a controller and grant WebHID access to inspect HID descriptors, feature reports, and sensor authenticity.',
        authSummaryGamepadOnly:
          'Identified via Gamepad API only. Connect via WebHID to validate HID descriptor geometry, feature reports, and hardware sensors.',
        authSummaryVerified:
          'Official manufacturer VID/PID, genuine HID descriptor layout, and hardware response checks all passed.',
        authSummaryLicensed:
          'Recognized licensed third-party manufacturer VID/PID with valid standard HID collections.',
        authSummaryClone:
          'Descriptor structure, feature report responses, or VID/PID mismatch official hardware specifications. This unit may be a third-party clone.',
        vidPid: 'VID / PID',
        serialMac: 'Serial / MAC Address',
        firmware: 'Firmware Version',
        boardRev: 'Board Revision',
        mfgDate: 'Estimated Mfg Date / Era',
        unavailable: 'Not exposed by firmware',
        checkVidPid: 'Official VID/PID Match',
        checkDescriptor: 'HID Descriptor Structure',
        checkFeatureResp: 'Hardware Feature Response',
        checkSensors: 'IMU / Touchpad Sensors',
        checkPending: 'Pending WebHID',
        checkPass: 'Pass',
        checkWarn: 'Partial',
        checkFail: 'Mismatch',
      },
      diagnostics: {
        sectionTitle: 'Precision Diagnostics & Testing Suite',
        sectionDesc:
          'Sub-millisecond stick drift analysis, circularity scoring, polling rate telemetry, triggers, and actuators',
      },
      sticks: {
        title: 'Analog Stick Drift & Circularity',
        desc: 'Rotate sticks slowly along the outer rim to compute circularity error %',
        deadzone: 'Deadzone',
        resetTrace: 'Reset Trace',
        leftStick: 'Left Stick (LS)',
        rightStick: 'Right Stick (RS)',
        idle: 'Waiting',
        centered: 'Centered',
        slightDrift: 'Minor Drift',
        highDrift: 'Drift Detected',
        coords: 'X / Y',
        restDrift: 'Rest Drift',
        circularity: 'Circularity Err',
      },
      polling: {
        title: 'Polling Rate & Latency',
        desc: 'Measures hardware HID interrupt or Gamepad input interval',
        descHid: 'Measuring direct WebHID hardware interrupt rate',
        descGamepad: 'Measuring Gamepad API state-change / frame interval',
        interval: 'Avg Interval',
        minMax: 'Min / Max',
        jitter: 'Jitter (σ)',
        hint: 'Tip: Connect via WebHID for true hardware interrupt rate (up to 1000Hz). Standard Gamepad API is bounded by display refresh rate.',
      },
      triggers: {
        title: 'Triggers & Button Matrix',
        desc: 'Analog travel resolution (0–100%) and live press history',
        clearLog: 'Clear Log',
        left: 'L2 / LT Trigger',
        right: 'R2 / RT Trigger',
        history: 'Press History Log',
        pressed: 'PRESSED',
        released: 'RELEASED',
      },
      haptics: {
        title: 'Haptics, Rumble & RGB LED',
        desc: 'Test dual vibration actuators and controller lightbar colors',
        leftMotor: 'Left Motor (Strong / Low-Freq)',
        rightMotor: 'Right Motor (Weak / High-Freq)',
        pulseLeft: 'Pulse Left',
        pulseRight: 'Pulse Right',
        testBoth: 'Test Dual Rumble',
        stop: 'Stop',
        ledTitle: 'RGB Lightbar (Sony WebHID)',
        ledRequiresHid: 'Requires WebHID',
        ledReady: 'WebHID Ready',
        ledUnsupported: 'Not Supported',
        rainbow: 'Rainbow',
        off: 'Off',
      },
      audio: {
        title: 'Audio, Mic & Speaker Test',
        desc: 'Test headset/controller speaker stereo output and live microphone input level',
        micIdle: 'Mic Idle',
        micActive: 'Listening',
        micBlocked: 'Mic Denied',
        speakerTitle: 'Speaker / Headset Tone Test',
        speakerDesc: 'Plays a gentle 440Hz / 587Hz chime to verify left, right, or stereo output.',
        toneLeft: 'Left Chime',
        toneRight: 'Right Chime',
        toneStereo: 'Stereo Test',
        micTitle: 'Microphone Input Level',
        micLevel: 'Input Signal',
        startMic: 'Start Mic Test',
        stopMic: 'Stop Mic',
        micUnsupported: 'Microphone capture is unavailable in this browser context.',
        micPermissionDenied: 'Microphone permission denied or no headset/controller mic detected.',
        tonePlayed: 'Played gentle test tone ({channel}).',
      },
      fix: {
        sectionTitle: 'Diagnostics & Software Repair',
        sectionDesc: 'Automated scan for stick drift, trigger offsets, polling instability, and one-click software fixes',
        rescan: 'Re-Scan Controller',
        scanTitle: 'Live Input & Health Scan',
        scanDesc: 'Checks live axis offsets, trigger symmetry, polling jitter, and calibration state',
        healthy: 'Healthy',
        attention: 'Needs Attention',
        actionsTitle: 'One-Click Software Fixes',
        actionsDesc: 'Safe browser-level adjustments and HID state resets',
        apply: 'Apply',
        autoZeroTitle: 'Auto-Zero Stick Center & Apply Smart Deadzone',
        autoZeroDesc: 'Captures current resting drift offset and computes an optimal inner deadzone.',
        resetProfilesTitle: 'Reset Saved Calibration Profiles',
        resetProfilesDesc: 'Clears stored calibration profiles in localStorage to fix corrupted stick scaling.',
        resyncTitle: 'Force Re-Sync / Reset Input State',
        resyncDesc: 'Re-queries WebHID metadata and clears circularity, polling, and button history buffers.',
        stopRumbleTitle: 'Restore Default Lightbar & Stop Stuck Rumble',
        stopRumbleDesc: 'Sends zero-vibration commands and restores default Sky Blue LED on Sony pads.',
        checkLeftDrift: 'Left Stick Resting Drift',
        checkRightDrift: 'Right Stick Resting Drift',
        checkTriggers: 'Trigger Rest Offset (L2 / R2)',
        checkPolling: 'Polling Stability & Jitter',
        checkAuth: 'WebHID Authenticity Verification',
        checkCalConflict: 'Deadzone / Calibration Range',
        statusOk: 'OK',
        statusWarn: 'Warning',
        statusInfo: 'Info',
        msgAutoZeroDone: 'Applied center zeroing and smart {dz}% deadzone.',
        msgResetDone: 'Cleared saved calibration profiles for this controller.',
        msgResyncDone: 'Re-synced HID metadata and cleared diagnostic buffers.',
        msgStopRumbleDone: 'Stopped actuators and restored default Sky Blue lightbar.',
      },
      disclaimer: {
        text: 'Important Notice: gAmepAd ColliTool performs software diagnostics and calibration only. It cannot repair physical hardware damage, worn-out analog modules/potentiometers, broken springs, or internal board defects.',
      },
      calibration: {
        sectionTitle: 'Controller Calibration Wizard',
        sectionDesc:
          'Guided 4-step software calibration plus experimental WebHID hardware hooks for DualSense / DualShock 4',
        tabSoftware: 'Guided Calibration (Universal)',
        tabHardware: 'Hardware Mode (WebHID Sony)',
        introTitle: 'Guided 4-Step Controller Calibration',
        introDesc:
          'Follow four guided steps to zero resting stick drift, map full 360° analog stick bounds, calibrate L2/R2 trigger travel, and save your precision profile.',
        startBtn: 'Start Calibration',
        cancelBtn: 'Cancel',
        stepOf: 'Step {step} of 4',
        safetyBadge: 'Calibration Safety Notice',
        safetyTitle: 'Before You Begin',
        safetyWarning:
          'Warning: Do NOT unplug the USB cable, close this tab, or interrupt the process while calibration is running. Keep your controller steady on a flat surface.',
        safetyContinue: 'I Understand, Continue',
        step1: 'Neutral Center',
        step2: 'Stick Range',
        step3: 'Triggers (L2/R2)',
        step4: 'Apply & Save',
        step1Title: 'Step 1: Neutral Center Position',
        step1Desc:
          'Place the controller on a flat surface and DO NOT touch the analog sticks or triggers while we sample the resting neutral position.',
        samplingCenter: 'Sampling resting center...',
        centerCaptured: 'Neutral center sampled and locked!',
        resampleCenter: 'Re-Sample Center',
        nextStep: 'Next Step →',
        prevStep: '← Back',
        step2Title: 'Step 2: Left & Right Stick Full Range',
        step2Desc:
          'Slowly rotate both analog sticks in 3–5 full outer circles along the physical rim to map maximum bounds and circularity.',
        nextToTriggers: 'Next: Triggers →',
        step3Title: 'Step 3: Triggers Calibration (L2 / R2)',
        step3Desc:
          'Press both L2 and R2 triggers all the way down smoothly and release them to calibrate full 0–100% travel.',
        applySaveBtn: 'Apply & Save Calibration',
        innerDz: 'Inner Deadzone',
        outerThreshold: 'Outer Saturation Cap',
        resetProfile: 'Reset Default',
        profileReset: 'Calibration profile reset to factory defaults.',
        completeTitle: 'Calibration Complete!',
        completeDesc:
          'Your calibrated stick center, outer range, deadzone, and trigger bounds have been saved locally.',
        driftImprovement: 'Resting Drift Improvement',
        triggerRange: 'Calibrated Trigger Range',
        doneBtn: 'Done',
        restartBtn: 'Calibrate Again',
        hwWriteCenter: 'Write Center to Sony NVRAM',
        compareTitle: 'Before vs. After Calibration',
        noProfile: 'Default',
        activeProfile: 'Calibrated',
        beforeRaw: 'Before (Raw)',
        afterCal: 'After (Calibrated)',
        hwWarnTitle: 'Safety Warning — Non-Volatile Hardware Calibration',
        hwWarnBody:
          'Hardware calibration writes feature reports directly to DualShock 4 / DualSense NVRAM over USB. Keep the controller stationary when capturing center, and avoid unplugging during writes. Newer Sony firmwares or Bluetooth connections may reject calibration writes safely without harm.',
        hwInspectTitle: '1. Inspect Stored Calibration Report',
        hwInspectDesc:
          'Reads WebHID feature report 0x05 (IMU/Stick factory calibration header) safely in read-only mode.',
        hwReadBtn: 'Read Calibration Feature Report',
        hwWaiting: 'Waiting for WebHID Sony controller...',
        hwHooksTitle: '2. Stick Center & Range Hooks (USB)',
        hwHooksDesc:
          'Sends Sony NVRAM calibration trigger reports (0x08 / 0x80) with error handling if rejected by firmware.',
        hwConfirm: 'I understand this attempts a hardware NVRAM calibration command via USB.',
        hwCenterBtn: 'Calibrate Stick Center (NVRAM)',
        hwRangeStartBtn: 'Start Stick Range Calibration',
        hwRangeSaveBtn: 'Commit Range Calibration',
        hwNeedSonyUsb: 'Connect a Sony DualShock 4 or DualSense via WebHID over USB first.',
        hwSuccess: 'Hardware command acknowledged by controller.',
        hwRejected: 'Controller rejected or ignored the hardware calibration report (firmware lock or Bluetooth mode).',
      },
      footer: {
        note: 'Pure Web Gamepad & WebHID Diagnostics',
        support: 'Support',
      },
      donate: {
        title: 'Support Development',
        thankYou:
          'Thank you for using gAmepAd ColliTool! If this diagnostic tool helped verify or calibrate your controller, consider supporting ongoing open-source updates via BNB.',
        addressLabel: 'BNB (BEP-20) Wallet Address',
        copy: 'Copy Address',
        copied: 'Copied!',
      },
      faq: {
        title: 'Frequently Asked Questions',
        subtitle: 'Quick answers on authenticity verification, USB vs. Bluetooth WebHID, and privacy',
        q1: 'How does the Authenticity Check know if my controller is original?',
        a1: 'It combines official Vendor/Product ID (VID/PID) lookup, WebHID report descriptor geometry checks, live IMU/touchpad sensor validation, and hardware feature-report responses to distinguish genuine units from clones.',
        q2: 'Why do I need USB instead of Bluetooth for some features?',
        a2: 'Wired USB exposes full WebHID feature reports for firmware version, board revision, serial/MAC extraction, manufacturing build date, and non-volatile hardware calibration, whereas Bluetooth often restricts or blocks configuration writes.',
        q3: 'Which browsers are supported?',
        a3: 'Desktop Chromium-based browsers—Google Chrome, Microsoft Edge, and Brave—support both the Web Gamepad API and WebHID API for full deep hardware diagnostics. Firefox and Safari support standard Gamepad API testing only.',
        q4: 'Is hardware calibration safe for my controller?',
        a4: 'Software calibration is 100% non-invasive and stored only in your browser. WebHID hardware calibration sends official-style NVRAM commands to Sony controllers over USB—always keep the USB cable firmly connected and avoid unplugging during writes.',
        q5: 'Is my controller data sent to any server?',
        a5: 'Never. 100% of telemetry, WebHID packet parsing, authenticity checks, and calibration profiles run locally inside your browser with zero external uploads or tracking.',
      },
    },

    ar: {
      app: {
        title: 'gAmepAd ColliTool',
        subtitle: 'فحص ومعايرة أذرع التحكم بدقة عالية',
      },
      tabs: {
        info: 'المعلومات',
        calibration: 'المعايرة',
        test: 'الاختبار',
        fix: 'تصحيح الأخطاء',
      },
      welcome: {
        kicker: 'استوديو Web Gamepad و WebHID',
        title: 'قم بتوصيل يد التحكم',
        subtitle:
          'وصّل اليد عبر كابل USB أو بالبلوتوث ثم اضغط أي زر، أو استخدم ربط WebHID لفحص العتاد والبطارية والأصالة بدقة عالية.',
      },
      tooltips: {
        exportJson: 'تنزيل تقرير الفحص الكامل بصيغة JSON',
        printSummary: 'طباعة ملخص فحص العتاد',
        support: 'دعم gAmepAd ColliTool (BNB)',
        langToggle: 'تبديل اللغة (العربية / الإنجليزية)',
        themeToggle: 'تبديل المظهر الفاتح / الداكن',
        battery: 'قراءة حالة البطارية لحظياً عبر WebHID',
        deadzone: 'معاينة نطاق السكون الداخلي على المخططات',
        xProfile: 'حساب X (@n10s_exe)',
        githubProfile: 'حساب GitHub (im-n10s)',
        closeModal: 'إغلاق النافذة',
      },
      actions: {
        exportJson: 'تصدير JSON',
        printSummary: 'طباعة التقرير',
        connectWebHID: 'ربط الذراع (WebHID)',
        disconnectWebHID: 'فصل WebHID',
        reset: 'إعادة تعيين',
      },
      connection: {
        waiting: 'بانتظار توصيل ذراع التحكم...',
        connected: 'تم توصيل ذراع التحكم',
        hidConnected: 'WebHID + Gamepad نشط',
        hidOnly: 'متصل عبر WebHID (اضغط أي زر لتفعيل Gamepad API)',
        promptTitle: 'وصّل الذراع أو اضغط أي زر',
        promptSub:
          'وصّل الذراع عبر كابل USB أو البلوتوث، ثم اضغط أي زر للكشف التلقائي، أو اضغط ربط WebHID لفحص العتاد والبطارية والأصالة.',
        usb: 'اتصال سلكي USB',
        bluetooth: 'اتصال لاسلكي Bluetooth',
        wirelessAdapter: 'محول USB لاسلكي',
        unknownTransport: 'نوع اتصال غير محدد',
        apiGamepad: 'واجهة Gamepad API',
        apiWebHID: 'وضع WebHID العميق',
        apiDual: 'Gamepad API + WebHID',
        noticeSupported:
          'المتصفح يدعم WebHID و Gamepad API. لاستخراج الرقم التسلسلي والبرنامج الثابت ومعايرة الذاكرة الداخلية لأذرع Sony يُنصح بالتوصيل عبر USB في Chrome أو Edge.',
        noticeNoWebHID:
          'واجهة WebHID غير متاحة في هذا السياق أو المتصفح (file:// أو Firefox/Safari). اختبارات Gamepad API تعمل بشكل كامل؛ ارفع الأداة على HTTPS مثل GitHub Pages أو localhost في Chrome/Edge لفحص البطارية والفيرموير والأصالة.',
        noticeHidDenied:
          'تم إلغاء نافذة اختيار WebHID أو رفض الإذن. يمكنك المحاولة مرة أخرى في أي وقت.',
        noticeHidBlockedNote:
          'ملاحظة: على نظام ويندوز، تستخدم أذرع Xbox بروتوكول Microsoft GIP الذي يقيّد قراءة البطارية والفيرموير عبر WebHID؛ بينما تعمل اختبارات الأزرار والاهتزاز بشكل كامل.',
      },
      visualizer: {
        title: 'المخطط التفاعلي المباشر',
        desc: 'استجابة لحظية للأزرار، ضغط الزناد، لوحة الاتجاهات، وحركة العصي',
        active: 'نشط',
        gyro: 'مستشعر الجيروسكوب',
      },
      hardware: {
        title: 'بيانات العتاد والأصالة',
        desc: 'التحقق من VID/PID وبنية واصف HID والبطارية وإصدار النظام الثابت',
        batteryNA: 'غير متوفر',
        batteryCharging: 'قيد الشحن',
        batteryDischarging: 'يفرغ الشحن',
        batteryFull: 'مكتمل الشحن',
        batteryFullyCharged: 'مكتمل الشحن',
        batteryEta: 'الوقت التقديري للشحن الكامل: ~{time}',
        authLabel: 'تقييم أصالة الذراع',
        authVerified: 'أصلي موثّق',
        authLicensed: 'طرف ثالث مرخّص',
        authClone: 'يُرجّح أنه مقلّد / غير رسمي',
        authUnverified: 'غير مُتحقق — وصّل عبر WebHID للفحص العميق',
        authSummaryIdle:
          'وصّل ذراع تحكم وامنح إذن WebHID لفحص واصفات HID وتقارير العتاد والتحقق من الأصالة.',
        authSummaryGamepadOnly:
          'تم التعرف عبر Gamepad API فقط. وصّل عبر WebHID لفحص بنية HID والمستشعرات والفيرموير.',
        authSummaryVerified:
          'تطابق معرّف الشركة والمنتج (VID/PID) مع بنية HID الأصلية واستجابات العتاد والمستشعرات.',
        authSummaryLicensed:
          'شركة طرف ثالث مرخّصة ومعروفة مع بنية تقارير HID قياسية سليمة.',
        authSummaryClone:
          'بنية تقارير HID أو استجابة العتاد أو معرّفات VID/PID لا تطابق المواصفات الرسمية. قد تكون هذه النسخة مقلّدة.',
        vidPid: 'معرّف VID / PID',
        serialMac: 'الرقم التسلسلي / عنوان MAC',
        firmware: 'إصدار النظام الثابت (Firmware)',
        boardRev: 'إصدار اللوحة (Board Rev)',
        mfgDate: 'تاريخ / حقبة التصنيع المقدّرة',
        unavailable: 'غير مكشوف من النظام الثابت',
        checkVidPid: 'تطابق VID/PID الرسمي',
        checkDescriptor: 'بنية واصف HID',
        checkFeatureResp: 'استجابة تقارير العتاد',
        checkSensors: 'مستشعرات الحركة واللمس',
        checkPending: 'بانتظار WebHID',
        checkPass: 'ناجح',
        checkWarn: 'جزئي',
        checkFail: 'غير متطابق',
      },
      diagnostics: {
        sectionTitle: 'مجموعة الفحص والاختبار الدقيق',
        sectionDesc:
          'تحليل انحراف العصي (Drift)، حساب خطأ الدائرية، قياس معدل التحديث بالهرتز، الزناد، والاهتزاز',
      },
      sticks: {
        title: 'انحراف العصي التناظرية والدائرية',
        desc: 'قم بتدوير العصي ببطء على الحافة الخارجية لحساب نسبة خطأ الدائرية %',
        deadzone: 'نطاق السكون',
        resetTrace: 'مسح المسار',
        leftStick: 'العصا اليسرى (LS)',
        rightStick: 'العصا اليمنى (RS)',
        idle: 'بانتظار',
        centered: 'متمركز بدقة',
        slightDrift: 'انحراف طفيف',
        highDrift: 'تم رصد انحراف (Drift)',
        coords: 'X / Y',
        restDrift: 'انحراف السكون',
        circularity: 'خطأ الدائرية',
      },
      polling: {
        title: 'معدل التحديث وزمن الاستجابة',
        desc: 'قياس تردد مقاطعة HID أو فترة تحديث Gamepad بالمللي ثانية',
        descHid: 'قياس معدل التحديث الفعلي مباشر من WebHID',
        descGamepad: 'قياس تردد تغير الإدخال عبر Gamepad API',
        interval: 'متوسط الفاصل',
        minMax: 'أدنى / أعلى',
        jitter: 'التذبذب (σ)',
        hint: 'تلميح: التوصيل عبر WebHID يكشف معدل التحديث الحقيقي للعتاد (حتى 1000Hz). واجهة Gamepad تتقيد بتردد الشاشة.',
      },
      triggers: {
        title: 'الزنادات ومصفوفة الأزرار',
        desc: 'دقة ضغط الزناد التناظري (0–100%) وسجل ضغطات الأزرار',
        clearLog: 'مسح السجل',
        left: 'زناد L2 / LT',
        right: 'زناد R2 / RT',
        history: 'سجل الضغطات',
        pressed: 'ضغط',
        released: 'إفلات',
      },
      haptics: {
        title: 'الاهتزاز وإضاءة RGB LED',
        desc: 'اختبار محركي الاهتزاز والتحكم بلون شريط الإضاءة',
        leftMotor: 'المحرك الأيسر (قوي / تردد منخفض)',
        rightMotor: 'المحرك الأيمن (خفيف / تردد عالٍ)',
        pulseLeft: 'نبضة يسار',
        pulseRight: 'نبضة يمين',
        testBoth: 'اختبار الاهتزاز المزدوج',
        stop: 'إيقاف',
        ledTitle: 'شريط إضاءة RGB (Sony WebHID)',
        ledRequiresHid: 'يتطلب WebHID',
        ledReady: 'WebHID جاهز',
        ledUnsupported: 'غير مدعوم',
        rainbow: 'تدرج لوني',
        off: 'إطفاء',
      },
      audio: {
        title: 'اختبار الصوت والمايكروفون والسماعة',
        desc: 'فحص خرج الصوت الاستيريو للسماعة ومستوى إشارة المايكروفون المباشر',
        micIdle: 'المايك متوقف',
        micActive: 'جاري الاستماع',
        micBlocked: 'تم رفض المايك',
        speakerTitle: 'اختبار نغمة السماعة / الهيدسيت',
        speakerDesc: 'تشغيل نغمة لطيفة بتردد 440Hz / 587Hz لفحص القناة اليسرى واليمنى أو الاستيريو.',
        toneLeft: 'نغمة يسار',
        toneRight: 'نغمة يمين',
        toneStereo: 'اختبار استيريو',
        micTitle: 'مستوى إدخال المايكروفون',
        micLevel: 'إشارة الإدخال',
        startMic: 'بدء فحص المايك',
        stopMic: 'إيقاف المايك',
        micUnsupported: 'التقاط المايكروفون غير متاح في سياق هذا المتصفح.',
        micPermissionDenied: 'تم رفض إذن المايكروفون أو لم يتم العثور على مايك متصل.',
        tonePlayed: 'تم تشغيل نغمة الاختبار ({channel}).',
      },
      fix: {
        sectionTitle: 'التشخيص والإصلاح البرمجي',
        sectionDesc: 'فحص تلقائي لانحراف العصي، إزاحة الزناد، استقرار التحديث، وإصلاحات برمجية بضغطة واحدة',
        rescan: 'إعادة فحص الذراع',
        scanTitle: 'فحص المدخلات والحالة المباشرة',
        scanDesc: 'فحص إزاحة المحاور وتوازن الزناد وتذبذب معدل التحديث وحالة المعايرة',
        healthy: 'سليم',
        attention: 'يتطلب انتباهاً',
        actionsTitle: 'إصلاحات برمجية بضغطة واحدة',
        actionsDesc: 'تعديلات برمجية آمنة داخل المتصفح وإعادة مزامنة حالة HID',
        apply: 'تطبيق',
        autoZeroTitle: 'تصفير مركز العصا وتطبيق نطاق سكون ذكي',
        autoZeroDesc: 'يلتقط انحراف السكون الحالي ويضبط نطاق سكون داخلي مناسب تلقائياً.',
        resetProfilesTitle: 'إعادة ضبط ملفات المعايرة المحفوظة',
        resetProfilesDesc: 'يمسح بيانات المعايرة المخزنة في localStorage لإصلاح أي قيم خاطئة.',
        resyncTitle: 'إعادة المزامنة وتصفير عدادات الإدخال',
        resyncDesc: 'يعيد قراءة بيانات WebHID ويمسح مسار الدائرية ومعدل التحديث وسجل الأزرار.',
        stopRumbleTitle: 'استعادة الإضاءة الافتراضية وإيقاف الاهتزاز العالق',
        stopRumbleDesc: 'يرسل أوامر إيقاف المحركات ويعيد شريط الإضاءة للون السماوي الافتراضي.',
        checkLeftDrift: 'انحراف سكون العصا اليسرى',
        checkRightDrift: 'انحراف سكون العصا اليمنى',
        checkTriggers: 'إزاحة سكون الزنادات (L2 / R2)',
        checkPolling: 'استقرار معدل التحديث والتذبذب',
        checkAuth: 'حالة التحقق من أصالة WebHID',
        checkCalConflict: 'نطاق السكون وحدود المعايرة',
        statusOk: 'سليم',
        statusWarn: 'تحذير',
        statusInfo: 'معلومة',
        msgAutoZeroDone: 'تم تصفير المركز وتطبيق نطاق سكون ذكي بنسبة {dz}%.',
        msgResetDone: 'تم مسح ملفات المعايرة المحفوظة لهذه الذراع.',
        msgResyncDone: 'تمت إعادة مزامنة بيانات HID وتصفير مؤقتات الاختبار.',
        msgStopRumbleDone: 'تم إيقاف الاهتزاز واستعادة الإضاءة السماوية الافتراضية.',
      },
      disclaimer: {
        text: 'تنبيه مهم: أداة gAmepAd ColliTool تقوم بالفحص والمعايرة البرمجية (السوفتوير) فقط، ولا يمكنها إصلاح الأعطال الفيزيائية أو تلف وتآكل قطع الهاردوير الداخلية (مثل تآكل عصا الأنالوج أو تلف الأزرار).',
      },
      calibration: {
        sectionTitle: 'معالج معايرة ذراع التحكم',
        sectionDesc:
          'معايرة موجهة من 4 خطوات لجميع الأذرع بالإضافة إلى أوامر WebHID تجريبية لأذرع DualSense و DualShock 4',
        tabSoftware: 'المعايرة الموجهة (شاملة)',
        tabHardware: 'معايرة العتاد (Sony WebHID)',
        introTitle: 'معايرة ذراع التحكم الموجهة من 4 خطوات',
        introDesc:
          'اتبع 4 خطوات موجهة لتصفير انحراف المركز، ورسم المدى الدائري الكامل 360° للعصي، ومعايرة زنادات L2/R2، وحفظ ملف الدقة الخاص بك.',
        startBtn: 'ابدأ المعايرة',
        cancelBtn: 'إلغاء',
        stepOf: 'الخطوة {step} من 4',
        safetyBadge: 'تنبيه أمان المعايرة',
        safetyTitle: 'قبل أن تبدأ',
        safetyWarning:
          'تحذير مهم: لا تقم بفصل كابل الـ USB أو إغلاق الصفحة أو التوقف في منتصف العملية أثناء المعايرة. أبقِ يد التحكم ثابتة.',
        safetyContinue: 'أفهم ذلك، ابدأ الآن',
        step1: 'ضبط المركز',
        step2: 'مدى العصي',
        step3: 'الزنادات (L2/R2)',
        step4: 'تطبيق وحفظ',
        step1Title: 'الخطوة 1: وضع السكون والمركز المحايد',
        step1Desc:
          'ضع ذراع التحكم على سطح مستوٍ ولا تلمس العصي أو الزنادات أثناء التقاط نقطة المركز المحايدة.',
        samplingCenter: 'جاري قياس نقطة المركز...',
        centerCaptured: 'تم التقاط وتثبيت نقطة المركز بنجاح!',
        resampleCenter: 'إعادة قياس المركز',
        nextStep: 'الخطوة التالية ←',
        prevStep: '→ السابق',
        step2Title: 'الخطوة 2: المدى الكامل للعصا اليسرى واليمنى',
        step2Desc:
          'أدر كلتا العصيين ببطء من 3 إلى 5 دورات كاملة بمحاذاة الحافة الدائرية الخارجية لرسم المدى الأقصى والدائرية.',
        nextToTriggers: 'التالي: الزنادات ←',
        step3Title: 'الخطوة 3: معايرة الزنادات (L2 / R2)',
        step3Desc:
          'اضغط زنادَي L2 و R2 للأسفل بالكامل بسلاسة ثم أفلتهم لمعايرة مدى الحركة من 0 إلى 100%.',
        applySaveBtn: 'تطبيق وحفظ المعايرة',
        innerDz: 'نطاق السكون الداخلي',
        outerThreshold: 'سقف التشبع الخارجي',
        resetProfile: 'استعادة الافتراضي',
        profileReset: 'تمت إعادة ضبط ملف المعايرة إلى الإعدادات الافتراضية.',
        completeTitle: 'تمت المعايرة بنجاح!',
        completeDesc:
          'تم حفظ نقطة المركز ومدى العصي ونطاق السكون وحدود الزنادات محلياً في متصفحك.',
        driftImprovement: 'تحسّن انحراف السكون',
        triggerRange: 'مدى الزناد المُعايَر',
        doneBtn: 'تم',
        restartBtn: 'إعادة المعايرة',
        hwWriteCenter: 'حفظ المركز في ذاكرة Sony NVRAM',
        compareTitle: 'مقارنة قبل وبعد المعايرة',
        noProfile: 'افتراضي',
        activeProfile: 'مُعايَر',
        beforeRaw: 'قبل (خام)',
        afterCal: 'بعد (مُعايَر)',
        hwWarnTitle: 'تحذير أمان — معايرة الذاكرة الدائمة للعتاد (NVRAM)',
        hwWarnBody:
          'تقوم معايرة العتاد بإرسال تقارير مباشرة إلى ذاكرة DualShock 4 أو DualSense عبر كابل USB. أبقِ الذراع ثابتاً عند معايرة المركز وتجنب فصل الكابل أثناء الكتابة. قد ترفض التحديثات الحديثة أو اتصال البلوتوث هذه الأوامر بأمان.',
        hwInspectTitle: '1. فحص تقرير المعايرة المخزن',
        hwInspectDesc: 'قراءة تقرير WebHID رقم 0x05 (بيانات معايرة المصنع) بوضع القراءة الآمنة فقط.',
        hwReadBtn: 'قراءة تقرير المعايرة',
        hwWaiting: 'بانتظار توصيل ذراع Sony عبر WebHID...',
        hwHooksTitle: '2. أوامر معايرة المركز والمدى (USB)',
        hwHooksDesc: 'إرسال تقارير معايرة NVRAM لأذرع Sony (0x08 / 0x80) مع معالجة آمنة في حال الرفض.',
        hwConfirm: 'أفهم أن هذا الإجراء يرسل أمر معايرة عتادية إلى ذاكرة الذراع عبر USB.',
        hwCenterBtn: 'معايرة مركز العصي (NVRAM)',
        hwRangeStartBtn: 'بدء معايرة المدى العتادية',
        hwRangeSaveBtn: 'اعتماد وحفظ مدى العتاد',
        hwNeedSonyUsb: 'يرجى توصيل ذراع Sony DualShock 4 أو DualSense عبر WebHID بكابل USB أولاً.',
        hwSuccess: 'تم قبول أمر المعايرة من الذراع بنجاح.',
        hwRejected: 'رفضت الذراع أمر المعايرة العتادية (حماية الفيرموير أو وضع البلوتوث).',
      },
      footer: {
        note: 'أداة ويب نقية لفحص ومعايرة أذرع التحكم',
        support: 'دعم',
      },
      donate: {
        title: 'دعم تطوير الأداة',
        thankYou:
          'شكراً لاستخدامك gAmepAd ColliTool! إذا ساعدتك هذه الأداة في فحص ذراع التحكم أو معايرتها، يمكنك دعم التطوير المستمر عبر عملة BNB.',
        addressLabel: 'عنوان محفظة BNB (شبكة BEP-20)',
        copy: 'نسخ العنوان',
        copied: 'تم النسخ!',
      },
      faq: {
        title: 'الأسئلة الشائعة',
        subtitle: 'إجابات سريعة حول التحقق من الأصالة، اتصال USB مقابل البلوتوث، والخصوصية',
        q1: 'كيف يعرف فحص الأصالة أن ذراع التحكم أصلية؟',
        a1: 'يجمع الفحص بين مطابقة معرّفات الشركة والمنتج الرسمية (VID/PID)، وفحص بنية واصف تقارير WebHID، والتحقق من استجابة مستشعرات الجيروسكوب واللمس وتقارير العتاد الداخلية لتمييز القطع الأصلية عن المقلّدة.',
        q2: 'لماذا أحتاج كابل USB بدلاً من البلوتوث لبعض المزايا؟',
        a2: 'اتصال USB السلكي يتيح قراءة تقارير WebHID الكاملة لاستخراج إصدار النظام الثابت (Firmware)، رقم اللوحة، الرقم التسلسلي/MAC، وتاريخ التصنيع، بالإضافة إلى معايرة الذاكرة الداخلية، بينما يقيّد البلوتوث بعض هذه التقارير.',
        q3: 'ما هي المتصفحات المدعومة؟',
        a3: 'متصفحات سطح المكتب المبنية على Chromium مثل Google Chrome و Microsoft Edge و Brave تدعم كلاً من Gamepad API و WebHID API للفحص العميق الكامل. بينما يدعم Firefox و Safari اختبارات Gamepad API القياسية فقط.',
        q4: 'هل معايرة العتاد آمنة على ذراع التحكم؟',
        a4: 'المعايرة البرمجية آمنة تماماً ولا تعدّل على الذراع بل تُحفظ في المتصفح فقط. أما معايرة العتاد عبر WebHID لأذرع Sony فتُرسل أوامر NVRAM عبر USB — احرص دائماً على ثبات كابل USB وعدم فصله أثناء الكتابة.',
        q5: 'هل يتم إرسال بيانات ذراع التحكم إلى أي خادم خارجي؟',
        a5: 'مطلقاً. جميع القياسات وتحليل حزم WebHID وفحوصات الأصالة وملفات المعايرة تعمل محلياً 100% داخل متصفحك دون رفع أي بيانات أو تتبع.',
      },
    },
  };

  class I18nManager {
    constructor() {
      this.lang = safeGetStorage('padpulse_lang', 'en') === 'ar' ? 'ar' : 'en';
      this.listeners = new Set();
    }

    getLang() {
      return this.lang;
    }

    setLang(lang) {
      this.lang = lang === 'ar' ? 'ar' : 'en';
      safeSetStorage('padpulse_lang', this.lang);
      this.applyToDOM();
      this.listeners.forEach((cb) => cb(this.lang));
    }

    toggle() {
      this.setLang(this.lang === 'en' ? 'ar' : 'en');
    }

    onChange(cb) {
      this.listeners.add(cb);
    }

    t(key) {
      const parts = key.split('.');
      let cur = TRANSLATIONS[this.lang];
      for (const p of parts) {
        if (cur && Object.prototype.hasOwnProperty.call(cur, p)) {
          cur = cur[p];
        } else {
          cur = undefined;
          break;
        }
      }
      if (typeof cur === 'string') return cur;

      let fb = TRANSLATIONS.en;
      for (const p of parts) {
        fb = fb?.[p];
      }
      return typeof fb === 'string' ? fb : key;
    }

    applyToDOM() {
      const html = document.documentElement;
      html.lang = this.lang;
      html.dir = this.lang === 'ar' ? 'rtl' : 'ltr';

      document.querySelectorAll('[data-i18n]').forEach((el) => {
        const key = el.getAttribute('data-i18n');
        if (key) el.textContent = this.t(key);
      });

      document.querySelectorAll('[data-i18n-title]').forEach((el) => {
        const key = el.getAttribute('data-i18n-title');
        if (key) {
          const text = this.t(key);
          el.setAttribute('title', text);
          if (el.hasAttribute('aria-label')) {
            el.setAttribute('aria-label', text);
          }
        }
      });

      const cornerBadge = document.getElementById('langCornerBadge');
      if (cornerBadge) {
        cornerBadge.textContent = this.lang.toUpperCase();
      }
    }
  }

  PadPulse.safeGetStorage = safeGetStorage;
  PadPulse.safeSetStorage = safeSetStorage;
  PadPulse.TRANSLATIONS = TRANSLATIONS;
  PadPulse.i18n = new I18nManager();
})(window.PadPulse = window.PadPulse || {});
