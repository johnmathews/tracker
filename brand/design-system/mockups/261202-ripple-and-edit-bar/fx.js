// Question 1: the Ripple press animation. Every `.fx-row[data-ripple]` holds day boxes drawn with
// the DayMark's own paths (paths.js); a press on a box, or the row's Play button, plays that
// option's ripple over it in the box's pen, as src/lib/pressAnimation.ts does: a zero-size layer
// at the box's centre that never takes the pointer, rings moved with the Web Animations API.
// Plays whatever the device asks about reduced motion: a picked animation plays (K205).
;(() => {
  const PEN = { great: 'var(--pen)', partial: 'var(--pen-partial)' }
  const svg = (pen, count) =>
    `<svg viewBox="0 0 36 36" aria-hidden="true"><path class="ink" d="${PATHS.solid}" data-pen="${pen}" fill-rule="evenodd"/>` +
    `<path class="outline" d="${PATHS.box}" fill="none" stroke-width="1.75"/>` +
    `<text class="count" x="18" y="18" text-anchor="middle" dominant-baseline="central" font-size="18">${count}</text></svg>`

  const layerFor = (host, pen) => {
    const layer = document.createElement('span')
    layer.className = 'fx-layer'
    layer.style.color = PEN[pen]
    host.append(layer)
    return layer
  }
  // A ring: `size` px across, `border` px thick, `radius` its corner (30% = the box's shape).
  const ring = (layer, size, border, radius = '30%') => {
    const r = document.createElement('i')
    r.className = 'fx-ring'
    Object.assign(r.style, {
      width: `${size}px`, height: `${size}px`, margin: `${-size / 2}px 0 0 ${-size / 2}px`,
      borderWidth: `${border}px`, borderRadius: radius,
    })
    layer.append(r)
    return r
  }
  const done = (layer, ms) => setTimeout(() => layer.remove(), ms + 60)

  const RIPPLES = {
    // As built (K204): two 2.5px rings, 560ms, the second 140ms later.
    now(host, pen) {
      const l = layerFor(host, pen)
      for (const [delay, to] of [[0, 1.75], [140, 1.45]]) {
        ring(l, 60, 2.5).animate(
          [{ transform: 'scale(0.9)', opacity: 0.9 }, { transform: `scale(${to})`, opacity: 0 }],
          { duration: 560, delay, easing: 'ease-out', fill: 'backwards' })
      }
      done(l, 700)
    },
    // A: three 5px rings in the box's shape, 120ms apart, each spreading further than the last.
    a(host, pen) {
      const l = layerFor(host, pen)
      ;[[0, 1.95], [120, 1.7], [240, 1.45]].forEach(([delay, to]) => {
        ring(l, 60, 5).animate(
          [{ transform: 'scale(0.92)', opacity: 1 }, { transform: `scale(${to})`, opacity: 0 }],
          { duration: 640, delay, easing: 'cubic-bezier(.2,.7,.3,1)', fill: 'backwards' })
      })
      done(l, 240 + 640)
    },
    // B: four round water rings, 110ms apart. Each starts 7px thick and thins to 1.5px as it
    // spreads, the way a wave flattens.
    b(host, pen) {
      const l = layerFor(host, pen)
      ;[0, 110, 220, 330].forEach((delay, i) => {
        const to = 2.1 - i * 0.22
        ring(l, 56, 7, '50%').animate(
          [
            { transform: 'scale(0.85)', borderWidth: '7px', opacity: 1 },
            { transform: `scale(${(0.85 + to) / 2})`, borderWidth: '4px', opacity: 0.85, offset: 0.45 },
            { transform: `scale(${to})`, borderWidth: '1.5px', opacity: 0 },
          ],
          { duration: 760, delay, easing: 'ease-out', fill: 'backwards' })
      })
      done(l, 330 + 760)
    },
    // C: a soft wave of ink swells out of the box, then two 4px rings follow it.
    c(host, pen) {
      const l = layerFor(host, pen)
      const wave = ring(l, 60, 0)
      wave.style.background = 'currentColor'
      wave.animate(
        [{ transform: 'scale(0.9)', opacity: 0.45 }, { transform: 'scale(1.6)', opacity: 0 }],
        { duration: 520, easing: 'ease-out' })
      ;[[160, 1.85], [300, 1.55]].forEach(([delay, to]) => {
        ring(l, 60, 4).animate(
          [{ transform: 'scale(0.95)', opacity: 1 }, { transform: `scale(${to})`, opacity: 0 }],
          { duration: 620, delay, easing: 'ease-out', fill: 'backwards' })
      })
      done(l, 300 + 620)
    },
  }

  for (const row of document.querySelectorAll('.fx-row[data-ripple]')) {
    const play = RIPPLES[row.dataset.ripple]
    const boxes = [...row.querySelectorAll('.mark')]
    for (const b of boxes) {
      b.innerHTML = svg(b.dataset.pen, b.dataset.count)
      b.addEventListener('click', () => play(b, b.dataset.pen))
    }
    row.querySelector('.play')?.addEventListener('click', () => {
      boxes.forEach((b, i) => setTimeout(() => play(b, b.dataset.pen), i * 260))
    })
  }
})()
