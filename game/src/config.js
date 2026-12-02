// Switchback Summit: every tuning number, car and track in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to the
// window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** One road segment is 200 world units long; the camera sits this high above the road. */
export const SEGMENT_LENGTH = 200;
export const ROAD_WIDTH = 2100;
export const CAMERA_HEIGHT = 1050;
/** How many segments ahead the renderer draws. */
export const DRAW_DISTANCE = 200;
/** Player top speed in world units per second; shown as km/h by SPEED_SCALE. */
export const BASE_MAX_SPEED = SEGMENT_LENGTH / STEP;
export const SPEED_SCALE = 320 / BASE_MAX_SPEED;

export const LAPS = 3;
export const RIVAL_COUNT = 5;

/** Steering: how far across the road one second of full steer moves the car. */
export const STEER_RATE = 2.6;
/**
 * Centrifugal push on a curve. Strong enough that a hairpin cannot be held
 * at full speed: the car is flung wide unless the driver brakes early or
 * drifts through it. Sweepers (bend 3 or less) stay flat-out.
 */
export const CENTRIFUGAL = 0.75;
/** Off the road the car is dragged toward this share of its top speed. */
export const OFFROAD_MAX = 0.42;

export const CARS = [
  {
    id: 'comet',
    name: 'Comet',
    blurb: 'Balanced coupe, forgiving in the bends.',
    color: '#19b8a6',
    dark: '#0e7a6e',
    topSpeed: 1.0,
    accel: 1.0,
    grip: 1.0,
    shape: 'coupe',
  },
  {
    id: 'boulder',
    name: 'Boulder',
    blurb: 'Heavy muscle car, fastest on the straights.',
    color: '#e8722a',
    dark: '#a34d16',
    topSpeed: 1.08,
    accel: 0.82,
    grip: 0.92,
    shape: 'muscle',
  },
  {
    id: 'wasp',
    name: 'Wasp',
    blurb: 'Light hatch. Darts off the line.',
    color: '#f2c94c',
    dark: '#b08d1e',
    topSpeed: 0.94,
    accel: 1.18,
    grip: 1.12,
    shape: 'hatch',
  },
];

/**
 * A track is a list of sections. Each section runs `len` segments with a steady
 * `curve` (-6 hard left .. +6 hard right, 0 straight) and climbs `hill` world
 * units from its start to its end. Curves are eased in and out so the road
 * never kinks. The finish line sits at the start of the first section.
 */
export const TRACKS = [
  {
    id: 'summit',
    name: 'Summit Loop',
    blurb: 'Mountain pass. Long sweepers, one hairpin, a climb to the clouds.',
    sky: ['#7ec8ee', '#cfeefb'],
    sun: '#fff3b0',
    mountainFar: '#8fa8c8',
    mountainNear: '#5f7fa8',
    grass: ['#4f9e4d', '#479146'],
    road: '#565b66',
    roadEdge: '#e8e8e8',
    lane: '#f5d76e',
    sections: [
      { len: 40, curve: 0, hill: 0 },
      { len: 30, curve: 2, hill: 300 },
      { len: 25, curve: 0, hill: 500 },
      { len: 35, curve: -3, hill: 400 },
      { len: 20, curve: 0, hill: 0 },
      { len: 18, curve: 5, hill: -200 },
      { len: 30, curve: 0, hill: -600 },
      { len: 35, curve: -2, hill: -300 },
      { len: 22, curve: 3, hill: 200 },
      { len: 18, curve: -4, hill: 100 },
      { len: 40, curve: 0, hill: 0 },
      { len: 30, curve: 2, hill: -100 },
      { len: 25, curve: -2, hill: -300 },
      { len: 35, curve: 0, hill: 0 },
      { len: 28, curve: 4, hill: 0 },
      { len: 30, curve: 0, hill: 0 },
    ],
  },
  {
    id: 'ember',
    name: 'Ember Descent',
    blurb: 'Sunset technical. Tight S-bends, blind crests, no room to breathe.',
    sky: ['#ff9e5e', '#ffd9a0'],
    sun: '#fff0c0',
    mountainFar: '#a86a72',
    mountainNear: '#7a4a58',
    grass: ['#8a7a3d', '#7d6f38'],
    road: '#4e4a58',
    roadEdge: '#f0e6d2',
    lane: '#f5d76e',
    sections: [
      { len: 30, curve: 0, hill: -200 },
      { len: 22, curve: -4, hill: -400 },
      { len: 18, curve: 4, hill: -200 },
      { len: 20, curve: -3, hill: -500 },
      { len: 15, curve: 0, hill: 0 },
      { len: 25, curve: 5, hill: -300 },
      { len: 20, curve: -5, hill: -200 },
      { len: 30, curve: 0, hill: -600 },
      { len: 22, curve: 3, hill: 200 },
      { len: 22, curve: -3, hill: 100 },
      { len: 18, curve: 4, hill: -100 },
      { len: 30, curve: 0, hill: -300 },
      { len: 25, curve: -2, hill: 700 },
      { len: 30, curve: 2, hill: 1100 },
      { len: 28, curve: 0, hill: 700 },
    ],
  },
];

export const PALETTE = {
  text: '#ffffff',
  muted: '#dfe8f2',
  panel: 'rgba(12, 20, 32, 0.72)',
  panelEdge: 'rgba(255, 255, 255, 0.25)',
  accent: '#ffd23e',
  good: '#7ee787',
  bad: '#ff7b72',
  smoke: 'rgba(235, 235, 235, 0.55)',
  dust: 'rgba(214, 186, 140, 0.6)',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best total time per track is kept between visits (this browser only). */
export const BEST_KEY = 'switchback-summit.best';
