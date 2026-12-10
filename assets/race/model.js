(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CampRaceModel = factory();
})(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';
  const editions = Object.freeze({
    paperback: Object.freeze([299, 289, 279, 269, 259, 'Free']),
    hardcover: Object.freeze([499, 509, 519, 529, 539, 'Free'])
  });
  const duration = 10000;
  function paymentURI(edition, price) {
    if (!editions[edition]?.includes(price)) throw new Error('Invalid payment outcome');
    if (price === 'Free') return '';
    const values = { pa:'srilatha.tirumale@oksbi', pn:'Formula Racing Camp', am:price.toFixed(2), cu:'INR', tn:'CampRace '+(edition==='paperback'?'Paperback':'Hardcover') };
    return 'upi://pay?' + Object.entries(values).map(([key,value])=>key+'='+encodeURIComponent(value)).join('&');
  }
  function shouldCelebrate(edition, price) {
    return editions[edition]?.includes(price) && (price === 'Free' || price < (edition === 'paperback' ? 279 : 519));
  }
  function choose(edition, ticket) {
    if (!editions[edition]) throw new Error('Unknown edition');
    if (!Number.isInteger(ticket) || ticket < 0 || ticket >= 600) throw new Error('Invalid draw');
    return ticket >= 570 ? editions[edition].length - 1 : Math.floor(ticket / 114);
  }
  function draw(crypto) {
    // Rejection sampling keeps all 600 tickets equally likely.
    const value = new Uint32Array(1), limit = Math.floor(2 ** 32 / 600) * 600;
    do { crypto.getRandomValues(value); } while (value[0] >= limit);
    return value[0] % 600;
  }
  const clamp = value => Math.max(0, Math.min(1, value));
  function smooth(start, end, value) {
    const x = clamp((value - start) / (end - start));
    return x * x * (3 - 2 * x);
  }
  function createRace(edition, winner, random = Math.random) {
    if (!editions[edition] || !Number.isInteger(winner) || winner < 0 || winner >= editions[edition].length) throw new Error('Invalid race');
    const order = editions[edition].map((_, i) => i).filter(i => i !== winner);
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    order.splice(3, 0, winner);
    return { edition, winner, cars: editions[edition].map((label, index) => ({ label, index, grid: order.indexOf(index), phase: random() * Math.PI * 2 })) };
  }
  // Keep the closest rival in a different spectator row, with the rest of the field spaced out.
  const finishGaps = [.03, .0012, .012, 0, .034, .045];
  function progress(race, car, fraction) {
    const t = clamp(fraction);
    const base = t < .08 ? t * t / .1536 : (t - .04) / .96;
    const gridGap = .007 * car.grid * (1 - smooth(0, .6, t));
    // A gradual catch over the last four seconds: no finishing-speed spike.
    // The winner stays behind the nearest rival until about 9.5 seconds.
    if (car.index === race.winner) return base - gridGap - .026 * smooth(0, .25, t) * (1 - smooth(.6, 1, t));
    const finishGap = finishGaps[car.grid];
    const battle = .0014 * base * Math.sin(t * 10 + car.phase) * Math.sin(Math.PI * t) * (1 - smooth(.45, .8, t));
    return base * (1 - finishGap) - gridGap + battle;
  }
  return Object.freeze({ editions, duration, choose, draw, createRace, progress, smooth, shouldCelebrate, paymentURI });
});
