/* Gem Arena story, chapter 1: verdant meadow. Pure data, no DOM, no imports.

   Premise (the shattered crown): the prism crown kept the meadow world in balance. It cracked,
   its pieces fell, and every piece woke up as a monster. The swordsman and the archer gather the shards.
   Cast: 'sword' (the swordsman), 'bow' (the archer), 'gild' (the old crown-smith, mentor), 'hollow' (the villain).

   Stage fields
     tier   G.wave for the first wave: drives enemy hp, the spawn cap and cadence (wave i runs at tier + i)
     pdm    share of the hero's normal damage on this stage; edm  monster damage multiplier (both default 1)
     el     element bias for spawns (null = random like survival)
     obj    { type: 'waves' } | { type: 'survive', t: seconds } | { type: 'boss' }
     waves  [{ at: [[type, along, side, flags?]], swarm?, gold? } | { boss: true }]; survive loops the last wave
            every monster is hand placed, nothing is rolled. along 0..1 = near to far in that stretch of the route,
            side -1..1 = left to right wall. flags: e elite, f fire, w water (else the stage element), m mini
     boss   { name, el, hp } passed to spawnBoss (hp = multiplier)
     stars  three goals: { k: 'clear' } | { k: 'hp', v: share of max hp left } | { k: 'time', v: s } | { k: 'kills', v: n }
     reward { first: shards on the first clear, again: shards on a repeat clear (plus kills / 5) } */

export const CHAPTER = { n: 1, name: 'verdant meadow' };

export const STAGES = [
  { id: '1-1', name: 'the night it fell', tier: 1, el: 'nature', hpx: 2, pdm: .5, edm: 1.35,
    obj: { type: 'waves' },
    waves: [ { at: [['shard', .3, -.4], ['shard', .5, .4], ['bouncer', .85, 0]] },
             { at: [['shard', .25, -.6], ['shard', .25, .6], ['bouncer', .65, -.3], ['bouncer', .9, .3, 'f']] } ],
    stars: [ { k: 'clear' }, { k: 'hp', v: .5 }, { k: 'time', v: 60 } ],
    reward: { first: 120, again: 30 } },

  { id: '1-2', name: 'shard swarm', tier: 2, el: 'nature', hpx: 2, pdm: .6, edm: 1.25,
    obj: { type: 'waves' },
    waves: [ { at: [['shard', .3, -.5], ['shard', .35, .5], ['bouncer', .7, -.3], ['bouncer', .8, .4]] },
             { swarm: true, at: [['shard', .15, -.7, 'm'], ['shard', .15, .7, 'm'], ['shard', .5, -.35, 'm'], ['shard', .5, .35, 'm'], ['shard', .9, -.6, 'm'], ['shard', .9, .6, 'm']] },
             { at: [['bouncer', .25, -.5], ['bouncer', .35, .5, 'w'], ['spitter', .85, -.4], ['spitter', .95, .45, 'e']] } ],
    stars: [ { k: 'clear' }, { k: 'hp', v: .5 }, { k: 'time', v: 100 } ],
    reward: { first: 120, again: 30 } },

  { id: '1-3', name: 'the quiet grove', tier: 3, el: 'nature', hpx: 2, pdm: .7, edm: 1.2,
    obj: { type: 'waves' },
    waves: [ { at: [['shard', .25, -.5], ['shard', .25, .5], ['bouncer', .6, 0], ['spitter', .9, .6]] },
             { at: [['bouncer', .25, -.6], ['bouncer', .25, .6, 'w'], ['golem', .55, 0], ['spitter', .85, -.7], ['spitter', .85, .7, 'f']] } ],
    stars: [ { k: 'clear' }, { k: 'hp', v: .5 }, { k: 'time', v: 100 } ],
    reward: { first: 140, again: 30 } },

  { id: '1-4', name: 'stone path', tier: 4, el: 'nature', hpx: 2, pdm: .8, edm: 1.1,
    obj: { type: 'waves' },
    waves: [ { at: [['bouncer', .25, -.5], ['bouncer', .35, .5], ['golem', .65, 0], ['spitter', .95, .3]] },
             { at: [['ram', .3, -.7], ['ram', .3, .7], ['golem', .6, 0, 'e'], ['bouncer', .7, -.4], ['ram', .95, .2, 'f']] },
             { gold: true, at: [['golem', .35, -.45], ['golem', .35, .45], ['ram', .6, 0], ['spitter', .85, -.65], ['golem', .9, .35, 'e']] } ],
    stars: [ { k: 'clear' }, { k: 'hp', v: .5 }, { k: 'time', v: 140 } ],
    reward: { first: 140, again: 30 } },

  { id: '1-5', name: 'the hollow', tier: 5, el: 'nature', hpx: 2, pdm: .9, edm: 1.05,
    obj: { type: 'waves' },
    waves: [ { at: [['bouncer', .25, -.5], ['bouncer', .3, .5], ['spitter', .65, -.65], ['spitter', .65, .65], ['mage', .95, 0]] },
             { swarm: true, at: [['shard', .15, -.7, 'm'], ['shard', .15, .7, 'm'], ['shard', .5, -.35, 'm'], ['shard', .5, .35, 'm'], ['shard', .9, -.6, 'm'], ['shard', .9, .6, 'm']] },
             { at: [['golem', .3, -.35], ['golem', .3, .35, 'e'], ['spitter', .6, -.75], ['caster', .75, .7], ['mage', .9, -.2], ['caster', .95, .2, 'w']] } ],
    stars: [ { k: 'clear' }, { k: 'hp', v: .5 }, { k: 'time', v: 170 } ],
    reward: { first: 160, again: 35 } },

  { id: '1-6', name: 'the moss titan', tier: 6, el: 'nature', hpx: 2,
    obj: { type: 'boss' },
    waves: [ { at: [['bouncer', .25, -.55], ['bouncer', .3, .55], ['golem', .6, 0], ['spitter', .9, .4]] },
             { boss: true } ],
    boss: { name: 'Moss Titan', el: 'nature', hp: 1 },
    stars: [ { k: 'clear' }, { k: 'hp', v: .5 }, { k: 'time', v: 150 } ],
    reward: { first: 250, again: 40 } },
];

/* speakers: name shown on the line, palette for the name tag and the 3D chibi */
export const CAST = {
  sword: { name: 'swordsman' },
  bow: { name: 'archer' },
  gild: { name: 'gild', pal: 'gold' },
  hollow: { name: 'the hollow', pal: 'hollow' },
};

/* stage scenes live in story/scenes.js */
export const DLG = {};
