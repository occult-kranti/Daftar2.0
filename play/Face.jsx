import React, { useEffect, useRef } from 'react';
import { drawPortrait, TRIM } from './art/index.js';
export function Face({ i, size = 44 }) {
  const ref = useRef();
  useEffect(() => {
    const c = ref.current.getContext('2d');
    c.clearRect(0, 0, 48, 48);
    drawPortrait(c, i);
  }, [i]);
  return (
    <canvas
      aria-hidden
      ref={ref}
      width="48"
      height="48"
      style={{
        width: size,
        height: size,
        background: (TRIM[i === 6 ? 5 : i === 5 ? -1 : i] || '#d8aa5a') + '46',
      }}
    />
  );
}
