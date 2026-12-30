/* Draws a live Today into every [data-today]. data-kind: now, A, B or C. Sizes are the app's at
   u = 1, scaled to the column. The list is John's own for Wed 30 Dec 2026. */
(() => {
  const BOX = 'M6.5 4.8C12.5 4.3 23.5 4.6 30.2 4.9C31.4 5 31.6 6.1 31.5 7.2C31.2 13.5 31.4 22.5 31.2 29.4C31.2 30.6 30.3 31.3 29.1 31.3C22.5 31.6 13 31.2 6.6 31.4C5.4 31.4 4.7 30.6 4.7 29.4C4.6 22.8 4.9 13 4.6 6.8C4.6 5.6 5.4 4.9 6.5 4.8Z'
  const STAMP = 'M5.8 33.2C5.2 33 4.9 32.7 4.9 32.4C4.9 31.9 4.6 31.8 3.3 31.7C2 31.6 1.9 31.6 1.6 31.1C1.4 30.8 1.3 30.2 1.3 29.7C1.2 29.4 1.6 29.1 2.2 29C2.5 29 2.7 29 2.8 28.9C2.9 28.8 3.1 28.7 3.2 28.7C3.6 28.7 3.7 28.5 3.5 27.6C3.4 26.8 3.5 23.7 3.6 23.3C3.6 23.3 3.7 23 3.7 22.7C3.8 22.2 3.8 22 3.9 21.3C4 20.8 4.1 20.7 4.3 20.6C4.4 20.5 4.5 20.4 4.5 20.1C4.5 19.8 4.5 19.7 4.8 19.6C5.2 19.4 5.2 17.9 4.8 17.3C4.7 17.1 4.6 16.2 4.6 16C4.7 15.9 4.7 15.8 4.6 15.7C4.6 15.5 4.6 15.2 4.6 14C4.6 12.5 4.5 12.3 4.3 12.3C4 12.3 3.4 9.5 3.5 8.4C3.5 8.2 3.5 7.9 3.4 7.2C3.3 6.3 3.3 6 3.5 5.6C3.7 5 4.1 4.8 4.5 5C4.8 5.3 6 5.3 6.2 5C6.4 4.9 6.4 4.9 6.7 4.8C6.9 4.8 7 4.8 7.2 4.7C7.4 4.6 7.4 4.6 7.9 4.6C8.2 4.6 9 4.7 9.7 4.7C10.3 4.7 11 4.7 11.2 4.7C11.4 4.7 11.9 4.8 12.3 4.8C12.7 4.8 13.3 4.8 13.6 4.8C14 4.9 14.4 4.9 14.9 4.9C15.6 4.8 16.1 4.9 16.3 5.1C16.4 5.1 16.6 5.2 16.7 5.2C16.9 5.2 17 5.3 17.1 5.3C17.4 5.5 18.1 5.5 18.3 5.3C18.6 5.1 18.8 5.1 19.1 5.3C19.4 5.5 21.7 5.5 23.8 5.2C25.2 5.1 25.5 5.1 26.9 5.1C27.8 5.1 28.9 5.1 29.5 5.1C30.5 5.1 30.5 5.1 30.8 5.2C30.9 5.3 31.1 5.4 31.2 5.4C31.2 5.3 31.4 5.4 31.5 5.5C31.6 5.6 31.7 5.8 31.8 5.8C32.1 6 32.2 6.9 32.1 7.6C31.9 8.1 31.9 8.3 32 8.6C32.1 8.6 32.2 8.9 32.3 9.1C32.7 9.9 33.2 12.2 33.1 13.3C33.1 13.8 33 14.8 33 15.4C32.9 16.1 32.9 16.7 32.9 16.9C32.8 17 32.8 17.6 32.7 18.1C32.6 18.7 32.6 19.2 32.5 19.3C32.5 19.4 32.4 20.2 32.3 21C32.2 21.9 32.1 22.6 32.1 22.7C32.1 22.8 32 23.3 32 23.8C32 24.2 31.9 24.7 31.9 24.8C31.8 25 31.7 25.5 31.7 26.1C31.6 26.5 31.6 26.8 31.5 27C31.2 27.7 31.2 27.7 31 27.8C30.6 27.9 30.5 28.6 30.7 29.1C31.1 29.8 31 31.1 30.5 31.1C30.4 31.1 30.3 31.3 30.2 31.5C30.2 31.6 30 32.1 29.9 32.2C29.4 32.5 27.6 32.4 26.2 32.1C25.9 32 25.6 32 25.4 31.9C24.5 31.8 24.3 31.8 23.8 31.8C23.4 31.7 23 31.7 22.9 31.7C22.7 31.6 22.3 31.6 22 31.6C21.6 31.6 21.2 31.5 21.1 31.5C20.9 31.4 20.8 31.4 20.3 31.5C19.9 31.5 19.7 31.5 19.4 31.5C18.9 31.3 18.7 31.3 18.1 31.4C17.3 31.5 17.2 31.5 16.8 31.3C16.5 31.2 16.5 31.2 15.6 31.2C14.4 31.3 14.4 31.3 14.2 31.1C14 31 12.6 30.9 11.6 31.1C11.3 31.1 10.7 31.1 10.3 31.2C9.3 31.2 8.9 31.2 8.6 31.4C8.5 31.4 8.3 31.5 8.2 31.5C8 31.5 8 31.5 7.7 31.8C7.7 31.9 7.6 31.9 7.6 32C7.6 32 7.5 32.1 7.5 32.2C7.4 32.6 7.1 33 6.7 33.2C6.3 33.4 6.3 33.4 5.8 33.2Z'
  const GAP = 20
  // name, plan in words, weight, done, of, a day that went by
  const LISTS = [
    [['Bodyweight', 'blue', [
      ['Push-ups', '2 sets of 15', '', 2, 2], ['Hangs', '2 sets of 45 seconds', '', 2, 2], ['Back extensions', '3 sets of 2 minutes', '', 0, 3],
      ['Forward fold', '1 set of 2 minutes', '', 0, 1], ['Shin box get-ups', '2 sets of 5 each side', '', 0, 2], ['Deck squats', '3 sets of 5', '', 0, 3]]]],
    [
      ['Kettlebells', 'teal', [['Turkish get-up', '3 sets of 1 each side', '12 kg', 0, 3, 'Mon']]],
      ['Heavy Clubs: two-hand basics', 'violet', [['Two-hand inside circle', '5 sets of 5 each side', '5 kg', 0, 5, 'Tue'], ['Two-hand outside circle', '5 sets of 5 each side', '5 kg', 0, 5, 'Tue'], ['Two-hand shield cast', '5 sets of 5 each side', '5 kg', 0, 5, 'Tue']]],
      ['Eating & Drinking', 'pink', [['Water', '6 cups a day', '', 2, 6], ['Fruit', '2 fruits a day', '', 0, 2], ['Vegetables', '3 portions a day', '', 1, 3]]]],
  ]
  const draws = []
  function row([name, plan, kg, n, of, missed], at) {
    const rec = at.startsWith('0')
    return `<li><button type="button" class="mk" data-at="${at}" aria-label="${name}, today, ${n ? `${n} of ${of}` : 'empty'}"><svg viewBox="0 0 36 36" aria-hidden="true">${n ? `<path class="${n >= of ? 'full' : 'part'}" d="${STAMP}"/>` : ''}<path class="bx${rec ? ' rec' : ''}${n ? ' on' : ''}" d="${BOX}"/>${n ? `<text x="18" y="22.5">${n}</text>` : ''}</svg></button><b>${name}</b><span class="say"><span>${plan}</span>${kg ? `<span>${kg}</span>` : ''}${missed ? `<span>Planned for ${missed}</span>` : ''}</span></li>`
  }
  const tile = ([name, colour, rows], l, t, two) => {
    const lis = rows.map((r, i) => row(r, `${l}.${t}.${i}`)), half = Math.ceil(lis.length / 2)
    const lists = two ? [lis.slice(0, half), lis.slice(half)] : [lis]
    return `<section class="tg"><h4 style="border-color:var(--tracker-${colour})">${name.replace('&', '&amp;')}</h4><div class="cols">${lists.map((c) => `<ul>${c.join('')}</ul>`).join('')}</div></section>`
  }
  function wall(tiles, max) {
    const put = []
    for (const el of tiles) {
      const w = Math.ceil(el.offsetWidth), h = el.offsetHeight, last = put.at(-1)
      const x = last && last.x + last.w + GAP + w <= max ? last.x + last.w + GAP : 0
      put.push({ el, w, h, x, y: x || !last ? (last?.y ?? 0) : Math.max(...put.map((p) => p.y + p.h)) + GAP })
    }
    put.forEach((p) => { p.el.style.left = p.x + 'px'; p.el.style.top = p.y + 'px' })
    return { w: Math.max(...put.map((p) => p.x + p.w)), h: Math.max(...put.map((p) => p.y + p.h)) }
  }
  document.querySelectorAll('[data-today]').forEach((host) => {
    const kind = host.dataset.kind, phone = 'phone' in host.dataset, now = kind === 'now'
    const W = phone ? 390 : 1764, H = phone ? 760 : 874
    const fit = document.createElement('div'); fit.className = 'fit'; fit.style.maxWidth = W + 'px'
    const win = document.createElement('div'); fit.append(win); host.append(fit)
    win.className = `win ${phone ? 'phone' : 'laptop'} k-${kind}`
    win.style.cssText = `width:${W}px;height:${H}px`
    win.tabIndex = 0; win.setAttribute('role', 'group'); win.setAttribute('aria-label', 'Today')
    const size = () => { const k = Math.min(1, fit.clientWidth / W); win.style.transform = k < 1 ? `scale(${k})` : ''; fit.style.height = H * k + 'px' }
    new ResizeObserver(size).observe(fit); size()
    const draw = () => {
      const top = win.scrollTop, at = win.contains(document.activeElement) && document.activeElement.dataset.at
      const done = LISTS[0][0][2].filter((r) => r[3] >= r[4]).length
      const heads = [now ? `<p class="ch">Planned for Wed 30 Dec<strong>${['Six to do', 'One of six done', 'Two of six done', 'Three of six done', 'Four of six done', 'Five of six done', 'All six done'][done]}</strong></p>` : '', '<p class="ch">Any day this week</p>']
      win.innerHTML = `<header class="band"><span class="menu" aria-hidden="true"><i></i><i></i><i></i></span><h3>Today</h3><span class="dots" aria-hidden="true"><i class="on"></i><i></i><i></i><i></i><i></i></span></header><div class="lists">${LISTS.map((list, l) => `<section class="list l${l}">${heads[l]}<div class="tiles">${list.map((g, t) => tile(g, l, t, !phone && !l && (kind === 'A' || kind === 'B'))).join('')}</div></section>`).join('')}</div>`
      if (!phone) for (const list of win.querySelectorAll('.list')) {
        const box = list.querySelector('.tiles'), { w, h } = wall([...box.children], W * 0.75)
        box.style.cssText = `width:${w}px;height:${h}px`; list.style.width = w + 'px'
      }
      win.dataset.ends = Math.round(win.querySelector('.l1 .tiles').getBoundingClientRect().bottom - win.getBoundingClientRect().top)
      win.scrollTop = top
      if (at) win.querySelector(`[data-at="${at}"]`).focus({ preventScroll: true })
    }
    win.addEventListener('click', (e) => {
      const b = e.target.closest('[data-at]'); if (!b) return
      const [l, t, i] = b.dataset.at.split('.'), r = LISTS[l][t][2][i]
      r[3] = r[3] >= r[4] ? 0 : r[3] + 1
      draws.forEach((d) => d())
    })
    draws.push(draw); draw(); document.fonts.ready.then(draw)
  })
})()
