/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useRef, useEffect, useState } from "react";

const prefersReducedMotion = (): boolean => {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
};

const isFinePointer = (): boolean => {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(pointer: fine)").matches;
};

/* -------------------------------------------------------------------------- */
/* MagneticButton                                                             */
/* Smoothly pulls the button slightly toward the cursor using GPU translate3d */
/* -------------------------------------------------------------------------- */
export interface MagneticButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  strength?: number;
}

export const MagneticButton = React.forwardRef<HTMLButtonElement, MagneticButtonProps>(
  function MagneticButton(
    { strength = 0.22, className = "", onMouseMove, onMouseLeave, disabled, children, ...props },
    forwardedRef
  ) {
    const innerRef = useRef<HTMLButtonElement | null>(null);

    const setRef = (el: HTMLButtonElement | null) => {
      innerRef.current = el;
      if (typeof forwardedRef === "function") {
        forwardedRef(el);
      } else if (forwardedRef) {
        forwardedRef.current = el;
      }
    };

    const handleMove = (e: React.MouseEvent<HTMLButtonElement>) => {
      onMouseMove?.(e);
      const el = innerRef.current;
      if (!el || disabled || prefersReducedMotion() || !isFinePointer()) return;

      const rect = el.getBoundingClientRect();
      const relX = e.clientX - (rect.left + rect.width / 2);
      const relY = e.clientY - (rect.top + rect.height / 2);
      const maxShift = 8;
      const dx = Math.max(-maxShift, Math.min(maxShift, relX * strength));
      const dy = Math.max(-maxShift, Math.min(maxShift, relY * strength));

      el.style.transition = "transform 110ms cubic-bezier(0.22, 1, 0.36, 1)";
      el.style.transform = `translate3d(${dx.toFixed(2)}px, ${dy.toFixed(2)}px, 0)`;
    };

    const handleLeave = (e: React.MouseEvent<HTMLButtonElement>) => {
      onMouseLeave?.(e);
      const el = innerRef.current;
      if (!el) return;
      el.style.transition = "transform 420ms cubic-bezier(0.16, 1, 0.3, 1)";
      el.style.transform = "translate3d(0, 0, 0)";
    };

    return (
      <button
        ref={setRef}
        disabled={disabled}
        onMouseMove={handleMove}
        onMouseLeave={handleLeave}
        className={`will-change-transform ${className}`}
        {...props}
      >
        {children}
      </button>
    );
  }
);

/* -------------------------------------------------------------------------- */
/* SpotlightCard                                                              */
/* Renders a smooth cursor-following radial highlight without React re-render */
/* -------------------------------------------------------------------------- */
export interface SpotlightCardProps extends React.HTMLAttributes<HTMLDivElement> {
  spotlightColor?: string;
  spotlightSize?: number;
}

export function SpotlightCard({
  spotlightColor = "rgba(255, 255, 255, 0.22)",
  spotlightSize = 320,
  className = "",
  onMouseMove,
  onMouseLeave,
  children,
  ...props
}: SpotlightCardProps) {
  const glowRef = useRef<HTMLDivElement | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);

  const handleMove = (e: React.MouseEvent<HTMLDivElement>) => {
    onMouseMove?.(e);
    const card = cardRef.current;
    const glow = glowRef.current;
    if (!card || !glow || prefersReducedMotion() || !isFinePointer()) return;

    const rect = card.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    glow.style.opacity = "1";
    glow.style.background = `radial-gradient(${spotlightSize}px circle at ${x}px ${y}px, ${spotlightColor}, transparent 68%)`;
  };

  const handleLeave = (e: React.MouseEvent<HTMLDivElement>) => {
    onMouseLeave?.(e);
    if (glowRef.current) {
      glowRef.current.style.opacity = "0";
    }
  };

  return (
    <div
      ref={cardRef}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      className={`relative overflow-hidden ${className}`}
      {...props}
    >
      <div
        ref={glowRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0 opacity-0 transition-opacity duration-300"
      />
      <div className="relative z-10 h-full w-full">{children}</div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* TiltCard                                                                   */
/* Smooth 3D perspective tilt + cursor spotlight sheen on hover               */
/* -------------------------------------------------------------------------- */
export interface TiltCardProps extends React.HTMLAttributes<HTMLDivElement> {
  maxTilt?: number;
  spotlightColor?: string;
}

export function TiltCard({
  maxTilt = 6,
  spotlightColor = "rgba(255, 255, 255, 0.24)",
  className = "",
  onMouseMove,
  onMouseLeave,
  children,
  ...props
}: TiltCardProps) {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const glowRef = useRef<HTMLDivElement | null>(null);

  const handleMove = (e: React.MouseEvent<HTMLDivElement>) => {
    onMouseMove?.(e);
    const card = cardRef.current;
    if (!card || prefersReducedMotion() || !isFinePointer()) return;

    const rect = card.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    const rotateY = (px - 0.5) * 2 * maxTilt;
    const rotateX = (0.5 - py) * 2 * maxTilt;

    card.style.transition = "transform 110ms cubic-bezier(0.22, 1, 0.36, 1)";
    card.style.transform = `perspective(900px) rotateX(${rotateX.toFixed(2)}deg) rotateY(${rotateY.toFixed(2)}deg) scale3d(1.015, 1.015, 1.015)`;

    if (glowRef.current) {
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      glowRef.current.style.opacity = "1";
      glowRef.current.style.background = `radial-gradient(240px circle at ${x}px ${y}px, ${spotlightColor}, transparent 70%)`;
    }
  };

  const handleLeave = (e: React.MouseEvent<HTMLDivElement>) => {
    onMouseLeave?.(e);
    const card = cardRef.current;
    if (card) {
      card.style.transition = "transform 480ms cubic-bezier(0.16, 1, 0.3, 1)";
      card.style.transform = "perspective(900px) rotateX(0deg) rotateY(0deg) scale3d(1, 1, 1)";
    }
    if (glowRef.current) {
      glowRef.current.style.opacity = "0";
    }
  };

  return (
    <div
      ref={cardRef}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      className={`relative overflow-hidden will-change-transform ${className}`}
      {...props}
    >
      <div
        ref={glowRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0 opacity-0 transition-opacity duration-300"
      />
      <div className="relative z-10 h-full w-full">{children}</div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* ScrollReveal                                                               */
/* Smooth IntersectionObserver reveal as elements enter the viewport          */
/* -------------------------------------------------------------------------- */
export interface ScrollRevealProps extends React.HTMLAttributes<HTMLDivElement> {
  delay?: number;
  distance?: number;
}

export function ScrollReveal({
  delay = 0,
  distance = 18,
  className = "",
  style,
  children,
  ...props
}: ScrollRevealProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(() => {
    if (typeof window === "undefined") return true;
    return prefersReducedMotion() || typeof IntersectionObserver === "undefined";
  });

  useEffect(() => {
    if (visible) return;
    const el = ref.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setVisible(true);
            observer.disconnect();
            break;
          }
        }
      },
      { threshold: 0.06, rootMargin: "0px 0px -24px 0px" }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [visible]);

  const revealStyle: React.CSSProperties = {
    ...style,
    opacity: visible ? 1 : 0,
    transform: visible ? "translate3d(0, 0, 0)" : `translate3d(0, ${distance}px, 0)`,
    transition: `opacity 560ms cubic-bezier(0.16, 1, 0.3, 1) ${delay}ms, transform 560ms cubic-bezier(0.16, 1, 0.3, 1) ${delay}ms`,
  };

  return (
    <div ref={ref} style={revealStyle} className={className} {...props}>
      {children}
    </div>
  );
}
