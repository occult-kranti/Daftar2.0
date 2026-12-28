import {
  blank,
  newCard,
  parseBoard,
  readBoard,
  writeBoard,
} from '../studio/board.js';
export async function getNotes(api, projectId) {
  if (!api) return { board: readBoard('donna') };
  const { board, version } = await api('board', {
    projectId,
    employee: 'donna',
  });
  return {
    board: board ? parseBoard(JSON.stringify(board)) : blank(),
    version,
  };
}
// Reload just before editing, check the original note for removal, then use
// the server revision to avoid overwriting a concurrent agent's work.
export async function amend(api, projectId, items, old) {
  const { board, version } = await getNotes(api, projectId);
  if (old) {
    const i = board.items.findIndex(
      (n) =>
        n.kind === 'note' &&
        n.x === old.x &&
        n.y === old.y &&
        n.text === old.text,
    );
    if (i < 0) throw Error('That pin changed. Reopen it to edit.');
    board.items.splice(i, 1);
  }
  let added = 0;
  const previous = new Set(
    board.items.filter((n) => n.kind === 'note').map((n) => n.text),
  );
  for (const item of items) {
    if (!old && previous.has(item.text)) continue;
    board.items.push({ ...newCard(board, item.text, 1), ...item });
    previous.add(item.text);
    added++;
  }
  if (!added && !old) throw Error('Already saved on Donna’s board.');
  if (api)
    await api('saveBoard', { projectId, employee: 'donna', board, version });
  else writeBoard('donna', board);
  return board;
}
