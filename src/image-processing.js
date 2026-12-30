import { config } from '../config.js';

const pixelIndex = (x, y, width) => (y * width + x) * 4;
const vertexKey = (x, y) => `${x},${y}`;

function colorDistance(data, index, color) {
  const red = data[index] - color[0];
  const green = data[index + 1] - color[1];
  const blue = data[index + 2] - color[2];
  return Math.sqrt(red * red + green * green + blue * blue);
}

function sampleCornerColor(data, width, height, tolerance) {
  const corners = [
    pixelIndex(0, 0, width),
    pixelIndex(width - 1, 0, width),
    pixelIndex(0, height - 1, width),
    pixelIndex(width - 1, height - 1, width),
  ].filter((index) => data[index + 3] > 245);
  if (!corners.length) return null;

  const red = corners.reduce((sum, index) => sum + data[index], 0) / corners.length;
  const green = corners.reduce((sum, index) => sum + data[index + 1], 0) / corners.length;
  const blue = corners.reduce((sum, index) => sum + data[index + 2], 0) / corners.length;
  const color = [red, green, blue];
  if (corners.some((index) => colorDistance(data, index, color) > tolerance)) return null;
  return color;
}

export function removeEdgeBackground(imageData, width, height, tolerance = config.backgroundTolerance) {
  const data = new Uint8ClampedArray(imageData);
  if (width < 2 || height < 2 || data.length !== width * height * 4) return data;
  let hasTransparency = false;
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] < 245) {
      hasTransparency = true;
      break;
    }
  }
  if (hasTransparency) return data;

  const background = sampleCornerColor(data, width, height, tolerance);
  if (!background) return data;

  const total = width * height;
  const visited = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;
  const enqueue = (x, y) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return;
    const point = y * width + x;
    if (visited[point]) return;
    visited[point] = 1;
    const index = point * 4;
    if (data[index + 3] === 0 || colorDistance(data, index, background) > tolerance) return;
    queue[tail++] = point;
  };

  for (let x = 0; x < width; x++) {
    enqueue(x, 0);
    enqueue(x, height - 1);
  }
  for (let y = 1; y < height - 1; y++) {
    enqueue(0, y);
    enqueue(width - 1, y);
  }

  while (head < tail) {
    const point = queue[head++];
    const index = point * 4;
    data[index + 3] = 0;
    const x = point % width;
    const y = Math.floor(point / width);
    enqueue(x - 1, y);
    enqueue(x + 1, y);
    enqueue(x, y - 1);
    enqueue(x, y + 1);
  }
  return data;
}

function signedArea(points) {
  let area = 0;
  for (let i = 0; i < points.length; i++) {
    const current = points[i];
    const next = points[(i + 1) % points.length];
    area += current[0] * next[1] - next[0] * current[1];
  }
  return area / 2;
}

function simplifyCollinear(points) {
  if (points.length < 4) return points;
  const result = [];
  for (let i = 0; i < points.length; i++) {
    const previous = points[(i + points.length - 1) % points.length];
    const current = points[i];
    const next = points[(i + 1) % points.length];
    const cross = (current[0] - previous[0]) * (next[1] - current[1])
      - (current[1] - previous[1]) * (next[0] - current[0]);
    if (Math.abs(cross) > 1e-8) result.push(current);
  }
  return result;
}

function pointInPolygon(point, polygon) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i];
    const b = polygon[j];
    const crosses = ((a[1] > point[1]) !== (b[1] > point[1]))
      && point[0] < ((b[0] - a[0]) * (point[1] - a[1])) / (b[1] - a[1]) + a[0];
    if (crosses) inside = !inside;
  }
  return inside;
}

function interiorPoint(points, area) {
  const a = points[0];
  const b = points[1];
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const length = Math.hypot(dx, dy) || 1;
  const direction = area > 0 ? 1 : -1;
  return [
    (a[0] + b[0]) / 2 - dy / length * 0.2 * direction,
    (a[1] + b[1]) / 2 + dx / length * 0.2 * direction,
  ];
}

function edgeDirection(edge) {
  if (edge.y1 === edge.y2) return edge.x2 > edge.x1 ? 0 : 2;
  return edge.y2 > edge.y1 ? 1 : 3;
}

export function traceSilhouette(mask, width, height, maxPoints = config.maxContourPoints) {
  if (!(mask instanceof Uint8Array) || mask.length !== width * height || width < 1 || height < 1) {
    throw new Error('Mask gambar tidak valid.');
  }

  const edges = [];
  const addEdge = (x1, y1, x2, y2) => {
    edges.push({ x1, y1, x2, y2, direction: edgeDirection({ x1, y1, x2, y2 }) });
    if (edges.length > maxPoints) throw new Error('Kontur terlalu rumit. Coba gambar dengan resolusi lebih rendah.');
  };

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!mask[y * width + x]) continue;
      if (y === 0 || !mask[(y - 1) * width + x]) addEdge(x, y, x + 1, y);
      if (x === width - 1 || !mask[y * width + x + 1]) addEdge(x + 1, y, x + 1, y + 1);
      if (y === height - 1 || !mask[(y + 1) * width + x]) addEdge(x + 1, y + 1, x, y + 1);
      if (x === 0 || !mask[y * width + x - 1]) addEdge(x, y + 1, x, y);
    }
  }
  if (!edges.length) return [];

  const outgoing = new Map();
  edges.forEach((edge, index) => {
    const key = vertexKey(edge.x1, edge.y1);
    if (!outgoing.has(key)) outgoing.set(key, []);
    outgoing.get(key).push(index);
  });

  const visited = new Uint8Array(edges.length);
  const loops = [];
  const turnPriority = [1, 0, 3, 2];
  for (let start = 0; start < edges.length; start++) {
    if (visited[start]) continue;
    const first = edges[start];
    const points = [];
    let current = start;
    let closed = false;
    for (let step = 0; step <= edges.length; step++) {
      const edge = edges[current];
      if (visited[current]) break;
      visited[current] = 1;
      points.push([edge.x1, edge.y1]);
      if (edge.x2 === first.x1 && edge.y2 === first.y1) {
        closed = true;
        break;
      }
      const candidates = (outgoing.get(vertexKey(edge.x2, edge.y2)) || [])
        .filter((index) => !visited[index]);
      if (!candidates.length) break;
      candidates.sort((left, right) => {
        const leftTurn = (edges[left].direction - edge.direction + 4) % 4;
        const rightTurn = (edges[right].direction - edge.direction + 4) % 4;
        return turnPriority.indexOf(leftTurn) - turnPriority.indexOf(rightTurn);
      });
      current = candidates[0];
    }
    if (!closed || points.length < 4) continue;
    const contour = simplifyCollinear(points);
    const area = signedArea(contour);
    if (contour.length >= 3 && Math.abs(area) >= 1) loops.push({ points: contour, area });
  }

  const parents = loops.map((loop, index) => {
    const sample = interiorPoint(loop.points, loop.area);
    let parent = -1;
    let smallestArea = Infinity;
    loops.forEach((candidate, candidateIndex) => {
      const area = Math.abs(candidate.area);
      if (candidateIndex === index || area <= Math.abs(loop.area) || area >= smallestArea) return;
      if (pointInPolygon(sample, candidate.points)) {
        parent = candidateIndex;
        smallestArea = area;
      }
    });
    return parent;
  });

  const depthOf = (index) => {
    let depth = 0;
    let parent = parents[index];
    while (parent !== -1) {
      depth++;
      parent = parents[parent];
    }
    return depth;
  };
  const shapes = [];
  loops.forEach((loop, index) => {
    if (depthOf(index) % 2 !== 0) return;
    const holes = loops
      .filter((candidate, candidateIndex) => parents[candidateIndex] === index && depthOf(candidateIndex) % 2 === 1)
      .map((candidate) => candidate.points);
    shapes.push({ outer: loop.points, holes });
  });
  return shapes;
}

export function createTraceMask(imageData, width, height, traceWidth, traceHeight, alphaThreshold = config.alphaThreshold) {
  if (imageData.length !== width * height * 4 || traceWidth < 1 || traceHeight < 1) {
    throw new Error('Ukuran gambar tidak valid.');
  }
  const mask = new Uint8Array(traceWidth * traceHeight);
  for (let y = 0; y < traceHeight; y++) {
    const sourceY = Math.min(height - 1, Math.floor(y * height / traceHeight));
    for (let x = 0; x < traceWidth; x++) {
      const sourceX = Math.min(width - 1, Math.floor(x * width / traceWidth));
      mask[y * traceWidth + x] = imageData[pixelIndex(sourceX, sourceY, width) + 3] > alphaThreshold ? 1 : 0;
    }
  }
  return mask;
}
