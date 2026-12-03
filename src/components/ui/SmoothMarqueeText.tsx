"use client";

import { useEffect, useRef, useState } from "react";

interface SmoothMarqueeTextProps {
  text: string;
  className?: string;
  speedPxPerSec?: number;
  pauseMs?: number;
  resumeDelayMs?: number;
}

const DEFAULT_SPEED_PX_PER_SEC = 24;
const DEFAULT_PAUSE_MS = 1500;
const DEFAULT_RESUME_DELAY_MS = 1800;
const DRAG_THRESHOLD_PX = 6;

function updateFadeMask(el: HTMLSpanElement, overflowing: boolean) {
  if (!overflowing) {
    el.style.maskImage = "";
    el.style.webkitMaskImage = "";
    return;
  }
  const maxScroll = el.scrollWidth - el.clientWidth;
  const leftFade = el.scrollLeft > 2;
  const rightFade = el.scrollLeft < maxScroll - 2;
  let mask = "";
  if (leftFade && rightFade) {
    mask =
      "linear-gradient(to right, transparent 0px, black 12px, black calc(100% - 14px), transparent 100%)";
  } else if (rightFade) {
    mask =
      "linear-gradient(to right, black 0px, black calc(100% - 16px), transparent 100%)";
  } else if (leftFade) {
    mask =
      "linear-gradient(to right, transparent 0px, black 14px, black 100%)";
  }
  el.style.maskImage = mask;
  el.style.webkitMaskImage = mask;
}

export function SmoothMarqueeText({
  text,
  className = "",
  speedPxPerSec = DEFAULT_SPEED_PX_PER_SEC,
  pauseMs = DEFAULT_PAUSE_MS,
  resumeDelayMs = DEFAULT_RESUME_DELAY_MS,
}: SmoothMarqueeTextProps) {
  const scrollRef = useRef<HTMLSpanElement>(null);
  const innerRef = useRef<HTMLSpanElement>(null);

  const [isOverflowing, setIsOverflowing] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  const posRef = useRef(0);
  const directionRef = useRef<1 | -1>(1);
  const pauseEndAtRef = useRef(0);
  const interactingRef = useRef(false);
  const resumeTimerRef = useRef<number | null>(null);
  const suppressClickUntilRef = useRef(0);

  const dragStateRef = useRef<{
    active: boolean;
    pointerId: number | null;
    startX: number;
    startScrollLeft: number;
    maxDist: number;
  }>({
    active: false,
    pointerId: null,
    startX: 0,
    startScrollLeft: 0,
    maxDist: 0,
  });

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    const scrollEl = scrollRef.current;
    const innerEl = innerRef.current;
    if (!scrollEl || !innerEl) return;

    const measure = () => {
      const over = scrollEl.scrollWidth - scrollEl.clientWidth > 2;
      setIsOverflowing(over);
      if (!over) {
        scrollEl.scrollLeft = 0;
        posRef.current = 0;
        directionRef.current = 1;
      }
      updateFadeMask(scrollEl, over);
    };

    measure();

    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(scrollEl);
    observer.observe(innerEl);
    return () => observer.disconnect();
  }, [text, className]);

  useEffect(() => {
    if (!isOverflowing || reducedMotion) return;
    const el = scrollRef.current;
    if (!el) return;

    posRef.current = el.scrollLeft;
    directionRef.current = 1;
    pauseEndAtRef.current = performance.now() + pauseMs;

    let rafId = 0;
    let lastTime = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.1, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;

      if (!interactingRef.current && now >= pauseEndAtRef.current) {
        const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
        if (maxScroll > 1) {
          let nextPos = posRef.current + directionRef.current * speedPxPerSec * dt;
          if (nextPos >= maxScroll) {
            nextPos = maxScroll;
            directionRef.current = -1;
            pauseEndAtRef.current = now + pauseMs;
          } else if (nextPos <= 0) {
            nextPos = 0;
            directionRef.current = 1;
            pauseEndAtRef.current = now + pauseMs;
          }
          posRef.current = nextPos;
          el.scrollLeft = nextPos;
          updateFadeMask(el, true);
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [isOverflowing, reducedMotion, speedPxPerSec, pauseMs]);

  useEffect(() => {
    return () => {
      if (resumeTimerRef.current !== null) {
        window.clearTimeout(resumeTimerRef.current);
      }
    };
  }, []);

  function pauseInteraction() {
    interactingRef.current = true;
    if (resumeTimerRef.current !== null) {
      window.clearTimeout(resumeTimerRef.current);
      resumeTimerRef.current = null;
    }
  }

  function scheduleResume() {
    if (resumeTimerRef.current !== null) {
      window.clearTimeout(resumeTimerRef.current);
    }
    resumeTimerRef.current = window.setTimeout(() => {
      const el = scrollRef.current;
      if (el) posRef.current = el.scrollLeft;
      interactingRef.current = false;
      pauseEndAtRef.current = 0;
      resumeTimerRef.current = null;
    }, resumeDelayMs);
  }

  function handlePointerDown(e: React.PointerEvent<HTMLSpanElement>) {
    if (!isOverflowing) return;
    if (e.pointerType !== "mouse" || e.button !== 0) return;
    const el = scrollRef.current;
    if (!el) return;

    pauseInteraction();
    dragStateRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startScrollLeft: el.scrollLeft,
      maxDist: 0,
    };
    try {
      el.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events where pointer capture is unavailable.
    }
  }

  function handlePointerMove(e: React.PointerEvent<HTMLSpanElement>) {
    const drag = dragStateRef.current;
    if (!drag.active) return;
    const el = scrollRef.current;
    if (!el) return;
    const dx = e.clientX - drag.startX;
    drag.maxDist = Math.max(drag.maxDist, Math.abs(dx));
    el.scrollLeft = drag.startScrollLeft - dx;
    posRef.current = el.scrollLeft;
    updateFadeMask(el, isOverflowing);
  }

  function endPointerDrag() {
    const drag = dragStateRef.current;
    if (!drag.active) return;
    const el = scrollRef.current;
    if (el && drag.pointerId !== null) {
      try {
        if (el.hasPointerCapture(drag.pointerId)) {
          el.releasePointerCapture(drag.pointerId);
        }
      } catch {
        // Ignore release errors.
      }
    }
    if (drag.maxDist >= DRAG_THRESHOLD_PX) {
      suppressClickUntilRef.current = Date.now() + 140;
    }
    dragStateRef.current.active = false;
    dragStateRef.current.pointerId = null;
    scheduleResume();
  }

  return (
    <span
      ref={scrollRef}
      title={text}
      onTouchStart={(e) => {
        if (!isOverflowing) return;
        pauseInteraction();
        const touch = e.touches[0];
        dragStateRef.current = {
          active: false,
          pointerId: null,
          startX: touch?.clientX ?? 0,
          startScrollLeft: scrollRef.current?.scrollLeft ?? 0,
          maxDist: 0,
        };
      }}
      onTouchMove={(e) => {
        if (!isOverflowing) return;
        const touch = e.touches[0];
        if (!touch) return;
        const dist = Math.abs(touch.clientX - dragStateRef.current.startX);
        dragStateRef.current.maxDist = Math.max(dragStateRef.current.maxDist, dist);
      }}
      onTouchEnd={() => {
        if (!isOverflowing) return;
        if (dragStateRef.current.maxDist >= DRAG_THRESHOLD_PX) {
          suppressClickUntilRef.current = Date.now() + 140;
        }
        scheduleResume();
      }}
      onTouchCancel={() => {
        if (!isOverflowing) return;
        scheduleResume();
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={endPointerDrag}
      onPointerCancel={endPointerDrag}
      onWheel={(e) => {
        if (!isOverflowing) return;
        if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
          pauseInteraction();
          scheduleResume();
        }
      }}
      onScroll={() => {
        const el = scrollRef.current;
        if (!el) return;
        if (interactingRef.current) {
          posRef.current = el.scrollLeft;
        }
        updateFadeMask(el, isOverflowing);
      }}
      onClickCapture={(e) => {
        if (Date.now() < suppressClickUntilRef.current) {
          e.preventDefault();
          e.stopPropagation();
        }
      }}
      className={`shanz-no-scrollbar block min-w-0 max-w-full overflow-x-auto align-bottom ${
        isOverflowing ? "cursor-grab active:cursor-grabbing" : ""
      } ${className}`}
    >
      <span ref={innerRef} className="inline-block whitespace-nowrap">
        {text}
      </span>
    </span>
  );
}
