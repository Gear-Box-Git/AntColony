// Shared tuning numbers. One world unit is a bit less than one worker ant long.
export const DAY = 40;            // seconds in a day at normal speed (60 days = 40 minutes)
export const NIGHT_FROM = 0.68;   // fraction of the day when the sun goes down
export const DAYS = 60;
export const STEP = 1 / 30;

export const NW = 512, NH = 288, CELL = 0.125;      // fine dig grid
export const CW = 128, CH = 72, CCELL = 0.5;        // coarse walking grid
export const WX = 32, DEPTH = 36;                   // half width, nest depth
export const LAWN_X = 30, LAWN_G = 36;

export const GATHER = 0, GUARD = 1, DIG = 2, KEEP = 3;
export const SCENTS = ['gather', 'guard', 'dig', 'keep'];
export const SCENT_COST = [1.15, 1.5, 0.8, 1.3];    // per unit of trail
// The mild scent gatherers lay by themselves. It is a layer of its own: nobody can paint it, and painted scent always goes first.
export const MILD = 4;
export const MILD_LAY = { seek: .1, seekUp: .02, seekMax: .25, load: .3, loadUp: .09, walkUp: .04, max: .55, gap: .9 }; // searching / carrying food home / following it out / the most it can reach
export const NURSE = 0, DIGGER = 1, FORAGER = 2, SOLDIER = 3, PRINCESS = 4;
export const JOBS = ['Nurses', 'Diggers', 'Foragers', 'Guards'];
export const JOB1 = ['Nurse', 'Digger', 'Forager', 'Guard', 'Princess'];

export const ROOM = {
  queen:   { name: 'Queen', cap: 0 },
  nursery: { name: 'Nursery', cap: 2.4 },
  larder:  { name: 'Larder', cap: 11 },
  dew:     { name: 'Dew store', cap: 6 },
  farm:    { name: 'Mushroom farm', cap: 5 },
  post:    { name: 'Guard post', cap: 1.6 },
};
export const FAINT = 0.12;        // below this the ants lose a trail
export const NODE_GAP = 0.7;
export const KEEP_R = 1.7;

// food items: kind of store, how many loads, footprint
export const ITEMS = {
  crumbs:     { store: 'food', amt: 30, r: 0.9, name: 'Crumbs', unit: 'crumbs', look: 0 },
  raspberry:  { store: 'food', amt: 28, r: 0.9, name: 'Raspberry', unit: 'bites', look: 1 },
  blueberry:  { store: 'food', amt: 30, r: 0.9, name: 'Blueberry', unit: 'bites', look: 4 },
  seeds:      { store: 'food', amt: 40, r: 1.1, name: 'Seeds', unit: 'seeds', look: 2 },
  bee:        { store: 'food', amt: 36, r: 1.0, name: 'Old bee', unit: 'bites', look: 3 },
  strawberry: { store: 'food', amt: 120, r: 1.9, name: 'Strawberry', unit: 'bites', look: 1 },
  cookie:     { store: 'food', amt: 240, r: 3.3, name: 'Cookie', unit: 'crumbs', look: 0 },
  acorn:      { store: 'food', amt: 70, r: 1.3, name: 'Acorn', unit: 'bites', look: 2 },
  tomato:     { store: 'food', amt: 110, r: 2.1, name: 'Tomato', unit: 'bites', look: 1 },
  cheese:     { store: 'food', amt: 150, r: 2.0, name: 'Cheese', unit: 'crumbs', look: 2 },
  cake:       { store: 'food', amt: 260, r: 2.9, name: 'Cake', unit: 'crumbs', look: 0 },
  dew:        { store: 'dew', amt: 22, r: 0.9, name: 'Dewdrop', unit: 'sips', look: 5 },
  juice:      { store: 'dew', amt: 70, r: 2.0, name: 'Spilt juice', unit: 'sips', look: 5 },
  leaf:       { store: 'leaf', amt: 45, r: 1.2, name: 'Clover', unit: 'leaf bits', look: 6 },
};

export const SKILLS = {
  scent:  { name: 'Strong scent', text: 'The queen holds 30% more scent.' },
  feet:   { name: 'Quick feet', text: 'Every ant walks 15% faster.' },
  jaws:   { name: 'Big jaws', text: 'Each guard counts as one and a half.' },
  warm:   { name: 'Warm nursery', text: 'Young grow up 30% faster.' },
  claws:  { name: 'Busy claws', text: 'Diggers work twice as fast.' },
  memory: { name: 'Long memory', text: 'Trails fade 35% slower.' },
  thrift: { name: 'Small appetites', text: 'The colony eats 20% less.' },
};
