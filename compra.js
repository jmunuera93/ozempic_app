const CATEGORIAS = [
  ['Lácteos', /l[aá]cteo|yogur|queso|mozzarella|leche|k[eé]fir|skyr|mantequilla|cuajada|reques[oó]n|\bnata\b/i],
  ['Proteínas', /carne|pescad|marisc|pollo|pavo|ternera|cerdo|conejo|cordero|lomo|pechuga|solomillo|salm[oó]n|dorada|lubina|bacalao|merluza|at[uú]n|ventresca|sardina|caballa|boquer|anchoa|trucha|lenguado|gamba|langostino|calamar|sepia|pulpo|mejill|almeja|hamburguesa|salchicha|chorizo|panceta|huevo|jam[oó]n|tofu|tempeh|seit[aá]n/i],
  ['Cereales y despensa', /cereal|despensa|legumbre|frutos? secos?|avena|arroz|quinoa|pasta|macarron|espagueti|fideo|cusc[uú]s|harina|\bpan\b|panecillo|empanada|tortita|fajita|garbanzo|lenteja|alubia|jud[ií]as? (blanca|pinta)|soja|aove|aceite|oliva|vinagre|\bsal\b|especia|pimienta|or[eé]gano|almendra|nuez|nueces|avellana|anacardo|pistacho|cacahuete|semilla|ch[ií]a|miel\b|caf[eé]|cacao|chocolate|infusi[oó]n|caldo|prote[ií]na/i],
  ['Fruta y verdura', /./]];
// Lo que por el nombre parecería carne, lácteo o verdura y está en la despensa
const DESPENSA = /^(caldo|leche de coco|(crema|mantequilla) de (coco|cacahuete|almendra)|bebida (vegetal|de)|tortillas? de|alga|pepinillo|muesli|d[aá]til|tomates? (triturado|frito|seco)|salsa|mostaza|canela|curry|comino|c[uú]rcuma|piment[oó]n|ajo en polvo)/i;
// Manda la categoría guardada en la receta; si no la tiene, se deduce por el nombre
function categoria(nombre, guardada) {
  const g = (guardada || '').replace(/_/g, ' ').trim();
  if (g) {
    if (/fruta|verdura|hortaliza/i.test(g)) return 'Fruta y verdura';
    if (/^prote/i.test(g)) return 'Proteínas';
    const c = CATEGORIAS.slice(0, 3).find(c => c[1].test(g));
    return c ? c[0] : g[0].toUpperCase() + g.slice(1).toLowerCase();
  }
  return DESPENSA.test(nombre) ? 'Cereales y despensa' : CATEGORIAS.find(c => c[1].test(nombre))[0];
}
// Los habituales pueden no ser comida
const HOGAR = [['Higiene', /champ[uú]|\bgel\b|jab[oó]n de manos|dient|dental|desodorante|compresa|tamp[oó]n|cuchilla|crema (de )?(manos|corporal|facial|solar)|algod[oó]n|toallita|pañal/i],
  ['Limpieza y hogar', /detergente|suavizante|lej[ií]a|limpia|friegasuelo|fregasuelo|lavavajilla|estropajo|bayeta|amoniaco|ambientador|papel|servilleta|bolsas?\b|pilas?\b|bombilla|quitagrasa|desengrasante/i]];
const GRUPOS = ['Fruta y verdura', 'Proteínas', 'Lácteos', 'Cereales y despensa', 'Limpieza y hogar', 'Higiene', 'Otros'];
const grupoFijo = p => p.categoria || HOGAR.find(c => c[1].test(p.nombre))?.[0] || categoria(p.nombre);

// ---------- Un producto, una sola línea ----------
// Las recetas llaman al mismo producto de varias formas («Huevo», «huevos (duros)», «Patata para la crema») y lo miden en varias unidades.
// producto() las reduce a una clave común. Para juntar dos nombres que no se parezcan, añadir una línea a IGUALES: [cómo empieza, clave, nombre en la lista]
const singular = p => p.length < 4 ? p : p.replace(/ces$/, 'z').replace(/([lnrz])es$/, '$1').replace(/s$/, '');
const IGUALES = [
  [/^(aove\b|aceite$|aceite de oliva)/, 'aove', 'Aceite de oliva'], [/^huevo\b/, 'huevo', 'Huevos'], [/^clara\b/, 'clara', 'Claras de huevo'],
  [/^((rebanada|tostada) de )?pan( no integral| tostado| de molde)?$|^pan no integral/, 'pan', 'Pan'],
  [/^jamon (cocido|york|dulce)/, 'jamon cocido', 'Jamón cocido'], [/^jamon\b/, 'jamon', 'Jamón serrano o ibérico'],
  [/^(?!.* o )(fiambre de pavo|.*pavo.*\b(fiambre|loncha))/, 'pavo en lonchas', 'Pavo en lonchas'],
  [/^((pechuga|filete|tira|dado) de )*pollo$/, 'pollo'], [/^((pechuga|filete|tira|dado) de )*pavo$/, 'pavo'], [/^((filete|tira|dado) de )*ternera$/, 'ternera'],
  [/^(bonito o )?atun( al natural| en .*)?$|^atun o bonito/, 'atun', 'Atún'], [/^salmon( fresco)?$/, 'salmon', 'Salmón'],
  [/^tofu\b/, 'tofu', 'Tofu'], [/^proteina( en polvo| de suero| whey)?$/, 'proteina', 'Proteína en polvo'],
  [/^queso fresco\b/, 'queso fresco', 'Queso fresco'], [/^(queso )?mozzarella\b/, 'mozzarella', 'Mozzarella'], [/^(queso )?parmesano\b/, 'parmesano', 'Parmesano'], [/^yogur griego\b/, 'yogur griego', 'Yogur griego'],
  [/^(mezcla de )?fruto rojo\b/, 'fruto rojo', 'Frutos rojos'], [/^fruta( variada| fresca| de temporada| al gusto)?$/, 'fruta', 'Fruta'], [/^(zumo|ralladura|jugo) de limon|^limon\b/, 'limon', 'Limón'], [/^(zumo|ralladura|jugo) de lima|^lima\b/, 'lima', 'Lima'],
  [/^(tomate )?cherry\b/, 'tomate cherry', 'Tomates cherry'], [/^tomate( natural| maduro| de ensalada)?$/, 'tomate', 'Tomate'], [/^espinaca\b/, 'espinaca', 'Espinacas'], [/^canonigo\b/, 'canonigo', 'Canónigos'],
  [/^(boniato|batata)\b/, 'boniato', 'Boniato'], [/^patata(?! frita| chip)\b/, 'patata', 'Patata'], [/^((espagueti|tallarin) de )?calabacin\b/, 'calabacin', 'Calabacín'], [/^pimiento( variado)?$/, 'pimiento', 'Pimientos'],
  [/^judia verde\b/, 'judia verde', 'Judía verde'], [/^esparrago( verde| triguero)?$/, 'esparrago', 'Espárragos'], [/^verdura\b/, 'verdura', 'Verduras variadas'], [/^(oliva|aceituna)\b/, 'oliva', 'Aceitunas'],
  [/^arroz( blanco| basmati| largo| redondo)?$/, 'arroz', 'Arroz'], [/^(copo de )?avena( en copo)?$/, 'avena', 'Avena'], [/^(salsa de soja|tamari)\b/, 'salsa de soja', 'Salsa de soja'],
  [/^(semilla de )?sesamo$/, 'sesamo', 'Semillas de sésamo'], [/^(semilla de )?chia$/, 'chia', 'Semillas de chía']];
const sinDetalle = s => String(s ?? '').replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
const vistos = new Map();
function producto(nombre) {
  const ya = vistos.get(nombre);
  if (ya) return ya;
  const limpia = s => llano(s).replace(/[^a-z0-9ñ ]+/g, ' ').split(/\s+/).filter(Boolean).map(singular).join(' ');
  const entero = limpia(nombre), corto = limpia(sinDetalle(nombre));
  // Primero con todo el detalle, que distingue el pavo en lonchas del filete y el jamón cocido del serrano
  const fino = IGUALES.find(x => /pavo en lonchas|jamon/.test(x[1]) && x[0].test(entero));
  const base = corto.replace(/ para .*$/, '').replace(/ (en|de) (loncha|lata|bote|conserva|tira|dado|rodaja|trozo)\b.*$/, '').replace(/\b(crud|cocid|cocinad|congelad|pelad|lavad|picad|escurrid)[oa]\b/g, (m, r, i, t) => /^carne/.test(t) ? m : '').replace(/\s+/g, ' ').trim() || corto || entero;
  const x = fino || IGUALES.find(x => x[0].test(base));
  const out = x ? {clave: x[1], mostrar: x[2]} : {clave: base};
  vistos.set(nombre, out);
  return out;
}
// Nombre en la lista: el acordado o, si no lo hay, el más corto de los que usan las recetas
const nombrar = x => cap(producto(x.nombres[0]).mostrar || x.nombres.map(n => sinDetalle(n) || n.trim()).sort((a, b) => a.length - b.length || a.localeCompare(b, 'es'))[0]);
const UNIDADES = {kg: ['g', 1000], kilo: ['g', 1000], gr: ['g', 1], gramo: ['g', 1], l: ['ml', 1000], litro: ['ml', 1000], u: ['ud', 1], uds: ['ud', 1], unidad: ['ud', 1], unidade: ['ud', 1], pieza: ['ud', 1]};
const EQUIVALE = {tofu: {bloque: ['g', 250]}};
function medida(clave, unidad) {
  const u = singular(llano(unidad));
  return EQUIVALE[clave]?.[u] || UNIDADES[u] || UNIDADES[llano(unidad)] || [u, 1];
}
// ---------- Concretar ingredientes ----------
// Cambia en las recetas lo genérico o casi repetido por productos concretos que ya salen en otras.
// [qué, palabras del nombre, cantidad de una ración, [[producto, unidad, cantidad por ración], …]]
const CONCRETAR = [
  ['clara', /./, {g: 100, ml: 100, ud: 2}, [['Huevos', 'ud', 1]]],
  ['fruta', /./, {g: 180, ud: 1}, [['Manzana', 'ud', 1]]],
  ['verdura', /asar|horno/, {g: 200}, [['Berenjena', 'ud', .5], ['Calabacín', 'ud', .5]]],
  ['verdura', /sopa|caldo/, {g: 200}, [['Zanahoria', 'ud', 1], ['Puerro', 'ud', .5]]],
  ['verdura', /crema|pure/, {g: 250}, [['Calabacín', 'ud', 1], ['Puerro', 'ud', .5]]],
  ['verdura', /./, {g: 200}, [['Calabacín', 'ud', .5], ['Pimiento rojo', 'ud', .5]]],
  ['pimiento', /./, {g: 150, ud: 1}, [['Pimiento rojo', 'ud', 1]]]];
const PESA = {huevo: 60, manzana: 180, berenjena: 300, calabacin: 250, zanahoria: 80, puerro: 150, 'pimiento rojo': 150}; // g por pieza
const CANTIDADES = ['p1_normal', 'p1_deporte', 'p2_normal', 'p2_deporte'];
// Devuelve {cambios, quitar, poner} o null si la receta ya está bien
function concretar(r) {
  const quitar = [], poner = [], cambios = [], plato = llano(r.nombre);
  let lista = [...r.meal_ingredients];
  for (const i of r.meal_ingredients) {
    const clave = producto(i.nombre).clave, x = CONCRETAR.find(x => x[0] === clave && x[1].test(llano(i.nombre)));
    // Si las claras dan nombre al plato, son lo principal y no se tocan
    if (!x || (clave === 'clara' && /\bclaras?\b/.test(plato))) continue;
    const [u, por] = medida(clave, i.unidad), racion = x[2][u];
    lista = lista.filter(y => y !== i);
    if (i.id) quitar.push(i.id);
    for (const [nombre, unidad, cuanto] of x[3]) {
      const n = {nombre, unidad, categoria: null, nota: `Antes: ${i.nombre}`, p2_estimada: true};
      for (const k of CANTIDADES) {
        const v = i[k];
        n[k] = v == null ? (k.endsWith('normal') ? cuanto : null) : !+v ? 0 : Math.max(.5, Math.round((racion ? v * por / racion : 1) * cuanto * 2) / 2);
      }
      const k = producto(nombre).clave, ya = lista.find(y => producto(y.nombre).clave === k);
      if (!ya) { lista.push(n); poner.push(n); continue; }
      // La receta ya lo lleva: se suma a esa línea
      const {id, ...suma} = ya, [uy, pory] = medida(k, ya.unidad), pieza = uy === 'g' ? PESA[k] / pory : 1;
      if (ya.p1_normal == null && ya.p2_normal == null) Object.assign(suma, {unidad, ...Object.fromEntries(CANTIDADES.map(q => [q, n[q]]))});
      else for (const p of ['p1', 'p2']) {
        const a = ya[p + '_normal'], b = ya[p + '_deporte'], an = n[p + '_normal'], bn = n[p + '_deporte'] ?? an;
        suma[p + '_normal'] = (+a || 0) + an * pieza;
        suma[p + '_deporte'] = b == null && n[p + '_deporte'] == null ? null : +(b ?? a ?? 0) + bn * pieza;
      }
      lista[lista.indexOf(ya)] = suma;
      const p = poner.indexOf(ya); p < 0 ? poner.push(suma) : poner[p] = suma;
      if (id) quitar.push(id);
    }
    cambios.push([i.nombre, x[3].map(y => y[0].toLowerCase()).join(' y ')]);
  }
  return cambios.length ? {cambios, quitar, poner} : null;
}
// Primero se añade lo nuevo y después se quita lo antiguo: si falla a medias, no se pierde ningún ingrediente
async function guardarConcretadas(lista) {
  for (const {r, c} of lista) {
    const nuevas = ok(await db.from('meal_ingredients').insert(c.poner.map(x => ({...x, meal_id: r.id}))).select('id'));
    const {error} = await db.from('meal_ingredients').delete().in('id', c.quitar);
    if (error) { await db.from('meal_ingredients').delete().in('id', nuevas.map(x => x.id)); throw error; }
  }
}
// «Fruta» vale por cualquier pieza: si la lista ya lleva una fruta concreta, se suma a ella en vez de salir aparte. Igual con «yogur»
const COMODINES = [['fruta', /^(platano|manzana|pera|kiwi|mandarina|naranja|nectarina|melocoton|paraguayo|ciruela|albaricoque|mango|caqui|pomelo)\b/, x => x.partes.ud || !Object.keys(x.partes).length],
  ['yogur', /^yogur (griego|natural)$/, x => x.partes.g || !Object.keys(x.partes).length]];
function destinos(rows, fijos) {
  const out = {};
  for (const [clave, vale, cabe] of COMODINES) {
    if (fijos.some(p => producto(p.nombre).clave === clave)) continue; // si es un habitual, se ha pedido expresamente
    const c = rows.filter(x => vale.test(x.nombre) && cabe(x)).sort((a, b) => (b.partes.ud || b.partes.g || 0) - (a.partes.ud || a.partes.g || 0) || a.nombre.localeCompare(b.nombre, 'es'))[0];
    if (c) out[clave] = c.nombre;
  }
  return out;
}
function repartir(rows, a) {
  return rows.filter(x => {
    const y = a[x.nombre] && rows.find(r => r.nombre === a[x.nombre]);
    if (!y) return true;
    for (const u in x.partes) y.partes[u] = (y.partes[u] || 0) + x.partes[u];
    y.sin += x.sin; y.incluye = nombrar(x).toLowerCase();
  });
}
// Añade los habituales; si una receta ya pide ese producto, se juntan en la misma línea
function conFijos(rows, fijos) {
  const out = rows.map(x => ({...x}));
  for (const p of (fijos || []).filter(p => p.activo)) {
    const nombre = producto(p.nombre).clave, x = out.find(x => x.nombre === nombre);
    if (x) x.fijo = [x.fijo, p.cantidad || (x.soloFijo ? '' : p.manual ? 'añadido a mano' : 'habitual')].filter(Boolean).join(' + ');
    else out.push({nombre, mostrar: cap(p.nombre.trim()), partes: {}, sin: 0, fijo: p.cantidad || (p.manual ? 'añadido a mano' : ''), soloFijo: true, grupo: grupoFijo(p)});
  }
  return out.sort((a, b) => a.mostrar.localeCompare(b.mostrar, 'es'));
}
// Suma las raciones de las dos personas; cambios individuales y días de deporte incluidos.
// Una línea por producto: «partes» lleva el total de cada unidad y «sin», las raciones que no dicen cantidad
function sumar(items, meals, people, sport) {
  const t = {};
  for (const it of items) for (const p of people) {
    const o = it.menu_overrides.find(x => x.user_id === p.id);
    if (o ? o.fuera_de_casa : it.fuera_de_casa) continue;
    const m = meals.find(x => x.id === (o ? o.meal_id : it.meal_id));
    for (const i of m?.meal_ingredients || []) {
      const c = cantidad(i, p.persona, sport.some(s => s.user_id === p.id && s.fecha === it.fecha)).v;
      if (c != null && !+c) continue; // a esta persona no le toca
      const {clave} = producto(i.nombre), x = t[clave] ||= {nombre: clave, nombres: [], partes: {}, sin: 0, cat: null};
      if (!x.nombres.includes(i.nombre)) x.nombres.push(i.nombre);
      x.cat ||= i.categoria || null;
      if (c == null) { x.sin++; continue; }
      const [u, por] = medida(clave, i.unidad);
      x.partes[u] = (x.partes[u] || 0) + c * por;
    }
  }
  return Object.values(t).map(x => ({...x, mostrar: nombrar(x)})).sort((a, b) => a.mostrar.localeCompare(b.mostrar, 'es'));
}
// Lo que se compra va en piezas enteras
const comprable = (u, v) => Math.ceil(v - 1e-6);
const cifra = n => n.toLocaleString('es-ES', {maximumFractionDigits: 2});
const enUnidad = (u, v) => u === 'g' && v >= 1000 ? cifra(v / 1000) + ' kg' : u === 'ml' && v >= 1000 ? cifra(v / 1000) + ' l' : `${cifra(v)} ${u.length > 3 && v > 1 ? u + 's' : u}`.trim();
const enTexto = partes => Object.entries(partes).filter(x => x[1] > 0).map(([u, v]) => enUnidad(u, comprable(u, v))).join(' + ');

// Básicos que duran mucho: aunque salgan en las recetas, no entran en la compra. Se apuntan a mano cuando se acaban
const BASICOS = /^(sal|azucar|edulcorante|stevia|sirope|pimienta|oregano|comino|curcuma|curry|canela|pimenton|nuez moscada|laurel|tomillo|romero|clavo|cayena|guindilla|eneldo|hierba provenzal|vainilla|bicarbonato|levadura|aove|aceite|vinagre|salsa (de soja|picante)|sriracha|tabasco|mostaza|miel|sesamo|chia|semilla|miso|pasta de miso|ajo|(hoja de )?(albahaca|perejil|cilantro|menta|hierbabuena|cebollino|salvia)|hierba|jengibre|alga|crema de cacahuete|mantequilla de cacahuete|tahini|pepinillo|alcaparra|cacao|cafe|te|infusion)\b|\bespecia\b|\ben polvo$/;
const esBasico = clave => BASICOS.test(clave);
const MANUAL = 'manual'; // unidad con la que se guarda en shopping_checks lo apuntado a mano para una semana

const VACIA = 'vacia'; // unidad de la marca que indica que se ha vaciado la lista de esa semana

// ---------- Dibujos ----------
const DIBUJOS = [[/^(leche|crema) de coco|^coco/, '🥥'], [/^(leche|bebida)/, '🥛'], [/^semilla/, '🌻'], [/pizza/, '🍕'], [/cacahuete|fruto seco|anacardo|pistacho|almendra/, '🥜'], [/nuez|avellana|castana/, '🌰'], [/caldo|sopa/, '🥣'], [/fruto rojo|fresa|frambuesa/, '🍓'], [/arandano|mora\b/, '🫐'],
  [/platano/, '🍌'], [/^manzana verde/, '🍏'], [/manzana/, '🍎'], [/^pera\b/, '🍐'], [/kiwi/, '🥝'], [/mandarina|naranja|pomelo|caqui/, '🍊'], [/melocoton|nectarina|paraguayo|albaricoque|ciruela/, '🍑'], [/mango|papaya/, '🥭'], [/^pina\b/, '🍍'], [/sandia/, '🍉'], [/melon/, '🍈'], [/cereza/, '🍒'], [/\buva/, '🍇'], [/limon|^lima/, '🍋'], [/^fruta/, '🍎'],
  [/aguacate|guacamole/, '🥑'], [/tomate/, '🍅'], [/zanahoria/, '🥕'], [/pepin|calabacin/, '🥒'], [/pimiento/, '🫑'], [/brocoli|coliflor|bimi|romanesco/, '🥦'], [/berenjena/, '🍆'], [/calabaza/, '🎃'], [/boniato/, '🍠'], [/patata/, '🥔'], [/cebolla|puerro|cebolleta|chalota/, '🧅'], [/^ajo/, '🧄'], [/champinon|seta|hongo/, '🍄'], [/maiz(?!.*tortilla)/, '🌽'],
  [/judia verde|edamame|guisante/, '🫛'], [/lechuga|rucula|espinaca|canonigo|endivia|acelga|\bcol\b|repollo|kale|ensalada|alga|verdura|apio/, '🥬'], [/cilantro|perejil|albahaca|menta|romero|tomillo|esparrago|hierba|eneldo/, '🌿'], [/jengibre|rabano|remolacha|nabo/, '🫚'],
  [/salsa de soja|vinagre|miso/, '🍶'], [/clara|huevo/, '🥚'], [/pollo/, '🍗'], [/pavo/, '🦃'], [/jamon|bacon|panceta|lomo/, '🥓'], [/hamburguesa/, '🍔'], [/ternera|carne|cerdo|cordero|solomillo|albondiga/, '🥩'], [/gamba|langostino|marisco/, '🦐'], [/calamar|sepia|pulpo/, '🦑'], [/salmon|atun|ventresca|bonito|merluza|dorada|lubina|bacalao|sardina|anchoa|boqueron|caballa|trucha|pescado/, '🐟'],
  [/tofu|tempeh|soja|lenteja(?!.*pasta)|garbanzo|alubia|hummus|legumbre/, '🫘'], [/queso|mozzarella|parmesano|feta|cottage|requeson/, '🧀'], [/mantequilla/, '🧈'], [/yogur|kefir|leche|skyr|nata|cuajada/, '🥛'],
  [/fajita|tortilla|taco|wrap/, '🌮'], [/^pasta de miso/, '🍶'], [/fideo|noodle/, '🍜'], [/pasta|macarron|espagueti|gnocchi/, '🍝'], [/arroz|quinoa|cuscu/, '🍚'], [/avena|muesli|cereal/, '🥣'], [/\bpan\b|panecillo|tostada|biscote/, '🍞'], [/tortita/, '🥞'], [/harina|trigo/, '🌾'],
  [/aove|aceite|oliva/, '🫒'], [/miel/, '🍯'], [/sesamo|chia|semilla/, '🌻'], [/chocolate|cacao/, '🍫'], [/cafe/, '☕'], [/infusion|^te\b/, '🍵'], [/datil/, '🌴'], [/proteina/, '💪'], [/\bsal\b|especia|canela|pimienta|oregano|comino|curry|curcuma|pimenton|mostaza/, '🧂'], [/agua/, '💧'],
  [/papel|servilleta/, '🧻'], [/bolsa/, '🛍️'], [/dient|dental/, '🪥'], [/jabon|gel\b|champu/, '🧴'], [/detergente|suavizante|lavavajilla|lejia|limpia|friega/, '🧼'], [/estropajo|bayeta/, '🧽'], [/pila/, '🔋'], [/bombilla/, '💡']];
const DIBUJO_GRUPO = {'Fruta y verdura': '🥦', 'Proteínas': '🍗', 'Lácteos': '🧀', 'Cereales y despensa': '🌾', 'Limpieza y hogar': '🧽', 'Higiene': '🧴', 'Otros': '🛒'};
const COLOR_GRUPO = {'Fruta y verdura': '#2f9e6e', 'Proteínas': '#d9635f', 'Lácteos': '#3d7fc4', 'Cereales y despensa': '#e9a23b', 'Limpieza y hogar': '#3aa6a6', 'Higiene': '#8b6fd6', 'Otros': '#7c8a82'};
const dibujo = x => (/^pasta de lenteja/.test(x.nombre) ? '🍝' : DIBUJOS.find(d => d[0].test(x.nombre))?.[1]) || DIBUJO_GRUPO[x.grupo] || '🛒';

const compra = (sem = 0, op) => { const F = fechas(sem); return ver('compra:' + F[0], async () => {
  const [m, fijos, people, sport, checks] = await Promise.all([menu(F[0]), db.from('productos_fijos').select('*').order('nombre').order('id').then(opcional), db.from('profiles').select('*').order('persona').then(ok), db.from('sport_days').select('user_id, fecha').in('fecha', F).then(ok),
    db.from('shopping_checks').select('*').eq('semana', F[0]).order('ingrediente').then(ok), cargarRecetas()]);
  return {items: m?.menu_items || [], fijos, people, sport, checks};
}, d => pintarCompra(d, sem, F), op); };
// Días para los que se compra; null = toda la semana. Al cambiar de semana se vuelve a toda
let paraDias = null, verDias = false, soloFalta = false;
// Lo que falta de un producto ya comprado: «cantidades» es lo que cubría la compra, por unidad, desde el lunes hasta el último día elegido
function falta(x, c) {
  const out = {};
  if (c?.comprado && c.cantidades) for (const u in x.partes) {
    const v = Math.min(comprable(u, x.partes[u]), comprable(u, x.hasta[u] || 0) - (c.cantidades[u] || 0));
    if (v > 0) out[u] = v;
  }
  return out;
}
function filasCompra(d, dias) {
  const vacia = d.checks.some(c => c.unidad === VACIA); // solo queda lo que se apunte a mano después
  const fijos = [...(vacia ? [] : d.fijos || []).filter(p => p.activo), ...d.checks.filter(c => c.unidad === MANUAL).map(c => ({nombre: c.ingrediente, activo: true, manual: true}))];
  const suma = items => vacia ? [] : sumar(items, recetas, d.people, d.sport).filter(x => !esBasico(x.nombre)), ultimo = dias.at(-1);
  const rows = suma(d.items.filter(i => dias.includes(i.fecha))), a = destinos(rows, fijos);
  const hasta = new Map(repartir(suma(d.items.filter(i => i.fecha <= ultimo)), a).map(x => [x.nombre, x.partes]));
  return conFijos(repartir(rows, a), fijos).map(x => ({...x, hasta: hasta.get(x.nombre) || {}, grupo: x.grupo || categoria(x.nombres[0], x.cat)}));
}
function pintarCompra(d, sem, F) {
  if (paraDias?.sem !== F[0]) paraDias = null;
  const dias = paraDias ? F.filter(f => paraDias.dias.has(f)) : F, hoy = iso(new Date()), resto = F.filter(f => f >= hoy);
  const suya = x => d.checks.find(c => c.ingrediente === x.nombre && c.unidad === '');
  // Las marcas de versiones anteriores iban por nombre y unidad: valen para el producto hasta que se vuelva a tocar
  const marca = x => { const c = suya(x); if (c) return c;
    const l = d.checks.filter(c => c.unidad !== MANUAL && c.unidad !== VACIA && producto(c.ingrediente).clave === x.nombre); return l.length ? {comprado: l.some(c => c.comprado), en_casa: l.some(c => c.en_casa)} : null; };
  const rows = filasCompra(d, dias).map(x => { const c = marca(x), f = falta(x, c), hay = Object.keys(f).length > 0; return {...x, falta: f, comprado: !!c?.comprado && !hay, en_casa: !!c?.en_casa}; });
  const pendientes = rows.filter(x => Object.keys(x.falta).length && !x.en_casa).length, hecho = x => x.comprado || x.en_casa;
  const cantidadDe = x => [enTexto(x.partes), x.sin && `${x.sin} ${x.sin === 1 ? 'ración' : 'raciones'}`, x.fijo].filter(Boolean).join(' + ');
  const ficha = x => { const n = rows.indexOf(x);
    return `<div class="pr" data-r="${n}"><button class="pr-b" data-c="${n}"><span class="emo" aria-hidden="true">${dibujo(x)}</span><b>${esc(x.mostrar)}</b><small>${Object.keys(x.falta).length ? `<span class="falta">Faltan ${esc(enTexto(x.falta))}</span>` : esc(cantidadDe(x))}${x.incluye ? `<br>Cuenta también para «${esc(x.incluye)}»` : ''}</small></button><button class="casa" data-e="${n}" aria-label="Ya hay en casa: ${esc(x.mostrar)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 11l8-7 8 7v9H4zM10 20v-6h4v6"/></svg></button></div>`; };
  const vacia = d.checks.some(c => c.unidad === VACIA), aMano = d.checks.filter(c => c.unidad === MANUAL), basicos = sumar(d.items.filter(i => dias.includes(i.fecha)), recetas, d.people, d.sport).filter(x => esBasico(x.nombre) && !rows.some(y => y.nombre === x.nombre));
  const grupos = [...GRUPOS, ...new Set(rows.map(x => x.grupo).filter(g => !GRUPOS.includes(g)))].filter(g => rows.some(x => x.grupo === g));
  main(`<h1>Compra</h1><div class="row"><a class="btn ${sem ? 'sec' : ''}" href="#compra">Esta semana</a><a class="btn ${sem ? '' : 'sec'}" href="#compra=1">La siguiente</a></div>
  ${rows.length ? `<div class="card avance"><div><b id="av"></b><small id="av2"></small></div><div class="barra"><i id="avb"></i></div><button class="tog" id="sf" aria-pressed="${soloFalta}">Ver solo lo que falta</button></div>` : ''}
  ${d.items.length ? `<details class="card" id="vd" ${verDias ? 'open' : ''}><summary>📅 Comprar para ${paraDias ? cuantos(dias.length, 'día', 'días') : 'toda la semana'}</summary><div style="display:grid;gap:10px;margin-top:12px"><div class="chips"><button class="tog" data-t="todo" aria-pressed="${!paraDias}">Toda la semana</button>${resto.length && resto.length < 7 ? `<button class="tog" data-t="resto" aria-pressed="${!!paraDias && dias.join() === resto.join()}">Desde hoy</button>` : ''}</div>${rejilla(F, f => !!paraDias && dias.includes(f), f => d.items.some(i => i.fecha === f && i.meal_id), () => false)}</div></details>` : ''}${pendientes ? `<p class="cambio">El menú ha cambiado o has elegido más días: ${pendientes === 1 ? 'falta cantidad de 1 producto ya comprado' : `falta cantidad de ${pendientes} productos ya comprados`}.</p>` : ''}${d.items.length ? '' : '<p class="muted">Genera y acepta el menú de esta semana para ver sus ingredientes.</p>'}
  ${vacia ? '<div class="card"><b>Lista vaciada</b><small>Lo que añadas a mano saldrá aquí. Si aceptas un menú nuevo para esta semana, la lista vuelve a llenarse.</small><button class="sec" id="rl">Volver a cargarla desde el menú</button></div>' : ''}<div class="card"><b>Añadir a mano</b><div class="anadir"><input id="an" placeholder="Aceite, sal, servilletas…" maxlength="80" autocomplete="off" enterkeyhint="done"><button id="ab">Añadir</button></div>${aMano.length ? `<div class="chips">${aMano.map((c, n) => `<button class="tog" data-q="${n}" aria-label="Quitar ${esc(c.ingrediente)}">${esc(cap(c.ingrediente))} ✕</button>`).join('')}</div>` : ''}${basicos.length ? `<details><summary>Básicos que usan estas recetas</summary><small>No entran en la compra. Toca el que se haya acabado para añadirlo.</small><div class="chips" style="margin-top:8px">${basicos.map(x => `<button class="tog" data-b="${esc(x.mostrar)}">+ ${esc(x.mostrar)}</button>`).join('')}</div></details>` : ''}</div>
  ${rows.length ? '<small>Toca un producto al echarlo al carro. Usa la casita si ya lo tienes en casa.</small>' : ''}${grupos.map((g, k) => `<section class="grupo" data-g="${k}" style="--c:${COLOR_GRUPO[g] || COLOR_GRUPO.Otros}"><h2><span aria-hidden="true">${DIBUJO_GRUPO[g] || '🛒'}</span> ${esc(g)} <small></small></h2><div class="prs">${rows.filter(x => x.grupo === g).map(ficha).join('')}</div></section>`).join('')}<a class="btn sec" href="#habituales">Productos habituales</a>${rows.length ? '<div id="bz"><button class="txt peligro" id="bl">Borrar la lista</button></div>' : ''}`);
  const checks = () => db.from('shopping_checks');
  const limpiar = (b, q, texto) => ocupado(b, async () => { await escribir(q); aviso(texto); scrollTo(0, 0); compra(sem, {fresco: true}); }, 'Un momento…');
  if ($('#rl')) $('#rl').onclick = e => limpiar(e.target, async () => ok(await checks().delete().eq('semana', F[0]).eq('unidad', VACIA)), 'Lista cargada');
  if ($('#bl')) $('#bl').onclick = () => {
    $('#bz').innerHTML = `<div class="card"><b>¿Borrar la lista de ${sem ? 'la semana siguiente' : 'esta semana'}?</b><small>Se vacía para los dos, con lo marcado y lo añadido a mano. El menú y los productos habituales se conservan.</small><button class="mal" id="bv">Vaciar la lista</button>${rows.some(hecho) ? '<button class="sec" id="bd">Solo desmarcar todo</button>' : ''}<button class="sec" id="bn">Cancelar</button></div>`;
    $('#bz').scrollIntoView({block: 'center'});
    $('#bn').onclick = () => pintarCompra(d, sem, F);
    $('#bv').onclick = e => limpiar(e.target, async () => {
      const {error} = await checks().insert({semana: F[0], ingrediente: '*', unidad: VACIA, comprado: false, en_casa: false});
      if (error && error.code !== '23505') throw error;
      ok(await checks().delete().eq('semana', F[0]).neq('unidad', VACIA));
    }, 'Lista vaciada');
    if ($('#bd')) $('#bd').onclick = e => limpiar(e.target, async () => ok(await checks().delete().eq('semana', F[0]).neq('unidad', MANUAL).neq('unidad', VACIA)), 'Todo desmarcado');
  };
  const elegir = dias => { verDias = true; paraDias = dias.length && dias.length < 7 ? {sem: F[0], dias: new Set(dias)} : null; const y = scrollY; pintarCompra(d, sem, F); scrollTo(0, y); };
  if ($('#vd')) $('#vd').ontoggle = e => verDias = e.target.open;
  todos('[data-t]').forEach(b => b.onclick = () => elegir(b.dataset.t === 'todo' ? [] : resto));
  todos('[data-f]').forEach(b => b.onclick = () => { const f = b.dataset.f; elegir(!paraDias ? [f] : dias.includes(f) ? dias.filter(x => x !== f) : [...dias, f]); });
  const anadir = async (nombre, b) => {
    nombre = nombre.trim();
    if (!nombre) return aviso('Escribe el producto.', true);
    const clave = producto(nombre).clave;
    if (rows.some(x => x.nombre === clave)) return aviso('Ese producto ya está en la lista.', true);
    await ocupado(b, async () => { await escribir(async () => {
      const {error} = await db.from('shopping_checks').insert({semana: F[0], ingrediente: nombre, unidad: MANUAL, comprado: false, en_casa: false});
      if (error && error.code !== '23505') throw error;
      // Si ya se compró y se ha vuelto a apuntar, empieza sin marcar
      if (suya({nombre: clave})) ok(await db.from('shopping_checks').delete().eq('semana', F[0]).eq('ingrediente', clave).eq('unidad', ''));
    }); aviso('Añadido a la compra'); compra(sem, {fresco: true}); }, 'Un momento…');
  };
  $('#ab').onclick = e => anadir($('#an').value, e.target);
  $('#an').onkeydown = e => { if (e.key === 'Enter') $('#ab').click(); };
  todos('[data-b]').forEach(b => b.onclick = () => anadir(b.dataset.b, b));
  todos('[data-q]').forEach(b => b.onclick = () => ocupado(b, async () => { await escribir(async () => ok(await db.from('shopping_checks').delete().eq('semana', F[0]).eq('ingrediente', aMano[b.dataset.q].ingrediente).eq('unidad', MANUAL))); compra(sem, {fresco: true}); }, 'Quitando…'));
  const resumen = () => {
    const n = rows.filter(hecho).length, quedan = rows.length - n;
    if (!$('#av')) return;
    $('#av').textContent = quedan ? cuantos(quedan, 'producto por comprar', 'productos por comprar') : '¡Ya está todo! 🎉';
    $('#av2').textContent = `${n} de ${rows.length}`; $('#avb').style.width = n / rows.length * 100 + '%';
    todos('[data-g]').forEach(s => { const r = rows.filter(x => x.grupo === grupos[s.dataset.g]), q = r.filter(x => !hecho(x)).length;
      s.querySelector('h2 small').textContent = q ? `${r.length - q} de ${r.length}` : 'Completo ✓'; s.hidden = soloFalta && !q; });
  };
  const estado = n => { const x = rows[n], f = $(`[data-r="${n}"]`);
    f.classList.toggle('ok', x.comprado); f.classList.toggle('encasa', x.en_casa && !x.comprado); f.hidden = soloFalta && hecho(x);
    $(`[data-c="${n}"]`).setAttribute('aria-pressed', x.comprado); $(`[data-e="${n}"]`).setAttribute('aria-pressed', x.en_casa); };
  const todo = () => { rows.forEach((_, n) => estado(n)); resumen(); };
  todo();
  if ($('#sf')) $('#sf').onclick = e => { soloFalta = !soloFalta; e.target.setAttribute('aria-pressed', soloFalta); todo(); };
  // Se marca al momento y se guarda por detrás, solo lo tocado para no pisar lo que marque la otra persona
  const marcar = async (n, campo) => {
    const x = rows[n], v = x[campo] = !x[campo], antes = suya(x) && {...suya(x)}, vieja = marca(x);
    const cambio = campo === 'comprado' ? {comprado: v, cantidades: v && Object.keys(x.hasta).length ? Object.fromEntries(Object.entries(x.hasta).map(([u, q]) => [u, comprable(u, q)])) : null} : {[campo]: v};
    // La primera marca nueva de un producto recoge lo que dijeran las antiguas
    const nueva = {comprado: !!vieja?.comprado, en_casa: !!vieja?.en_casa, ...cambio};
    estado(n); resumen();
    antes ? Object.assign(suya(x), cambio) : d.checks.push({semana: F[0], ingrediente: x.nombre, unidad: '', ...nueva});
    guardarVista('compra:' + F[0], d);
    const espera = x.cola || Promise.resolve();
    const mia = x.cola = escribir(async () => { await espera.catch(() => {}); await guardarMarca(F[0], x, cambio, nueva); });
    try { await mia; } catch (e) {
      x[campo] = !v; d.checks = d.checks.filter(c => c !== suya(x)); if (antes) d.checks.push(antes);
      guardarVista('compra:' + F[0], d);
      if (vista === 'compra:' + F[0] && $(`[data-r="${n}"]`)) { estado(n); resumen(); }
      fail(e);
    }
    refrescar();
  };
  todos('[data-c]').forEach(b => b.onclick = () => marcar(b.dataset.c, 'comprado'));
  todos('[data-e]').forEach(b => b.onclick = () => marcar(b.dataset.e, 'en_casa'));
}
// Las cantidades compradas son de la versión 14: si aún no se ha ejecutado su SQL, se guarda la marca sin ellas
async function guardarMarca(semana, x, cambio, nueva) {
  const probar = async (datos, enviar) => { const r = await enviar(datos), {cantidades, ...basico} = datos; return sinColumna(r.error) ? enviar(basico) : r; };
  const cambiar = async () => ok(await probar(cambio, c => db.from('shopping_checks').update(c).eq('semana', semana).eq('ingrediente', x.nombre).eq('unidad', '').select('semana'))).length;
  if (await cambiar()) return;
  const {error} = await probar(nueva, c => db.from('shopping_checks').insert({semana, ingrediente: x.nombre, unidad: '', ...c}));
  if (error?.code === '23505') return cambiar(); // la otra persona la acaba de crear
  if (error) throw error;
}

// ---------- Productos habituales: salen cada semana aunque no estén en ninguna receta ----------
const habituales = op => ver('habituales', async () => ok(await db.from('productos_fijos').select('*').order('nombre').order('id')), pintarHabituales, op);
function pintarHabituales(rows) {
  const campos = (p, n) => `<input id="hn${n}" placeholder="Producto (p. ej. kéfir)" maxlength="80" value="${esc(p.nombre)}"><div class="row"><label>Cantidad<input id="hc${n}" placeholder="Opcional" maxlength="40" value="${esc(p.cantidad)}"></label><label>Sección<select id="hs${n}"><option value="">Automática</option>${GRUPOS.map(g => `<option ${g === p.categoria ? 'selected' : ''}>${g}</option>`).join('')}</select></label></div>`;
  main(`<a class="btn sec" href="#compra">‹ Volver a la compra</a><h1>Habituales</h1><small>Aparecen en la lista de la compra todas las semanas, para los dos.</small><div class="card"><b>Añadir producto</b>${campos({}, 'x')}<button id="ha">Añadir</button></div>
  ${rows.map((p, n) => `<details class="card"><summary>${esc(cap(p.nombre))} <small>${[p.cantidad && esc(p.cantidad), esc(grupoFijo(p)), !p.activo && 'en pausa'].filter(Boolean).join(' · ')}</small></summary><div style="display:grid;gap:10px;margin-top:10px">${campos(p, n)}<button data-g="${n}">Guardar</button><div class="row"><button class="sec" data-p="${n}">${p.activo ? 'Pausar' : 'Reactivar'}</button><button class="mal" data-x="${n}">Borrar</button></div></div></details>`).join('')}`);
  const datos = n => ({nombre: $('#hn' + n).value.trim(), cantidad: $('#hc' + n).value.trim() || null, categoria: $('#hs' + n).value || null});
  const hacer = (b, q, texto) => ocupado(b, async () => {
    if (!(await escribir(async () => ok(await q()))).length) throw Error('el producto ya no existe.');
    aviso(texto); habituales({fresco: true});
  });
  const valido = (x, yo) => !x.nombre ? aviso('Escribe el nombre del producto.', true) : rows.some(p => p !== yo && producto(p.nombre).clave === producto(x.nombre).clave) ? aviso('Ese producto ya está en la lista.', true) : true;
  const tabla = () => db.from('productos_fijos');
  $('#ha').onclick = e => { const x = datos('x'); if (valido(x)) hacer(e.target, () => tabla().insert(x).select('id'), 'Producto añadido'); };
  todos('[data-g]').forEach(b => b.onclick = () => { const p = rows[b.dataset.g], x = datos(b.dataset.g); if (valido(x, p)) hacer(b, () => tabla().update(x).eq('id', p.id).select('id'), 'Guardado'); });
  todos('[data-p]').forEach(b => b.onclick = () => { const p = rows[b.dataset.p]; hacer(b, () => tabla().update({activo: !p.activo}).eq('id', p.id).select('id'), p.activo ? 'En pausa: no saldrá en la lista' : 'Vuelve a salir en la lista'); });
  todos('[data-x]').forEach(b => b.onclick = () => { const p = rows[b.dataset.x]; if (confirm(`¿Borrar «${p.nombre}» de los habituales?`)) hacer(b, () => tabla().delete().eq('id', p.id).select('id'), 'Producto borrado'); });
}
if (typeof module !== 'undefined') module.exports = {sumar, categoria, conFijos, grupoFijo, producto, concretar};
