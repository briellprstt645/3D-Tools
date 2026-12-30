import test from 'node:test';
import assert from 'node:assert/strict';
import { createTraceMask, removeEdgeBackground, traceSilhouette } from '../src/image-processing.js';

test('traces one outer shape and a transparent hole', () => {
  const width = 5;
  const height = 5;
  const mask = new Uint8Array(width * height).fill(1);
  mask[2 * width + 2] = 0;

  const [shape] = traceSilhouette(mask, width, height);
  assert.equal(traceSilhouette(mask, width, height).length, 1);
  assert.equal(shape.outer.length, 4);
  assert.equal(shape.holes.length, 1);
  assert.equal(shape.holes[0].length, 4);
});

test('keeps diagonally touching pixels as separate outlines', () => {
  const mask = new Uint8Array([
    1, 0,
    0, 1,
  ]);

  assert.equal(traceSilhouette(mask, 2, 2).length, 2);
});

test('removes a uniform edge background without changing the foreground', () => {
  const pixels = new Uint8ClampedArray(3 * 3 * 4);
  for (let i = 0; i < pixels.length; i += 4) {
    pixels[i] = 255;
    pixels[i + 1] = 255;
    pixels[i + 2] = 255;
    pixels[i + 3] = 255;
  }
  const center = (1 * 3 + 1) * 4;
  pixels[center] = 230;
  pixels[center + 1] = 20;
  pixels[center + 2] = 40;

  const result = removeEdgeBackground(pixels, 3, 3);
  assert.equal(result[3], 0);
  assert.equal(result[center + 3], 255);
});

test('preserves existing alpha and creates a resized alpha mask', () => {
  const pixels = new Uint8ClampedArray([
    0, 0, 0, 255, 0, 0, 0, 0,
    0, 0, 0, 255, 0, 0, 0, 255,
  ]);
  assert.deepEqual([...removeEdgeBackground(pixels, 2, 2)], [...pixels]);
  assert.deepEqual([...createTraceMask(pixels, 2, 2, 2, 2, 12)], [1, 0, 1, 1]);
});
