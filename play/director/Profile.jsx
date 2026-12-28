import React, { useState } from 'react';
import { manifest, profiles } from './profiles.mjs';
import { download } from '../studio/records.js';
import { Download, Pin } from 'lucide-react';
export function Profile({ prepare, add, disabled, busy, known }) {
  const [group, pick] = useState('Game hosting');
  const template = manifest(group);
  return (
    <details className="pc-template">
      <summary>Setup templates for other apps</summary>
      <p>
        Choose the services your app will use. Templates contain optional names
        and empty placeholders. Click a name to set its value in this project.
      </p>
      <label>
        Project type
        <select
          disabled={busy}
          value={group}
          onChange={(e) => pick(e.target.value)}
        >
          {Object.keys(profiles).map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>
      </label>
      {Object.entries(profiles[group]).map(([label, names]) => (
        <div className="pc-row" key={label}>
          <strong>{label}</strong>
          {names.map((name) => (
            <button
              key={name}
              disabled={busy || known.has(name)}
              onClick={() => prepare(name, label)}
            >
              {name}
              {known.has(name) ? ' ✓' : ''}
            </button>
          ))}
        </div>
      ))}
      <p>
        Each download includes GitHub, OpenAI, Claude, Cloudflare and Supabase
        names. Pinning adds this template’s names to Donna’s project board. It
        does not install services or grant access.
      </p>
      <div className="pc-row">
        <button
          disabled={busy}
          onClick={() =>
            download([{ path: '.env.example', content: template }])
          }
        >
          <Download />
          Download template
        </button>
        <button
          disabled={busy || disabled}
          onClick={() =>
            add(
              '[Setup · ' +
                group +
                '] Optional server variable names only. ' +
                template
                  .split('\n')
                  .filter((line) => line.includes('='))
                  .map((line) => line.split('=')[0])
                  .join(', '),
            )
          }
        >
          <Pin />
          Pin names to board
        </button>
      </div>
    </details>
  );
}
