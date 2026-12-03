// The picture: a pseudo-3D mountain road, the cars on it, and the interface.
// The renderer projects road segments from the camera, paints them far to
// near, then draws roadside things, rival cars and the player's car on top,
// and finally the HUD, the menus and the minimap. Everything is canvas, so
// a screenshot is exactly what the player sees.
import {
  CAMERA_HEIGHT,
  DRAW_DISTANCE,
  FIELD,
  LAPS,
  PALETTE,
  ROAD_WIDTH,
  SEGMENT_LENGTH,
  SPEED_SCALE,
} from './config.js';
import { COUNTDOWN_STEP, formatTime, ordinal } from './race.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

/** Camera depth: 1 / tan(fov / 2) for the chase view. */
const CAMERA_DEPTH = 0.84;

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function clamp(value, min, max) {
  return Math.max(min, Math.max(value, max));
}

/** '#rrggbb' plus an alpha, as an rgba() string. */
function hexA(hex, alpha) {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/** A rounded rectangle, filled. */
function roundRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
  ctx.fill();
}

function text(ctx, value, x, y, size, color, align = 'left', weight = 700) {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px system-ui, -apple-system, "Segoe UI", sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(value, x, y);
}

/** A dark chip behind a HUD readout, so text stays readable over the road. */
function chip(ctx, x, y, w, h) {
  ctx.fillStyle = PALETTE.panel;
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 1;
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.stroke();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const width = FIELD.width;
  const height = FIELD.height;
  /** Buttons drawn this frame, for click hit-testing: { id, x, y, w, h }. */
  let buttons = [];
  /** Per-segment projection from the last road pass, for placing cars. */
  let projected = [];

  function project(p, cameraX, cameraY, cameraZ) {
    const dz = p.z - cameraZ;
    const scale = CAMERA_DEPTH / Math.max(1, dz);
    return {
      x: width / 2 + scale * (p.x - cameraX) * (width / 2),
      y: height / 2 - scale * (p.y - cameraY) * (height / 2),
      w: scale * ROAD_WIDTH * (width / 2),
      scale,
    };
  }

  function polygon(ctx, x1, y1, x2, y2, x3, y3, x4, y4, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.lineTo(x3, y3);
    ctx.lineTo(x4, y4);
    ctx.closePath();
    ctx.fill();
  }

  /** The sky, sun, mountains and clouds, sliding sideways with the bends. */
  function drawSky(track, playerX, distance, time) {
    const gradient = ctx.createLinearGradient(0, 0, 0, height * 0.55);
    gradient.addColorStop(0, track.definition.sky[0]);
    gradient.addColorStop(1, track.definition.sky[1]);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height * 0.62);
    // Sun.
    const sunX = width * 0.78 - playerX * 30;
    const sunY = height * 0.16;
    ctx.fillStyle = track.definition.sun;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.beginPath();
    ctx.arc(sunX, sunY, 52, 0, Math.PI * 2);
    ctx.fill();
    // Mountain ridges, two layers, drifting with the road's bend.
    const bend = playerX * 40;
    drawRidge(track.definition.mountainFar, height * 0.42, 90, bend * 0.4, 7, 0.35);
    drawRidge(track.definition.mountainNear, height * 0.5, 60, bend * 0.8, 11, 0.5);
    // Clouds.
    ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
    for (let i = 0; i < 4; i += 1) {
      const cx = ((i * 340 + time * 6) % (width + 260)) - 130;
      const cy = 54 + i * 26;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 64, 16, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + 44, cy + 6, 46, 12, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawRidge(color, baseY, amp, shift, peaks, snow) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(-10, height * 0.62);
    for (let i = 0; i <= peaks; i += 1) {
      const x = (i / peaks) * (width + 20) - 10 + shift;
      const peakY = baseY - amp * (0.4 + 0.6 * Math.abs(Math.sin(i * 2.7 + 1.3)));
      ctx.lineTo(x, peakY);
      ctx.lineTo(x + (width / peaks) / 2, baseY + amp * 0.2);
    }
    ctx.lineTo(width + 10, height * 0.62);
    ctx.closePath();
    ctx.fill();
    // Snow caps on the tallest peaks.
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    for (let i = 0; i <= peaks; i += 1) {
      const x = (i / peaks) * (width + 20) - 10 + shift;
      const peakY = baseY - amp * (0.4 + 0.6 * Math.abs(Math.sin(i * 2.7 + 1.3)));
      if (Math.abs(Math.sin(i * 2.7 + 1.3)) > 0.8) {
        ctx.beginPath();
        ctx.moveTo(x - 26, peakY + amp * snow * 0.5);
        ctx.lineTo(x, peakY);
        ctx.lineTo(x + 26, peakY + amp * snow * 0.5);
        ctx.lineTo(x + 12, peakY + amp * snow * 0.5);
        ctx.lineTo(x, peakY + amp * snow * 0.28);
        ctx.lineTo(x - 12, peakY + amp * snow * 0.5);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  /** The road from the camera forward, far to near, with sprites collected. */
  function drawRoad(state) {
    const { track, player } = state;
    const baseIndex = Math.floor(player.distance / SEGMENT_LENGTH);
    const basePercent = (player.distance % SEGMENT_LENGTH) / SEGMENT_LENGTH;
    const baseSegment = track.segments[baseIndex % track.count];
    const nextSegment = track.segments[(baseIndex + 1) % track.count];
    const playerY = lerp(baseSegment.y, nextSegment.y, basePercent);
    const cameraZ = player.distance - CAMERA_HEIGHT * CAMERA_DEPTH;
    const cameraY = CAMERA_HEIGHT + playerY;
    // The camera sits on the road centre under the player, plus a shake.
    const shake = state.shake || 0;
    const cameraX = player.x * ROAD_WIDTH + (shake ? Math.sin(state.time * 91) * shake * 14 : 0);

    projected = [];
    const sprites = [];
    let x = 0;
    let dx = -(baseSegment.curve * basePercent);
    let maxY = height;
    for (let n = 0; n < DRAW_DISTANCE; n += 1) {
      const segment = track.segments[(baseIndex + n) % track.count];
      const following = track.segments[(baseIndex + n + 1) % track.count];
      const p1 = project({ x: x, y: segment.y, z: (baseIndex + n) * SEGMENT_LENGTH }, cameraX, cameraY, cameraZ);
      const p2 = project({ x: x + dx, y: following.y, z: (baseIndex + n + 1) * SEGMENT_LENGTH }, cameraX, cameraY, cameraZ);
      projected.push({ segment, p1, p2, n });
      x += dx;
      dx += segment.curve;
      // Behind the camera, or hidden behind a hill crest: nothing to paint.
      if (p1.y >= maxY || p2.y >= p1.y) continue;
      maxY = p1.y;
      drawSegment(segment, p1, p2, n);
      if (segment.decor) sprites.push({ segment, p1, p2, decor: segment.decor, kind: 'decor' });
      // The gantry joins the sprite pass: drawing it here would let the
      // grass bands of farther segments paint over it.
      if (segment.index === 0) {
        sprites.push({ segment, p1, p2, kind: 'gantry', z: (baseIndex + n) * SEGMENT_LENGTH });
      }
    }
    // Cars, far to near, over the road.
    for (const rival of state.rivals) {
      const placed = placeOnRoad(rival.distance, rival.x, baseIndex);
      if (placed) sprites.push({ ...placed, kind: 'car', spec: rival, rival: true });
    }
    sprites.sort((a, b) => b.z - a.z);
    for (const sprite of sprites) drawSprite(sprite, state);
    return { cameraY, playerY };
  }

  function drawSegment(segment, p1, p2, n) {
    const track = segment.trackRef;
    const grass = segment.index % 2 === 0 ? track.definition.grass[0] : track.definition.grass[1];
    // Grass fills the whole width between the two projected rows.
    ctx.fillStyle = grass;
    ctx.fillRect(0, p2.y, width, p1.y - p2.y);
    const fog = Math.pow(n / DRAW_DISTANCE, 2);
    drawStrip(p1, p2, -1.28, -1, n % 2 === 0 ? '#c0392b' : '#f5f5f5');
    drawStrip(p1, p2, 1, 1.28, n % 2 === 0 ? '#c0392b' : '#f5f5f5');
    polygon(ctx, p1.x - p1.w, p1.y, p1.x + p1.w, p1.y, p2.x + p2.w, p2.y, p2.x - p2.w, p2.y, track.definition.road);
    // Edge lines and a dashed centre line.
    drawStrip(p1, p2, -1, -0.97, track.definition.roadEdge);
    drawStrip(p1, p2, 0.97, 1, track.definition.roadEdge);
    if (segment.index % 3 === 0) {
      drawStrip(p1, p2, -0.02, 0.02, track.definition.lane);
    }
    if (fog > 0.02) {
      ctx.fillStyle = hexA(track.definition.sky[1], Math.min(0.85, fog * 0.9));
      ctx.fillRect(0, p2.y, width, p1.y - p2.y);
    }
  }

  /** A lengthwise strip of the road between two lateral offsets (-1..1). */
  function drawStrip(p1, p2, from, to, color) {
    polygon(
      ctx,
      p1.x + p1.w * from, p1.y,
      p1.x + p1.w * to, p1.y,
      p2.x + p2.w * to, p2.y,
      p2.x + p2.w * from, p2.y,
      color,
    );
  }

  /** The checkered start/finish gantry across the road at segment 0. */
  function drawGantry(p1, p2) {
    const topY = p2.y - (p1.y - p2.y) * 2.2;
    const leftX = p2.x - p2.w * 1.3;
    const rightX = p2.x + p2.w * 1.3;
    const barH = Math.max(10, (p1.y - p2.y) * 0.9);
    ctx.fillStyle = '#20242c';
    ctx.fillRect(leftX, topY, 10, p1.y - topY);
    ctx.fillRect(rightX - 10, topY, 10, p1.y - topY);
    const squares = 12;
    const sw = (rightX - leftX) / squares;
    for (let i = 0; i < squares; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? '#111111' : '#ffffff';
      ctx.fillRect(leftX + i * sw, topY, sw, barH);
    }
    ctx.fillStyle = '#ffd23e';
    ctx.font = '800 16px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('FINISH', (leftX + rightX) / 2, topY - 8);
  }

  /** Where a car at `distance` and lateral `x` sits on the screen, if visible. */
  function placeOnRoad(distance, lateral, baseIndex) {
    const segmentIndex = Math.floor(distance / SEGMENT_LENGTH);
    const n = segmentIndex - baseIndex;
    if (n < 0 || n >= projected.length) return null;
    const entry = projected[n];
    if (!entry) return null;
    const fraction = (distance % SEGMENT_LENGTH) / SEGMENT_LENGTH;
    const scale = lerp(entry.p1.scale, entry.p2.scale, fraction);
    const roadX = lerp(entry.p1.x, entry.p2.x, fraction);
    const roadW = lerp(entry.p1.w, entry.p2.w, fraction);
    const roadY = lerp(entry.p1.y, entry.p2.y, fraction);
    return {
      x: roadX + scale * lateral * ROAD_WIDTH * (width / 2),
      y: roadY,
      w: roadW,
      scale,
      z: distance,
    };
  }

  function drawSprite(sprite, state) {
    if (sprite.kind === 'decor') {
      drawDecor(sprite, state);
      return;
    }
    if (sprite.kind === 'gantry') {
      drawGantry(sprite.p1, sprite.p2);
      return;
    }
    drawCarSprite(sprite.x, sprite.y, sprite.w, sprite.spec, {
      brake: false,
      steer: 0,
      drifting: false,
      scale: sprite.scale,
      rival: true,
    });
  }

  /** Pines, rocks, signs and flags beside the road. */
  function drawDecor(sprite, state) {
    const { decor, p1, p2 } = sprite;
    const fraction = 0.5;
    const scale = lerp(p1.scale, p2.scale, fraction);
    const roadX = lerp(p1.x, p2.x, fraction);
    const roadW = lerp(p1.w, p2.w, fraction);
    const roadY = lerp(p1.y, p2.y, fraction);
    const x = roadX + scale * decor.side * decor.offset * ROAD_WIDTH * (width / 2);
    const s = scale * (width / 2) * decor.scale;
    if (s < 2 || x < -80 || x > width + 80) return;
    if (decor.kind === 'pine') {
      ctx.fillStyle = '#2d6a2e';
      ctx.beginPath();
      ctx.moveTo(x, roadY - s * 1.9);
      ctx.lineTo(x - s * 0.55, roadY - s * 0.7);
      ctx.lineTo(x - s * 0.28, roadY - s * 0.7);
      ctx.lineTo(x - s * 0.62, roadY);
      ctx.lineTo(x + s * 0.62, roadY);
      ctx.lineTo(x + s * 0.28, roadY - s * 0.7);
      ctx.lineTo(x + s * 0.55, roadY - s * 0.7);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#5a3d24';
      ctx.fillRect(x - s * 0.06, roadY - s * 0.18, s * 0.12, s * 0.18);
    } else if (decor.kind === 'rock') {
      ctx.fillStyle = '#8b8f98';
      ctx.beginPath();
      ctx.ellipse(x, roadY - s * 0.22, s * 0.5, s * 0.32, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#a9adb6';
      ctx.beginPath();
      ctx.ellipse(x - s * 0.12, roadY - s * 0.3, s * 0.28, s * 0.18, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (decor.kind === 'sign') {
      ctx.fillStyle = '#3a3f4a';
      ctx.fillRect(x - 2, roadY - s * 0.9, 4, s * 0.9);
      ctx.fillStyle = '#ffd23e';
      roundRect(ctx, x - s * 0.42, roadY - s * 1.35, s * 0.84, s * 0.5, 3);
      ctx.fill();
      ctx.fillStyle = '#20242c';
      ctx.font = `700 ${Math.max(8, s * 0.3)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('SUMMIT', x, roadY - s * 1.0);
    } else if (decor.kind === 'flag') {
      ctx.fillStyle = '#3a3f4a';
      ctx.fillRect(x - 2, roadY - s * 1.1, 4, s * 1.1);
      ctx.fillStyle = state.track.definition.id === 'ember' ? '#ff9f43' : '#19b8a6';
      ctx.beginPath();
      ctx.moveTo(x, roadY - s * 1.1);
      ctx.lineTo(x + s * 0.6, roadY - s * 0.92);
      ctx.lineTo(x, roadY - s * 0.74);
      ctx.closePath();
      ctx.fill();
    }
  }

  /**
   * A car from behind. `y` is where its wheels touch the road; `w` is the
   * road half-width at that depth, so the car scales with distance. Silhouettes
   * differ by shape: coupe low with a spoiler, muscle widest with a scoop,
   * hatch tall and short with no spoiler.
   */
  function drawCarSprite(x, y, w, spec, options) {
    const carW = Math.max(6, w * 0.34 * (spec.shape === 'muscle' ? 1.12 : spec.shape === 'hatch' ? 0.92 : 1));
    const carH = carW * (spec.shape === 'hatch' ? 0.62 : 0.5);
    if (carW < 4) return;
    const tilt = (options.steer || 0) * 0.06 + (options.drifting ? (options.steer || 0) * 0.1 : 0);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt);
    // Shadow.
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.beginPath();
    ctx.ellipse(0, -carH * 0.04, carW * 0.56, carH * 0.1, 0, 0, Math.PI * 2);
    ctx.fill();
    // Wheels.
    ctx.fillStyle = '#14161a';
    const wheelW = carW * 0.13;
    const wheelH = carH * 0.22;
    ctx.fillRect(-carW * 0.52, -wheelH, wheelW, wheelH);
    ctx.fillRect(carW * 0.52 - wheelW, -wheelH, wheelW, wheelH);
    // Body.
    ctx.fillStyle = spec.color;
    roundRect(ctx, -carW / 2, -carH * 0.78, carW, carH * 0.78, carH * 0.16);
    ctx.fill();
    // Cabin and rear window.
    ctx.fillStyle = spec.dark;
    const cabinW = carW * (spec.shape === 'hatch' ? 0.78 : 0.66);
    roundRect(ctx, -cabinW / 2, -carH * (spec.shape === 'hatch' ? 1.28 : 1.12), cabinW, carH * 0.42, carH * 0.1);
    ctx.fill();
    ctx.fillStyle = '#1d2733';
    roundRect(ctx, -cabinW * 0.36, -carH * (spec.shape === 'hatch' ? 1.22 : 1.06), cabinW * 0.72, carH * 0.3, carH * 0.06);
    ctx.fill();
    // Spoiler, and a scoop on the muscle car.
    if (spec.shape !== 'hatch') {
      ctx.fillStyle = spec.dark;
      ctx.fillRect(-carW * 0.48, -carH * 0.92, carW * 0.96, carH * 0.07);
      ctx.fillRect(-carW * 0.42, -carH * 0.86, carW * 0.1, carH * 0.08);
      ctx.fillRect(carW * 0.32, -carH * 0.86, carW * 0.1, carH * 0.08);
    }
    if (spec.shape === 'muscle') {
      ctx.fillStyle = spec.dark;
      roundRect(ctx, -carW * 0.16, -carH * 0.82, carW * 0.32, carH * 0.12, 2);
      ctx.fill();
    }
    // Tail lights: bright when braking.
    ctx.fillStyle = options.brake ? '#ff2d2d' : '#c22a2a';
    const lightW = carW * 0.2;
    const lightH = carH * 0.09;
    roundRect(ctx, -carW * 0.44, -carH * 0.72, lightW, lightH, 2);
    ctx.fill();
    roundRect(ctx, carW * 0.44 - lightW, -carH * 0.72, lightW, lightH, 2);
    ctx.fill();
    // Rival name tag.
    if (options.rival) {
      ctx.fillStyle = 'rgba(12, 20, 32, 0.75)';
      ctx.font = '700 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      const label = spec.name.toUpperCase();
      const labelW = ctx.measureText(label).width + 12;
      roundRect(ctx, -labelW / 2, -carH * 1.62, labelW, 16, 8);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillText(label, 0, -carH * 1.62 + 12);
    }
    ctx.restore();
  }

  /** Smoke and dust puffs trailing the player's car, in screen space. */
  function drawSparks(state) {
    for (const spark of state.sparks) {
      const age = spark.age / spark.life;
      const lateral = (spark.x - state.player.x) * 320;
      const x = width / 2 + lateral + (spark.jx || 0) * age;
      // Puffs rise as they age, clearing the car's roofline so they read.
      const y = height - 90 - age * 170;
      const radius = 10 + age * 26;
      ctx.fillStyle = spark.kind === 'smoke'
        ? `rgba(235, 235, 235, ${0.7 * (1 - age)})`
        : `rgba(214, 186, 140, ${0.65 * (1 - age)})`;
      ctx.beginPath();
      ctx.arc(x, y, Math.max(2, radius), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /** The player's car, big at the bottom centre, leaning into the steering. */
  function drawPlayerCar(state) {
    const { player } = state;
    const maxSpeed = 12000 * player.car.topSpeed;
    const speedRatio = player.speed / maxSpeed;
    const baseY = height - 8;
    const w = ROAD_WIDTH * 0.42;
    const bounce = player.offroad ? Math.sin(state.time * 47) * 3 * speedRatio : 0;
    const driftTilt = player.drifting ? player.steer * 0.12 : player.steer * 0.05;
    const drive = state.drive || { brake: false, steer: 0, drift: false };
    ctx.save();
    ctx.translate(width / 2 + driftTilt * 60, baseY + bounce);
    drawCarSprite(0, 0, w, player.car, {
      brake: drive.brake,
      steer: player.steer,
      drifting: player.drifting,
    });
    ctx.restore();
    // Speed lines at the edges when flat out.
    if (speedRatio > 0.8) {
      ctx.strokeStyle = `rgba(255, 255, 255, ${(speedRatio - 0.8) * 2.2})`;
      ctx.lineWidth = 2;
      for (let i = 0; i < 6; i += 1) {
        const y = 120 + i * 90 + ((state.time * 900 + i * 137) % 90);
        const len = 40 + speedRatio * 90;
        ctx.beginPath();
        ctx.moveTo(26, y);
        ctx.lineTo(26 + len, y);
        ctx.moveTo(width - 26, y + 40);
        ctx.lineTo(width - 26 - len, y + 40);
        ctx.stroke();
      }
    }
  }

  /** Track shape, finish marker and car dots, bottom left. */
  function drawMinimap(state) {
    const outline = state.track.outline;
    const mapW = 208;
    const mapH = 128;
    const mapX = 24;
    const mapY = height - mapH - 24;
    chip(ctx, mapX - 10, mapY - 10, mapW + 20, mapH + 20);
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const point of outline) {
      minX = Math.min(minX, point.x);
      maxX = Math.max(maxX, point.x);
      minZ = Math.min(minZ, point.z);
      maxZ = Math.max(maxZ, point.z);
    }
    const scale = Math.min(mapW / (maxX - minX || 1), mapH / (maxZ - minZ || 1));
    const toMap = (point) => ({
      x: mapX + (point.x - minX) * scale + (mapW - (maxX - minX) * scale) / 2,
      y: mapY + (point.z - minZ) * scale + (mapH - (maxZ - minZ) * scale) / 2,
    });
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    outline.forEach((point, i) => {
      const p = toMap(point);
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.closePath();
    ctx.stroke();
    const start = toMap(outline[0]);
    ctx.fillStyle = '#ffd23e';
    ctx.beginPath();
    ctx.arc(start.x, start.y, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#20242c';
    ctx.lineWidth = 1;
    ctx.stroke();
    const dot = (distance, color, radius) => {
      const wrapped = ((distance % state.track.length) + state.track.length) % state.track.length;
      const index = Math.floor(wrapped / SEGMENT_LENGTH) % state.track.count;
      const p = toMap(outline[index]);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#20242c';
      ctx.lineWidth = 1;
      ctx.stroke();
    };
    for (const rival of state.rivals) dot(rival.distance, rival.color, 4);
    dot(state.player.distance, '#ffffff', 5);
  }

  function drawHud(state) {
    const { player, race, rivals } = state;
    const position = race.phase === 'finished' && race.finalPosition ? race.finalPosition : (state.position ?? 1);
    const speedKmh = Math.round(player.speed * SPEED_SCALE);
    // Position, top left.
    chip(ctx, 24, 20, 150, 76);
    text(ctx, ordinal(position), 36, 68, 40, '#ffffff', 'left', 800);
    text(ctx, `of ${rivals.length + 1}`, 108, 66, 18, PALETTE.muted, 'left', 600);
    text(ctx, state.track.definition.name.toUpperCase(), 36, 88, 12, PALETTE.muted, 'left', 700);
    // Lap and time, top centre.
    chip(ctx, width / 2 - 110, 20, 220, 76);
    text(ctx, `LAP ${race.lap}/${LAPS}`, width / 2, 56, 30, '#ffffff', 'center', 800);
    text(ctx, formatTime(race.raceTime), width / 2, 84, 18, PALETTE.muted, 'center', 600);
    // Speed, top right.
    chip(ctx, width - 174, 20, 150, 76);
    text(ctx, String(Math.max(0, speedKmh)), width - 84, 68, 40, '#ffffff', 'center', 800);
    text(ctx, 'km/h', width - 40, 66, 14, PALETTE.muted, 'left', 600);
    text(ctx, player.car.name.toUpperCase(), width - 99, 88, 12, PALETTE.muted, 'center', 700);
    // Slipstream badge.
    if (player.slipstream && race.phase === 'race') {
      chip(ctx, width / 2 - 80, 108, 160, 34);
      text(ctx, 'SLIPSTREAM +', width / 2, 132, 16, PALETTE.accent, 'center', 800);
    }
    // Best lap, bottom right.
    if (race.bestLap !== null || race.lapTimes.length > 0) {
      chip(ctx, width - 264, height - 62, 240, 38);
      text(ctx, `BEST LAP  ${formatTime(race.bestLap)}`, width - 144, height - 36, 15, PALETTE.muted, 'center', 700);
    }
    drawMinimap(state);
    // Centre flash messages.
    if (state.flash && state.flashUntil > state.time) {
      const alpha = clamp((state.flashUntil - state.time) / 0.4, 0, 1);
      ctx.fillStyle = `rgba(255, 210, 62, ${alpha})`;
      ctx.font = '800 44px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(state.flash, width / 2, 210);
    }
    // Drift tag by the player's car.
    if (player.drifting && race.phase === 'race') {
      ctx.fillStyle = PALETTE.accent;
      ctx.font = '800 22px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('DRIFT', width / 2, height - 168);
    }
  }

  /** The 3-2-1-GO lights over the road. */
  function drawCountdown(state) {
    const { race } = state;
    const lit = Math.floor(race.countdown / COUNTDOWN_STEP);
    const go = race.phase === 'race' && race.raceTime < 0.6;
    ctx.fillStyle = 'rgba(12, 20, 32, 0.55)';
    roundRect(ctx, width / 2 - 150, 120, 300, 96, 16);
    ctx.fill();
    for (let i = 0; i < 3; i += 1) {
      const x = width / 2 - 80 + i * 80;
      const on = go || i < lit;
      ctx.fillStyle = on ? '#ff3b30' : '#4a4f58';
      if (go) ctx.fillStyle = '#7ee787';
      ctx.beginPath();
      ctx.arc(x, 168, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
      ctx.beginPath();
      ctx.arc(x - 8, 160, 8, 0, Math.PI * 2);
      ctx.fill();
    }
    if (go) {
      ctx.fillStyle = '#7ee787';
      ctx.font = '800 40px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('GO!', width / 2, 260);
    }
  }

  function drawTitle(state) {
    buttons = [];
    ctx.fillStyle = 'rgba(10, 16, 26, 0.55)';
    ctx.fillRect(0, 0, width, height);
    text(ctx, 'SWITCHBACK', width / 2, 150, 72, '#ffffff', 'center', 900);
    text(ctx, 'SUMMIT', width / 2, 214, 72, PALETTE.accent, 'center', 900);
    text(ctx, 'A mountain-pass sprint. Three laps, five rivals, one hairpin that forgives nothing.', width / 2, 252, 18, PALETTE.muted, 'center', 600);
    // Car cards.
    const cardW = 250;
    const cardH = 150;
    const gap = 24;
    const totalW = cardW * 3 + gap * 2;
    const startX = (width - totalW) / 2;
    state.cars.forEach((car, i) => {
      const x = startX + i * (cardW + gap);
      const y = 300;
      const selected = i === state.selectedCar;
      ctx.fillStyle = selected ? 'rgba(255, 210, 62, 0.16)' : PALETTE.panel;
      ctx.strokeStyle = selected ? PALETTE.accent : PALETTE.panelEdge;
      ctx.lineWidth = selected ? 3 : 1;
      roundRect(ctx, x, y, cardW, cardH, 14);
      ctx.fill();
      ctx.stroke();
      drawCarSprite(x + cardW / 2, y + 116, ROAD_WIDTH * 0.15, car, { brake: false, steer: 0, drifting: false });
      text(ctx, car.name.toUpperCase(), x + cardW / 2, y + 28, 22, '#ffffff', 'center', 800);
      text(ctx, car.blurb, x + cardW / 2, y + 140, 12, PALETTE.muted, 'center', 600);
      buttons.push({ id: `car-${i}`, x, y, w: cardW, h: cardH });
    });
    // Track cards.
    const trackW = 386;
    const trackH = 64;
    state.tracks.forEach((trackDef, i) => {
      const x = width / 2 - trackW - 12 + i * (trackW + 24);
      const y = 478;
      const selected = i === state.selectedTrack;
      ctx.fillStyle = selected ? 'rgba(255, 210, 62, 0.16)' : PALETTE.panel;
      ctx.strokeStyle = selected ? PALETTE.accent : PALETTE.panelEdge;
      ctx.lineWidth = selected ? 3 : 1;
      roundRect(ctx, x, y, trackW, trackH, 12);
      ctx.fill();
      ctx.stroke();
      text(ctx, trackDef.name, x + 20, y + 28, 20, '#ffffff', 'left', 800);
      text(ctx, trackDef.blurb, x + 20, y + 50, 12, PALETTE.muted, 'left', 600);
      buttons.push({ id: `track-${i}`, x, y, w: trackW, h: trackH });
    });
    // Start button.
    const startW = 300;
    const startH = 62;
    const btnX = width / 2 - startW / 2;
    const btnY = 566;
    ctx.fillStyle = PALETTE.accent;
    roundRect(ctx, btnX, btnY, startW, startH, 14);
    ctx.fill();
    text(ctx, 'START RACE', width / 2, btnY + 41, 26, '#20242c', 'center', 900);
    buttons.push({ id: 'start', x: btnX, y: btnY, w: startW, h: startH });
    text(ctx, 'Arrows / WASD or touch buttons to drive · Space / DRIFT to drift · P to pause · Click the cards to choose', width / 2, 664, 14, PALETTE.muted, 'center', 600);
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(10, 16, 26, 0.66)';
    ctx.fillRect(0, 0, width, height);
    text(ctx, 'PAUSED', width / 2, height / 2 - 10, 56, '#ffffff', 'center', 900);
    text(ctx, 'Press P or Enter to keep racing', width / 2, height / 2 + 34, 18, PALETTE.muted, 'center', 600);
  }

  function drawResults(state) {
    const { race } = state;
    ctx.fillStyle = 'rgba(10, 16, 26, 0.72)';
    ctx.fillRect(0, 0, width, height);
    const won = race.finalPosition === 1;
    text(ctx, won ? 'SUMMIT CONQUERED' : 'RACE OVER', width / 2, 170, 54, won ? PALETTE.accent : '#ffffff', 'center', 900);
    text(ctx, `You finished ${ordinal(race.finalPosition)} of ${state.rivals.length + 1}`, width / 2, 214, 22, PALETTE.muted, 'center', 600);
    chip(ctx, width / 2 - 210, 250, 420, 150);
    text(ctx, 'TOTAL TIME', width / 2, 292, 15, PALETTE.muted, 'center', 700);
    text(ctx, formatTime(race.finalTime), width / 2, 336, 40, '#ffffff', 'center', 800);
    text(ctx, `BEST LAP   ${formatTime(race.bestLap)}`, width / 2, 376, 17, PALETTE.muted, 'center', 700);
    if (state.newBest) text(ctx, 'NEW BEST TIME FOR THIS TRACK', width / 2, 436, 18, PALETTE.accent, 'center', 800);
    race.lapTimes.forEach((lapTime, i) => {
      text(ctx, `Lap ${i + 1}   ${formatTime(lapTime)}`, width / 2, 478 + i * 26, 16, PALETTE.muted, 'center', 600);
    });
    text(ctx, 'Enter — race again      T — back to the title', width / 2, 620, 16, PALETTE.muted, 'center', 600);
  }

  /**
   * Paint one frame. `screen` is one of the SCREEN_* constants; the title
   * screen draws the world in attract mode behind the menu.
   */
  function draw(state, screen) {
    buttons = [];
    ctx.clearRect(0, 0, width, height);
    // Segments need their track for the palette; hang it on the segment list.
    for (const segment of state.track.segments) segment.trackRef = state.track;
    drawSky(state.track, state.player.x, state.player.distance, state.time);
    drawRoad(state);
    drawPlayerCar(state);
    drawSparks(state);
    if (screen === SCREEN_TITLE) {
      drawTitle(state);
    } else if (screen === SCREEN_COUNTDOWN || (screen === SCREEN_PLAY && state.race.phase === 'countdown')) {
      drawCountdown(state);
      drawHud(state);
    } else if (screen === SCREEN_PLAY) {
      drawHud(state);
    } else if (screen === SCREEN_PAUSED) {
      drawHud(state);
      drawPaused();
    } else if (screen === SCREEN_OVER) {
      drawHud(state);
      drawResults(state);
    }
  }

  return { draw, buttons: () => buttons };
}
