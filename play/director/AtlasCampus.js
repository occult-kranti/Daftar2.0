// Architectural lots use the same promenade, doors and dimensions as Classic.
// Render each distinct lot once at 2x. Walking only translates these canvases.
export function atlasLot(index, width, height) {
  const tile = document.createElement('canvas');
  tile.width = width * 2;
  tile.height = height * 2;
  const c = tile.getContext('2d');
  c.scale(2, 2);
  const box = (x, y, w, h, fill, r = 0, stroke) => {
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    c.fillStyle = fill;
    c.fill();
    if (stroke) {
      c.strokeStyle = stroke;
      c.stroke();
    }
  };
  const line = (d, color, w = 1) => {
    c.strokeStyle = color;
    c.lineWidth = w;
    c.stroke(new Path2D(d));
    c.lineWidth = 1;
  };
  const dot = (x, y, r, fill) => {
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fillStyle = fill;
    c.fill();
  };
  const grove = (x, y, r, i) => {
    const [base, light] = [
      ['#5c9478', '#8abe8d'],
      ['#719d68', '#add18b'],
      ['#407c68', '#6ca888'],
      ['#a5aa5d', '#d7d887'],
    ][i % 4];
    dot(x + 6, y + 10, r + 2, '#244c4030');
    dot(x, y, r, base);
    dot(x - r * 0.12, y - r * 0.15, r * 0.88, light);
    for (let j = 0; j < 8; j++) {
      const a = j * 2.4 + i,
        d = r * (0.25 + j * 0.066);
      dot(
        x + d * Math.cos(a),
        y + d * Math.sin(a),
        r * 0.26,
        j % 3 === 1 ? '#ffffff27' : '#174a3910',
      );
    }
    c.save();
    c.translate(x, y);
    c.scale(r / 30, r / 30);
    c.rotate(i);
    line(
      'M-19 -8L0 0L10 19M-5 -2L-3 -19M0 0L19 -8M-11 13L0 0',
      '#26554048',
      1.4,
    );
    c.restore();
  };

  box(0, 0, width, height, '#dce6d2');
  for (let x = 0; x < width; x += 32) {
    for (let y = 0; y < 365; y += 32)
      box(x, y, 32, 32, '#ffffff00', 0, '#a5bca83d');
  }
  // Paths, planters and the riverside promenade run across tile boundaries.
  box(0, 46, width, 38, '#f3f0e6');
  box(0, 349, width, 194, '#eeeade');
  box(0, 364, width, 160, '#faf8f1');
  for (let i = 0; i < 14; i++) {
    box(i * 32, 364, 32, 160, '#ffffff00', 0, '#d9d9cd80');
    box(i * 32, 530, 30, 9, '#cfcaba', 2);
  }
  line('M0 394H448M0 493H448', '#dbded5');
  c.setLineDash([8, 12]);
  line('M0 444H448', '#a8bdb4', 1.4);
  c.setLineDash([]);
  box(0, 543, width, 110, '#a6d6ce');
  box(0, 543, width, 13, '#7bbbb980');
  for (let j = 0; j < 21; j++) {
    const x = (j * 79) % 382,
      y = 557 + ((j * 29) % 87);
    line(`M${x} ${y}q12 -4 24 0t24 0`, '#ffffff86', 1.5);
  }
  for (const x of [60, 340]) {
    box(x, 513, 51, 13, '#77593c42', 3);
    box(x, 509, 51, 13, '#b88259', 3);
    for (const y of [513, 518]) box(x + 2, y, 47, 1, '#e7bd96');
    for (const a of [5, 42]) box(x + a, 508, 3, 15, '#445a51');
  }
  if (index < 0) {
    box(126, 103, 196, 218, '#bdd7af', 95);
    box(142, 119, 164, 186, '#f6f3e6', 82);
    box(161, 139, 126, 146, '#b3d7cd', 63, '#8fb7a9');
    dot(224, 212, 35, '#e2f4ec');
    dot(224, 212, 28, '#91c8bc');
    dot(224, 212, 11, '#f7fbef');
    for (let j = 0; j < 5; j++)
      for (const x of [82, 365])
        grove(x + Math.sin(j) * 23, 120 + j * 48, 24 + (j % 2) * 6, j);
  } else {
    const roof = [
      '#4c8b82',
      '#7c969c',
      '#b38462',
      '#417469',
      '#788ba7',
      '#9e9d66',
    ][index];
    box(166, 82, 116, 280, '#f6f3e8');
    // Recessed lobby behind a portico and planted terraces.
    box(81, 149, 310, 201, '#254b4429', 9);
    box(72, 141, 304, 187, '#385c56', 5);
    for (let i = 0; i < 15; i++) {
      box(79 + i * 20, 278, 15, 46, '#93c3be');
      box(79 + i * 20, 281, 15, 9, '#558884');
    }
    box(65, 119, 318, 175, '#f9f8ef', 5, '#92a99b');
    box(74, 128, 300, 156, roof, 4);
    for (let j = 0; j < 17; j++) box(79 + j * 18, 130, 1, 152, '#ffffff32');
    for (const x of [86, 291]) {
      box(x + 4, 150, 71, 119, '#1c403e49', 3);
      box(x, 145, 71, 118, '#f4f1e6', 3);
      box(x + 5, 150, 61, 108, '#bed3af', 3);
      for (let j = 0; j < 4; j++)
        grove(x + 28 + (j % 2) * 16, 166 + j * 25, 14, (index + j) % 3);
    }
    box(178, 139, 95, 116, '#173c3840', 4);
    box(173, 134, 95, 116, '#fffefa', 4);
    for (let i = 0; i < 3; i++)
      for (let j = 0; j < 5; j++) {
        box(
          180 + i * 28,
          141 + j * 21,
          25,
          18,
          j < 3 ? '#b0d9dd' : '#83aeb4',
          1,
          '#679195',
        );
      }
    line('M185 194L226 146M209 209L248 159', '#ffffff70', 3);
    box(193, 303, 62, 28, '#2d5555');
    box(197, 304, 25, 26, '#80b1ae');
    box(226, 304, 25, 26, '#80b1ae');
    for (let i = 0; i < 4; i++)
      box(185 - i * 4, 330 + i * 6, 78 + i * 8, 6, '#fefdf8', 1, '#c6cbbf');
    box(173, 295, 102, 13, '#17383355', 1);
    box(171, 285, 106, 15, '#f5e6ca', 2, '#987d59');
    for (let i = 0; i < 14; i++) box(176 + i * 7, 286, 2, 13, '#c49b60');
  }
  for (let j = 0; j < 6; j++)
    grove(39 + j * 72, 17 + (j % 2) * 11, 24 + (j % 3) * 4, j);
  for (const x of [33, 413])
    for (let j = 0; j < 4; j++) grove(x, 125 + 62 * j, 25 + (j % 2) * 5, j);
  for (const x of [90, 283]) {
    box(x, 335, 76, 22, '#99b48e', 11);
    for (let j = 0; j < 5; j++)
      dot(x + 10 + j * 14, 346, 7, j % 2 ? '#89a76a' : '#538566');
  }
  return tile;
}
