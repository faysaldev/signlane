'use client';
import { motion, useReducedMotion } from 'motion/react';
import type { ReactNode } from 'react';
const ease = [0.22, 1, 0.36, 1] as const;
export function Reveal({ children, className, delay = 0 }: { children: ReactNode; className?: string; delay?: number }) {
  const still = useReducedMotion();
  return <motion.div className={className} initial={{ opacity: 0, y: still ? 0 : 32 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '0px 0px -80px' }} transition={{ duration: 0.7, delay, ease }}>{children}</motion.div>;
}
/** Large statement whose words darken one by one as they scroll past the lower part of the screen. */
export function Tagline({ text }: { text: string }) {
  const still = useReducedMotion();
  return (
    <p className="mx-auto max-w-[680px] text-center text-3xl font-medium tracking-tight sm:text-5xl sm:leading-tight">
      {text.split(' ').map((w, i) => <span key={i}><motion.span className="inline-block" initial={{ opacity: still ? 1 : 0.3 }} whileInView={{ opacity: 1 }} viewport={{ once: true, margin: '0px 0px -35%' }} transition={{ duration: 0.5, delay: (i % 6) * 0.06, ease }}>{w}</motion.span> </span>)}
    </p>
  );
}
