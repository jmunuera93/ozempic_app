const iso = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const lunes = f => { const d = new Date(f+'T12:00'); d.setDate(d.getDate() - (d.getDay()+6)%7); return iso(d); };
const fechas = (sem = 0) => [...Array(7)].map((_, n) => { const d = new Date(lunes(iso(new Date()))+'T12:00'); d.setDate(d.getDate() + 7*sem + n); return iso(d); });
const bonita = f => new Date(f+'T12:00').toLocaleDateString('es-ES', {weekday:'long', day:'numeric', month:'long'});
const yo = async () => (await db.auth.getSession()).data.session.user.id;
const menu = async f => ok(await db.from('weekly_menus').select('*, menu_items(*, menu_overrides(*))').eq('semana', lunes(f)).maybeSingle());
const ICONOS = {desayuno:'🥣', media_manana:'🍎', comida:'🍲', merienda:'🥜', cena:'🌙'};

async function semana(sem = 0) {
  const F = fechas(sem), id = await yo(), m = await menu(F[0]), list = await meals();
  const sport = ok(await db.from('sport_days').select('fecha').eq('user_id', id).in('fecha', F)).map(s => s.fecha);
  const items = m?.menu_items || [], hay = items.some(i => i.meal_id);
  const libre = (f, t) => items.some(i => i.fecha === f && i.tipo === t && i.fuera_de_casa);
  const chip = (attr, on, txt) => `<label class="chip"><input type="checkbox" ${attr} ${on ? 'checked' : ''}>${txt}</label>`;
  const semanaId = async () => m?.id || ok(await db.from('weekly_menus').upsert({semana: F[0]}, {onConflict: 'semana'}).select().single()).id;
  main(`<h1>Semana</h1><div class="row"><a class="btn ${sem ? 'sec' : ''}" href="#semana">Esta semana</a><a class="btn ${sem ? '' : 'sec'}" href="#semana=1">La siguiente</a></div><small>Marca deporte y comidas libres. Toca un día para ver su menú.</small>${F.map(f =>
    `<div class="card day"><a href="#dia=${f}">${bonita(f)} ›</a><div class="chips">${chip(`data-s="${f}"`, sport.includes(f), '🏃 Deporte')}${['comida','cena'].map(t => chip(`data-l="${f}|${t}"`, libre(f, t), t === 'comida' ? 'Comida libre' : 'Cena libre')).join('')}</div></div>`).join('')}<button id="g">${hay ? 'Regenerar' : 'Generar'} la semana</button>`);
  const redo = () => semana(sem).catch(fail);
  document.querySelectorAll('[data-s]').forEach(c => c.onchange = async () => {
    const q = db.from('sport_days');
    const {error} = c.checked ? await q.insert({fecha: c.dataset.s}) : await q.delete().eq('user_id', id).eq('fecha', c.dataset.s);
    if (error) fail(error);
  });
  document.querySelectorAll('[data-l]').forEach(c => c.onchange = async () => {
    c.disabled = true;
    const [fecha, tipo] = c.dataset.l.split('|');
    try {
      const nuevo = !c.checked && hay ? generar(list, [fecha]).find(i => i.tipo === tipo).meal_id : null;
      ok(await db.from('menu_items').upsert({menu_id: await semanaId(), fecha, tipo, meal_id: nuevo, fuera_de_casa: c.checked}, {onConflict: 'menu_id,fecha,tipo'}));
    } catch (e) { fail(e); }
    redo();
  });
  $('#g').onclick = () => {
    if (!list.length) return alert('El catálogo está vacío.');
    const prop = generar(list, F).map(i => libre(i.fecha, i.tipo) ? {...i, meal_id: null, libre: true} : i);
    propuesta(sem, F, list, prop, hay, semanaId);
  };
}

function propuesta(sem, F, list, prop, hay, semanaId) {
  const vale = (m, t) => m.tipos_comida.includes(t) || (t === 'media_manana' && m.tipos_comida.includes('merienda'));
  main(`<h1>Propuesta</h1><small>Cambia lo que quieras. No se guarda hasta que aceptes.</small>${F.map(f => `<div class="card"><b style="text-transform:capitalize">${bonita(f)}</b>${prop.map((i, n) => i.fecha !== f ? '' :
    `<label style="display:block;margin-top:10px"><small>${ICONOS[i.tipo]} ${label(i.tipo)}</small><select data-n="${n}" style="margin-top:2px"><option value="">Libre</option>${list.filter(m => vale(m, i.tipo)).map(m => `<option value="${m.id}" ${m.id === i.meal_id ? 'selected' : ''}>${esc(m.nombre)}</option>`).join('')}</select></label>`).join('')}</div>`).join('')}<button id="ac">Aceptar menú</button><button class="sec" id="otra">Otra propuesta</button><button class="sec" id="no">Cancelar</button>`);
  scrollTo(0, 0);
  document.querySelectorAll('[data-n]').forEach(s => s.onchange = () => { const i = prop[s.dataset.n]; i.meal_id = s.value || null; i.libre = !s.value; });
  $('#no').onclick = () => semana(sem).catch(fail);
  $('#otra').onclick = () => {
    const nueva = generar(list, F).map((x, n) => prop[n].libre ? prop[n] : x);
    propuesta(sem, F, list, nueva, hay, semanaId);
  };
  $('#ac').onclick = async e => {
    if (hay && !confirm('Se sustituirá el menú guardado y se borrarán los cambios individuales de esa semana. ¿Seguir?')) return;
    e.target.disabled = true;
    try {
      const w = await semanaId();
      ok(await db.from('menu_items').delete().eq('menu_id', w));
      ok(await db.from('menu_items').insert(prop.map(({fecha, tipo, meal_id, libre}) => ({menu_id: w, fecha, tipo, meal_id, fuera_de_casa: !!libre}))));
      await semana(sem);
      alert('Menú guardado');
    } catch (err) { fail(err); e.target.disabled = false; }
  };
}

async function dia(f, quien) {
  const id = await yo(), m = await menu(f), list = await meals();
  const people = ok(await db.from('profiles').select('*').order('persona'));
  const p = people.find(x => x.id === (quien || id));
  const sport = !!ok(await db.from('sport_days').select('fecha').eq('user_id', p.id).eq('fecha', f)).length;
  const items = (m?.menu_items || []).filter(i => i.fecha === f).sort((a, b) => TIPOS.indexOf(a.tipo) - TIPOS.indexOf(b.tipo));
  main(`<a class="btn sec" href="#${lunes(f) === fechas(1)[0] ? 'semana=1' : 'semana'}">‹ Ver la semana</a><h1>${bonita(f)}</h1><div class="row">${people.map(x => `<button data-p="${x.id}" class="${x.id === p.id ? '' : 'sec'}">${esc(x.nombre)}</button>`).join('')}</div>${sport ? '<small>🏃 Día de deporte</small>' : ''}` +
    (items.length ? items.map(it => {
      const o = it.menu_overrides.find(x => x.user_id === p.id);
      const fuera = o ? o.fuera_de_casa : it.fuera_de_casa;
      const r = list.find(x => x.id === (o ? o.meal_id : it.meal_id));
      const ings = fuera || !r ? '' : r.meal_ingredients.map(i => { const c = cantidad(i, p.persona, sport);
        return `<div class="ing">${esc(i.nombre)} <small>${c.v ?? ''} ${c.v == null ? '' : esc(i.unidad)}${c.est ? ' (estimado)' : ''} ${c.v == null ? esc(i.nota) : ''}</small></div>`; }).join('');
      const sel = p.id !== id ? '' : `<select data-i="${it.id}"><option value="">Cambiar solo para mí…</option><option value="menu">Volver al menú común</option><option value="fuera">Fuera de casa</option>${list.filter(x => x.tipos_comida.includes(it.tipo) || (it.tipo === 'media_manana' && x.tipos_comida.includes('merienda'))).map(x => `<option value="${x.id}">${esc(x.nombre)}</option>`).join('')}</select>`;
      return `<div class="card meal t-${it.tipo}"><div class="ico">${ICONOS[it.tipo]}</div><div><small>${label(it.tipo)}${o ? ' · cambiado' : ''}</small><b>${fuera ? (o ? 'Fuera de casa' : 'Libre') : esc(r?.nombre || 'Sin receta')}</b>${ings ? `<details><summary>Ingredientes</summary>${ings}</details>` : ''}${sel}</div></div>`;
    }).join('') : '<p class="muted">No hay menú para este día.</p><a class="btn" href="#semana">Ir a Semana</a>'));
  document.querySelectorAll('[data-p]').forEach(b => b.onclick = () => dia(f, b.dataset.p).catch(fail));
  document.querySelectorAll('[data-i]').forEach(s => s.onchange = async () => {
    const v = s.value, q = db.from('menu_overrides');
    const {error} = v === 'menu' ? await q.delete().eq('user_id', id).eq('menu_item_id', s.dataset.i)
      : await q.upsert({user_id: id, menu_item_id: s.dataset.i, meal_id: v === 'fuera' ? null : v, fuera_de_casa: v === 'fuera'});
    error ? fail(error) : dia(f).catch(fail);
  });
}

function editar(r) {
  const old = r?.meal_ingredients || [];
  main(`<h1>${r ? 'Editar' : 'Nueva'} receta</h1><input id="no" placeholder="Nombre" value="${esc(r?.nombre)}">${TIPOS.map(t => `<label><input type="checkbox" value="${t}" ${r?.tipos_comida.includes(t) ? 'checked' : ''}> ${label(t)}</label>`).join('')}<small>Un ingrediente por línea: nombre; unidad; cantidad persona 1; cantidad persona 2</small><textarea id="in" rows="8" style="font:inherit">${esc(old.map(i => [i.nombre, i.unidad, i.p1_normal, i.p2_normal].map(v => v ?? '').join('; ')).join('\n'))}</textarea><button id="g">Guardar receta</button><a href="#catalogo">Cancelar</a>`);
  $('#g').onclick = async e => {
    const nombre = $('#no').value.trim(), tipos = [...document.querySelectorAll('input[type=checkbox]:checked')].map(c => c.value);
    const num = s => s ? Number(s.replace(',', '.')) : null;
    const rows = $('#in').value.split('\n').filter(l => l.trim()).map(l => {
      const [n, u, a, b] = l.split(';').map(s => s.trim());
      const prev = old.find(i => i.nombre === n);
      const {id: _, meal_id, ...keep} = prev || {};
      return {...keep, nombre: n, unidad: u || null, p1_normal: num(a), p2_normal: num(b), p2_estimada: !!prev?.p2_estimada && prev.p2_normal === num(b)};
    });
    if (!nombre || !tipos.length || rows.some(x => !x.nombre || Number.isNaN(x.p1_normal) || Number.isNaN(x.p2_normal))) return alert('Revisa el nombre, el tipo de comida y las cantidades (solo números).');
    e.target.disabled = true;
    try {
      const meal = ok(await db.from('meals').upsert({...(r && {id: r.id}), nombre, tipos_comida: tipos, origen: r?.origen || 'propia'}).select().single());
      if (rows.length) ok(await db.from('meal_ingredients').insert(rows.map(x => ({...x, meal_id: meal.id}))));
      if (old.length) ok(await db.from('meal_ingredients').delete().in('id', old.map(i => i.id)));
      location.hash = 'catalogo';
    } catch (err) { fail(err); e.target.disabled = false; }
  };
}
