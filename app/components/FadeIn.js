'use client';

import { useInView } from 'react-intersection-observer';

/**
 * Props for the FadeIn component:
 * @param {React.ReactNode} children - The content to animate.
 * @param {'bottom' | 'left' | 'right' | 'top'} [direction='bottom'] - The direction to fade in from.
 * @param {number} [delay=0] - Delay in milliseconds.
 * @param {string} [className] - Additional classes to apply to the wrapper.
 */

export default function FadeIn({
  children,
  direction = 'bottom',
  delay = 0,
  className = '',
}) {
  const { ref, inView } = useInView({
    threshold: 0.1,
  });

  let initialStyles = 'opacity-0';
  switch (direction) {
    case 'bottom':
      initialStyles += ' translate-y-10';
      break;
    case 'left':
      initialStyles += ' -translate-x-10';
      break;
    case 'right':
      initialStyles += ' translate-x-10';
      break;
    case 'top':
      initialStyles += ' -translate-y-10';
      break;
    default:
      initialStyles += ' translate-y-10';
  }

  const finalStyles = 'opacity-100 translate-y-0 translate-x-0';

  const classes = `
    ${className}
    transition-all ease-in-out duration-700
    ${inView ? finalStyles : initialStyles}
  `;

  return (
    <div
      ref={ref}
      className={classes}
      style={{ transitionDelay: `${delay}ms` }}
    >
      {children}
    </div>
  );
}