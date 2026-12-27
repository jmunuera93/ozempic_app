const iso = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const fechas = () => { const l = new Date(); l.setHours(12); l.setDate(l.getDate() - (l.getDay()+6)%7);
  return [...Array(7)].map((_, n) => { const d = new Date(l); d.setDate(l.getDate()+n); return iso(d); }); };
const bonita = f => new Date(f+'T12:00').toLocaleDateString('es-ES', {weekday:'long', day:'numeric', month:'long'});
const yo = async () => (await db.auth.getSession()).data.session.user.id;
const menu = async () => ok(await db.from('weekly_menus').select('*, menu_items(*, menu_overrides(*))').eq('semana', fechas()[0]).maybeSingle());

async function semana() {
  const F = fechas(), id = await yo(), m = await menu(), list = await meals();
  const sport = ok(await db.from('sport_days').select('fecha').eq('user_id', id).in('fecha', F)).map(s => s.fecha);
  main(`<h1>Semana</h1><small>Marca tus días de deporte y toca un día para ver el menú.</small>${F.map(f =>
    `<div class="card" style="display:flex;justify-content:space-between;gap:8px"><a href="#dia=${f}" style="color:inherit">${bonita(f)}</a><label><input type="checkbox" data-f="${f}" ${sport.includes(f) ? 'checked' : ''}> Deporte</label></div>`).join('')}<button id="g">${m ? 'Regenerar' : 'Generar'} la semana</button>`);
  document.querySelectorAll('[data-f]').forEach(c => c.onchange = async () => {
    const q = db.from('sport_days');
    const {error} = c.checked ? await q.insert({fecha: c.dataset.f}) : await q.delete().eq('user_id', id).eq('fecha', c.dataset.f);
    if (error) fail(error);
  });
  $('#g').onclick = async e => {
    if (m && !confirm('Se sustituirá el menú y se borrarán los cambios de los dos en esta semana. ¿Seguir?')) return;
    if (!list.length) return alert('El catálogo está vacío.');
    e.target.disabled = true;
    try {
      const w = m || ok(await db.from('weekly_menus').insert({semana: F[0]}).select().single());
      ok(await db.from('menu_items').delete().eq('menu_id', w.id));
      ok(await db.from('menu_items').insert(generar(list, F).map(i => ({...i, menu_id: w.id}))));
      location.hash = 'dia=' + F[0];
    } catch (err) { fail(err); e.target.disabled = false; }
  };
}

async function dia(f, quien) {
  const id = await yo(), m = await menu(), list = await meals();
  const people = ok(await db.from('profiles').select('*').order('persona'));
  const p = people.find(x => x.id === (quien || id));
  const sport = !!ok(await db.from('sport_days').select('fecha').eq('user_id', p.id).eq('fecha', f)).length;
  const items = (m?.menu_items || []).filter(i => i.fecha === f).sort((a, b) => TIPOS.indexOf(a.tipo) - TIPOS.indexOf(b.tipo));
  main(`<h1>${bonita(f)}</h1><div style="display:flex;gap:8px">${people.map(x => `<button data-p="${x.id}" style="${x.id === p.id ? '' : 'opacity:.5'}">${esc(x.nombre)}</button>`).join('')}</div>${sport ? '<small>Día de deporte</small>' : ''}` +
    (items.length ? items.map(it => {
      const o = it.menu_overrides.find(x => x.user_id === p.id);
      const fuera = o ? o.fuera_de_casa : it.fuera_de_casa;
      const r = list.find(x => x.id === (o ? o.meal_id : it.meal_id));
      const ings = fuera || !r ? '' : r.meal_ingredients.map(i => { const c = cantidad(i, p.persona, sport);
        return `<div>${esc(i.nombre)} <small>${c.v ?? ''} ${c.v == null ? '' : esc(i.unidad)}${c.est ? ' (estimado)' : ''} ${c.v == null ? esc(i.nota) : ''}</small></div>`; }).join('');
      const sel = p.id !== id ? '' : `<select data-i="${it.id}" style="width:100%;min-height:44px;margin-top:8px"><option value="">Cambiar solo para mí…</option><option value="menu">Volver al menú común</option><option value="fuera">Fuera de casa</option>${list.filter(x => x.tipos_comida.includes(it.tipo) || (it.tipo === 'media_manana' && x.tipos_comida.includes('merienda'))).map(x => `<option value="${x.id}">${esc(x.nombre)}</option>`).join('')}</select>`;
      return `<div class="card"><small>${label(it.tipo)}${o ? ' · cambiado' : ''}</small><br><b>${fuera ? 'Fuera de casa' : esc(r?.nombre || 'Sin receta')}</b>${ings}${sel}</div>`;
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
