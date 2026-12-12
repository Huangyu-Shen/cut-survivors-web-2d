// The battle effects in a scripted scene, for looking at and tuning them.
// Open /fx.html under npm run dev; /fx.html?view=summons shows the summon sheet instead.
import { BLUE, ORANGE, RED, WINE, makeEvents, outline, type ShapeName } from '../../core';
import { RENDER_LOOKS, cutMark } from '../../content';
import { EVT_BLOCK, EVT_BOSS_DEATH, EVT_CRIT, EVT_DODGE, EVT_EXPLOSION, EVT_HERO_HURT, EVT_HIT } from '../../game';
import { ENEMY_IMPACT, createFxStage, cut, dispatchEvents, makeBlades, makeBoss, makeElite, makeEliteBars, makeFigurePool, makeHero, makeMerchant, makePickup, makePortal, makeSummonBaker, orbitRing, turn, type FxStage, type Warning } from '../../render';
import { previewSummon, runSummonPreview } from './summons';

const stage = await createFxStage(document.querySelector('canvas')!);
if (new URLSearchParams(location.search).get('view') === 'summons') runSummonPreview(stage);
else runScene(stage);

/** The scripted effects scene: crowd, BOSS, hero, elites, pickups, attacks and warnings. */
function runScene(stage: FxStage): void {
  const kinds = ['tri', 'dart', 'diamond', 'hex'] as const;
  const crowd = Array.from({ length: 90 }, (_, i) => {
    const color = [RED, RED, ORANGE, WINE][i % 4]!;
    const node = cut(outline(kinds[i % 4]!, 12), color, 4, 0.6);
    node.position.set(((i * 397) % 1560) + 20, ((i * 211) % 800) + 50);
    stage.below.addChild(node);
    return { node, color, gone: 0 };
  });
  const portal = makePortal(), boss = makeBoss(96, 'hunter'), hero = makeHero(RENDER_LOOKS.hero), blades = makeBlades(RENDER_LOOKS.effects.orbit_blades);
  portal.view.position.set(280, 250);
  boss.view.position.set(1220, 420);
  stage.above.addChild(portal.view, boss.view, blades.view);
  stage.layers.hero.addChild(hero.view);
  boss.learn(cutMark('w_boomerang'), true);
  boss.learn(cutMark('p_vitality'), true);
  const merchant = makeMerchant(), elite = makeElite('hex');
  // The hero's helper: a paper drone from the same summon figures the battle draws.
  const summons = makeFigurePool(makeSummonBaker(stage.bake), stage.above), helper = previewSummon('w_drone', 1, 0, 0, { speed: 1 });
  merchant.view.position.set(1410, 760);
  elite.view.position.set(640, 190);
  const pickups = (['xp', 'xp', 'gold', 'gold', 'heal', 'magnet', 'nuke'] as const).map((kind, i) => {
    const item = makePickup(kind);
    item.view.position.set(400 + i * 60, 330);
    stage.layers.actors.addChild(item.view);
    return item;
  });
  stage.above.addChild(merchant.view, elite.view);
  // New battlefield looks: flying blades, a ground zone, a wall, a warden aura, an elite bar and the BOSS pull.
  stage.layers.strikes.addChild(blades.view);
  const eliteBar = makeEliteBars();
  stage.above.addChild(eliteBar.view);
  const ring = { template: 'orbit', levels: [{ count: 5, distance: 110, radius: 55, period: 3, inner: 0.25 }] };
  const events = makeEvents(64);
  const sinks = { attacks: stage.attacks, scraps: stage.scraps, bursts: stage.bursts, camera: stage.camera, numbers: stage.numbers };
  const bossRadius = 96;
  const play = (): void => {
    dispatchEvents(events, [], sinks, {
      hero: { x: hero.view.x, y: hero.view.y }, elites: [{ x: 640, y: 190, radius: 34 }, { x: 1220, y: 420, radius: bossRadius }],
      radiusOf: (_k, big) => (big ? bossRadius : 34), colorOf: () => RED, looks: RENDER_LOOKS.effects,
    });
    events.clear();
  };

  let t = 0, hp = 100, safe = 0, strikes = 0, learned = 0;
  stage.onFrame(dt => {
    t += dt;
    safe = Math.max(0, safe - dt);
    const x = 680 + Math.sin(t * 0.7) * 210, y = 520 + Math.sin(t * 1.4) * 90;
    const vx = (x - hero.view.x) / dt, vy = (y - hero.view.y) / dt;
    hero.view.position.set(x, y);
    blades.view.position.set(x, y);
    const debuffs = ['slow', 'vulnerable', 'attackSlow', 'pull'] as const;
    hero.update({ vx, vy, hp, maxHp: 100, shield: Math.floor(t / 6) % 2 ? 0 : 12, safe: safe > 0, debuffs: debuffs.slice(0, 1 + Math.floor(t / 2) % debuffs.length) }, dt);
    const orbit = orbitRing([{ card: ring, level: 0, source: 0, clock: t, angle: t * 3.4 }])!;
    blades.update(orbit.count, orbit.radius, dt, orbit.angle);
    boss.update(dt);
    portal.update(dt);
    Object.assign(helper, { x: x - 90, y: y + 40, facing: t });
    summons.begin();
    const figure = summons.acquire(helper);
    figure.view.position.set(helper.x, helper.y);
    figure.update(helper, t);
    summons.end();
    elite.face(Math.atan2(y - 190, x - 640));
    for (const item of [merchant, elite, ...pickups]) item.update(dt);
    for (const one of crowd) {
      if (one.gone > 0) {
        one.gone -= dt;
        if (one.gone <= 0) {
          one.node.visible = true;
          one.node.position.set(Math.random() < 0.5 ? -20 : 1620, Math.random() * 900);
        }
        continue;
      }
      const dx = x - one.node.x, dy = y - one.node.y, far = Math.hypot(dx, dy);
      turn(one.node, Math.atan2(dy, dx));
      one.node.x += (dx / far) * 34 * dt;
      one.node.y += (dy / far) * 34 * dt;
      if (far < 96) {
        one.node.visible = false;
        one.gone = 1.5;
        stage.scraps.shred(one.node.x, one.node.y, one.color);
      }
    }
    const beat = (t % 2.4) / 1.8;
    const warnings: Warning[] = beat < 1 ? [
      { progress: beat, shape: { kind: 'circle', x: 960, y: 690, r: 105 } },
      { progress: beat, shape: { kind: 'cone', x: 1220, y: 420, angle: 3.5, spread: 0.9, r: 380 } },
      { progress: beat, shape: { kind: 'line', x: 90, y: 780, angle: -0.12, length: 520, width: 62 } },
      { progress: beat, shape: { kind: 'ring', x: 280, y: 250, r: 165, width: 34, gaps: [[0.7, 0.8], [3.8, 0.8]] } },
    ] : [];
    stage.hazards.draw(warnings, dt);
    stage.zones.draw(
      [
        { x: 520, y: 700, radius: 120, timeLeft: 5 },
        { x: 780, y: 760, radius: 70, timeLeft: 5, blockLeft: 3 },
        { x: 1020, y: 660, radius: 90, timeLeft: 5, fromEnemy: true },
      ],
      [{ x: 640, y: 190, radius: 160 }],
      dt,
    );
    stage.flight.draw(Array.from({ length: 6 }, (_, i) => ({ x: 260 + ((t * 300 + i * 170) % 900), y: 120 + i * 24, dx: 1, dy: 0.05 * i, speed: 600, crit: i === 5 })));
    stage.pulls.draw([{ cx: 1220, cy: 420, radius: 300, strength: 300, progress: Math.min(1, (t % 4) / 3) }], dt);
    eliteBar.clear();
    eliteBar.draw(640, 190, 34, 0.5 + Math.sin(t) * 0.4);
    const due = Math.floor((t + 0.6) / 2.4);
    if (due > strikes) {
      strikes = due;
      stage.bursts.impact(960, 690, 112, ENEMY_IMPACT);
      stage.camera.shake(0.35);
    }
  });

  const buttons: [string, () => void][] = [
    ['挥剑', () => stage.attacks.slash(hero.view.x, hero.view.y, 0, 2.6, 150)],
    ['范围', () => stage.attacks.pulse(hero.view.x, hero.view.y, 210)],
    ['闪电', () => stage.attacks.bolt([[hero.view.x, hero.view.y], [880, 380], [1060, 560], [1220, 420]])],
    ['光束', () => stage.attacks.beam(hero.view.x, hero.view.y, -0.35, 620, 54, BLUE)],
    ['爆炸', () => { stage.attacks.blast(880, 330, 120); stage.camera.shake(0.4); }],
    ['格挡', () => stage.attacks.block(hero.view.x, hero.view.y, 46)],
    ['精英受击', () => elite.hit()],
    ['命中数字', () => { for (let i = 0; i < 4; i++) events.push(EVT_HIT, 880 + i * 6, 380 + i * 4, 10 + i); play(); }],
    ['暴击', () => { events.push(EVT_CRIT, 880, 380, 64); play(); }],
    ['精英暴击', () => { events.push(EVT_CRIT, 645, 195, 120); events.push(EVT_HIT, 640, 190, 30); play(); }],
    ['闪避', () => { events.push(EVT_DODGE, hero.view.x, hero.view.y, 0); play(); }],
    ['格挡事件', () => { events.push(EVT_BLOCK, hero.view.x, hero.view.y, 8); play(); }],
    ['受伤事件', () => { events.push(EVT_HERO_HURT, hero.view.x, hero.view.y, 14); play(); }],
    ['炸弹', () => { events.push(EVT_EXPLOSION, hero.view.x, hero.view.y, 0); play(); }],
    ['首领击碎事件', () => { events.push(EVT_BOSS_DEATH, boss.view.x, boss.view.y, 0); play(); }],
    ['击杀', () => { for (let i = 0; i < 12; i++) stage.scraps.shred(hero.view.x + (Math.random() - 0.5) * 260, hero.view.y + (Math.random() - 0.5) * 200, RED, 8); }],
    ['升级', () => stage.bursts.levelUp(hero.view.x, hero.view.y)],
    ['受伤', () => { hp = hp > 24 ? hp - 24 : 100; safe = 0.6; stage.camera.hurt(); }],
    ['首领学招', () => { boss.learn(cutMark((['w_fireball', 'w_sweep', 'w_icearray', 'w_strike'] satisfies string[])[learned++ % 4]!)); stage.camera.shake(0.5); }],
    ['首领受击', () => boss.hit()],
    ['首领死亡', () => { boss.view.visible = false; stage.bursts.collapse(boss.view.x, boss.view.y, 96); stage.camera.shake(1); setTimeout(() => (boss.view.visible = true), 2500); }],
  ];
  const nav = document.querySelector('nav')!;
  for (const [text, run] of buttons) {
    const node = document.createElement('button');
    node.textContent = text;
    node.onclick = run;
    nav.append(node);
  }

  stage.start();
}
