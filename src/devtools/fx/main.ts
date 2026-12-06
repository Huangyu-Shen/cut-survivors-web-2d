// The battle effects in a scripted scene, for looking at and tuning them.
// Open /fx.html under npm run dev.
import { BLUE, ORANGE, RED, SAGE, WINE, outline, type ShapeName } from '../../core';
import { createFxStage, cut, makeBlades, makeBoss, makeElite, makeHero, makeMerchant, makePickup, makePortal, makeSummon, turn, type Warning } from '../../render';

const stage = await createFxStage(document.querySelector('canvas')!);
const kinds = ['tri', 'dart', 'diamond', 'hex'] as const;
const crowd = Array.from({ length: 90 }, (_, i) => {
  const color = [RED, RED, ORANGE, WINE][i % 4]!;
  const node = cut(outline(kinds[i % 4]!, 12), color, 4, 0.6);
  node.position.set(((i * 397) % 1560) + 20, ((i * 211) % 800) + 50);
  stage.below.addChild(node);
  return { node, color, gone: 0 };
});
const portal = makePortal(), boss = makeBoss(96), hero = makeHero(), blades = makeBlades();
portal.view.position.set(280, 250);
boss.view.position.set(1220, 420);
stage.above.addChild(portal.view, boss.view, blades.view, hero.view);
boss.learn('pent', true);
boss.learn('arrow', true);
const merchant = makeMerchant(), elite = makeElite('hex'), helper = makeSummon('tri', SAGE);
merchant.view.position.set(1410, 760);
elite.view.position.set(640, 190);
const pickups = (['gold', 'gold', 'gold', 'heal', 'magnet', 'nuke'] as const).map((kind, i) => {
  const item = makePickup(kind);
  item.view.position.set(430 + i * 70, 330);
  stage.below.addChild(item.view);
  return item;
});
stage.above.addChild(merchant.view, elite.view, helper.view);

let t = 0, hp = 100, safe = 0, strikes = 0, learned = 0;
stage.onFrame(dt => {
  t += dt;
  safe = Math.max(0, safe - dt);
  const x = 680 + Math.sin(t * 0.7) * 210, y = 520 + Math.sin(t * 1.4) * 90;
  const vx = (x - hero.view.x) / dt, vy = (y - hero.view.y) / dt;
  hero.view.position.set(x, y);
  blades.view.position.set(x, y);
  hero.update({ vx, vy, hp, maxHp: 100, shield: Math.floor(t / 6) % 2 ? 0 : 12, safe: safe > 0 }, dt);
  blades.update(3, 78, dt);
  boss.update(dt);
  portal.update(dt);
  helper.view.position.set(x - 90, y + 40);
  helper.face(t);
  elite.face(Math.atan2(y - 190, x - 640));
  for (const item of [merchant, elite, helper, ...pickups]) item.update(dt);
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
      stage.bursts.shred(one.node.x, one.node.y, one.color);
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
  const due = Math.floor((t + 0.6) / 2.4);
  if (due > strikes) {
    strikes = due;
    stage.bursts.impact(960, 690, 112);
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
  ['击杀', () => { for (let i = 0; i < 12; i++) stage.bursts.shred(hero.view.x + (Math.random() - 0.5) * 260, hero.view.y + (Math.random() - 0.5) * 200, RED, 8); }],
  ['升级', () => stage.bursts.levelUp(hero.view.x, hero.view.y)],
  ['受伤', () => { hp = hp > 24 ? hp - 24 : 100; safe = 0.6; stage.camera.hurt(); }],
  ['首领学招', () => { boss.learn((['star', 'plus', 'tri', 'hex'] satisfies ShapeName[])[learned++ % 4]!); stage.camera.shake(0.5); }],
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
