// Prints layer L3: the theme ground colours and the transition roads along the region boundaries.

const ROAD_INKS = {
  asphalt: {
    outline: '#5a5d65', curb: '#e0d1b6', surface: '#7d8797', inset: 0.15,
    marks: { colour: '#c9c1ad', width: 0.045, dash: [0.26, 0.50] },
  },
  brick: {
    outline: '#92715f', curb: '#e8d7b8', surface: '#be8d76', inset: 0.13,
    marks: { colour: '#b0816e', width: 0.65, dash: [0.018, 0.23] },
  },
  earth: { outline: '#977e60', curb: '#cdb58f', surface: '#bca080', inset: 0.085 },
  gravel: { outline: '#929179', curb: '#d7cbaa', surface: '#b7b297', inset: 0.075 },
};

function trace(path, points) {
  for (const [i, { x, z }] of points.entries()) {
    // The flat card rotates local (x, -z) onto world (x, z).
    if (i === 0) path.moveTo(x, -z);
    else path.lineTo(x, -z);
  }
}

export function paintGround({ regionColours, roads }, { boundaries }) {
  return (P) => P.draw((ctx) => {
    for (const { label, polygon } of boundaries.outlines) {
      if (polygon.length < 3) continue;
      ctx.beginPath();
      trace(ctx, polygon);
      ctx.closePath();
      ctx.fillStyle = regionColours.get(label);
      ctx.fill();
    }

    // Batch equal strokes onto one print, not overlapping planes/meshes. Round joins bound acute
    // bends to the half-width even on repaired seams; the paper kit clips the print to the card.
    const batches = new Map();
    for (const { edge, type, width } of roads) {
      if (edge.path.length < 2) continue;
      const key = `${type}:${width}`;
      if (!batches.has(key)) batches.set(key, { path: new Path2D(), width, ink: ROAD_INKS[type] });
      trace(batches.get(key).path, edge.path);
    }

    ctx.lineJoin = ctx.lineCap = 'round';
    const stroke = (path, colour, width) => {
      ctx.strokeStyle = colour;
      ctx.lineWidth = width;
      ctx.stroke(path);
    };
    // All casings first, then the pavement: connecting seams don't draw a heavy curb across a junction.
    for (const { path, width, ink } of batches.values()) stroke(path, ink.outline, width);
    for (const { path, width, ink } of batches.values()) stroke(path, ink.curb, width - 0.065);
    for (const { path, width, ink } of batches.values()) stroke(path, ink.surface, width - 2 * ink.inset);
    ctx.lineCap = 'butt';
    for (const { path, ink } of batches.values()) {
      if (!ink.marks) continue;
      const { colour, width, dash } = ink.marks;
      ctx.setLineDash(dash);
      ctx.lineDashOffset = -dash[1] / 2;
      stroke(path, colour, width);
    }
  });
}
