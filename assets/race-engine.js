// Fixed 60 Hz simulation. Track coordinates are independent of CSS pixels.
const Race = (() => {
  const clamp = (x, low, high) => Math.max(low, Math.min(high, x));
  const course = Array.from({ length: 801 }, (_, x) =>
    200 - 108 * Math.sin((x - 40) * Math.PI / 360) ** 3);
  const angles = [-1.1, -.52, 0, .52, 1.1];
  const fitness = car => !car.crashed && car.x >= 760 ? 1 + (800 - car.time) / 800 : Math.min(.99999, (car.x - 40) / 720);

  function sense(car, track) {
    car.rays = angles.map(offset => {
      const a = car.angle + offset;
      const dx = Math.cos(a), dy = Math.sin(a);
      let d = 0;
      for (; d < 180; d += 3) {
        const x = Math.round(car.x + d * dx);
        if (x < 0 || x > 800 || Math.abs(car.y + d * dy - track[x]) >= 54) break;
      }
      return [car.x + d * dx, car.y + d * dy, d / 180];
    });
    car.inputs = [...car.rays.map(ray => ray[2]), car.speed / 3];
    if (!car.genes) return;
    let k = 0;
    function layer(inputs, n) {
      return Array.from({ length: n }, () => {
        let sum = car.genes[k++];
        for (const input of inputs) sum += input * car.genes[k++];
        return Math.tanh(sum);
      });
    }
    car.hidden = layer(car.inputs, 6);
    car.outputs = layer(car.hidden, 2);
  }

  function spawn(genes, track) {
    const car = { genes, x: 40, y: track[40], angle: 0, speed: 1, time: 0, active: true };
    sense(car, track);
    return car;
  }

  function drive(car, track, commands = car.outputs) {
    if (!car.active) return;
    car.time++;
    car.angle += (commands[0] * 1.15 - car.angle) * .12;
    car.speed += (2 + commands[1] - car.speed) * .06;
    car.x += car.speed * Math.cos(car.angle);
    car.y += car.speed * Math.sin(car.angle);
    car.crashed = Math.abs(car.y - track[Math.round(car.x)]) > 48;
    car.active = !car.crashed && car.x < 760 && car.time < 800;
    sense(car, track);
  }

  class Training {
    constructor(size, track = course) {
      let seed = 2026;
      this.random = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296);
      this.track = track;
      this.history = [];
      this.cars = Array.from({ length: size }, () =>
        spawn(Array.from({ length: 56 }, () => this.random() * 2 - 1), track));
    }

    tick(rate, retain) {
      for (const car of this.cars) drive(car, this.track);
      if (this.cars.some(car => car.active)) return;
      const ranked = this.cars.sort((a, b) => fitness(b) - fitness(a));
      this.history.push([fitness(ranked[0]), ranked.reduce((s, c) => s + fitness(c), 0) / ranked.length]);
      const count = Math.max(2, Math.round(retain * ranked.length));
      const parent = () => ranked[Math.floor(this.random() * count)].genes;
      this.cars = ranked.map((car, i) => {
        if (i < count) return spawn(car.genes, this.track);
        const a = parent(), b = parent();
        const genes = a.map((v, j) => {
          const value = this.random() < .75 ? v : b[j];
          return this.random() < rate ? clamp(value + this.random() * 1.2 - .6, -3, 3) : value;
        });
        return spawn(genes, this.track);
      });
    }
  }
  return { Training, course, drive, spawn, fitness, clamp };
})();
if (typeof module !== 'undefined') module.exports = Race;
