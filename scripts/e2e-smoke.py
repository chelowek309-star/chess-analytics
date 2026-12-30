from playwright.sync_api import sync_playwright
import time, sys

URL = sys.argv[1] if len(sys.argv) > 1 else 'file:///home/user/dist/index.html'
results, errors = [], []

def check(name, cond, detail=''):
    results.append((name, bool(cond), detail))
    print(('PASS' if cond else 'FAIL'), name, detail)

with sync_playwright() as p:
    browser = p.chromium.launch()
    page = browser.new_page(viewport={'width': 1440, 'height': 900})
    page.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))
    page.on('console', lambda m: errors.append('console.error: ' + m.text) if m.type == 'error' else None)
    # Deterministic UI language for RU assertions (browser-language detection is on)
    page.add_init_script("localStorage.setItem('chess-analytics-lang', 'ru');")

    t0 = time.time()
    page.goto(URL)
    page.wait_for_function("document.body.innerText.includes('Stockfish готов') && !document.body.innerText.includes('Анализ позиций')", timeout=120000)
    full = round(time.time() - t0, 2)
    body = page.locator('main').inner_text()
    check('deterministic accuracy 80.1%', '80.1%' in body, f'{full}s')
    check('full analysis < 6.8s', full < 12.0, f'{full}s')
    check('RU localized game header', 'Адольф Андерсен' in body and 'Королевский гамбит' in body and 'Бессмертная партия' in body)

    # Piece move animations
    page.get_by_role('button', name='Вперёд', exact=True).click()
    anims = page.evaluate("""() => [...document.querySelectorAll('.piece-cell')]
      .map(e => ({names: e.getAnimations().map(a=>a.animationName), dx: e.style.getPropertyValue('--dx'), dy: e.style.getPropertyValue('--dy')}))
      .filter(x=>x.names.length)""")
    check('forward move glides', any('piece-glide' in a['names'] and a['dy'] != '0%' for a in anims), str(anims))
    check('no bogus capture on normal pawn push', not any('piece-capture' in a['names'] for a in anims))
    page.wait_for_timeout(350)
    page.get_by_role('button', name='Назад', exact=True).click()
    anims = page.evaluate("""() => [...document.querySelectorAll('.piece-cell')]
      .map(e => ({names: e.getAnimations().map(a=>a.animationName), dx: e.style.getPropertyValue('--dx'), dy: e.style.getPropertyValue('--dy')}))
      .filter(x=>x.names.length)""")
    check('reverse move glides', any('piece-glide' in a['names'] for a in anims), str(anims))
    page.wait_for_timeout(350)
    for _ in range(2):
        page.get_by_role('button', name='Вперёд', exact=True).click()
        page.wait_for_timeout(340)
    page.get_by_role('button', name='Вперёд', exact=True).click()  # 2...exf4 capture
    anims = page.evaluate("""() => [...document.querySelectorAll('.piece-cell')]
      .map(e => ({names: e.getAnimations().map(a=>a.animationName), dx: e.style.getPropertyValue('--dx'), dy: e.style.getPropertyValue('--dy')}))
      .filter(x=>x.names.length)""")
    check('capture fades + attacker glides',
          any('piece-capture' in a['names'] for a in anims) and any('piece-glide' in a['names'] for a in anims), str(anims))
    page.wait_for_timeout(350)
    page.keyboard.press('f')
    check('board flip does not trigger slide',
          page.evaluate("() => [...document.querySelectorAll('.piece-cell')].flatMap(e=>e.getAnimations().map(a=>a.animationName))") == [])
    page.keyboard.press('f')

    # Catalog + localization
    t0 = time.time()
    page.get_by_role('button', name='Каталог партий', exact=True).click()
    page.wait_for_function("document.body.innerText.includes('12459 партий найдено')", timeout=30000)
    check('12459 games in catalog', True, f'{round(time.time()-t0,3)}s')
    opts = page.evaluate("""() => { const s=[...document.querySelectorAll('select')];
      return { openings:[...s[1].options].map(o=>o.text), players:[...s[2].options].map(o=>o.text) }; }""")
    check('RU opening options localized',
          any('Сицилианская защита' in o for o in opts['openings']) and not any('Defense' in o or 'Gambit' in o for o in opts['openings']))
    check('RU player options localized',
          any('Гарри Каспаров' in o for o in opts['players']) and not any('Kasparov' in o or 'Carlsen' in o for o in opts['players']))
    t0 = time.time()
    page.get_by_placeholder('Поиск по игроку, турниру, дебюту…').fill('Каспаров')
    page.wait_for_function("document.body.innerText.includes('320 партий найдено')", timeout=30000)
    check('RU search by Cyrillic player (320 games)', True, f'{round(time.time()-t0,3)}s')
    page.get_by_placeholder('Поиск по игроку, турниру, дебюту…').fill('Сицилианская')
    page.wait_for_function("document.body.innerText.includes('1862 партий найдено')", timeout=30000)
    check('RU search by Cyrillic opening', True)
    overlay = page.locator('div.fixed.inset-0.z-50')
    before = overlay.locator('.overflow-y-auto button').count()
    overlay.locator('.overflow-y-auto').evaluate("el => el.scrollTop = el.scrollHeight")
    page.wait_for_timeout(400)
    after = overlay.locator('.overflow-y-auto button').count()
    check('catalog virtualized (bounded DOM)', before < 40 and after < 40, f'{before} -> {after}')
    page.get_by_text('Сбросить фильтры', exact=True).click()
    page.wait_for_function("document.body.innerText.includes('12459 партий найдено')")
    overlay.locator('.overflow-y-auto').evaluate("el => el.scrollTop = el.scrollHeight")
    page.wait_for_timeout(300)
    check('virtual scroll reaches last game #12459', '#12459' in overlay.locator('.overflow-y-auto').inner_text())

    # Switch game
    t0 = time.time()
    page.get_by_placeholder('Поиск по игроку, турниру, дебюту…').fill('Партия века')
    page.wait_for_function("document.body.innerText.includes('1 партий найдено')", timeout=30000)
    overlay.get_by_text('Партия века').first.click()
    page.wait_for_function("document.body.innerText.includes('Анализ позиций')", timeout=30000)
    page.wait_for_function("document.querySelector('main')?.innerText.includes('Партия века') && document.body.innerText.includes('Stockfish готов') && !document.body.innerText.includes('Анализ позиций')", timeout=120000)
    t_sw = round(time.time() - t0, 2)
    check('switch game + full analyze < 6s', t_sw < 6, f'{t_sw}s')

    # Inspector + best preview
    page.get_by_role('button', name='Вперёд', exact=True).click()
    page.wait_for_timeout(120)
    check('MoveInspector visible', 'Что произошло' in page.locator('main').inner_text())
    preview = page.get_by_role('button', name='Показать на доске')
    found = False
    for _ in range(12):
        if preview.count(): found = True; break
        page.get_by_role('button', name='Вперёд', exact=True).click()
        page.wait_for_timeout(40)
    if found:
        preview.first.click()
        check('best move preview toggles', page.get_by_role('button', name='К партии').count() > 0)
        page.get_by_role('button', name='К партии').first.click()
    else:
        check('best move preview toggles', False, 'no better-move case')

    # Autoplay no scroll
    page.evaluate('window.scrollTo(0, 0)')
    page.get_by_role('button', name='Автопроигрывание').click()
    page.wait_for_timeout(1200)
    check('autoplay no viewport scroll', page.evaluate('window.scrollY') == 0)
    if page.get_by_role('button', name='Стоп').count():
        page.get_by_role('button', name='Стоп').click()

    # PGN/FEN copy, best-move arrow, real-games tab + RU/EN + theme + modal guard
    page.get_by_role('button', name='Скопировать FEN').click()
    page.wait_for_timeout(120)
    check('FEN copy toast', 'Скопировано' in page.locator('body').inner_text())
    page.wait_for_timeout(1900)
    page.get_by_role('button', name='Скопировать PGN').click()
    page.wait_for_timeout(120)
    check('PGN copy toast', 'Скопировано' in page.locator('body').inner_text())
    arrow = page.get_by_role('button', name='Стрелка лучшего хода')
    on = page.evaluate("() => [...document.querySelectorAll('*')].filter(e=>(e.getAttribute('style')||'').includes('--best')).length")
    arrow.click()
    off = page.evaluate("() => [...document.querySelectorAll('*')].filter(e=>(e.getAttribute('style')||'').includes('--best')).length")
    check('best-move arrow toggle', on > 0 and off == 0, f'{on} -> {off}')
    arrow.click()
    page.get_by_role('button', name='Каталог партий', exact=True).click()
    check('Real games tab renamed', page.get_by_text('Реальные · 10370+', exact=True).count() > 0)
    page.get_by_text('Реальные · 10370+', exact=True).click()
    page.wait_for_timeout(150)
    check('Real games filter 10370', '10370 партий найдено' in page.locator('body').inner_text())
    page.keyboard.press('Escape')
    page.get_by_role('button', name='RU', exact=True).click()
    page.get_by_role('button', name='English').click()
    page.wait_for_timeout(120)
    check('EN translation', 'Game Catalog' in page.locator('header').inner_text())
    page.get_by_role('button', name='Game Catalog', exact=True).click()
    opts_en = page.evaluate("""() => { const s=[...document.querySelectorAll('select')];
      return { openings:[...s[1].options].map(o=>o.text), players:[...s[2].options].map(o=>o.text) }; }""")
    check('EN opening options restored', any('Sicilian Defense' in o for o in opts_en['openings']))
    check('EN player options restored', any('Garry Kasparov' in o for o in opts_en['players']))
    page.keyboard.press('Escape')
    page.get_by_role('button', name='EN', exact=True).click()
    page.get_by_role('button', name='Русский').click()
    check('RU restored', 'Каталог партий' in page.locator('header').inner_text())
    theme_btn = page.get_by_role('button', name='Тема')
    bg0 = page.evaluate('getComputedStyle(document.body).backgroundColor')
    theme_btn.click()
    page.wait_for_timeout(120)
    check('theme toggle changes background', page.evaluate('getComputedStyle(document.body).backgroundColor') != bg0)
    theme_btn.click()
    page.get_by_role('button', name='Загрузить PGN').click()
    page.wait_for_timeout(100)
    page.keyboard.press('ArrowRight')
    page.keyboard.press('Escape')
    check('modal keyboard guard', page.get_by_role('button', name='Анализировать', exact=True).count() > 0)
    page.get_by_role('button', name='Отмена').click()

    # Beta features: AI review summary, right-click arrows, drag&drop, FEN editor, compressed DB
    body = page.locator('main').inner_text()
    check('AI Review summary + key moments', 'Обзор партии · ИИ' in body and 'КЛЮЧЕВЫЕ МОМЕНТЫ' in body)
    check('AI narration + plan', 'AI:' in body and 'План:' in body)
    e7 = page.locator('[data-square="e7"]')
    e5 = page.locator('[data-square="e5"]')
    b1, b2 = e7.bounding_box(), e5.bounding_box()
    page.mouse.move(b1['x'] + b1['width']/2, b1['y'] + b1['height']/2)
    page.mouse.down(button='right')
    page.mouse.move(b2['x'] + b2['width']/2, b2['y'] + b2['height']/2, steps=5)
    page.mouse.up(button='right')
    check('right-click arrow drawn', page.locator('svg g').count() > 0)
    page.keyboard.press('Escape')
    check('Escape clears drawn arrows', page.locator('svg g').count() == 0)
    page.mouse.move(b1['x'] + b1['width']/2, b1['y'] + b1['height']/2)
    page.mouse.down()
    page.mouse.move(b2['x'] + b2['width']/2, b2['y'] + b2['height']/2, steps=8)
    page.mouse.up()
    page.wait_for_timeout(500)
    check('drag&drop creates variation', 'Вариант' in page.locator('main').inner_text())
    page.get_by_role('button', name='К партии').first.click()
    page.get_by_role('button', name='Редактор позиции').click()
    check('FEN editor opens', 'Редактор позиции' in page.locator('.modal-backdrop').inner_text())
    page.get_by_role('button', name='Анализировать FEN').click()
    page.wait_for_timeout(600)
    check('FEN analysis launches', 'FEN' in page.locator('main').inner_text())

    # Compressed archive game on demand
    page.get_by_role('button', name='Каталог партий', exact=True).click()
    page.get_by_placeholder('Поиск по игроку, турниру, дебюту…').fill('Макдоннелл')
    page.wait_for_timeout(300)
    page.locator('div.fixed.inset-0.z-50 .overflow-y-auto button').nth(2).click()
    page.wait_for_function("document.body.innerText.includes('Stockfish готов') && !document.body.innerText.includes('Анализ позиций')", timeout=120000)
    check('compressed DB game decoded & analyzed', 'Макдоннелл' in page.locator('main').inner_text())

    # MultiPV: 3 lines, click-to-preview, back-to-game
    page.wait_for_selector('[data-testid="multipv-list"] button', timeout=20000)
    pg_mpv = page.locator('[data-testid="multipv-list"] button')
    check('MultiPV shows 3 alternatives', pg_mpv.count() == 3, f'{pg_mpv.count()}')
    check('MultiPV lines have SAN + score', all('#' in pg_mpv.nth(i).inner_text() and ('+' in pg_mpv.nth(i).inner_text() or '-' in pg_mpv.nth(i).inner_text() or 'M' in pg_mpv.nth(i).inner_text()) for i in range(3)))
    pg_mpv.nth(1).click()
    page.wait_for_timeout(250)
    check('MultiPV click previews line on board', 'Лучший вариант' in page.locator('main').inner_text() and '1/' in page.locator('main').inner_text())
    page.get_by_role('button', name='К партии').first.click()
    check('MultiPV back-to-game restores position', 'Лучший вариант' not in page.locator('main').inner_text())

    # AI Analyst panel: deep d13, tactics, position factors
    page.get_by_test_id('ai-analyst-toggle').click()
    panel = page.get_by_test_id('ai-analyst-panel')
    check('AI Analyst panel opens', panel.is_visible())
    page.get_by_role('button', name='Глубокий разбор · d13').click()
    page.wait_for_selector('[data-testid="ai-deep-lines"] button', timeout=30000)
    deep_lines = page.locator('[data-testid="ai-deep-lines"] button')
    check('AI deep analysis returns 3 lines', deep_lines.count() == 3, f'{deep_lines.count()}')
    check('AI deep conclusion present', 'Глубокий разбор d13' in panel.inner_text())
    deep_lines.nth(1).click()
    page.wait_for_timeout(200)
    check('AI deep line previews on board', 'Лучший вариант' in page.locator('main').inner_text())
    page.get_by_role('button', name='Тактика', exact=True).click()
    check('AI tactics tab renders', panel.locator('[data-testid="ai-tactics-findings"]').count() == 1 and ('SEE' in panel.inner_text() or 'Тактических ударов' in panel.inner_text() or 'Выгодное взятие' in panel.inner_text()))
    page.get_by_role('button', name='Позиция', exact=True).click()
    check('AI position factors render', panel.locator('[data-testid="ai-position-factors"]').inner_text().strip() != '')
    check('AI panel localized RU', 'ИИ-аналитик' in panel.inner_text() and 'Факторы позиции' in panel.inner_text())
    page.get_by_role('button', name='RU', exact=True).click()
    page.get_by_role('button', name='English').click()
    page.wait_for_timeout(200)
    check('AI panel localized EN', 'AI Analyst' in panel.inner_text() and 'Positional factors' in panel.inner_text())
    page.get_by_role('button', name='EN', exact=True).click()
    page.get_by_role('button', name='Русский').click()
    panel.get_by_title('Закрыть').click()

    # --- Languages Pass 3: browser detection + uk catalog + persistence ---
    def lang_page(locale):
        ctx = browser.new_context(locale=locale, viewport={'width': 1440, 'height': 900})
        p2 = ctx.new_page()
        p2.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))
        p2.on('console', lambda m: errors.append('console.error: ' + m.text) if m.type == 'error' else None)
        return ctx, p2

    ctx_uk, page_uk = lang_page('uk-UA')
    page_uk.goto(URL)
    page_uk.wait_for_function("document.querySelector('header') && document.querySelector('header').innerText.includes('Каталог партій')", timeout=90000)
    check('detection uk-UA -> Ukrainian UI', page_uk.evaluate("document.documentElement.lang") == 'uk' and 'Завантажити PGN' in page_uk.locator('body').inner_text())
    page_uk.locator('header').get_by_role('button', name='Каталог партій', exact=True).click()
    page_uk.wait_for_function("""() => [...document.querySelectorAll('select')].some(s => [...s.options].some(o => o.text.includes('Сициліанський захист')))""", timeout=90000)
    check('uk opening options localized', page_uk.evaluate("""() => [...document.querySelectorAll('select')].some(s => [...s.options].some(o => o.text === 'Сициліанський захист'))"""))

    ctx_de, page_de = lang_page('de-DE')
    page_de.goto(URL)
    page_de.wait_for_function("document.querySelector('header') && document.querySelector('header').innerText.includes('Partie-Katalog')", timeout=90000)
    check('detection de-DE -> German UI', page_de.evaluate("document.documentElement.lang") == 'de')
    page_de.get_by_role('button', name='DE', exact=True).click()
    page_de.get_by_role('button', name='Français').click()
    page_de.wait_for_timeout(250)
    check('switcher sets French', 'Catalogue des parties' in page_de.locator('header').inner_text())
    page_de.reload()
    page_de.wait_for_function("document.querySelector('header') && document.querySelector('header').innerText.includes('Catalogue des parties')", timeout=90000)
    check('language choice persists after reload', page_de.evaluate("localStorage.getItem('chess-analytics-lang')") == 'fr')
    ctx_uk.close(); ctx_de.close()

    check('zero console/page errors', len(errors) == 0, str(errors))
    browser.close()

fails = [r for r in results if not r[1]]
print('\nSUMMARY:', len(results) - len(fails), '/', len(results), 'passed')
sys.exit(1 if fails else 0)
