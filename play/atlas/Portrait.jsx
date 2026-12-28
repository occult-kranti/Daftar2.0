import React from 'react';
import team from './team.webp';

// One locally hosted 4 × 2 contact sheet across the DOM and the SVG world.
export function Face({ i = 6, size = 40 }) {
  return (
    <i
      aria-hidden="true"
      className="at-face"
      style={{
        width: size,
        height: size,
        backgroundImage: 'url(' + JSON.stringify(team) + ')',
        backgroundPosition:
          ((i % 4) * 100) / 3 + '% ' + (i >= 4 ? '100%' : '0%'),
      }}
    />
  );
}
export function PortraitDefs() {
  return (
    <defs>
      <image
        id="at-portraits"
        href={team}
        width="480"
        height="240"
        preserveAspectRatio="none"
      />
      {Array.from({ length: 7 }, (_, i) => (
        <pattern
          key={i}
          id={'portrait-' + i}
          width="1"
          height="1"
          viewBox="0 0 120 120"
        >
          <use href="#at-portraits" x={-120 * (i % 4)} y={i >= 4 ? -120 : 0} />
        </pattern>
      ))}
    </defs>
  );
}
export function Portrait({ i, radius }) {
  return <circle r={radius} fill={'url(#portrait-' + i + ')'} />;
}
