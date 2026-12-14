import React, { useCallback, useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { isValidAdminPin, normalizePinForAppsScript } from '../lib/gasSync';

interface GlassyPinLoginCardProps {
  onUnlockSuccess: (pin: string) => void;
  onClose: () => void;
}

type PinPhase = 'idle' | 'verifying' | 'morph' | 'collapse' | 'verified' | 'error';
type BtnMode = 'disabled' | 'ready' | 'verifying' | 'verified' | 'error';

const WRONG_SAMPLE = ['1', '2', '3', '4'];

interface Coord {
  x: number;
  y: number;
}

function formatNowHHMM(): string {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function GlassyPinLoginCard({ onUnlockSuccess, onClose }: GlassyPinLoginCardProps) {
  const [digits, setDigits] = useState<string[]>(['', '', '', '']);
  const [activeIndex, setActiveIndex] = useState<number>(0);
  const [phase, setPhase] = useState<PinPhase>('idle');
  const [btnMode, setBtnMode] = useState<BtnMode>('disabled');
  const [shakeTick, setShakeTick] = useState<number>(0);
  const [glowMode, setGlowMode] = useState<'none' | 'bottom' | 'top'>('none');
  const [xVisible, setXVisible] = useState<boolean>(false);
  const [xDrawn, setXDrawn] = useState<boolean>(false);
  const [squircleShow, setSquircleShow] = useState<boolean>(false);
  const [squircleCheck, setSquircleCheck] = useState<boolean>(false);
  const [squircleFlyUp, setSquircleFlyUp] = useState<boolean>(false);
  const [trustedTime, setTrustedTime] = useState<string>('--:--');
  const [countdownSec, setCountdownSec] = useState<number>(25);
  const [toastMsg, setToastMsg] = useState<string>('');
  const [toastVisible, setToastVisible] = useState<boolean>(false);
  const [verifiedPin, setVerifiedPin] = useState<string>('666666');

  const [stageDims, setStageDims] = useState<{
    w: number;
    h: number;
    tileW: number;
    tileH: number;
    rowCoords: Coord[];
    gridCoords: Coord[];
    centerCoord: Coord;
    diagLen: number;
  }>({
    w: 376,
    h: 158,
    tileW: 62,
    tileH: 66,
    rowCoords: [
      { x: 43, y: 46 },
      { x: 119, y: 46 },
      { x: 195, y: 46 },
      { x: 271, y: 46 },
    ],
    gridCoords: [
      { x: 113, y: 5 },
      { x: 201, y: 5 },
      { x: 113, y: 87 },
      { x: 201, y: 87 },
    ],
    centerCoord: { x: 157, y: 46 },
    diagLen: 122,
  });

  const stageRef = useRef<HTMLDivElement | null>(null);
  const inputRefs = useRef<(HTMLInputElement | null)[]>([null, null, null, null]);
  const digitsRef = useRef<string[]>(['', '', '', '']);
  const activeIndexRef = useRef<number>(0);
  const phaseRef = useRef<PinPhase>('idle');
  const verifyTriggeredRef = useRef<boolean>(false);
  const lastHandledByKeydownRef = useRef<number>(0);
  const timersRef = useRef<number[]>([]);
  const toastTimerRef = useRef<number | null>(null);

  const schedule = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms);
    timersRef.current.push(id);
    return id;
  }, []);

  const clearAllTimers = useCallback(() => {
    while (timersRef.current.length > 0) {
      const id = timersRef.current.pop();
      if (id !== undefined) window.clearTimeout(id);
    }
  }, []);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setToastVisible(true);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToastVisible(false);
    }, 2800);
  }, []);

  const computeLayout = useCallback(() => {
    const el = stageRef.current;
    const w = el?.clientWidth || 320;
    const h = el?.clientHeight || 158;

    const gapRow = Math.min(14, Math.max(8, Math.floor((w - 220) / 3)));
    const tileW = Math.min(62, Math.max(48, Math.floor((w - gapRow * 3) / 4)));
    const tileH = Math.round(tileW * 1.07);

    const totalRowW = tileW * 4 + gapRow * 3;
    const startX = (w - totalRowW) / 2;
    const rowY = (h - tileH) / 2;

    const rowCoords: Coord[] = [0, 1, 2, 3].map((i) => ({
      x: startX + i * (tileW + gapRow),
      y: rowY,
    }));

    const gapGridX = Math.max(18, Math.round(tileW * 0.42));
    const gapGridY = Math.max(14, Math.round(tileH * 0.24));
    const totalGridW = tileW * 2 + gapGridX;
    const totalGridH = tileH * 2 + gapGridY;
    const gStartX = (w - totalGridW) / 2;
    const gStartY = (h - totalGridH) / 2;

    const gridCoords: Coord[] = [
      { x: gStartX, y: gStartY },
      { x: gStartX + tileW + gapGridX, y: gStartY },
      { x: gStartX, y: gStartY + tileH + gapGridY },
      { x: gStartX + tileW + gapGridX, y: gStartY + tileH + gapGridY },
    ];

    const centerCoord: Coord = {
      x: (w - tileW) / 2,
      y: (h - tileH) / 2,
    };

    const diagLen =
      Math.hypot(
        gridCoords[3].x + tileW / 2 - (gridCoords[0].x + tileW / 2),
        gridCoords[3].y + tileH / 2 - (gridCoords[0].y + tileH / 2)
      ) + 2;

    setStageDims({
      w,
      h,
      tileW,
      tileH,
      rowCoords,
      gridCoords,
      centerCoord,
      diagLen,
    });
  }, []);

  useEffect(() => {
    computeLayout();
    const el = stageRef.current;
    if (!el) return;
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(() => computeLayout());
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', computeLayout);
    return () => window.removeEventListener('resize', computeLayout);
  }, [computeLayout]);

  useEffect(() => {
    if (countdownSec <= 0) return;
    const id = window.setInterval(() => {
      setCountdownSec((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [countdownSec]);

  const focusTile = useCallback((index: number) => {
    const clamped = Math.max(0, Math.min(3, index));
    activeIndexRef.current = clamped;
    setActiveIndex(clamped);
    if (phaseRef.current === 'idle') {
      inputRefs.current[clamped]?.focus({ preventScroll: true });
    }
  }, []);

  const updateDigitsState = useCallback((next: string[]) => {
    digitsRef.current = next;
    setDigits(next);
    if (phaseRef.current === 'idle') {
      const complete = next.every((d) => /^[0-9]$/.test(d));
      setBtnMode(complete ? 'ready' : 'disabled');
    }
  }, []);

  const resetAll = useCallback(
    (shouldFocus = true) => {
      clearAllTimers();
      digitsRef.current = ['', '', '', ''];
      activeIndexRef.current = 0;
      phaseRef.current = 'idle';
      verifyTriggeredRef.current = false;

      setDigits(['', '', '', '']);
      setActiveIndex(0);
      setPhase('idle');
      setBtnMode('disabled');
      setGlowMode('none');
      setXVisible(false);
      setXDrawn(false);
      setSquircleShow(false);
      setSquircleCheck(false);
      setSquircleFlyUp(false);
      setCountdownSec(25);

      if (shouldFocus) {
        window.setTimeout(() => {
          inputRefs.current[0]?.focus({ preventScroll: true });
        }, 40);
      }
    },
    [clearAllTimers]
  );

  const recoverFromErrorIfNeeded = useCallback(() => {
    if (phaseRef.current === 'error') {
      clearAllTimers();
      digitsRef.current = ['', '', '', ''];
      activeIndexRef.current = 0;
      phaseRef.current = 'idle';
      verifyTriggeredRef.current = false;
      setDigits(['', '', '', '']);
      setActiveIndex(0);
      setPhase('idle');
      setBtnMode('disabled');
    }
  }, [clearAllTimers]);

  const runSuccessChoreography = useCallback(
    (normalizedPin: string) => {
      setVerifiedPin(normalizedPin);
      phaseRef.current = 'verifying';
      setPhase('verifying');
      setGlowMode('bottom');
      setBtnMode('verifying');

      // Tahap 2: morph (~850 ms) -> Terverifikasi + SVG X-connector
      schedule(() => {
        phaseRef.current = 'morph';
        setPhase('morph');
        setBtnMode('verified');
        setXVisible(true);
        window.requestAnimationFrame(() => {
          setXDrawn(true);
        });
      }, 850);

      // Tahap 3: collapse (~1650 ms) -> fade X, collapse tiles, emerald squircle
      schedule(() => {
        phaseRef.current = 'collapse';
        setPhase('collapse');
        setXVisible(false);
        setSquircleShow(true);
      }, 1650);

      // Tahap 4: checkmark draw (~2050 ms)
      schedule(() => {
        setSquircleCheck(true);
      }, 2050);

      // Tahap 5: verified (~2850 ms) -> crossfade to Akses Admin Terverifikasi
      schedule(() => {
        phaseRef.current = 'verified';
        setPhase('verified');
        setTrustedTime(formatNowHHMM());
        setGlowMode('top');
        setSquircleFlyUp(true);
      }, 2850);
    },
    [schedule]
  );

  const runErrorChoreography = useCallback(() => {
    phaseRef.current = 'verifying';
    setPhase('verifying');
    setBtnMode('verifying');

    schedule(() => {
      phaseRef.current = 'error';
      setPhase('error');
      setShakeTick((n) => n + 1);
      setBtnMode('error');
    }, 450);

    schedule(() => {
      if (phaseRef.current !== 'error') return;
      clearAllTimers();
      digitsRef.current = ['', '', '', ''];
      activeIndexRef.current = 0;
      phaseRef.current = 'idle';
      verifyTriggeredRef.current = false;
      setDigits(['', '', '', '']);
      setActiveIndex(0);
      setPhase('idle');
      setBtnMode('disabled');
      window.setTimeout(() => {
        inputRefs.current[0]?.focus({ preventScroll: true });
      }, 30);
    }, 1550);
  }, [schedule, clearAllTimers]);

  const verifyPin = useCallback(
    (pinSnapshot: string) => {
      if (verifyTriggeredRef.current) return;
      verifyTriggeredRef.current = true;
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      if (isValidAdminPin(pinSnapshot)) {
        runSuccessChoreography(normalizePinForAppsScript(pinSnapshot));
      } else {
        runErrorChoreography();
      }
    },
    [runSuccessChoreography, runErrorChoreography]
  );

  const checkAndSubmit = useCallback(() => {
    if (verifyTriggeredRef.current || phaseRef.current !== 'idle') return;
    const curr = digitsRef.current;
    if (!curr.every((d) => /^[0-9]$/.test(d))) return;
    verifyPin(curr.join(''));
  }, [verifyPin]);

  const applyDigitAt = useCallback(
    (index: number, char: string) => {
      if (!/^[0-9]$/.test(char)) return;
      const next = [...digitsRef.current];
      next[index] = char;
      updateDigitsState(next);

      if (index < 3) {
        focusTile(index + 1);
      } else {
        activeIndexRef.current = 3;
        setActiveIndex(3);
      }

      if (next.every((d) => /^[0-9]$/.test(d))) {
        verifyPin(next.join(''));
      }
    },
    [updateDigitsState, focusTile, verifyPin]
  );

  const handlePasteText = useCallback(
    (rawText: string) => {
      const cleaned = String(rawText || '').replace(/\D/g, '').slice(0, 4);
      if (!cleaned) return;
      recoverFromErrorIfNeeded();
      if (phaseRef.current !== 'idle' || verifyTriggeredRef.current) return;

      const next = ['', '', '', ''];
      for (let i = 0; i < cleaned.length; i++) {
        next[i] = cleaned[i];
      }
      const nextActive = Math.min(3, cleaned.length);
      activeIndexRef.current = nextActive;
      setActiveIndex(nextActive);
      updateDigitsState(next);

      if (cleaned.length === 4) {
        verifyPin(next.join(''));
      } else {
        focusTile(nextActive);
      }
    },
    [recoverFromErrorIfNeeded, updateDigitsState, verifyPin, focusTile]
  );

  // Initial focus + cleanup
  useEffect(() => {
    const id = window.setTimeout(() => {
      inputRefs.current[0]?.focus({ preventScroll: true });
    }, 60);
    return () => {
      window.clearTimeout(id);
      clearAllTimers();
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, [clearAllTimers]);

  // Global keydown so user can type immediately without clicking a box first
  useEffect(() => {
    const onGlobalKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const activeEl = document.activeElement;
      if (inputRefs.current.includes(activeEl as HTMLInputElement)) return;
      if (activeEl && ['BUTTON', 'A'].includes(activeEl.tagName) && e.key === 'Enter') {
        return;
      }

      if (phaseRef.current === 'error' && /^[0-9]$/.test(e.key)) {
        e.preventDefault();
        lastHandledByKeydownRef.current = Date.now();
        recoverFromErrorIfNeeded();
        applyDigitAt(0, e.key);
        return;
      }

      if (phaseRef.current !== 'idle' || verifyTriggeredRef.current) return;

      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        lastHandledByKeydownRef.current = Date.now();
        applyDigitAt(activeIndexRef.current, e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        lastHandledByKeydownRef.current = Date.now();
        const curr = [...digitsRef.current];
        const idx = activeIndexRef.current;
        if (curr[idx] !== '') {
          curr[idx] = '';
          updateDigitsState(curr);
          focusTile(idx);
        } else if (idx > 0) {
          curr[idx - 1] = '';
          updateDigitsState(curr);
          focusTile(idx - 1);
        }
      }
    };

    document.addEventListener('keydown', onGlobalKeyDown);
    return () => document.removeEventListener('keydown', onGlobalKeyDown);
  }, [applyDigitAt, focusTile, recoverFromErrorIfNeeded, updateDigitsState]);

  const handleTryWrongDemo = () => {
    resetAll(false);
    WRONG_SAMPLE.forEach((char, idx) => {
      schedule(() => {
        const next = [...digitsRef.current];
        next[idx] = char;
        activeIndexRef.current = idx;
        setActiveIndex(idx);
        updateDigitsState(next);
        if (idx === 3) {
          schedule(() => {
            verifyPin(next.join(''));
          }, 220);
        }
      }, 160 + idx * 190);
    });
  };

  const isLocked = phase !== 'idle';
  const showFocusRing = phase === 'idle';
  const isGrid2x2 = phase === 'verifying' || phase === 'morph';
  const isCollapse = phase === 'collapse' || phase === 'verified';

  const getTileTransform = (i: number): string => {
    if (isCollapse) {
      return `translate3d(${stageDims.centerCoord.x}px, ${stageDims.centerCoord.y}px, 0) scale(0.32)`;
    }
    if (isGrid2x2) {
      const p = stageDims.gridCoords[i];
      return `translate3d(${p.x}px, ${p.y}px, 0) scale(1)`;
    }
    const p = stageDims.rowCoords[i];
    return `translate3d(${p.x}px, ${p.y}px, 0) scale(1)`;
  };

  const focusCoord = stageDims.rowCoords[Math.max(0, Math.min(3, activeIndex))] || { x: 0, y: 0 };
  const cx = (idx: number) => stageDims.gridCoords[idx].x + stageDims.tileW / 2;
  const cy = (idx: number) => stageDims.gridCoords[idx].y + stageDims.tileH / 2;

  return (
    <div className="gp15-overlay no-print" role="dialog" aria-modal="true" aria-labelledby="gp15-login-title">
      {/* Atmospheric dark interior backdrop */}
      <div className="gp15-scene-bg" aria-hidden="true" onClick={onClose}>
        <div className="gp15-arch-panel gp15-arch-wall-left" />
        <div className="gp15-arch-panel gp15-arch-tv" />
        <div className="gp15-arch-panel gp15-arch-cabinet" />
        <div className="gp15-bokeh-orb gp15-bokeh-warm" />
        <div className="gp15-bokeh-orb gp15-bokeh-cool" />
      </div>
      <div className="gp15-film-grain" aria-hidden="true" />

      <div className="gp15-stage" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
        <header className="gp15-brand-header">
          <h1>Admin Access</h1>
          <p>Frosted Security &middot; V15</p>
        </header>

        <section
          className={`gp15-glass-card ${
            glowMode === 'bottom' ? 'glow-bottom' : glowMode === 'top' ? 'glow-top' : ''
          }`}
          aria-live="polite"
        >
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal login"
            className="gp15-close-btn"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="gp15-emerald-glow" aria-hidden="true" />

          <div className="gp15-card-inner">
            {/* Shared top badge slot */}
            <div className="gp15-badge-slot">
              <div
                className={`gp15-shield-badge ${phase === 'verified' ? 'hidden' : ''}`}
                aria-hidden="true"
              >
                <svg
                  width="24"
                  height="24"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M12 2.5 5 5.5v5.5c0 4.8 3.1 9.1 7 10.5 3.9-1.4 7-5.7 7-10.5V5.5l-7-3z" />
                  <rect x="9.5" y="11" width="5" height="4" rx="1" />
                  <path d="M10.5 11V9.5a1.5 1.5 0 0 1 3 0V11" />
                </svg>
              </div>

              <div
                className={`gp15-verified-top-badge ${phase === 'verified' ? 'arrived' : ''}`}
                aria-hidden="true"
              >
                <svg width="26" height="26" viewBox="0 0 28 28">
                  <path className="gp15-check-path" d="M6.5 14.8l5 5L21.5 8.8" />
                </svg>
              </div>
            </div>

            <div className="gp15-card-views">
              {/* PHASE: idle / verifying / morph / collapse / error */}
              <div className={`gp15-phase-view gp15-phase-input ${phase === 'verified' ? 'exiting' : ''}`}>
                <h2 id="gp15-login-title" className="gp15-card-title">
                  Login Admin
                </h2>
                <p className="gp15-card-subtitle">Masukkan 4 digit PIN untuk masuk</p>

                <div
                  ref={stageRef}
                  className={`gp15-otp-stage ${isGrid2x2 ? 'grid-2x2' : ''} ${
                    isCollapse ? 'collapse' : ''
                  } ${phase === 'error' ? 'error' : ''}`}
                  style={
                    {
                      '--tile-w': `${stageDims.tileW}px`,
                      '--tile-h': `${stageDims.tileH}px`,
                    } as React.CSSProperties
                  }
                >
                  <div
                    key={shakeTick > 0 && phase === 'error' ? `shake-${shakeTick}` : 'static'}
                    className={`gp15-otp-tiles-wrap ${phase === 'error' ? 'shake' : ''}`}
                  >
                    {/* Diagonal SVG X-connector behind the 4 tiles in 2x2 mode */}
                    <svg
                      className={`gp15-x-connector ${xVisible ? 'visible' : ''} ${xDrawn ? 'draw' : ''}`}
                      viewBox={`0 0 ${stageDims.w} ${stageDims.h}`}
                      aria-hidden="true"
                    >
                      <line
                        className="gp15-x-line"
                        x1={cx(0)}
                        y1={cy(0)}
                        x2={cx(3)}
                        y2={cy(3)}
                        style={{
                          strokeDasharray: `${stageDims.diagLen}`,
                          strokeDashoffset: xDrawn ? '0' : `${stageDims.diagLen}`,
                        }}
                      />
                      <line
                        className="gp15-x-line"
                        x1={cx(1)}
                        y1={cy(1)}
                        x2={cx(2)}
                        y2={cy(2)}
                        style={{
                          strokeDasharray: `${stageDims.diagLen}`,
                          strokeDashoffset: xDrawn ? '0' : `${stageDims.diagLen}`,
                        }}
                      />
                      {[0, 1, 2, 3].map((idx) => (
                        <circle
                          key={idx}
                          className="gp15-x-node"
                          r="3.5"
                          cx={cx(idx)}
                          cy={cy(idx)}
                        />
                      ))}
                    </svg>

                    {/* 4 independent numeric inputs inside glass tiles */}
                    {[0, 1, 2, 3].map((i) => (
                      <div
                        key={i}
                        className={`gp15-otp-tile ${digits[i] !== '' ? 'filled' : ''}`}
                        style={{ transform: getTileTransform(i) }}
                      >
                        <input
                          ref={(el) => {
                            inputRefs.current[i] = el;
                          }}
                          className="gp15-otp-input"
                          type="text"
                          inputMode="numeric"
                          pattern="[0-9]*"
                          autoComplete={i === 0 ? 'one-time-code' : 'off'}
                          spellCheck={false}
                          maxLength={2}
                          readOnly={isLocked}
                          value={digits[i]}
                          aria-label={`Digit PIN ke-${i + 1}`}
                          onFocus={() => {
                            if (phaseRef.current === 'idle') {
                              activeIndexRef.current = i;
                              setActiveIndex(i);
                            }
                          }}
                          onClick={() => {
                            if (phaseRef.current === 'error') {
                              recoverFromErrorIfNeeded();
                              focusTile(0);
                            } else if (phaseRef.current === 'idle') {
                              focusTile(i);
                            }
                          }}
                          onKeyDown={(e) => {
                            if (e.ctrlKey || e.metaKey || e.altKey) return;

                            if (phaseRef.current === 'error' && /^[0-9]$/.test(e.key)) {
                              e.preventDefault();
                              lastHandledByKeydownRef.current = Date.now();
                              recoverFromErrorIfNeeded();
                              applyDigitAt(0, e.key);
                              return;
                            }

                            if (phaseRef.current !== 'idle' || verifyTriggeredRef.current) return;

                            if (/^[0-9]$/.test(e.key)) {
                              e.preventDefault();
                              lastHandledByKeydownRef.current = Date.now();
                              applyDigitAt(i, e.key);
                            } else if (e.key === 'Backspace') {
                              e.preventDefault();
                              lastHandledByKeydownRef.current = Date.now();
                              const curr = [...digitsRef.current];
                              if (curr[i] !== '') {
                                curr[i] = '';
                                updateDigitsState(curr);
                                focusTile(i);
                              } else if (i > 0) {
                                curr[i - 1] = '';
                                updateDigitsState(curr);
                                focusTile(i - 1);
                              }
                            } else if (e.key === 'Delete') {
                              e.preventDefault();
                              lastHandledByKeydownRef.current = Date.now();
                              const curr = [...digitsRef.current];
                              curr[i] = '';
                              updateDigitsState(curr);
                              focusTile(i);
                            } else if (e.key === 'ArrowLeft') {
                              e.preventDefault();
                              focusTile(Math.max(0, i - 1));
                            } else if (e.key === 'ArrowRight') {
                              e.preventDefault();
                              focusTile(Math.min(3, i + 1));
                            } else if (e.key === 'Enter') {
                              e.preventDefault();
                              checkAndSubmit();
                            }
                          }}
                          onChange={(e) => {
                            if (Date.now() - lastHandledByKeydownRef.current < 80) return;
                            if (phaseRef.current === 'error') {
                              recoverFromErrorIfNeeded();
                            }
                            if (phaseRef.current !== 'idle' || verifyTriggeredRef.current) return;

                            const raw = e.target.value.replace(/\D/g, '');
                            if (raw.length === 0) {
                              const curr = [...digitsRef.current];
                              curr[i] = '';
                              updateDigitsState(curr);
                              return;
                            }
                            applyDigitAt(i, raw.charAt(raw.length - 1));
                          }}
                          onPaste={(e) => {
                            e.preventDefault();
                            handlePasteText(e.clipboardData.getData('text'));
                          }}
                        />
                      </div>
                    ))}

                    {/* Glowing sliding focus ring */}
                    <div
                      className={`gp15-focus-ring ${showFocusRing ? '' : 'hidden'}`}
                      style={{
                        transform: `translate3d(${focusCoord.x}px, ${focusCoord.y}px, 0)`,
                      }}
                      aria-hidden="true"
                    >
                      <div
                        className={`gp15-focus-caret ${
                          digits[Math.max(0, Math.min(3, activeIndex))] !== '' ? 'hidden' : ''
                        }`}
                      />
                    </div>

                    {/* Emerald glass squircle checkmark */}
                    <div
                      className={`gp15-squircle-wrap ${squircleShow ? 'show' : ''} ${
                        squircleCheck ? 'draw-check' : ''
                      } ${squircleFlyUp ? 'fly-up' : ''}`}
                      aria-hidden="true"
                    >
                      <div className="gp15-squircle-halo" />
                      <div className="gp15-squircle-badge">
                        <svg width="36" height="36" viewBox="0 0 28 28">
                          <path className="gp15-check-path" d="M6.5 14.8l5 5L21.5 8.8" />
                        </svg>
                      </div>
                    </div>
                  </div>
                </div>

                <div
                  className={`gp15-error-msg ${phase === 'error' ? 'visible' : ''}`}
                  role="alert"
                >
                  PIN admin salah. Silakan coba lagi.
                </div>

                <button
                  type="button"
                  disabled={btnMode !== 'ready'}
                  onClick={checkAndSubmit}
                  className={`gp15-btn-primary ${
                    btnMode === 'ready'
                      ? 'ready'
                      : btnMode === 'verifying'
                        ? 'verifying'
                        : btnMode === 'verified'
                          ? 'verified'
                          : btnMode === 'error'
                            ? 'invalid'
                            : ''
                  }`}
                >
                  {btnMode === 'verifying' && (
                    <>
                      <span className="gp15-spinner" aria-hidden="true" />
                      <span>Memverifikasi...</span>
                    </>
                  )}
                  {btnMode === 'verified' && (
                    <>
                      <svg
                        width="15"
                        height="15"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.6"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <path d="M5 13l4 4L19 7" />
                      </svg>
                      <span>Terverifikasi</span>
                    </>
                  )}
                  {btnMode === 'error' && (
                    <>
                      <svg
                        width="15"
                        height="15"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.6"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <path d="M18 6L6 18M6 6l12 12" />
                      </svg>
                      <span>PIN salah</span>
                    </>
                  )}
                  {(btnMode === 'disabled' || btnMode === 'ready') && <span>Verifikasi PIN</span>}
                </button>

                <div className="gp15-resend-row">
                  <span>Lupa PIN? &bull;</span>
                  <button
                    type="button"
                    disabled={countdownSec > 0}
                    onClick={() => {
                      if (countdownSec > 0) return;
                      setCountdownSec(25);
                      showToast('Hubungi HSE / FMSGA Admin untuk bantuan reset PIN');
                    }}
                    className={`gp15-resend-btn ${countdownSec === 0 ? 'enabled' : ''}`}
                  >
                    {countdownSec > 0
                      ? `Kirim ulang dalam 0:${String(countdownSec).padStart(2, '0')}`
                      : 'Kirim ulang'}
                  </button>
                </div>
              </div>

              {/* PHASE: verified */}
              <div
                className={`gp15-phase-view gp15-phase-verified ${
                  phase === 'verified' ? 'active' : ''
                }`}
              >
                <h2 className="gp15-card-title">Akses Admin Terverifikasi</h2>
                <p className="gp15-card-subtitle">
                  PIN admin valid dan sesi ini sekarang dipercaya. Selamat datang kembali.
                </p>

                <div className="gp15-summary-stack">
                  <div className="gp15-summary-item">
                    <div className="gp15-summary-icon" aria-hidden="true">
                      <svg
                        width="17"
                        height="17"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.9"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M12 2.5 5 5.5v5.5c0 4.8 3.1 9.1 7 10.5 3.9-1.4 7-5.7 7-10.5V5.5l-7-3z" />
                        <circle cx="12" cy="10" r="2.2" />
                        <path d="M8.8 15.6c.7-1.4 1.9-2.1 3.2-2.1s2.5.7 3.2 2.1" />
                      </svg>
                    </div>
                    <div className="gp15-summary-text">
                      <span className="gp15-summary-title">Akses terkonfirmasi</span>
                      <span className="gp15-summary-desc">Sesi administrator aktif</span>
                    </div>
                  </div>

                  <div className="gp15-summary-item">
                    <div className="gp15-summary-icon emerald" aria-hidden="true">
                      <svg
                        width="17"
                        height="17"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.9"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                        <path d="M9 12l2 2 4-4" />
                      </svg>
                    </div>
                    <div className="gp15-summary-text">
                      <span className="gp15-summary-title">Perangkat dipercaya</span>
                      <span className="gp15-summary-desc">
                        Terverifikasi pukul {trustedTime} &bull; Berlaku 30 hari
                      </span>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onUnlockSuccess(verifiedPin)}
                  className="gp15-btn-continue"
                >
                  <span>Lanjutkan ke Dashboard</span>
                  <span className="gp15-arrow" aria-hidden="true">
                    &rarr;
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => resetAll(true)}
                  className="gp15-btn-lock-link"
                >
                  <svg
                    width="13"
                    height="13"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                    <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                  </svg>
                  <span>Kunci / Keluar</span>
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Floating Toolbar (Coba salah & Ulangi) */}
        <nav className="gp15-demo-toolbar" aria-label="Kontrol pengujian">
          <button type="button" onClick={handleTryWrongDemo} className="gp15-toolbar-btn">
            Coba salah
          </button>
          <div className="gp15-toolbar-divider" aria-hidden="true" />
          <button type="button" onClick={() => resetAll(true)} className="gp15-toolbar-btn">
            <svg
              width="12"
              height="12"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M21 12a9 9 0 1 1-2.64-6.36" />
              <polyline points="21 3 21 9 15 9" />
            </svg>
            <span>Ulangi</span>
          </button>
        </nav>
      </div>

      <div className={`gp15-toast ${toastVisible ? 'show' : ''}`} role="status">
        {toastMsg}
      </div>
    </div>
  );
}
