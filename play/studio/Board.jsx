import React, { useState, useEffect, useRef, useLayoutEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  Hand,
  StickyNote,
  Pencil,
  MoveUpRight,
  Square,
  Eraser,
  Undo2,
  Redo2,
  Minus,
  Plus,
  Scan,
  Trash2,
  X,
  Download,
  Upload,
  GripHorizontal,
  Ellipsis,
  Check,
  PanelTop,
} from 'lucide-react';
import { drawPortrait, TRIM } from '../art/index.js';
import { directory } from '../v2/directory.js';
import {
  blank,
  readBoard,
  writeBoard,
  watchBoard,
  newCard,
  paper,
  ink,
  zoomView,
  fitBoard,
  parseBoard,
} from './board.js';
import './Board.css';

const tools = [
  ['pan', 'Move', Hand],
  ['note', 'Add note', StickyNote],
  ['pen', 'Pen', Pencil],
  ['arrow', 'Arrow', MoveUpRight],
  ['box', 'Rectangle', Square],
  ['erase', 'Eraser', Eraser],
];
const hints = {
  pan: 'Drag to pan · Scroll to zoom',
  pen: 'Drag to draw',
  arrow: 'Drag from start to end',
  box: 'Drag to frame an area',
  erase: 'Tap any mark or card to remove it',
};
function Button({ label, icon: Icon, children, ...props }) {
  return (
    <button type="button" title={label} aria-label={label} {...props}>
      <Icon size={19} aria-hidden />
      {children}
    </button>
  );
}
function Mark({ item, id, k }) {
  const { kind, points, color } = item;
  const [[x, y], [u, v]] = points;
  const shape =
    kind === 'box' ? (
      <rect
        x={Math.min(x, u)}
        y={Math.min(y, v)}
        width={Math.abs(u - x)}
        height={Math.abs(v - y)}
        rx={6}
      />
    ) : (
      <polyline points={points.join(' ')} />
    );
  return (
    <g data-mark={id} fill="none" strokeLinecap="round" strokeLinejoin="round">
      {React.cloneElement(shape, {
        stroke: 'transparent',
        strokeWidth: Math.max(8, 18 / k),
      })}
      {React.cloneElement(shape, {
        stroke: ink[color],
        strokeWidth: 3,
        markerEnd:
          kind === 'arrow' ? 'url(#wb-arrow-' + color + ')' : undefined,
      })}
    </g>
  );
}
// The Atlas floor already owns the contact sheet. Reuse its resolved asset
// without importing any Atlas art into the standalone and Classic boards.
function BoardPortrait({ index, name }) {
  const tile = index === 5 ? 6 : index;
  const sheet = document.getElementById('at-portraits')?.getAttribute('href');
  const image = sheet
    ? 'url(' + JSON.stringify(sheet) + ')'
    : document.querySelector('.at-face')?.style.backgroundImage;
  return (
    <span
      className="wb-portrait"
      aria-hidden="true"
      style={{
        backgroundImage: image,
        backgroundPosition: (tile % 4) * 100 / 3 + '% ' + (tile >= 4 ? '100%' : '0%'),
      }}
    >
      {!image && name[0]}
    </span>
  );
}

export function Board({ employee, onClose, project }) {
  return createPortal(
    <Workspace
      key={employee}
      employee={employee}
      onClose={onClose}
      project={project}
    />,
    document.body,
  );
}
function Workspace({ employee, onClose, project }) {
  const dialog = useRef(),
    stage = useRef(),
    portrait = useRef(),
    file = useRef(),
    interaction = useRef(),
    touches = useRef(new Map()),
    focusNote = useRef(false);
  const index = directory.findIndex(([, n]) => n.toLowerCase() === employee);
  const name = directory[index]?.[1] || employee;
  const [error, setError] = useState('');
  const [board, setBoard] = useState(() => {
    if (project) return project.initial;
    try {
      return readBoard(employee);
    } catch {
      return blank();
    }
  });
  const current = useRef(board),
    past = useRef([]),
    future = useRef([]),
    editing = useRef(null),
    unreadable = useRef(false);
  const [tool, setTool] = useState('pan'),
    [color, setColor] = useState(0),
    [menu, setMenu] = useState(false),
    [confirm, setConfirm] = useState(false);
  const { items, view } = board,
    { x, y, k } = view;
  function render(next, save = false) {
    current.current = next;
    setBoard(next);
    if (save && !unreadable.current) {
      try {
        if (project) project.onChange(next);
        else writeBoard(employee, next);
        setError('');
      } catch (e) {
        setError(
          e.message.startsWith('Board full')
            ? e.message
            : 'Not saved. Export a copy before closing.',
        );
      }
    }
  }
  function record(before) {
    past.current = [...past.current.slice(-39), before];
    future.current = [];
  }
  function commit(next) {
    record(current.current);
    render(next, true);
  }
  function history(back) {
    const from = back ? past : future,
      to = back ? future : past;
    if (!from.current.length) return;
    to.current.push(current.current);
    editing.current = null;
    render(from.current.pop(), true);
    setConfirm(false);
  }
  function camera(next) {
    render({ ...current.current, view: next }, true);
  }
  function fit() {
    const el = stage.current;
    camera(fitBoard(current.current.items, el.clientWidth, el.clientHeight));
  }
  function update(id, patch) {
    const next = current.current.items.slice();
    next[id] = { ...next[id], ...patch };
    return { ...current.current, items: next };
  }
  function remove(id) {
    commit({ ...board, items: items.filter((_, i) => i !== id) });
  }
  function note() {
    const card = newCard(board, '', color);
    focusNote.current = true;
    setTool('pan');
    commit({
      ...board,
      items: [...items, card],
      view: { x: card.x + 112, y: card.y + 78, k: 1 },
    });
  }
  useLayoutEffect(() => {
    if (focusNote.current) {
      focusNote.current = false;
      const cards = stage.current.querySelectorAll('textarea');
      cards[cards.length - 1]?.focus({ preventScroll: true });
    }
  }, [items]);
  useEffect(() => {
    const modal = dialog.current;
    modal.showModal();
    if (portrait.current && index !== -1)
      drawPortrait(portrait.current.getContext('2d'), index === 5 ? 6 : index);
    function reload() {
      try {
        const next = readBoard(employee);
        unreadable.current = false;
        past.current = [];
        future.current = [];
        editing.current = null;
        setError('');
        render(next);
      } catch {
        unreadable.current = true;
        setError('Saved board unavailable. Changes here will not be stored.');
      }
    }
    if (!project) reload();
    const off = project ? null : watchBoard(employee, reload);
    const el = stage.current;
    function wheel(e) {
      if (e.target.matches('textarea') && !e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const [a, b] = local(e);
      const v = current.current.view;
      camera(zoomView(v, v.k * Math.exp(-e.deltaY * 0.0015), a, b));
    }
    el.addEventListener('wheel', wheel, { passive: false });
    return () => {
      off?.();
      el.removeEventListener('wheel', wheel);
      modal.close();
    };
  }, []);
  function local(e) {
    const rect = stage.current.getBoundingClientRect();
    return [
      e.clientX - rect.left - rect.width / 2,
      e.clientY - rect.top - rect.height / 2,
    ];
  }
  const world = ([a, b], v) => [a / v.k + v.x, b / v.k + v.y];
  const pinch = () => {
    const [[a, b], [c, d]] = touches.current.values();
    return [(a + c) / 2, (b + d) / 2, Math.max(1, Math.hypot(a - c, b - d))];
  };
  function down(e) {
    setMenu(false);
    setConfirm(false);
    if (e.button !== 0 && e.button !== 1) return;
    const target = e.target.closest('[data-mark]');
    const id = target ? Number(target.dataset.mark) : -1;
    if (tool === 'erase' && id >= 0) {
      remove(id);
      return;
    }
    if (e.target.closest('textarea,button')) return;
    e.preventDefault();
    document.activeElement?.blur();
    const point = local(e);
    stage.current.setPointerCapture(e.pointerId);
    touches.current.set(e.pointerId, point);
    const before = interaction.current?.before || current.current;
    if (touches.current.size >= 2) {
      if (interaction.current?.changed) render(before);
      interaction.current = { kind: 'pinch', before, start: pinch() };
      return;
    }
    const kind =
      e.button === 1
        ? 'pan'
        : id >= 0 && items[id].kind === 'note'
          ? 'drag'
          : tool;
    const start = world(point, view);
    interaction.current = { kind, start, before, id };
    if (['pen', 'arrow', 'box'].includes(kind)) {
      interaction.current.id = items.length;
      render({
        ...board,
        items: [
          ...items,
          { kind, color, points: [start, [start[0] + 0.01, start[1]]] },
        ],
      });
      interaction.current.changed = true;
    }
  }
  function move(e) {
    const g = interaction.current;
    if (!g || !touches.current.has(e.pointerId)) return;
    const { before, start, kind, id } = g;
    const v = before.view,
      point = local(e);
    touches.current.set(e.pointerId, point);
    if (kind === 'pinch') {
      if (touches.current.size < 2) return;
      const [a, b, d] = pinch();
      const z = zoomView(v, (v.k * d) / start[2], start[0], start[1]);
      render({
        ...before,
        view: {
          x: z.x + (start[0] - a) / z.k,
          y: z.y + (start[1] - b) / z.k,
          k: z.k,
        },
      });
      return;
    }
    const end = world(point, v),
      dx = end[0] - start[0],
      dy = end[1] - start[1];
    if (kind === 'pan')
      render({ ...before, view: { ...v, x: v.x - dx, y: v.y - dy } });
    else if (kind === 'drag') {
      g.changed = true;
      render(
        update(id, { x: before.items[id].x + dx, y: before.items[id].y + dy }),
      );
    } else if (kind !== 'erase') {
      const points = current.current.items[id].points;
      if (
        kind === 'pen' &&
        Math.hypot(points.at(-1)[0] - end[0], points.at(-1)[1] - end[1]) * v.k <
          1.5
      )
        return;
      render(
        update(id, {
          points: kind === 'pen' ? [...points, end] : [start, end],
        }),
      );
    }
  }
  function finish(e) {
    touches.current.delete(e.pointerId);
    const g = interaction.current;
    if (!g || touches.current.size) return;
    interaction.current = null;
    if (e.type === 'pointercancel') {
      render(g.before);
      return;
    }
    if (g.changed) record(g.before);
    render({ ...current.current }, true);
  }
  function keydown(e) {
    e.stopPropagation();
    if (e.key === 'Escape' && (menu || confirm)) {
      e.preventDefault();
      setMenu(false);
      setConfirm(false);
      return;
    }
    if (e.target.matches('textarea')) return;
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      history(!e.shiftKey);
      return;
    }
    if (e.key === 'Escape') return;
    const motion = {
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
      ArrowRight: [1, 0],
      ArrowLeft: [-1, 0],
    }[e.key];
    if (motion) {
      e.preventDefault();
      camera({
        ...view,
        x: x + (motion[0] * 70) / k,
        y: y + (motion[1] * 70) / k,
      });
    }
  }
  function download() {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify(board)], { type: 'application/json' }),
    );
    a.download = employee + '-board.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    setMenu(false);
  }
  async function restore(e) {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    try {
      if (f.size > 2000000) throw Error('Choose a board file under 2 MB.');
      const incoming = parseBoard(await f.text());
      commit(incoming);
      setMenu(false);
      fit();
    } catch (err) {
      setError(err.message);
    }
  }
  return (
    <dialog
      ref={dialog}
      className={project ? 'wb wb-project' : 'wb'}
      aria-label={name + '’s whiteboard'}
      onKeyDown={keydown}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div className="wb-top">
        {document.body.dataset.office === 'atlas' ? (
          <BoardPortrait index={index} name={name} />
        ) : (
          <canvas
            ref={portrait}
            width="48"
            height="48"
            aria-hidden
            style={{ background: TRIM[index] + '50' }}
          />
        )}
        <div className="wb-title">
          <strong>{name}’s whiteboard</strong>
          <span>
            {directory[index]?.[0]} ·{' '}
            {project ? 'Project board' : 'Local board'}
          </span>
        </div>
        <div className="wb-group">
          <Button
            icon={Undo2}
            label="Undo"
            disabled={!past.current.length}
            onClick={() => history(true)}
          />
          <Button
            icon={Redo2}
            label="Redo"
            disabled={!future.current.length}
            onClick={() => history(false)}
          />
        </div>
        <Button
          icon={Ellipsis}
          label="Board options"
          aria-expanded={menu}
          onClick={() => {
            setMenu(!menu);
            setConfirm(false);
          }}
        />
        <Button icon={X} label="Close board" onClick={onClose} />
        <input
          hidden
          ref={file}
          type="file"
          accept=".json,application/json"
          onChange={restore}
        />
        {menu && (
          <div className="wb-menu">
            <Button icon={Download} label="Export JSON" onClick={download}>
              Export JSON
            </Button>
            <Button
              icon={Upload}
              label="Import JSON"
              onClick={() => file.current.click()}
            >
              Import JSON
            </Button>
            <Button
              icon={Trash2}
              className="wb-danger"
              label={confirm ? 'Confirm clear' : 'Clear board'}
              onClick={() => {
                if (!confirm) {
                  setConfirm(true);
                  return;
                }
                commit(blank());
                setMenu(false);
                setConfirm(false);
              }}
            >
              {confirm ? 'Confirm clear' : 'Clear board'}
            </Button>
          </div>
        )}
      </div>
      {project?.toolbar({
        download,
        importItems(next) {
          commit(next);
          fit();
        },
      })}
      <div
        className={'wb-stage wb-' + tool}
        ref={stage}
        style={{
          backgroundSize:
            (k < 0.5 ? 88 : 22) * k + 'px ' + (k < 0.5 ? 88 : 22) * k + 'px',
          backgroundPosition:
            'calc(50% - ' + x * k + 'px) calc(50% - ' + y * k + 'px)',
        }}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={finish}
        onPointerCancel={finish}
      >
        {!items.length && (
          <div className="wb-empty">
            <div className="wb-illustration">
              <StickyNote />
              <PanelTop />
              <Pencil />
            </div>
            <strong>A little room to think</strong>
            <span>Sketch a plan or leave a note for {name}.</span>
            <Button label="Create first note" icon={Plus} onClick={note}>
              Add a note
            </Button>
          </div>
        )}
        <div
          className="wb-world"
          style={{
            transform: 'scale(' + k + ') translate(' + -x + 'px,' + -y + 'px)',
          }}
        >
          <svg className="wb-layer" aria-hidden>
            <defs>
              {ink.map((c, i) => (
                <marker
                  key={i}
                  id={'wb-arrow-' + i}
                  viewBox="0 0 10 10"
                  refX="9"
                  refY="5"
                  markerWidth="5"
                  markerHeight="5"
                  orient="auto"
                >
                  <path d="M0 0 10 5 0 10z" fill={c} />
                </marker>
              ))}
            </defs>
            {items.map(
              (it, i) =>
                it.kind !== 'note' && <Mark item={it} id={i} key={i} k={k} />,
            )}
          </svg>
          {items.map(
            (it, i) =>
              it.kind === 'note' && (
                <div
                  className="wb-note"
                  key={i}
                  data-mark={i}
                  style={{ left: it.x, top: it.y, background: paper[it.color] }}
                >
                  <div className="wb-grab">
                    <GripHorizontal aria-hidden />
                    <Button
                      label="Delete note"
                      icon={X}
                      onClick={() => remove(i)}
                    />
                  </div>
                  <textarea
                    aria-label={'Note ' + (i + 1)}
                    maxLength={32768}
                    placeholder="Write a note…"
                    value={it.text}
                    onFocus={() => (editing.current = null)}
                    onChange={(e) => {
                      if (editing.current !== i) {
                        record(current.current);
                        editing.current = i;
                      }
                      render(update(i, { text: e.target.value }), true);
                    }}
                  />
                </div>
              ),
          )}
        </div>
      </div>
      <div className="wb-tools" role="group" aria-label="Drawing tools">
        {tools.map(([id, label, icon]) => (
          <Button
            key={id}
            icon={icon}
            label={label}
            aria-pressed={tool === id}
            onClick={() => {
              if (id === 'note') note();
              else setTool(id);
            }}
          />
        ))}
        <div className="wb-colors">
          {['Gold', 'Mint', 'Peach', 'Violet'].map((c, i) => (
            <button
              key={i}
              title={c}
              aria-label={c}
              aria-pressed={color === i}
              onClick={() => setColor(i)}
            >
              <span style={{ background: paper[i], borderColor: ink[i] }}>
                {color === i && <Check />}
              </span>
            </button>
          ))}
        </div>
      </div>
      <div className="wb-footer">
        <div className="wb-hint">{hints[tool]}</div>
        <div className="wb-zoom">
          <Button
            icon={Minus}
            label="Zoom out"
            onClick={() => camera(zoomView(view, k / 1.25, 0, 0))}
          />
          <button title="Actual size" onClick={() => camera({ ...view, k: 1 })}>
            {Math.round(k * 100)}%
          </button>
          <Button
            icon={Plus}
            label="Zoom in"
            onClick={() => camera(zoomView(view, k * 1.25, 0, 0))}
          />
          <Button icon={Scan} label="Fit board" onClick={fit} />
        </div>
      </div>
      {error && (
        <div className="wb-error" role="alert">
          {error}
        </div>
      )}
    </dialog>
  );
}
