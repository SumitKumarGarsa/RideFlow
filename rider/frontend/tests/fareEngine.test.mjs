import test from 'node:test';
import assert from 'node:assert/strict';

import {
  haversineKm,
  computeRouteMetrics,
  buildSmoothRoute,
  interpolateAlongPath,
  calculateFleetQuotes,
  calculateRentalQuotes,
  calculateOutstationQuotes,
  evaluatePromo,
  generateOtp,
  generateRideId,
  formatINR,
} from '../src/utils/fareEngine.js';
import {
  PLACES,
  RENTAL_PACKAGES,
  OUTSTATION_DESTINATIONS,
} from '../src/data/mockData.js';

test('haversineKm returns 0 for missing points and realistic urban km for CP -> IGI T3', () => {
  assert.equal(haversineKm(null, PLACES[0].coords), 0);
  assert.equal(haversineKm(PLACES[0].coords, null), 0);
  const km = haversineKm(PLACES[0].coords, PLACES[3].coords);
  assert.ok(km > 15 && km < 26, `expected 15-26 km, got ${km}`);
});

test('computeRouteMetrics includes intermediate stops and increases distance', () => {
  const direct = computeRouteMetrics(PLACES[0], PLACES[5]);
  const withStop = computeRouteMetrics(PLACES[0], PLACES[5], [PLACES[7]]);
  assert.equal(direct.waypoints.length, 2);
  assert.equal(withStop.waypoints.length, 3);
  assert.ok(withStop.distanceKm > direct.distanceKm);
});

test('buildSmoothRoute generates continuous curved polyline and interpolateAlongPath stays bounded', () => {
  const route = buildSmoothRoute([PLACES[0].coords, PLACES[1].coords], 10);
  assert.equal(route.length, 11);
  assert.deepEqual(route[0], PLACES[0].coords);
  assert.deepEqual(route[route.length - 1], PLACES[1].coords);
  assert.deepEqual(interpolateAlongPath(route, -1), route[0]);
  assert.deepEqual(interpolateAlongPath(route, 2), route[route.length - 1]);
  const mid = interpolateAlongPath(route, 0.5);
  assert.equal(mid.length, 2);
});

test('calculateFleetQuotes returns all 6 daily vehicles with stop surcharge & zero surge', () => {
  const base = calculateFleetQuotes(10, 0);
  const withTwoStops = calculateFleetQuotes(10, 2);
  assert.equal(base.length, 6);
  for (let i = 0; i < base.length; i++) {
    assert.equal(base[i].breakdown.surge, 0);
    assert.ok(withTwoStops[i].fare > base[i].fare);
    assert.equal(withTwoStops[i].breakdown.stopFee, 30);
  }
  const ev = base.find((v) => v.id === 'ev');
  assert.ok(ev.co2SavedKg > 0, 'EV should record CO2 savings');
});

test('calculateRentalQuotes only returns cabs and applies multi-hour discount', () => {
  const oneHr = calculateRentalQuotes(RENTAL_PACKAGES[0].id);
  const eightHr = calculateRentalQuotes(RENTAL_PACKAGES[3].id);
  assert.ok(oneHr.every((v) => !['moto', 'auto'].includes(v.id)));
  assert.equal(oneHr.length, 4);
  assert.ok(eightHr[0].fare < oneHr[0].fare * 8, '8 hr package should discount hourly rate');
});

test('calculateOutstationQuotes handles one-way and round-trip with driver allowance', () => {
  const agra = OUTSTATION_DESTINATIONS.find((d) => d.id === 'os-agra');
  const oneWay = calculateOutstationQuotes(agra, 'oneway', 1);
  const roundTrip = calculateOutstationQuotes(agra, 'roundtrip', 2);
  assert.equal(oneWay.length, 4);
  assert.equal(oneWay[0].breakdown.driverAllowance, 250);
  assert.equal(roundTrip[0].breakdown.driverAllowance, 600);
  assert.ok(roundTrip[0].fare > oneWay[0].fare * 1.8);
  assert.deepEqual(calculateOutstationQuotes(null), []);
});

test('evaluatePromo validates invalid codes, vehicle restrictions, min fare, and caps discount', () => {
  assert.equal(evaluatePromo('', 'go', 200).valid, false);
  assert.equal(evaluatePromo('FAKECODE', 'go', 200).valid, false);

  const ecoOnCar = evaluatePromo('ECORIDE', 'go', 200);
  assert.equal(ecoOnCar.valid, false);
  assert.match(ecoOnCar.error, /MOTO & EV/);

  const ecoOnEv = evaluatePromo('ECORIDE', 'ev', 200);
  assert.equal(ecoOnEv.valid, true);
  assert.equal(ecoOnEv.discount, 25);

  const capped = evaluatePromo('RIDEFIRST', 'premier', 1000);
  assert.equal(capped.valid, true);
  assert.equal(capped.discount, 60);

  const tooLow = evaluatePromo('SAVE40', 'go', 100);
  assert.equal(tooLow.valid, false);
});

test('helpers format INR, generate 4-digit OTP, and RF ride IDs', () => {
  assert.equal(formatINR(1250), '₹1,250');
  assert.match(generateOtp(), /^\d{4}$/);
  assert.match(generateRideId(), /^RF-\d{5}$/);
});
