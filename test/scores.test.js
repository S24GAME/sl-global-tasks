'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { levelFor, clamp, restrictionsFor, rewardsFor, DEFAULT_RULES } = require('../services/scoreService');

test('levels follow Bronze/Silver/Gold/Platinum/Diamond ranges', () => {
  assert.equal(levelFor(0).name, 'Bronze');
  assert.equal(levelFor(24).name, 'Bronze');
  assert.equal(levelFor(25).name, 'Silver');
  assert.equal(levelFor(50).name, 'Gold');
  assert.equal(levelFor(75).name, 'Platinum');
  assert.equal(levelFor(90).name, 'Diamond');
  assert.equal(levelFor(100).badge, '👑 Diamond');
});

test('start scores and event deltas match the spec', () => {
  assert.deepEqual(DEFAULT_RULES.start, { honorScore: 100, trustScore: 50 });
  assert.equal(DEFAULT_RULES.events.task_approved.honor, 2);
  assert.equal(DEFAULT_RULES.events.fraud_confirmed.honor, -30);
  assert.equal(DEFAULT_RULES.events.fraud_confirmed.trust, -25);
  assert.equal(DEFAULT_RULES.milestones.honor.bonus, 5);
  assert.equal(clamp(150), 100);
  assert.equal(clamp(-5), 0);
});

test('restrictions and VIP rewards follow Honor thresholds', () => {
  assert.equal(restrictionsFor(35, 'active', DEFAULT_RULES).manualReviewRequired, true);
  assert.equal(restrictionsFor(15, 'active', DEFAULT_RULES).canWithdraw, false);
  assert.equal(restrictionsFor(15, 'active', DEFAULT_RULES).canPostJobs, false);
  assert.equal(restrictionsFor(100, 'suspended', DEFAULT_RULES).canJoinPremiumTasks, false);
  assert.equal(rewardsFor(90, DEFAULT_RULES).vip, true);
  assert.equal(rewardsFor(89, DEFAULT_RULES).vip, false);
});
