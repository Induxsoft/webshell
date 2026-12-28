/*
    webshell (V12 Mercurio): formulario o documento de un elemento del DDM, y su lista.
    Lo cargan las vistas comunes (webshell/_lib/mercurio/form.dk, document.dk y list.dk). Deja window.V12Document y
    window.V12List. No calcula ni bloquea: eso lo hace element.client.js con lo que declara el elemento (compute,
    protected, when). La captura de partidas es de induxsoft.v12.captura.js (V12Capture).

    V12Document.init({ form, lines, capture })
      - Guardar (submit del formulario): revisa lo requerido y los códigos pendientes de la captura, envía JSON al enlace
        del elemento (POST ./ o PATCH ./<id>/) y, si falla, deja el mensaje junto al formulario **sin ventana** y pone el
        cursor en el campo o la celda del error (por el mensaje de su require del DDM, o por «(colección, renglón N)»).
        Al terminar va a la lista (data-mv-after="list") o al registro ("record") y avisa con un toast.
      - Estados y operaciones: run(op) ejecuta POST ./<id>/<op>/ con el confirm del DDM; los botones [data-el-op] los
        habilita element.client.js según el when.
      - Salir sin perder cambios: con cambios, preguntan el botón Salir de la barra, recargar y cerrar la pestaña
        (beforeunload) y, en un documento (receta A.7), Esc fuera de una tabla.
      - remove(): borra con el confirm del DDM y vuelve a la lista.
      - current(): { item_id, context } para la barra de V12 (rayito y acciones).
    V12List.init({ table, cards, deleteAction }): current() para la barra y CardsMode de la tabla.
*/
(function (global) {
    'use strict';

    var MESSAGES = {
        203: 'El documento cambió de estado y ya no admite esta operación. Vuelva a abrirlo.',
        204: 'No tiene permiso para hacer esto.',
        205: 'Este registro ya no existe.',
        206: 'Otra persona modificó este registro. Vuelva a abrirlo para continuar.',
        212: 'Ya existe otro registro con los mismos valores.',
        226: 'El registro está bloqueado por otro proceso. Inténtelo más tarde.'
    };
    var NOTICES = { save: 'Se guardaron los cambios.', remove: 'Se eliminó.' };
    var NOTICE_KEY = 'v12doc.notice';
    // El aviso lleva la dirección a la que se va: solo sale en esa pantalla. Si ella no lo lee (Ejecutar una orden), la
    // siguiente lo descarta en vez de enseñarlo como suyo
    function putNotice(text, url) { sessionStorage.setItem(NOTICE_KEY, JSON.stringify({ text: text, path: new URL(url, global.location.href).pathname })); }
    function showNotice() {
        var n = sessionStorage.getItem(NOTICE_KEY), o;
        if (!n) return;
        sessionStorage.removeItem(NOTICE_KEY);
        try { o = JSON.parse(n); } catch (e) { o = null; }
        if (!o || !o.text) o = { text: n, path: global.location.pathname };      // texto simple (qa)
        if (o.path === global.location.pathname) setTimeout(function () { toast(o.text); }, 50);
    }

    var $ = function (id) { return document.getElementById(id); };
    var isEmpty = function (v) { return v === null || v === undefined || String(v).trim() === ''; };
    var isObject = function (v) { return v !== null && typeof v === 'object' && !Array.isArray(v); };

    // Pantalla hija (vista.json parent): «parent=5» se agrega a las direcciones de la misma pantalla
    var KEEP = { qs: '' };
    function keep(url) {
        var q = KEEP.qs;
        if (!q || !url || /^(javascript:|https?:)/i.test(url) || url.indexOf(q) >= 0) return url;
        var h = url.split('#');
        h[0] += (h[0].indexOf('?') >= 0 ? '&' : '?') + q;
        return h.join('#');
    }

    // Base del elemento: la lista. /!/p/e/ (lista), /!/p/e/_new/ y /!/p/e/5/ (formulario)
    function baseOf(path, isForm) {
        return isForm ? path.replace(/[^/]+\/?$/, '') : path.replace(/[^/]*$/, '');
    }

    function toast(text, type) {
        try {
            if (global.Induxsoft && Induxsoft.dialog && Induxsoft.dialog.toast) { Induxsoft.dialog.toast(text, { type: type || 'success' }); return; }
        } catch (e) { /* sin diálogos */ }
    }
    async function ask(text, opts) {
        try {
            if (global.Induxsoft && Induxsoft.dialog && Induxsoft.dialog.confirm) return await Induxsoft.dialog.confirm(text, opts || { okText: 'Sí', cancelText: 'No' });
        } catch (e) { /* sin diálogos */ }
        return global.confirm(text);
    }

    // Salir con cambios: en un documento, la pregunta de las capturas de antes (venta.js, «Cambios sin guardar»; la compra
    // usaba el mismo texto); en un catálogo, la corta
    function askExit() {
        var f = document.querySelector('form.mv-document');
        if (f) return ask('Hay cambios sin guardar en el documento. ¿Salir sin guardarlos?', { title: 'Cambios sin guardar', okText: 'Salir sin guardar', cancelText: 'Seguir capturando', danger: true });
        return ask('Hay cambios sin guardar. ¿Salir sin guardarlos?', { okText: 'Salir', cancelText: 'Seguir aquí' });
    }

    // Petición JSON al enlace del elemento; devuelve data o lanza {code, message}
    async function request(url, method, body, opts) {
        var r;
        try {
            r = await fetch(url, {
                method: method || 'GET', credentials: 'same-origin',
                // X-V12-View: la petición sale de una vista común (catalog.dkh la manda al elemento del DDM, no al model.dk de hoy)
                headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-V12-View': '1' },
                body: body ? JSON.stringify(body) : undefined
            });
        } catch (x) { throw { code: 0, message: 'No hay conexión con el servidor. Lo capturado sigue en la pantalla: inténtelo de nuevo.' }; }
        // RV-4: el servidor redirigió (un evento de V12, p. ej. mxcfdi manda la factura procesada a timbrar) y fetch ya
        // siguió la redirección. La operación se hizo: se va a esa página, como el formulario de hoy, aunque responda error
        if (opts && opts.follow && r.redirected && r.url) return { redirect: r.url };
        if (r.status === 204) return null;
        var t = await r.text(), j = null;
        if (r.ok && /^\s*(null)?\s*$/.test(t)) return null;   // eliminar responde 200 con «null»: no es error
        try { j = JSON.parse(t); } catch (x) { /* no es JSON */ }
        if (j === null) throw { code: r.status, message: /perdido sesi/.test(t) ? 'La sesión terminó. Inicie sesión en otra pestaña y vuelva a intentarlo.' : 'El servidor no pudo completar la operación.' };
        if (j.ok === 0) throw j.error || { code: r.status, message: 'El servidor no pudo completar la operación.' };
        if (!r.ok) throw { code: r.status, message: j.message || (j.error && j.error.message) || 'El servidor no pudo completar la operación.' };
        return ('ok' in j) ? j.data : j;
    }

    // lines.design_from (vista.json): las columnas que el usuario acomodó en la captura de hoy (misma design-key, otros
    // nombres de campo) se conservan. EdiTable borra un diseño guardado cuya huella (los campos declarados) no es la de la
    // tabla; antes de que lo restaure, el diseño de hoy se traduce una vez (rename) con la huella nueva. La tabla llega
    // sin design-key (data-mv-design-key) y se la pone aquí, después de traducir.
    function designFrom(t) {
        var k = t.getAttribute('data-mv-design-key'), m = null;
        try { m = JSON.parse(t.getAttribute('data-mv-design-from') || 'null'); } catch (e) { m = null; }
        var fin = function () {
            try { t.setAttribute('design-key', k); if (typeof t._f8Restaurar === 'function') t._f8Restaurar(); } catch (e) { /* sin diseño */ }
        };
        var E = global.EditTable || (global.customElements && customElements.get('edit-table'));
        if (!m || !Array.isArray(m.fields) || !E || typeof E._f3Op !== 'function' || typeof E._f3Sha256 !== 'function') { fin(); return; }
        try {
            var llave = E._f3Sha256(global.location.origin + k);
            // fields: los campos de la captura de hoy, o varias listas si cambian con la configuración (lotes y series)
            var hoys = (Array.isArray(m.fields[0]) ? m.fields : [m.fields]).map(function (l) { return E._f3Sha256(l.join('\u001f')); });
            var ren = m.rename || {};
            // los campos declarados: los de la tabla ya iniciada o, si todavía no, los edit-th del marcado (de ahí salen)
            var dec = (t._f3Declarado || []).map(function (d) { return String(d.field == null ? '' : d.field); });
            if (!dec.length) dec = Array.prototype.map.call(t.querySelectorAll('edit-th'), function (th) { return th.getAttribute('field') || ''; });
            if (!dec.length) { fin(); return; }
            var nueva = E._f3Sha256(dec.join('\u001f'));
            E._f3Op('readonly', function (st) { return st.get(llave); }).then(function (rec) {
                if (!rec || !rec.layout || hoys.indexOf(rec.huella) < 0 || !nueva) return null;
                (rec.layout.columns || []).forEach(function (c) { if (c && ren[c.field]) c.field = ren[c.field]; });
                if (rec.layout.sort && ren[rec.layout.sort.field]) rec.layout.sort.field = ren[rec.layout.sort.field];
                rec.huella = nueva;
                return E._f3Op('readwrite', function (st) { return st.put(rec, llave); });
            }).then(fin, fin);
        } catch (e) { fin(); }
    }

    // Aspecto de las capturas de antes (opt-in en vista.json; bandeja 2102): lines.min_rows (renglones vacíos a la vista,
    // como AutoFillRows de form.dk), columns[].shade (celdas que no se editan, en el color de lo deshabilitado; también
    // las de los renglones vacíos), columns[].hidden (empiezan apagadas, siguen en el selector; un diseño guardado que
    // las traiga manda) y lines.bar "inline" (el botón Lector de V12Capture pasa a la barra de la cuadrícula).
    function aspecto(t) {
        if (!t.getAttribute('data-mv-min-rows') && !t.getAttribute('data-mv-shade') && !t.getAttribute('data-mv-hidden')) return;
        if (!t.Columns || !t.Columns.length || !t._shadow) return setTimeout(function () { aspecto(t); }, 50);
        var lista = function (a) { return (t.getAttribute(a) || '').split(',').filter(Boolean); };
        if (t.getAttribute('data-mv-shade')) {
            var st = document.createElement('style');
            st.textContent = 'tbody tr:not(.EdiTable-Row-Selected) td.mv-ro{background-color:var(--et-input-disabled-bg,var(--et-t-input-disabled-bg,#FAFAFA));color:var(--et-fg,var(--et-t-fg,#000))}' +
                'tbody tr.EdiTable-Row-Selected{background-color:var(--et-sel-bg,var(--et-t-sel-bg,#2F66CC))!important;color:var(--et-sel-fg,var(--et-t-sel-fg,#FFF))!important}' +
                ':host([readonly]) tbody tr.EdiTable-Row-Selected{background-color:var(--et-sel-bg-soft,var(--et-t-sel-bg-soft,#DCE7FA))!important;color:var(--et-fg,var(--et-t-fg,#000))!important}';
            t._shadow.append(st);
            var pendiente = false;
            var pinta = function () {
                pendiente = false;
                var gris = lista('data-mv-shade');   // se lee cada vez: el módulo de la entidad puede agregar (precio sin permiso)
                [].forEach.call(t._shadow.querySelectorAll('tbody tr:not(.et-spacer)'), function (tr) {
                    var tds = tr.querySelectorAll('td:not(.et-sel-col)');
                    t.Columns.forEach(function (cd, k) { if (tds[k] && cd) tds[k].classList.toggle('mv-ro', gris.indexOf(cd.field) >= 0); });
                });
            };
            D.shade = function () { if (!pendiente) { pendiente = true; requestAnimationFrame(pinta); } };
            // solo renglones y celdas (childList): las clases que pone pinta no vuelven a dispararlo
            new MutationObserver(D.shade).observe(t._shadow, { childList: true, subtree: true });
            D.shade();
        }
        var n = Number(t.getAttribute('data-mv-min-rows') || 0);
        if (n > 0 && typeof t.InsertRow === 'function') {      // también en un documento cerrado, como antes
            // InsertRow(…, true): renglón vacío sin foco ni selección; DataArray no crece hasta que se usa: se cuentan los tr
            var cuenta = function () { return t._shadow.querySelectorAll('tbody tr:not(.et-spacer)').length; };
            var llenando = false, porLlenar = false;
            var rellena = function () {
                porLlenar = false;
                if (llenando || cuenta() >= n) return;
                llenando = true;
                var cerrada = t.ReadOnly; t.ReadOnly = false;
                var foco = document.activeElement;
                for (var i = 0; i < n && cuenta() < n; i++) { var a = cuenta(); try { t.InsertRow(undefined, true); } catch (e) { break; } if (cuenta() <= a) break; }
                t.ReadOnly = cerrada;
                if (foco && foco !== document.activeElement && typeof foco.focus === 'function') { try { foco.focus(); } catch (e) { } }
                llenando = false;
            };
            rellena();
            // Al ordenar por una columna (o quitar renglones) la tabla se vuelve a pintar desde DataArray y los renglones
            // vacíos se pierden: se reponen, como AutoFillRows de antes (bandeja 2107: clic en «Descripción» de una venta
            // nueva la dejaba sin renglones donde capturar)
            new MutationObserver(function () {
                if (!llenando && !porLlenar && cuenta() < n) { porLlenar = true; requestAnimationFrame(rellena); }
            }).observe(t._shadow, { childList: true, subtree: true });
        }
        var ocultas = lista('data-mv-hidden');
        if (ocultas.length && typeof t.hideColumn === 'function') {
            var E = global.EditTable || (global.customElements && customElements.get('edit-table'));
            var aplica = function (campos) {
                ocultas.forEach(function (f) {
                    if (campos.indexOf(f) < 0 && (t.Columns || []).some(function (c) { return c && c.field === f; })) t.hideColumn(f, true);
                });
            };
            var delDiseno = function () {
                try {
                    var k = typeof t._f3Llave === 'function' ? t._f3Llave() : null;
                    if (!k || !E || typeof E._f3Op !== 'function') return aplica([]);
                    E._f3Op('readonly', function (s) { return s.get(k); }).then(function (rec) {
                        aplica(((rec && rec.layout && rec.layout.columns) || []).map(function (c) { return c && c.field; }));
                    }, function () { aplica([]); });
                } catch (e) { aplica([]); }
            };
            // con diseño guardado, después de restaurarlo (ocultar antes podría guardarse encima del de la persona)
            var conLlave = t.getAttribute('design-key') || t.getAttribute('data-mv-design-key');
            if (!conLlave || typeof t.whenLayoutReady !== 'function') aplica([]);
            else {
                var hecho = false, una = function (ok) { if (hecho) return; hecho = true; if (ok) delDiseno(); else aplica([]); };
                t.whenLayoutReady().then(una, function () { una(false); });
                setTimeout(function () { una(false); }, 4000);
            }
        }
    }

    // Totales en barra (totals_bar): como en las capturas de antes, solo se desplaza la tabla de partidas; encabezado, barra
    // de partidas, títulos de las columnas y totales quedan a la vista (mismo cálculo que el alto de las listas en
    // webshell.views.js), también en el teléfono. El que se desplaza es el contenedor propio de la EdiTable (la caja es flex,
    // como la de antes): con el desplazamiento en la caja, los títulos se iban con los renglones.
    var ALTO_MIN = 120;     // encabezado y dos renglones: con más, en una ventana baja la tabla quedaba debajo de los totales
    // Medir quita por un momento el tope de la tabla y con eso regresaba al primer renglón: se repone lo que estaba desplazado
    function ajustaAlto() {
        var movidos = [], raiz = D.table && (D.table._shadow || D.table.shadowRoot);   // el shadow de la EdiTable es cerrado
        var ve = function (e) { if (e.scrollTop || e.scrollLeft) movidos.push([e, e.scrollTop, e.scrollLeft]); };
        if (raiz) raiz.querySelectorAll('div').forEach(ve);
        for (var p = D.table; p; p = p.parentElement) ve(p);
        try { mideAlto(); } finally {
            movidos.forEach(function (m) { if (m[0].scrollTop !== m[1]) m[0].scrollTop = m[1]; if (m[0].scrollLeft !== m[2]) m[0].scrollLeft = m[2]; });
        }
    }
    function mideAlto() {
        var f = D.form, tot = f && document.querySelector('.mv-totales-barra');
        // sin totales, igual si la captura tiene renglones de relleno (lines.min_rows): la tabla llega al pie de la pantalla
        if (!D.table || (!tot && !D.table.getAttribute('data-mv-min-rows'))) return;
        var c = D.table.closest('.mv-partidas-alto');   // view.dk lo pone alrededor de la tabla
        if (!c) return;
        c.style.display = 'flex';
        var ancho = global.matchMedia('(min-width: 992px)').matches;
        if (c.offsetParent === null) { c.style.maxHeight = ''; return; }
        // por posiciones (la página puede desplazarse en un elemento interno): lo que queda debajo de la tabla (totales,
        // pie) se descuenta; los totales se miden en su lugar (sin sticky)
        var vista = document.getElementById('view') || f, lim = global.innerHeight;
        for (var p = c.parentElement; p && p !== document.body; p = p.parentElement) {
            if (/(auto|scroll)/.test(getComputedStyle(p).overflowY)) { lim = Math.min(lim, p.getBoundingClientRect().bottom); break; }
        }
        // si la vista tiene alto fijo (el contenido se sale de ella), el límite es su borde: abajo va el pie de la pantalla
        c.style.maxHeight = 'none';
        var bv = vista.getBoundingClientRect().bottom;
        if (f.getBoundingClientRect().bottom > bv + 1) lim = Math.min(lim, bv);
        var top = c.getBoundingClientRect().top;
        // angosta y sin lugar para la tabla (teléfono acostado): se desplaza la pantalla, como antes
        var pie = tot ? tot.getBoundingClientRect().height : 0;
        if (!ancho && lim - top - pie < ALTO_MIN) { c.style.maxHeight = ''; return; }
        // sin pestaña propia (requisición), debajo de los campos: al menos 55 % de la pantalla, como antes, y la pantalla se desplaza
        var medio = Math.round(global.innerHeight * .55);
        if (!ancho && !$('tab_lines') && lim - top - pie < medio) { c.style.maxHeight = medio + 'px'; return; }
        // se mide con la tabla llena (alto fijo), aunque tenga pocos renglones: si no, el tope salía del alto que ocupaba en ese
        // momento y ya no crecía al capturar más
        var alto = Math.max(ALTO_MIN, Math.floor(lim - top - 4)), pon = function (h) { alto = Math.max(ALTO_MIN, h); c.style.height = alto + 'px'; };
        pon(alto);
        if (tot) tot.style.position = 'static';
        var fondo = Math.max(tot ? tot.getBoundingClientRect().bottom : 0, vista.getBoundingClientRect().bottom);
        if (tot) tot.style.position = '';
        var sobra = Math.ceil(fondo + 1 - lim);
        if (sobra > 0) pon(alto - sobra);
        // angosta: que los totales pegados al pie no pisen el borde de la tabla
        var pisa = tot && !ancho ? Math.ceil(c.getBoundingClientRect().bottom - tot.getBoundingClientRect().top) : 0;
        if (pisa > 0) pon(alto - pisa);
        c.style.maxHeight = alto + 'px';
        c.style.height = '';
    }
    // La tabla trae a la vista el renglón elegido sin contar los totales pegados al pie: al bajar con el teclado quedaba detrás
    function sobreTotales() {
        var tot = document.querySelector('.mv-totales-barra'), td = D.table && D.table.CurrentTd && D.table.CurrentTd();
        if (!tot || !td) return;
        var p = tot.parentElement;
        while (p && p !== document.body && !/(auto|scroll)/.test(getComputedStyle(p).overflowY)) p = p.parentElement;
        var t = tot.getBoundingClientRect(), r = td.getBoundingClientRect(), falta = Math.ceil(r.bottom - t.top);
        if (falta <= 0 || r.top >= t.bottom || t.top < D.table.getBoundingClientRect().top) return;
        if (p && p !== document.body) p.scrollTop += falta; else global.scrollBy(0, falta);
    }
    function iniciaAlto() {
        if (!document.querySelector('.mv-totales-barra, edit-table[data-mv-min-rows]')) return;
        var pend = 0, prog = function () { if (!pend) pend = requestAnimationFrame(function () { pend = 0; ajustaAlto(); }); };
        ajustaAlto();
        global.addEventListener('resize', prog);
        try { var ro = new ResizeObserver(prog); ro.observe(D.form); var tb = document.querySelector('.mv-totales-barra'); if (tb) ro.observe(tb); } catch (e) { }
        setTimeout(ajustaAlto, 300);
        setTimeout(ajustaAlto, 1200);
        D.fit = ajustaAlto;
        if (D.table) D.form.addEventListener('keydown', function (ev) { if (ev.target === D.table) { setTimeout(sobreTotales, 0); setTimeout(sobreTotales, 80); } }, true);   // la segunda, cuando la tabla ya se desplazó
    }

    // ------------------------------------------------------------------ documento

    var D = {
        form: null, table: null, capture: null, dirty: false, busy: false, requires: [],

        init: function (o) {
            o = o || {};
            var f = $(o.form || 'mv_form');
            if (!f) return;
            D.form = f;
            try { D.requires = JSON.parse(f.getAttribute('data-mv-requires') || '[]'); } catch (e) { D.requires = []; }
            // Configuración de la pantalla que manda el controlador (_listas/datos: variables, privilegios, el usuario)
            try { D.data = JSON.parse(f.getAttribute('data-mv-datos') || '{}') || {}; } catch (e) { D.data = {}; }
            D.base = baseOf(global.location.pathname, true);
            if (o.up === '../../') D.base = baseOf(D.base, true);   // ./_new/<vista>/: la lista está dos carpetas arriba
            D.input = o.input || '';
            KEEP.qs = f.getAttribute('data-mv-keep') || '';
            D.parent = { field: f.getAttribute('data-mv-parent-field') || '', value: f.getAttribute('data-mv-parent-value') || '' };
            if (o.lines) D.table = f.querySelector('edit-table[name="' + o.lines + '"]');
            showNotice();

            f.addEventListener('submit', function (ev) { ev.preventDefault(); D.save(); });
            // look.save_type «button»: Guardar no es un botón de envío (Enter en una caja no guarda, como antes); el clic revisa y envía igual
            document.querySelectorAll('button[type="button"][data-mv-save][form="mv_form"]').forEach(function (b) { b.addEventListener('click', function () { f.requestSubmit(); }); });
            // Cambios: controles, tablas (EdiTable dispara input/change en el host y sus eventos propios)
            // Lo que escriben las reglas al abrir (eventos sintéticos) no es un cambio de la persona: una captura que no se
            // tocó no pregunta al salir (como hoy). D.touched: hubo un evento de la persona.
            var mark = function (ev) { D.dirty = true; if (!ev || ev.isTrusted !== false) D.touched = true; };
            // Buscador (input-key): escribir en su caja no es un cambio (buscar y cerrar con Esc no preguntaba al salir,
            // como antes; bandeja 2121). Cuenta elegir un registro (Selected, que no es de confianza: solo si la persona
            // ya tocó la pantalla) o que el valor quede distinto al salir del campo (p. ej. al borrarlo).
            var esIk = function (ev) { return ev && ev.target && ev.target.tagName === 'INPUT-KEY'; };
            var ikVal = function (k) { try { return JSON.stringify(k.value === undefined ? null : k.value); } catch (e) { return ''; } };
            f.addEventListener('input', function (ev) { if (!esIk(ev)) mark(ev); });
            f.addEventListener('change', mark);
            f.addEventListener('Selected', function (ev) { if (esIk(ev) && D.user) mark(); });
            f.addEventListener('focusin', function (ev) { if (esIk(ev) && !('__mvVal' in ev.target)) ev.target.__mvVal = ikVal(ev.target); }, true);
            f.addEventListener('focusout', function (ev) {
                var k = ev.target;
                if (esIk(ev) && '__mvVal' in k && ikVal(k) !== k.__mvVal) { k.__mvVal = ikVal(k); mark(ev); }
            }, true);
            var user = function (ev) { if (ev.isTrusted) D.user = true; };
            ['keydown', 'pointerdown', 'paste', 'drop'].forEach(function (n) { f.addEventListener(n, user, true); });
            document.addEventListener('v12rulesready', function () { if (!D.touched) D.dirty = false; }, { once: true });
            f.querySelectorAll('edit-table[data-mv-design-key]').forEach(designFrom);
            f.querySelectorAll('edit-table').forEach(aspecto);
            f.querySelectorAll('edit-table').forEach(function (t) {
                t.addEventListener('keydown', function () { D.lastTableKey = Date.now(); }, true);
                var hook = function () {
                    if (!t.Events) return setTimeout(hook, 50);
                    ['fieldupdated', 'rowdeleted', 'rowadded'].forEach(function (ev) {
                        var prev = t.Events[ev];
                        // el renglón vacío que EdiTable agrega al iniciar (InsertRow de _dcIniciar) no es un cambio: solo
                        // cuentan los eventos después de una acción de la persona en la forma (tecla, clic, pegar)
                        t.Events[ev] = function (e) { if (D.user) { D.dirty = true; if (!RU.quiet) D.touched = true; } if (typeof prev === 'function') return prev(e); };
                    });
                };
                hook();
            });
            // «+ Nueva fila» / «- Remover fila» de las colecciones con buttons: "header"
            f.querySelectorAll('[data-mv-add]').forEach(function (b) {
                b.addEventListener('click', function () { var t = $(b.getAttribute('data-mv-add')); if (t) { t.AddRow(); D.dirty = true; } });
            });
            f.querySelectorAll('[data-mv-del]').forEach(function (b) {
                b.addEventListener('click', function () { var t = $(b.getAttribute('data-mv-del')); if (t) { t.DeleteCurrentRow(); D.dirty = true; } });
            });

            global.addEventListener('beforeunload', function (ev) {
                if (!D.dirty || D.busy || !D.asks()) return;
                ev.preventDefault(); ev.returnValue = '';
            });
            // Esc fuera de una tabla: salir, preguntando si hay cambios (dentro de la tabla no sale: receta 2.1)
            document.addEventListener('keydown', function (ev) {
                if (ev.key !== 'Escape' || ev.defaultPrevented) return;
                if (!f.classList.contains('mv-document')) return;   // en un catálogo, Esc no hace nada (como hoy)
                // Desde la tabla (también su editor, dentro del Shadow DOM) o un componente con guion: no sale
                var path = typeof ev.composedPath === 'function' ? ev.composedPath() : [ev.target];
                if (path.some(function (n) { return n && n.tagName && (n.tagName === 'EDIT-TABLE' || n.tagName === 'INPUT-KEY' || n.tagName === 'DIALOG'); })) return;
                var a = document.activeElement;
                if (a && (a.tagName === 'EDIT-TABLE' || (a.closest && a.closest('edit-table')))) return;
                if (Date.now() - (D.lastTableKey || 0) < 400) return;
                if (document.querySelector('.modal.show, dialog[open], .dropdown-menu.show')) return;
                // con un menú de la barra abierto («Más ▾»), Esc solo lo cierra, esté donde esté el foco
                if (D.closeMenus()) { ev.preventDefault(); return; }
                if (D.escExits === false) return;   // la pantalla lo apaga donde Esc no salía (compra)
                ev.preventDefault();
                D.exit();
            });
            // Botón Salir de la barra de V12
            document.querySelectorAll('#top_area a[href]').forEach(function (a) {
                if (!/salir|exit/i.test((a.title || '') + ' ' + (a.id || '') + ' ' + a.textContent)) return;
                a.addEventListener('click', function (ev) {
                    if (!D.dirty || !D.asks()) return;
                    ev.preventDefault();
                    D.exit(a.href, a.target);
                });
            });

            D._tools();
            // Imprimir de vista.json en el lugar del Imprimir de la barra de V12 (entre el CSV y Refrescar), como en las
            // capturas de antes, que usaban el de la barra (punto 10 de venta-revision y 7 de compra-revision)
            (function () {
                var bs = Array.prototype.slice.call(document.querySelectorAll('button[title], a[title]'));
                var imp = bs.find(function (b) { return b.title === 'Imprimir' && b.closest('.navbar-nav'); });
                var ref = bs.find(function (b) { return b.title === 'Refrescar' && !b.closest('form'); });
                if (!imp || !ref || imp === ref || !ref.parentNode) return;
                var nodo = imp.parentNode && imp.parentNode.tagName === 'LI' && imp.parentNode.children.length === 1 ? imp.parentNode : imp;
                imp.className = ref.className;
                ref.parentNode.insertBefore(imp, ref);
                if (nodo !== imp && !nodo.children.length) nodo.remove();
            })();
            D._sums();
            D._decsCurrency();
            D._money();
            iniciaAlto();
            // Casillas e interruptores protegidos por estado (protected … when del DDM): el motor (element.client.js) les
            // pone readOnly, que en una casilla no hace nada. Se deshabilitan, como en la pantalla de antes («No realizar
            // salida del inventario» de la venta procesada), y también su oculto de valor 0 para que no se envíe en su lugar.
            var casillas = function () {
                f.querySelectorAll('input[type=checkbox],input[type=radio]').forEach(function (c) {
                    var ro = c.hasAttribute('data-el-readonly');
                    if (ro && !c.disabled) { c.disabled = true; c.__mvRo = true; }
                    else if (!ro && c.__mvRo) { c.disabled = false; c.__mvRo = false; }
                    else return;
                    if (c.name) f.querySelectorAll('input[type=hidden][name="' + CSS.escape(c.name) + '"]').forEach(function (h) { h.disabled = c.disabled; });
                });
            };
            f.addEventListener('el-recalc', casillas);
            if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', casillas); else casillas();
            var ready = function () {
                if (typeof D.hooks.ready === 'function') D.hooks.ready(D);
                if (o.rules && o.rules.length) D.rules.init(o.rules);   // vista.json rules: después del módulo de la entidad
            };
            if (o.capture && D.table && global.V12Capture) {
                var cap = function () {
                    // lines.input: las partidas viajan en un input del elemento; la colección (protegida, la arma el sistema) no bloquea la cuadrícula
                    if (D.input) { var mt = D.form.__el && D.form.__el.meta, cl = mt && mt.collections && mt.collections[o.lines]; if (cl && cl.protected) { var sucio = D.dirty; cl.protected = 0; D.form.dispatchEvent(new Event('input')); D.dirty = sucio; } } D.capture = D.attachCapture(D.table, o.capture); ready(); };
                // element.client.js enlaza el formulario (form.__el) en DOMContentLoaded, registrado antes: esperarlo
                if (D.form.__el || document.readyState !== 'loading') cap(); else document.addEventListener('DOMContentLoaded', cap);
            } else if (document.readyState !== 'loading') ready(); else document.addEventListener('DOMContentLoaded', ready);
        },

        // Configuración de vista.json (document.capture) → V12Capture. Lo que llena al poner un producto sale de la
        // referencia declarada en el DDM (sus campos); el cálculo es el compute del DDM (element.client.js).
        // Agregar / Remover de la barra de partidas (lines.tools, como en las capturas de antes): Agregar abre el buscador de
        // productos en el primer renglón libre; Remover quita la partida actual (como Ctrl+Supr)
        addLine: function () {
            var c = D.capture && D.capture._c; if (!c || !c.et) return;
            var i = (c.rows || []).findIndex(function (r) { return !c.hasCode(r); });
            if (i < 0) i = (c.rows || []).length;
            if (i >= c.et.TRCount()) c.et.InsertRow(undefined, true);
            c.ensureRow(i);
            c.focusCell(i, c.o.codeField);
            setTimeout(function () { var a = c.cur(); if (a && typeof c._f4 === 'function') c._f4(a); }, 30);
        },
        // Nota de la partida actual (como F12; «Más ▾ Nota» de las capturas de antes)
        noteLine: function () {
            var c = D.capture && D.capture._c; if (!c) return;
            var a = c.cur(); if (a && typeof c._f12 === 'function') c._f12(a);
        },
        removeLine: function () {
            var c = D.capture && D.capture._c; if (!c) return;
            var a = c.cur(); if (a && typeof c._delRow === 'function') { c._delRow(a); D.dirty = true; }
        },

        attachCapture: function (t, c) {
            var meta = D.form.__el && D.form.__el.meta;
            var col = meta && meta.collections ? meta.collections[t.getAttribute('name')] : null;
            var code = c.code || 'producto.codigo';
            D.captureCode = code;
            var refName = code.split('.')[0];
            var ref = col && col.refs ? col.refs[refName] : null;
            var refFields = ref ? ref.fields : [];
            var lookup = (ref && ref.lookup) || c.lookup || '';
            var key = code.split('.').slice(1).join('.') || 'codigo';
            var opts = {
                mode: c.mode || 'lines',
                codeField: code,
                descField: c.description || (refName + '.descripcion'),
                qtyField: c.quantity || 'cantidad',
                editable: c.editable,
                tabMode: c.tab,
                tabAfterCode: c.tab_after_code,
                readings: c.tab === 'cells',      // documentos: Tab y Enter dejan el cursor en Cantidad o Unidad, y ahí cae la lectura siguiente
                lookup: {
                    source: D.base + '?_view=buscar-' + lookup,
                    key: key,
                    search: c.search || (key + '|descripcion'),
                    columns: c.columns || (key + ',descripcion'),
                    captions: c.captions || 'Código,Descripción'
                },
                fillRow: function (row, product) {
                    refFields.forEach(function (f) { if (f in product) row[refName + '.' + f] = product[f]; });
                    row[code] = product[key];
                    if (c.fill) Object.keys(c.fill).forEach(function (to) { var from = c.fill[to]; if (from in product) row[to] = product[from]; });
                },
                keepOnChange: c.keep || ['cantidad', 'notas'],
                initialQty: c.initial_quantity != null ? c.initial_quantity : 1,
                isIncluded: c.included_field ? function (row) { return !isEmpty(V12Capture.get(row, c.included_field)); } : undefined,
                readerStorageKey: 'v12.reader.' + (t.getAttribute('name') || ''),
                keysLegend: false,      // el renglón de teclas no estaba en las capturas de antes (Emmanuel, 2026-12-27)
                onPendingChange: function (l) { D.form.classList.toggle('mv-pendientes', !!(l && l.length)); }
            };
            if (typeof D.hooks.capture === 'function') opts = D.hooks.capture(opts, D) || opts;
            var cp = global.V12Capture.attach(t, opts);
            // lines.bar "inline": el Lector va en la barra de la cuadrícula (como en las capturas de antes)
            var caja = t.closest('.mv-partidas'), linea = caja && caja.querySelector('.mv-barra-linea');
            var lector = function () {
                var b = linea && caja.querySelector('.v12cap-bar'); if (!b) return;
                // en «Más» si la barra lo tiene (Emmanuel, 2026-12-27); si no, al final de la barra
                var mas = linea.querySelector('.mv-menu-lista');
                b.querySelectorAll('button').forEach(function (x) {
                    if (mas) { x.className = x.className.replace(/\bbtn\b|\bbtn-sm\b/g, '') + ' mv-menu-item'; x.setAttribute('role', 'menuitemcheckbox'); mas.appendChild(x); }
                    else { x.classList.add('btn', 'btn-sm'); linea.appendChild(x); }
                });
                b.remove();
            };
            if (linea) { lector(); if (cp && cp.ready && cp.ready.then) cp.ready.then(lector, function () { }); }
            return cp;
        },

        current: function () {
            var id = D.form ? Number(D.form.getAttribute('data-el-id') || 0) : 0;
            return { item_id: id || '', context: {} };
        },

        // Lo capturado con la forma del elemento (como logistica.js): referencias por su identidad, vacío como ''
        read: function () {
            var f = D.form;
            new FormData(f);   // confirma la celda que se está editando (element.client.js 0.5)
            var ident = function (o) {
                var ks = ['codigo', 'referencia', 'sys_pk'];
                for (var i = 0; i < ks.length; i++) if (!isEmpty(o[ks[i]])) { var r = {}; r[ks[i]] = o[ks[i]]; return r; }
                // una referencia con otra clave (usuario externo: userid): la única clave con valor que trae
                var otras = Object.keys(o).filter(function (k) { return k.indexOf('__') !== 0 && !isObject(o[k]) && !isEmpty(o[k]); });
                if (otras.length === 1) { var r1 = {}; r1[otras[0]] = o[otras[0]]; return r1; }
                return null;
            };
            // Una referencia se reduce a su identidad; una parte del DDM (domicilio) va completa, con sus referencias
            // reducidas (st: la estructura del elemento, de element.client; sin ella, todo objeto es referencia, como antes)
            var clean = function (o, st) {
                var r = {};
                Object.keys(o).forEach(function (k) {
                    if (k.indexOf('__') === 0) return;
                    var parte = st && st.parts && st.parts[k];
                    if (!isObject(o[k])) r[k] = o[k];
                    else if (parte) { r[k] = clean(o[k], parte); Object.keys(r[k]).forEach(function (j) { if (r[k][j] === null) r[k][j] = ''; }); }
                    else r[k] = ident(o[k]);
                });
                return r;
            };
            var meta = f.__el && f.__el.meta;
            var doc = f.__el ? f.__el.readDoc() : Object.fromEntries(new FormData(f));
            var out = {};
            Object.keys(doc).forEach(function (k) { if (!Array.isArray(doc[k])) out[k] = doc[k]; });
            out = clean(out, meta);
            Object.keys(out).forEach(function (k) { if (out[k] === null) out[k] = ''; });
            f.querySelectorAll('edit-table[name]').forEach(function (t) {
                var sub = meta && meta.collections ? meta.collections[t.getAttribute('name')] : null;
                // la captura de partidas: un renglón sin producto (código inexistente y Esc en el buscador, con la cantidad
                // escrita) no se manda, como antes; mandado, el servidor rechazaba el documento completo (clon1, 2107)
                var codigo = t === D.table && D.captureCode ? D.captureCode.split('.') : null;
                var conCodigo = function (r) {
                    if (!codigo) return true;
                    if (!isEmpty(r[D.captureCode])) return true;
                    var v = r; for (var i = 0; i < codigo.length && v != null; i++) v = v[codigo[i]];
                    return !isEmpty(v);
                };
                var rows = (t.FormRows || t.DataArray || []).filter(function (r) { return r && conCodigo(r); }).map(function (r) { return clean(r, sub); }).filter(function (r) {
                    return Object.keys(r).some(function (k) { return k !== 'sys_pk' && k !== 'sys_guid' && k !== 'sys_recver' && !isEmpty(r[k]); });
                });
                // Un texto de la partida que no se escribió (columna Memo, como las notas) viaja vacío, no ausente: si falta,
                // el alta lo deja NULL y la captura de hoy guarda '' (bandeja 20261225-2185)
                var memos = (t.Columns || []).filter(function (c) { return c && String(c.type) === 'Memo' && c.field; }).map(function (c) { return String(c.field); });
                rows.forEach(function (r) { memos.forEach(function (m) { if (r[m] === null || r[m] === undefined) r[m] = ''; }); });
                out[D.input && t === D.table ? D.input : t.getAttribute('name')] = rows;
            });
            return out;
        },

        // Preguntar al salir con cambios y avisar que se guardó: solo en un documento. Ningún catálogo de antes lo hacía (D126)
        asks: function () { return !!(D.form && D.form.classList.contains('mv-document')); },

        clearError: function () {
            var c = $('mv_error');
            if (c) { c.hidden = true; c.textContent = ''; }
            D.form && D.form.querySelectorAll('.is-invalid').forEach(function (x) { x.classList.remove('is-invalid'); });
        },

        // Mensaje junto al formulario (sin ventana que cerrar) y cursor en su campo o celda
        showError: function (e) {
            var raw = String((e && e.message) || 'No se pudo completar la operación.').replace(/^\{\d+\}\s*/, '').replace(/^\(\d+\)\s*/, '');
            var text = (e && MESSAGES[e.code]) || (/duplicate entry/i.test(raw) ? 'Ya existe otro registro con esos datos.' : raw);
            var box = $('mv_error');
            if (box) {
                box.textContent = text; box.hidden = false;
                // look.error_close: el aviso de antes traía su tache para quitarlo
                if (D.form && D.form.hasAttribute('data-mv-close')) {
                    var x = document.createElement('button');
                    x.type = 'button'; x.className = 'btn-close'; x.setAttribute('aria-label', 'Close');
                    x.addEventListener('click', D.clearError);
                    box.appendChild(x);
                }
                box.scrollIntoView({ block: 'nearest' });
            }
            D.focusFor(raw);
            if (e && e.code === 212) D.explainDuplicate(raw, box);
            if (e && e.code === 208) D.explainTaken(box);
        },

        // Clave cambiada por la de otro registro (208, «La clave declarada y sys_pk no corresponden…»): al editar, el motor busca
        // por la clave y halla el otro. Se dice qué campo se repite, como al darlo de alta y como el mensaje de antes.
        explainTaken: function (box) {
            if (!box || !D.form) return;
            var hay = Array.from(D.form.querySelectorAll('input[name]:not([type=hidden]):not([type=checkbox])')).filter(function (c) {
                return c.name.indexOf('.') < 0 && String(c.value).trim() !== '' && String(c.value).trim() !== String(c.defaultValue).trim();
            });
            var de = function (re) { return hay.filter(function (c) { return re.test(c.name.toLowerCase().replace(/^uf_/, '')); }); };
            var claves = de(/^(codigo|id|clave|folio|numero|referencia|serie|userid|groupid|rfc)$/);
            if (!claves.length) claves = de(/^(nombre|descripcion|titulo|title|name)$/);
            box.firstChild.nodeValue = 'Ya existe otro registro con ' + (claves.length ? claves.map(function (c) {
                var l = D.form.querySelector('label[for="' + c.id + '"]') || (c.closest('div') && c.closest('div').querySelector('label,small'));
                return (l ? l.textContent.replace(/[\s:*]+$/, '').trim() : c.name) + ' «' + String(c.value).trim() + '»';
            }).join(' y ') : 'esa clave') + '.';
            if (claves.length) { D.showTabOf(claves[0]); claves[0].classList.add('is-invalid'); claves[0].focus(); }
        },

        // Clave repetida (212): el motor dice el sys_pk del registro que ya la tiene, no el campo. Se lee ese registro y se
        // nombran los campos del formulario que traen el mismo valor (como el mensaje de hoy: qué campo y qué valor).
        explainDuplicate: async function (raw, box) {
            var m = /sys_pk (\d+)/.exec(raw);
            if (!m || !box || !D.form) return;
            try {
                var r = await fetch(D.base + m[1] + '/', { headers: { Accept: 'application/json' }, credentials: 'same-origin' });
                if (!r.ok) return;
                var j = await r.json(), plano = {};
                (function junta(o, n) {
                    if (!isObject(o) || n > 3) return;
                    // primero los campos propios: el código de una referencia (cliente.codigo) no tapa el del registro
                    Object.keys(o).sort(function (x, y) { return isObject(o[x]) - isObject(o[y]); }).forEach(function (k) {
                        if (isObject(o[k])) junta(o[k], n + 1);
                        else {
                            var c = k.toLowerCase().replace(/^uf_/, '');      // el elemento expone sin uf_ lo que la tabla llama uf_codigo
                            if (!(c in plano) && o[k] !== null && o[k] !== undefined) plano[c] = String(o[k]);
                        }
                    });
                })(j, 0);
                var hay = [];
                D.form.querySelectorAll('input[name]:not([type=hidden]):not([type=checkbox]),textarea[name]').forEach(function (c) {
                    var v = String(c.value || '').trim(), k = c.name.split('.').pop().toLowerCase().replace(/^uf_/, '');
                    if (v === '' || !(k in plano) || plano[k].trim().toLowerCase() !== v.toLowerCase()) return;
                    var b = c.closest('div'), l = D.form.querySelector('label[for="' + c.id + '"]') || (b && b.querySelector('label,small'));
                    // 0 la clave del registro, 1 su nombre, 2 lo demás que coincide (un correo, una comisión, el código de otro registro): no es lo que se repite
                    hay.push({ c: c, g: c.name.indexOf('.') >= 0 ? 2 : /^(codigo|id|clave|folio|numero|referencia|serie|userid|groupid|rfc)$/.test(k) ? 0 : /^(nombre|descripcion|titulo|title|name)$/.test(k) ? 1 : 2,
                        t: (l ? l.textContent.replace(/[\s:*]+$/, '').trim() : c.name) + ' «' + v + '»' });
                });
                if (!hay.length || box.hidden) return;
                var g = Math.min.apply(null, hay.map(function (x) { return x.g; }));
                if (g === 2 && hay.length > 1) return;       // ni clave ni nombre: no se sabe cuál se repite, se queda el mensaje general
                hay = hay.filter(function (x) { return x.g === g; });
                var primero = hay[0].c;
                box.textContent = 'Ya existe otro registro con ' + hay.map(function (x) { return x.t; }).join(' y ') + '.';
                if (primero) { D.showTabOf(primero); primero.classList.add('is-invalid'); primero.focus(); }
            } catch (x) { /* se queda el mensaje general */ }
        },

        focusFor: function (msg) {
            // 1) El require del DDM cuyo mensaje es este
            var req = D.requires.find(function (r) { return r.message && msg.indexOf(r.message) >= 0; });
            var m = /Falta '([^']+)'/.exec(msg);
            var field = req ? req.fields[0] : (m ? m[1] : null);
            // 2) «(colección, renglón N)» o «colección[N].campo»
            var row = /\(([a-z_][a-z0-9_]*), renglón (\d+)\)/i.exec(msg) || /'([a-z_][a-z0-9_]*)\[(\d+)\]\.?([a-z0-9_.]*)/i.exec(msg);
            if (row) {
                var t = D.form.querySelector('edit-table[name="' + row[1] + '"]');
                var idx = Number(row[2]) - (/renglón/.test(row[0]) ? 1 : 0);
                // El campo: el de «colección[N].campo» o el del require (clientes.cantidad → cantidad)
                var cf = row[3] || (field && field.indexOf(row[1] + '.') === 0 ? field.slice(row[1].length + 1) : null);
                if (t) return D.focusCell(t, idx, cf, msg);
            }
            // 3) Un campo adicional (data-uf, sin name): el mensaje trae su etiqueta entre comillas
            var c = field ? D.form.querySelector('[name="' + field + '"],[name^="' + field + '."]')
                : Array.from(D.form.querySelectorAll('[data-uf]')).find(function (x) { return msg.indexOf("'" + D.ufLabel(x) + "'") >= 0; });
            if (!field && !c) return;
            if (c) {
                D.showTabOf(c);
                if (c.classList) c.classList.add('is-invalid');
                if (typeof c.focus === 'function') c.focus();
                return;
            }
            var tt = D.form.querySelector('edit-table[name="' + field + '"]');
            if (tt) D.focusCell(tt, 0, null, msg);
        },

        // Etiqueta de un control de campos adicionales (data-uf, los pinta dbr.userfields.section); '' si no lo es
        ufLabel: function (c) {
            if (!c.hasAttribute('data-uf')) return '';
            var l = c.labels && c.labels[0];
            return l ? l.textContent.trim() : c.getAttribute('data-uf');
        },

        showTabOf: function (el) {
            // Partidas en pantalla angosta: la cuadrícula no está en un .tab-pane; se ve con la pestaña «Productos»
            // (#tab_lines, d-sm-none: solo cuenta si está a la vista)
            var bl = document.getElementById('tab_lines');
            if (el.closest && el.closest('.mv-partidas') && bl && bl.offsetParent !== null && !bl.classList.contains('active')) { bl.click(); return; }
            var pane = el.closest && el.closest('.tab-pane');
            if (!pane || pane.classList.contains('active')) return;
            var b = document.querySelector('[data-bs-target="#' + pane.id + '"]');
            if (b) b.click();
        },

        // Celda por su campo, nunca por posición (receta 6.7)
        focusCell: function (t, idx, field, msg) {
            D.showTabOf(t);
            if (D.capture && t === D.table && typeof D.capture.focusError === 'function') return D.capture.focusError((t.DataArray || [])[idx], field || D.captureCode, msg);
            try {
                var cols = t.Columns || [];
                var ci = Math.max(0, cols.findIndex(function (c) { return c.field === field || c.Field === field; }));
                if (typeof t.NavTo === 'function') t.NavTo(idx, ci);
                t.focus();
            } catch (e) { /* tabla sin esa fila */ }
        },

        // Lo que el navegador puede revisar antes de enviar: requeridos y códigos pendientes
        check: function () {
            var f = D.form;
            // Con look (vista.json), lo obligatorio, el mínimo, el paso y el tipo los revisa y los dice el navegador en el
            // campo, como en el formulario de antes (que se enviaba sin novalidate)
            if (f.hasAttribute('data-mv-native')) {
                var malo = Array.from(f.elements).find(function (c) { return c.willValidate && !c.checkValidity(); });
                if (malo) { D.showTabOf(malo); f.reportValidity(); return false; }
            }
            // buscador obligatorio vacío (cliente de la venta): el navegador lo señala en el campo, como las capturas de antes
            // (punto 8 de venta-revision; antes llegaba al servidor y volvía «Falta la referencia obligatoria»)
            var ikm = Array.from(f.querySelectorAll('input-key[required]')).find(function (c) { return !c.inert && c.getAttribute('disabled') !== 'true' && typeof c.checkValidity === 'function' && !c.checkValidity(); });
            if (ikm) {
                D.showTabOf(ikm);
                var caja = ikm.inputv && ikm.inputv.isConnected && !ikm.inputv.checkValidity() ? ikm.inputv : ikm;      // la burbuja del navegador, como antes; ikm.reportValidity() escribe el aviso debajo y empuja la pantalla
                if (typeof caja.reportValidity === 'function') caja.reportValidity();
                return false;
            }
            var miss = Array.from(f.querySelectorAll('[required]')).find(function (c) { return c.matches('input,select,textarea') && isEmpty(c.value) && !c.readOnly && !(c.disabled && c.hasAttribute('data-uf')); });
            if (miss) {
                // un select de referencia se llama <referencia>.sys_pk; el require del DDM nombra la referencia
                var base = String(miss.name || '').replace(/\.sys_pk$/, '');
                var req = D.requires.find(function (r) { return r.fields.indexOf(miss.name) >= 0 || r.fields.indexOf(base) >= 0; });
                var uf = D.ufLabel(miss);
                var etq = miss.labels && miss.labels[0] ? miss.labels[0].textContent.replace(/[\s:*]+$/, '').trim() : base;
                // un buscador: su caja no tiene etiqueta y salía el nombre interno («cliente.codigo»)
                var ik = Array.from(f.querySelectorAll('input-key')).find(function (k) { return k.getAttribute('name') === miss.name; }), elige = '';
                if (ik) {
                    var tit = /^Seleccione (un[ao]? .+)$/.exec(ik.getAttribute('box-title-text') || ''), eb = ik.closest('div') && ik.closest('div').querySelector('label,small');
                    if (eb && etq === base) etq = eb.textContent.replace(/[\s:*]+$/, '').trim() || base;
                    elige = tit ? 'Debe seleccionar ' + tit[1] + '.' : '';
                }
                D.showError({ code: 210, message: miss.getAttribute('data-mv-msg') || (uf ? 'Falta capturar \'' + uf + '\'' : (req ? req.message : elige || 'Falta \'' + etq + '\'')) });
                D.showTabOf(miss); if (miss.classList) miss.classList.add('is-invalid'); if (typeof miss.focus === 'function') miss.focus();
                return false;
            }
            if (D.capture) {
                var p = D.capture.pending ? D.capture.pending() : [];
                if (p && p.length) { D.showError({ code: 0, message: 'Hay códigos pendientes de elegir: ' + p.map(function (x) { return x.code; }).join(', ') + '.' }); if (D.capture.focusError) D.capture.focusError(p[0].row, p[0].field || D.captureCode, ''); return false; }
                var v = D.capture.validate ? D.capture.validate() : { ok: true };
                if (v && v.ok === false) { D.showError({ code: 0, message: v.message }); if (D.capture.focusError) D.capture.focusError(v.row, v.field, v.message); return false; }
            }
            return true;
        },

        // Ocupado: un solo envío a la vez; Guardar y las operaciones se deshabilitan mientras responde el servidor
        setBusy: function (on) {
            D.busy = on;
            document.body.classList.toggle('mv-ocupado', on);
            if (D.form) D.form.setAttribute('aria-busy', on ? 'true' : 'false');
            document.querySelectorAll('[data-mv-save],[data-mv-op],[data-el-op]').forEach(function (b) {
                if (on) { b.dataset.mvDisabled = b.disabled ? '1' : '0'; b.disabled = true; }
                else if ('mvDisabled' in b.dataset) { b.disabled = b.dataset.mvDisabled === '1'; delete b.dataset.mvDisabled; }
            });
        },

        go: function (url, notice) {
            if (notice && (D.asks() || notice !== NOTICES.save)) putNotice(notice, keep(url));
            D.dirty = false; D.busy = true;
            global.location.href = keep(url);
        },

        // Módulo propio de la entidad (<paquete>/_static/js/<entidad>.js), antes de init: hooks.capture(opciones) cambia
        // las opciones de V12Capture (precio, llenado); hooks.beforeSave(cuerpo) agrega o corrige lo que se envía;
        // hooks.ready(D) corre al terminar init.
        hooks: {},
        extend: function (h) { Object.assign(D.hooks, h || {}); return D; },

        // Dirección relativa a la lista con {id} del documento (botones con then: «{id}/procesar/»)
        url: function (then, id) {
            id = id || Number(D.form && D.form.getAttribute('data-el-id') || 0);
            return D.base + String(then || '').replace(/\{id\}/g, id);
        },
        goto: async function (then) {
            if (D.busy) return;
            if (D.dirty && D.asks() && !(await askExit())) return;
            D.go(D.url(then));
        },

        // extra: valores que el botón fija al guardar (p. ej. el estado); then: a dónde ir después ({id})
        save: async function (extra, then) {
            if (D.busy) return;
            // Clic antes de que la pantalla termine de cargar: se guarda en cuanto esté lista
            if (!D.form) { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(function () { if (D.form) D.save(extra, then); }, 0); }, { once: true }); return; }
            D.clearError();
            if (!D.check()) return;
            var id = Number(D.form.getAttribute('data-el-id') || 0);
            D.setBusy(true);
            try {
                var body = Object.assign(D.read(), extra || {});
                // pantalla hija: el alta lleva la referencia al padre (?parent=), que no es un control de la pantalla
                if (!id && D.parent && D.parent.field && D.parent.value && isEmpty(body[D.parent.field])) body[D.parent.field] = { sys_pk: Number(D.parent.value) };
                if (typeof D.hooks.beforeSave === 'function') body = (await D.hooks.beforeSave(body, { id: id, extra: extra })) || body;
                // Como CRUD-L hoy: alta con POST ./ y cambio con PATCH ./<id>/ (los eventos reciben la misma operación)
                var d = await request(D.base + (id ? id + '/' : ''), id ? 'PATCH' : 'POST', body);
                var after = D.form.getAttribute('data-mv-after') || 'list';
                // Como CRUD-L hoy: a la lista con el registro seleccionado (?_select=<id>&_key=sys_pk), o al registro
                var pk = d && d.sys_pk ? d.sys_pk : id;
                if (then && pk) { D.go(D.url(then, pk), NOTICES.save); return; }
                D.go(after === 'record' && pk ? D.base + pk + '/' : D.base + (pk ? '?_select=' + pk + '&_key=sys_pk' : ''), NOTICES.save);
            } catch (e) {
                D.setBusy(false);
                D.showError(e);
            }
        },

        confirmOp: async function (op) {
            var o = D.form && D.form.__el ? (D.form.__el.meta.operations || {})[op] : null;
            if (!o || !o.confirm) return true;
            return ask(o.confirm, { okText: 'Sí', cancelText: 'No' });
        },

        run: async function (op, extra) {
            if (D.busy) return;
            D.clearError();
            D.busy = true;   // también mientras se confirma: un segundo clic no abre otra confirmación
            if (!(await D.confirmOp(op))) { D.busy = false; return; }
            var id = Number(D.form.getAttribute('data-el-id') || 0);
            D.setBusy(true);
            try {
                var body = Object.assign(D.read(), extra || {});
                await request(D.base + (id || '-') + '/' + op + '/', 'POST', body);
                D.go(D.base + (id ? id + '/' : ''), 'Listo.');
            } catch (e) { D.setBusy(false); D.showError(e); }
        },

        remove: async function (id, opts) {
            id = id || Number(D.form && D.form.getAttribute('data-el-id') || 0);
            if (!id || D.busy) return;
            D.busy = true;   // dos clics en Eliminar: una sola confirmación y un solo envío
            var o = D.form && D.form.__el ? (D.form.__el.meta.operations || {}).delete : null;
            var text = (opts && opts.confirm) || (o && o.confirm) || '¿Eliminar el registro?';
            // opts.native: la confirmación del navegador, como la pantalla de antes («¿Esta seguro de eliminar la venta?»)
            var si = opts && opts.native ? global.confirm(text) : await ask(text, { okText: 'Eliminar', cancelText: 'No', danger: true });
            if (!si) { D.busy = false; return; }
            D.clearError();
            D.setBusy(true);
            try {
                await request(D.base + id + '/delete/', 'POST', {});
                D.go(D.base, NOTICES.remove);
            } catch (e) { D.setBusy(false); D.showError(e); }
        },

        exit: async function (url, target) {
            url = url || keep(D.base);
            if (D.dirty && D.asks() && !(await askExit())) return;
            D.dirty = false;
            if (target === '_top' && global.top) global.top.location.href = url;
            else global.location.href = url;
        },

        // ------------------------------------------------------------ herramientas para los módulos de las entidades
        // Ventana con Induxsoft.dialog (o <dialog> nativo): o = {title, element, buttons:[{text, value, primary}], size}.
        // Devuelve una promesa con el valor del botón (cancelValue / Esc: null).
        dialog: function (o) {
            o = o || {};
            var dl = global.Induxsoft && Induxsoft.dialog;
            if (dl && typeof dl.open === 'function') {
                var bs = (o.buttons || [{ text: 'Cerrar', value: null }]).map(function (b) { return { text: b.text, value: b.value, variant: b.primary ? 'primary' : 'secondary' }; });
                var h = dl.open({ title: o.title, element: o.element, buttons: bs, size: o.size, closable: true, cancelValue: null });
                if (o.onOpen) setTimeout(function () { o.onOpen(h); }, 0);
                return h.result;
            }
            return new Promise(function (res) {
                var d = document.createElement('dialog');
                d.className = 'mv-dialogo';
                var h5 = document.createElement('h5'); h5.textContent = o.title || ''; d.appendChild(h5);
                if (o.element) d.appendChild(o.element);
                var pie = document.createElement('div'); pie.className = 'text-end mt-2';
                (o.buttons || [{ text: 'Cerrar', value: null }]).forEach(function (b) {
                    var x = document.createElement('button'); x.type = 'button'; x.className = 'btn btn-sm ' + (b.primary ? 'btn-primary' : 'btn-secondary') + ' ms-1';
                    x.textContent = b.text; x.addEventListener('click', function () { d.close(); d.remove(); res(b.value === undefined ? null : b.value); });
                    pie.appendChild(x);
                });
                d.appendChild(pie);
                d.addEventListener('cancel', function () { d.remove(); res(null); });
                document.body.appendChild(d); d.showModal();
                if (o.onOpen) o.onOpen({ element: d, close: function (v) { d.close(); d.remove(); res(v === undefined ? null : v); } });
            });
        },

        // Elegir un renglón de un servicio (?_view=…): o = {title, url (con o sin «search=»), columns, captions, initial
        // (búsqueda inicial; '%' = todos), min (letras mínimas)}. Solo teclado: escribir, flechas, Enter elige, Esc cierra.
        choose: function (o) {
            o = o || {};
            var cols = String(o.columns || 'codigo,descripcion').split(','), caps = String(o.captions || o.columns || '').split(',');
            // La ventana de selección de siempre (la del input-key, como Lote, Serie, Incluir documento e Insertar doc. de
            // las capturas de antes: el primer renglón elegido y Aceptar). La propia de abajo queda si no hay input-key.
            var IK = global.customElements && customElements.get('input-key');
            if (IK && typeof IK.prototype.pick === 'function' && !o.own) {
                var ik = document.createElement('input-key');
                var at = {
                    'data-key': o.key || 'sys_pk', 'data-search': o.search || cols[0], 'data-text': o.text || cols[1] || cols[0],
                    'data-source': o.url + (o.url.indexOf('?') >= 0 ? '&' : '?') + 'search=@search',
                    columns: cols.join(','), colcaptions: caps.join(','), 'hidden-input': 'false',
                    'control-styles': '#container{display:none !important;}'
                };
                if (o.title) at['box-title-text'] = o.title;
                if (o.placeholder) at['box-placeholder-text'] = o.placeholder;
                if (o.nodata) at['box-nodata-text'] = o.nodata;
                if (o.initial === '%') at['empty-search'] = '%';
                Object.keys(at).forEach(function (k) { ik.setAttribute(k, at[k]); });
                document.body.appendChild(ik);
                var fin = function (r) { setTimeout(function () { ik.remove(); }, 0); return r || null; };
                return ik.pick(o.initial || '', { autoselect: false }).then(fin, function () { return fin(null); });
            }
            var box = document.createElement('div');
            box.className = 'mv-elegir';
            var inp = document.createElement('input');
            inp.type = 'search'; inp.className = 'form-control form-control-sm rounded-0 mb-1'; inp.placeholder = o.placeholder || 'Buscar…';
            inp.value = o.initial && o.initial !== '%' ? o.initial : '';
            var msg = document.createElement('div'); msg.className = 'small text-muted mb-1';
            var wrap = document.createElement('div'); wrap.style.maxHeight = '50vh'; wrap.style.overflow = 'auto';
            var tb = document.createElement('table'); tb.className = 'table table-sm table-hover mb-0 mv-elegir-tabla';
            var th = document.createElement('tr');
            cols.forEach(function (c, i) { var x = document.createElement('th'); x.textContent = caps[i] || c; th.appendChild(x); });
            var thead = document.createElement('thead'); thead.appendChild(th); tb.appendChild(thead);
            var tbody = document.createElement('tbody'); tb.appendChild(tbody);
            wrap.appendChild(tb); box.appendChild(inp); box.appendChild(msg); box.appendChild(wrap);
            var items = [], sel = -1, seq = 0, handle = null, timer = null;
            var mark = function (i) {
                sel = Math.max(-1, Math.min(items.length - 1, i));
                Array.prototype.forEach.call(tbody.children, function (tr, k) { tr.classList.toggle('table-active', k === sel); Array.prototype.forEach.call(tr.children, function (td) { td.style.backgroundColor = k === sel ? 'var(--et-sel-bg-soft, var(--ixt-sel-bg-soft, rgba(0, 0, 0, .1)))' : ''; }); if (k === sel) tr.scrollIntoView({ block: 'nearest' }); });
            };
            var pick = function (i) { if (i >= 0 && items[i] && handle) handle.close(items[i]); };
            var load = async function (text) {
                var q = text === '' && o.initial === '%' ? '%' : text;
                if (q.length < (o.min || 0) && q !== '%') { items = []; tbody.innerHTML = ''; msg.textContent = 'Escriba para buscar.'; return; }
                var my = ++seq;
                msg.textContent = 'Buscando…';
                var url = o.url + (o.url.indexOf('?') >= 0 ? '&' : '?') + 'search=' + encodeURIComponent(q);
                var l;
                try { l = await request(url, 'GET'); } catch (e) { if (my === seq) msg.textContent = (e && e.message) || 'No se pudo consultar.'; return; }
                if (my !== seq) return;
                items = Array.isArray(l) ? l : (l ? [l] : []);
                tbody.innerHTML = '';
                items.forEach(function (it, k) {
                    var tr = document.createElement('tr'); tr.style.cursor = 'pointer';
                    cols.forEach(function (c) { var td = document.createElement('td'); var v = it[c]; td.textContent = v == null ? '' : String(v); tr.appendChild(td); });
                    tr.addEventListener('click', function () { mark(k); });
                    tr.addEventListener('dblclick', function () { pick(k); });
                    tbody.appendChild(tr);
                });
                msg.textContent = items.length ? (items.length + ' encontrado(s). Flechas para elegir y Enter.') : 'Sin resultados.';
                mark(items.length ? 0 : -1);
            };
            // lo que ya estaba en la lista deja de valer en cuanto cambia el texto: Enter busca primero y otro Enter elige
            inp.addEventListener('input', function () { clearTimeout(timer); seq++; items = []; mark(-1); timer = setTimeout(function () { load(inp.value.trim()); }, 250); });
            inp.addEventListener('keydown', function (ev) {
                if (ev.key === 'ArrowDown') { ev.preventDefault(); mark(sel + 1); }
                else if (ev.key === 'ArrowUp') { ev.preventDefault(); mark(sel - 1); }
                else if (ev.key === 'Enter') { ev.preventDefault(); clearTimeout(timer); if (sel >= 0) pick(sel); else load(inp.value.trim()); }
            });
            return D.dialog({
                title: o.title || 'Elegir', element: box, size: 'lg',
                buttons: [{ text: 'Aceptar', value: '__sel', primary: true }, { text: 'Cancelar', value: null }],
                onOpen: function (h) { handle = h; inp.focus(); load(inp.value.trim()); }
            }).then(function (v) { return v === '__sel' ? (items[sel] || null) : v; });
        },

        // Descuento global sobre las partidas (compras, ventas, inventario): reparte un porcentaje o un importe en el campo
        // field (importe de descuento) de cada partida con código, en proporción a base(row) (cantidad × precio); el
        // centavo que sobra va a la partida mayor. limit(row) = lo que ya descuenta otra cosa (promoción). Pregunta con
        // una ventana; devuelve true si lo aplicó.
        globalDiscount: async function (o) {
            o = o || {};
            var cap = D.capture;
            if (!cap) return false;
            var dec = o.decimals == null ? 2 : o.decimals;
            var round = function (v) { var f = Math.pow(10, dec); return Math.round((Number(v) + Number.EPSILON) * f) / f; };
            var field = o.field || 'descuento1';
            var base = o.base || function (r) { return Number(r.cantidad || 0) * Number(r.precio || 0); };
            var other = o.other || function () { return 0; };
            var rows = cap.rows().filter(function (r) { return r && V12Capture.get(r, cap._c.o.codeField) && !(cap._c.isIncluded(r) && o.included === false); });
            if (!rows.length) { cap.say('No hay partidas a las cuales aplicar el descuento.', 'warn'); return false; }
            var box = document.createElement('div');
            box.innerHTML = '<div class="d-flex gap-2 align-items-end"><div><label class="form-label small mb-0">Descuento</label>' +
                '<input type="number" min="0" step="any" class="form-control form-control-sm rounded-0" name="mv_dg_valor"></div>' +
                '<div><select class="form-select form-select-sm rounded-0" name="mv_dg_modo"><option value="pct">%</option><option value="imp">Importe</option></select></div></div>' +
                '<div class="small text-muted mt-2">Reemplaza el descuento de todas las partidas; no cambia las promociones.</div><div class="small text-danger mt-1" data-mv-dg-error></div>';
            var val = box.querySelector('[name=mv_dg_valor]'), modo = box.querySelector('[name=mv_dg_modo]'), err = box.querySelector('[data-mv-dg-error]');
            var plan = function () {
                var v = Number(val.value), m = modo.value;
                if (val.value === '' || isNaN(v) || v < 0) return { error: 'El descuento global no puede ser menor que 0.' };
                var fs = rows.map(function (r) { return { r: r, base: base(r), otro: Number(other(r) || 0) }; });
                var total = fs.reduce(function (t, f) { return t + f.base; }, 0);
                if (m === 'pct') {
                    if (v > 100) return { error: 'El porcentaje no puede ser mayor que 100.' };
                    fs.forEach(function (f) { f.d = round(f.base * v / 100); });
                } else {
                    v = round(v);
                    if (v > round(total)) return { error: 'El importe no puede ser mayor que el subtotal del documento.' };
                    var suma = 0, mayor = fs[0];
                    fs.forEach(function (f) { f.d = total > 0 ? round(v * f.base / total) : 0; suma += f.d; if (f.base > mayor.base) mayor = f; });
                    mayor.d = round(mayor.d + (v - suma));
                }
                var ex = fs.find(function (f) { return f.d + f.otro > round(f.base); });
                if (ex) return { error: 'El descuento más la promoción excede el subtotal de ' + (V12Capture.get(ex.r, cap._c.o.descField) || V12Capture.get(ex.r, cap._c.o.codeField)) + '.' };
                return { filas: fs };
            };
            // preview(filas | null): la vista previa de la captura de antes (venta.js: subtotal, descuento, promociones,
            // impuestos, total actual y nuevo total, y cuántas partidas ya tienen descuento). Devuelve {note, rows: [[texto,
            // valor, clase]]}; con null (sin valor o con error) el módulo pone «—» en lo que cambia.
            if (typeof o.preview === 'function') {
                var nt = box.querySelector('.text-muted'), tb = document.createElement('table');
                // aspecto de la ventana de antes: la cantidad a lo ancho, sin etiqueta, y el aviso en amarillo
                var fila = box.firstElementChild, lbl = box.querySelector('label');
                if (lbl) lbl.remove();
                if (fila && fila.firstElementChild) fila.firstElementChild.style.flex = '1 1 auto';
                val.classList.add('text-end'); val.placeholder = '0';
                if (nt) { nt.className = 'small mt-2 px-2 py-1'; nt.style.background = 'var(--bs-warning-bg-subtle,#fff3cd)'; nt.style.color = 'var(--bs-body-color,#000)'; }
                tb.className = 'table table-sm table-borderless mb-0 mt-2 mv-dg-prev';
                box.insertBefore(tb, err);
                var pinta = function () {
                    var p = val.value === '' ? null : plan();
                    err.textContent = p && p.error ? p.error : '';
                    var v = o.preview(p && !p.error ? p.filas : null) || {};
                    if (v.note && nt) nt.textContent = v.note;
                    tb.innerHTML = '';
                    (v.rows || []).forEach(function (x) {
                        var tr = document.createElement('tr'); if (x[2]) tr.className = x[2];
                        var a = document.createElement('td'); a.textContent = x[0]; var c = document.createElement('td'); c.className = 'text-end'; c.textContent = x[1];
                        tr.appendChild(a); tr.appendChild(c); tb.appendChild(tr);
                    });
                };
                val.addEventListener('input', pinta); modo.addEventListener('change', pinta);
                pinta();
            }
            var handle = null;
            val.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); var p = plan(); if (p.error) err.textContent = p.error; else handle.close('ok'); } });
            var r = await D.dialog({
                title: 'Descuento global', element: box, size: typeof o.preview === 'function' ? undefined : 'sm',
                buttons: [{ text: 'Cancelar', value: null }, { text: 'Aplicar', value: 'ok', primary: true }],
                onOpen: function (h) {
                    handle = h; val.focus();
                    // Aplicar no cierra si hay error
                    if (h.on) h.on('hide', function (ev) { if (ev && ev.detail && ev.detail.value === 'ok') { var p = plan(); if (p.error) { err.textContent = p.error; ev.preventDefault(); } } });
                }
            });
            if (r !== 'ok') return false;
            var p = plan();
            if (p.error) { cap.say(p.error, 'error'); return false; }
            p.filas.forEach(function (f) { var v = {}; v[field] = f.d; cap.setFields(f.r, v); });
            D.dirty = true;
            cap.say('Descuento global aplicado a ' + p.filas.length + ' partida(s).');
            return true;
        },

        // Menú «Más ▾» de la barra de herramientas de las partidas (lines.tools con menu: true)
        // Totales que suman varios campos (vista.json totals[].sum): element.client pinta cada campo en su <span hidden>
        // y aquí se vuelve a sumar en el visible, con el formato del renglón (#,0.00)
        _sums: function () {
            var nf = function (t) { var v = parseFloat(String(t || '').replace(/[^0-9.\-]/g, '')); return isNaN(v) ? 0 : v; };
            Array.prototype.forEach.call(document.querySelectorAll('[data-mv-sum]'), function (td) {
                var out = td.querySelector('[data-mv-sum-value]');
                var parts = td.querySelectorAll('[data-el-field]');
                var m = /\.(0+)$/.exec(td.getAttribute('data-mv-sum') || '');
                var dec = m ? m[1].length : 0;
                var upd = function () {
                    var t = 0;
                    Array.prototype.forEach.call(parts, function (x) { t += nf(x.textContent); });
                    out.textContent = t.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec });
                };
                var mo = new MutationObserver(upd);
                Array.prototype.forEach.call(parts, function (x) { mo.observe(x, { childList: true, characterData: true, subtree: true }); });
            });
        },
        // vista.json document.totals_currency: los totales con el formato de moneda de la divisa del documento (el código
        // de la opción elegida en ese campo), como la captura de compra de hoy (Intl.NumberFormat, style currency, con el
        // idioma del navegador y los mismos decimales)
        _money: function () {
            var campo = D.form.getAttribute('data-mv-currency');
            if (!campo) return;
            var codigo = function () { var c = RU.control(campo), it = RU.item(c); var k = it && (it.codigo != null ? it.codigo : it.code); return k ? String(k).trim().toUpperCase() : ''; };
            var celdas = function () { return D.form.querySelectorAll('.mv-totales td[data-el-field], .mv-totales [data-mv-sum-value]'); };
            var pinta = function (x) {
                var cur = codigo(), t = x.textContent || '';
                var v = parseFloat(t.replace(/[^0-9.\-]/g, ''));
                if (!cur || isNaN(v)) return;
                // D121: los decimales de presentación de esa divisa (con 0, el texto ya no trae punto y antes salían 2)
                var dec = D.moneyDecs(cur);
                var r; try { r = new Intl.NumberFormat(undefined, { style: 'currency', currency: cur, currencyDisplay: 'symbol', minimumFractionDigits: dec, maximumFractionDigits: dec }).format(v); } catch (e) { return; }
                if (r !== t) x.textContent = r;
            };
            var mo = new MutationObserver(function (ms) { ms.forEach(function (m) { var x = m.target.nodeType === 3 ? m.target.parentNode : m.target; if (x) pinta(x); }); });
            Array.prototype.forEach.call(celdas(), function (x) { pinta(x); mo.observe(x, { childList: true, characterData: true, subtree: true }); });
            var c = RU.control(campo);
            if (c) c.addEventListener('change', function () { Array.prototype.forEach.call(celdas(), pinta); });
        },
        // Decimales (D121; data-mv-decs del formulario): money y qty de presentación (V12-0A-001 y V12-0A-002), calc y
        // qty_calc de cálculo (FXCA001 y FXCA002), div los de cada divisa (divisa.decimales) y base la predeterminada
        decs: function () {
            if (D.__decs) return D.__decs;
            var o = null; try { o = JSON.parse((D.form && D.form.getAttribute('data-mv-decs')) || 'null'); } catch (e) { o = null; }
            var n = function (v, d) { v = Number(v); return isFinite(v) && v >= 0 ? v : d; };
            o = o || {};
            D.__decs = { money: n(o.money, 2), qty: n(o.qty, 2), calc: n(o.calc, 2), qty_calc: n(o.qty_calc, 2), div: o.div || {}, base: String(o.base || '').toUpperCase() };
            return D.__decs;
        },
        // Decimales de presentación de un importe en la divisa (código; vacío o la predeterminada: V12-0A-001)
        moneyDecs: function (cur) {
            var d = D.decs(); cur = String(cur == null ? D._decsCur() : cur).toUpperCase();
            if (cur && cur !== d.base && d.div[cur] != null && isFinite(Number(d.div[cur]))) return Number(d.div[cur]);
            return d.money;
        },
        // Texto de un importe que solo se lee: el valor calculado redondeado a los decimales de presentación
        fmtMoney: function (v, cur) {
            var dec = D.moneyDecs(cur), x = Number(v) || 0;
            return x.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec });
        },
        fmtQty: function (v) {
            var dec = D.decs().qty, x = Number(v) || 0;
            return x.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: dec });
        },
        _decsCur: function () {
            var campo = D.form && D.form.getAttribute('data-mv-decs-currency');
            if (!campo) return '';
            var c = RU.control(campo), it = RU.item(c), k = it && (it.codigo != null ? it.codigo : it.code);
            return k ? String(k).trim().toUpperCase() : '';
        },
        // Al cambiar la divisa del documento, los totales y las columnas de importes que solo se leen toman los decimales
        // de presentación de esa divisa (el valor no cambia: solo cómo se ve)
        _decsCurrency: function () {
            var campo = D.form && D.form.getAttribute('data-mv-decs-currency');
            if (!campo) return;
            var c = RU.control(campo);
            if (!c) return;
            var aplica = function () {
                var dec = D.moneyDecs(), fmt = '#,0' + (dec > 0 ? '.' + '0'.repeat(dec) : '');
                D.form.querySelectorAll('.mv-totales td[data-el-format]').forEach(function (td) { td.setAttribute('data-el-format', fmt); });
                D.form.querySelectorAll('.mv-totales [data-mv-sum]').forEach(function (td) { td.setAttribute('data-mv-sum', fmt); });
                D.form.querySelectorAll('edit-table').forEach(function (t) {
                    var cambio = false;
                    (t.Columns || []).forEach(function (cd) { if (cd && cd['data-mv-decs'] === 'money' && String(cd.decs) !== String(dec)) { cd.decs = String(dec); cambio = true; } });
                    if (cambio && typeof t.UpdateRow === 'function') (t.DataArray || []).forEach(function (r, i) { if (r) t.UpdateRow(i); });
                });
            };
            c.addEventListener('change', aplica);
            setTimeout(aplica, 0);
        },
        // Cierra los menús de la barra que estén abiertos y deja el foco en su botón; true si había alguno
        closeMenus: function () {
            var hubo = false;
            document.querySelectorAll('[data-mv-menu]').forEach(function (b) {
                var l = document.getElementById(b.getAttribute('data-mv-menu'));
                if (!l || l.hidden) return;
                l.hidden = true; b.setAttribute('aria-expanded', 'false'); b.focus(); hubo = true;
            });
            return hubo;
        },
        _tools: function () {
            // las opciones que se pueden usar: ni ocultas (hidden o por estilo) ni deshabilitadas
            var opciones = function (l) { return Array.prototype.filter.call(l.querySelectorAll('button'), function (x) { return !x.disabled && x.getClientRects().length > 0; }); };
            document.querySelectorAll('[data-mv-menu]').forEach(function (b) {
                var l = document.getElementById(b.getAttribute('data-mv-menu'));
                if (!l) return;
                var cerrar = function () { l.hidden = true; b.setAttribute('aria-expanded', 'false'); };
                b.addEventListener('click', function (ev) { ev.stopPropagation(); l.hidden = !l.hidden; b.setAttribute('aria-expanded', l.hidden ? 'false' : 'true'); if (!l.hidden) { var x = opciones(l)[0]; if (x) x.focus(); } });
                l.addEventListener('click', cerrar);
                l.addEventListener('keydown', function (ev) {
                    var bs = opciones(l);
                    var i = bs.indexOf(document.activeElement);
                    if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); cerrar(); b.focus(); }
                    else if (ev.key === 'ArrowDown') { ev.preventDefault(); if (bs.length) bs[(i + 1) % bs.length].focus(); }
                    else if (ev.key === 'ArrowUp') { ev.preventDefault(); if (bs.length) bs[(i - 1 + bs.length) % bs.length].focus(); }
                });
                document.addEventListener('click', function (ev) { if (!l.hidden && !l.contains(ev.target)) cerrar(); });
            });
        },

        // Para pruebas y otros módulos
        _request: request, _baseOf: baseOf
    };

    // ------------------------------------------------------------------ reglas de la pantalla (vista.json rules, D115)
    // Lo que una pantalla declara en vista.json (document.rules o form.rules), en inglés, y la vista ejecuta en cadena:
    //   {"field": "fentrega", "value": "fecha"}                      valor de un campo a partir de otros (una expresión)
    //   {"field": "agente", "value": "1", "by": "sys_pk", "new": true} solo al abrir un documento nuevo (una referencia, por su clave)
    //   {"field": "tipocambio", "value": "divisa.tcambio", "manual": "replace"}   también si ya se escribió a mano
    //   {"lines": {"almacen.sys_pk": "centro_consumo.ialmacen"}}     un campo de cada partida capturada
    //   {"field": "divisa", "readonly": "lines"}                     bloqueado mientras haya partidas
    //   V12Document.rules.keep = ['agente', …]   (desde la pantalla) un documento nuevo que ya trae esos campos de otro no los pisa al abrir
    //   {"field": "domicilio.ciudad", "from": "domicilio.estado",
    //    "options": {"source": "catbas.sel_ciudad", "filter": "estado", "value": "sys_pk", "text": "nombre"}}   lista en cascada
    // Qué depende de qué sale de la expresión (los nombres que usa) y de "on". Al abrir un documento nuevo corren todas,
    // en orden; después, cada una cuando cambia algo de lo que depende, y lo que cambia sigue la cadena. Lo escrito a mano
    // se respeta (salvo "manual": "replace"). Nombres: el de vista.json (cliente, divisa, fecha); «ref.campo» lee un campo
    // del registro elegido (input-key) o de la opción elegida (select, data-mv-options). Expresiones: números, 'texto',
    // nombres, + - * / ( ) y las funciones today(), addDays(fecha, días), coalesce(a, b, …) y round(x, decimales).
    // El default del DDM (element.client.js, al elegir una referencia) sigue siendo de element.client: no se repite aquí.
    var RU = {
        list: [], touched: {}, quiet: 0, lockers: [], keep: [],
        // free: {campo: función} que la pantalla pone antes de las reglas; si devuelve true, readonly "lines" no bloquea
        // ese campo (la divisa de una venta exportada, como antes)
        free: {},
        hoy: function () { var h = new Date(); return h.getFullYear() + '-' + String(h.getMonth() + 1).padStart(2, '0') + '-' + String(h.getDate()).padStart(2, '0'); },
        // Control de un nombre: input-key ik_<nombre>, [name=nombre], [name=nombre.sys_pk] o #id
        control: function (n) {
            var f = D.form; if (!f || !n) return null;
            if (n.charAt(0) === '#') return document.getElementById(n.slice(1));
            var ik = document.getElementById('ik_' + n.replace(/\./g, '_'));
            if (ik && ik.tagName === 'INPUT-KEY') return ik;
            return f.querySelector('[name="' + n + '"]:not([type=hidden])') || f.querySelector('[name="' + n + '.sys_pk"]') || f.querySelector('[name="' + n + '"]');
        },
        // El registro detrás del control: lo elegido en un input-key o la opción elegida de un select
        item: function (c) {
            if (!c) return null;
            if (c.tagName === 'INPUT-KEY') { var v = typeof c.getValue === 'function' ? c.getValue() : null; return v && typeof v === 'object' && Object.keys(v).length ? v : null; }
            if (c.tagName === 'SELECT') {
                var ops = []; try { ops = JSON.parse(c.getAttribute('data-mv-options') || '[]'); } catch (e) { ops = []; }
                var ks = ['sys_pk', 'value', 'id', 'serie', 'codigo'];
                for (var i = 0; i < ks.length; i++) { var o = ops.find(function (x) { return x && x[ks[i]] != null && String(x[ks[i]]) === String(c.value); }); if (o) return o; }
                return null;
            }
            return null;
        },
        value: function (c) {
            if (!c) return null;
            if (c.type === 'checkbox') return c.checked ? 1 : 0;
            if (c.tagName === 'INPUT-KEY') { var it = RU.item(c); return it ? it[(c.getAttribute('data-key') || 'codigo').toLowerCase()] : null; }
            return isEmpty(c.value) ? null : c.value;
        },
        // nombre (con puntos) → [clave del control, valor]
        resolve: function (name) {
            var ps = name.split('.');
            for (var i = ps.length; i >= 1; i--) {
                var k = ps.slice(0, i).join('.'), c = RU.control(k);
                if (!c) continue;
                if (i === ps.length) return [k, RU.value(c)];
                var x = RU.item(c);
                for (var j = i; j < ps.length && x != null; j++) x = isObject(x) ? x[ps[j]] : null;
                return [k, x === undefined ? null : x];
            }
            return [null, null];
        },
        // ---- expresiones
        parse: function (src) {
            var s = String(src), i = 0, t = [];
            while (i < s.length) {
                var ch = s[i];
                if (/\s/.test(ch)) { i++; continue; }
                var m = /^(\d+(\.\d+)?)/.exec(s.slice(i));
                if (m) { t.push({ k: 'n', v: Number(m[1]) }); i += m[1].length; continue; }
                m = /^([A-Za-z_][A-Za-z0-9_.]*)/.exec(s.slice(i));
                if (m) { t.push({ k: 'i', v: m[1] }); i += m[1].length; continue; }
                if (ch === "'") { var j = s.indexOf("'", i + 1); if (j < 0) throw new Error('falta una comilla en ' + s); t.push({ k: 's', v: s.slice(i + 1, j) }); i = j + 1; continue; }
                if ('+-*/(),'.indexOf(ch) >= 0) { t.push({ k: ch }); i++; continue; }
                throw new Error('no se entiende «' + ch + '» en ' + s);
            }
            var p = 0, deps = [];
            var peek = function () { return t[p] || { k: '' }; };
            var expr = function () { var a = term(); while (peek().k === '+' || peek().k === '-') { var op = t[p++].k; a = { op: op, a: a, b: term() }; } return a; };
            var term = function () { var a = fac(); while (peek().k === '*' || peek().k === '/') { var op = t[p++].k; a = { op: op, a: a, b: fac() }; } return a; };
            var fac = function () {
                var x = t[p++] || { k: '' };
                if (x.k === 'n' || x.k === 's') return { lit: x.v };
                if (x.k === '-') return { op: '-', a: { lit: 0 }, b: fac() };
                if (x.k === '(') { var e = expr(); if ((t[p++] || {}).k !== ')') throw new Error('falta ) en ' + s); return e; }
                if (x.k === 'i') {
                    if (peek().k === '(') {
                        p++; var args = [];
                        if (peek().k !== ')') { args.push(expr()); while (peek().k === ',') { p++; args.push(expr()); } }
                        if ((t[p++] || {}).k !== ')') throw new Error('falta ) en ' + s);
                        return { fn: x.v.toLowerCase(), args: args };
                    }
                    deps.push(x.v);
                    return { id: x.v };
                }
                throw new Error('expresión incompleta: ' + s);
            };
            var tree = expr();
            if (p < t.length) throw new Error('sobra texto en ' + s);
            return { tree: tree, deps: deps };
        },
        eval: function (n) {
            if ('lit' in n) return n.lit;
            if (n.id) return RU.resolve(n.id)[1];
            if (n.fn) {
                var a = n.args.map(RU.eval);
                switch (n.fn) {
                    case 'today': return RU.hoy();
                    case 'coalesce': for (var i = 0; i < a.length; i++) if (!isEmpty(a[i])) return a[i]; return null;
                    case 'round': if (isEmpty(a[0]) || isNaN(Number(a[0]))) return null; var f = Math.pow(10, Number(a[1] || 0)); return Math.round((Number(a[0]) + Number.EPSILON) * f) / f;
                    case 'adddays':
                        if (isEmpty(a[0])) return null;
                        var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(a[0])); if (!m) return null;
                        var d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + (Number(a[1]) || 0));
                        return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
                }
                throw new Error('función desconocida: ' + n.fn);
            }
            var x = RU.eval(n.a), y = RU.eval(n.b);
            if (isEmpty(x) || isEmpty(y)) return null;
            if (n.op === '+' && (isNaN(Number(x)) || isNaN(Number(y)))) return String(x) + String(y);
            x = Number(x); y = Number(y);
            return n.op === '+' ? x + y : n.op === '-' ? x - y : n.op === '*' ? x * y : (y === 0 ? null : x / y);
        },
        // ---- escribir
        editable: function (c) { return c && !c.disabled && !c.readOnly && c.getAttribute('disabled') !== 'true' && !c.hasAttribute('data-el-readonly'); },
        fire: function (c) {
            RU.quiet++;
            try { c.dispatchEvent(new Event('input', { bubbles: true })); c.dispatchEvent(new Event('change', { bubbles: true })); }
            finally { RU.quiet--; }
        },
        set: async function (r, c, v) {
            if (c.tagName === 'INPUT-KEY') {
                var key = (c.getAttribute('data-key') || 'codigo').toLowerCase();
                if (isObject(v)) { RU.quiet++; try { c.setValue(v); } finally { RU.quiet--; } return true; }
                if (isEmpty(v)) { var cur = RU.item(c); if (!cur) return false; RU.quiet++; try { c.setValue({}); } finally { RU.quiet--; } return true; }
                var it = RU.item(c);
                if (it && String(it[r.by || key]) === String(v)) return false;
                var src = String(c.getAttribute('data-source') || '').split('&f.')[0];
                if (!src) return false;
                var l = await request(src + '&f.' + encodeURIComponent(r.by || key) + '=' + encodeURIComponent(v) + '&size=1', 'GET');
                var x = (Array.isArray(l) ? l : []).find(function (o) { return String(o[r.by || key]) === String(v); });
                if (!x) return false;
                RU.quiet++; try { c.setValue(x); } finally { RU.quiet--; }
                return true;
            }
            if (c.tagName === 'SELECT') {
                var want = isObject(v) ? (v.sys_pk != null ? v.sys_pk : v.codigo) : v;
                if (isEmpty(want)) return false;
                var op = Array.prototype.find.call(c.options, function (o) { return String(o.value) === String(want); });
                if (!op) {
                    var ops = []; try { ops = JSON.parse(c.getAttribute('data-mv-options') || '[]'); } catch (e) { }
                    var hit = ops.find(function (o) { return o && Object.keys(o).some(function (k) { return !isObject(o[k]) && o[k] != null && String(o[k]).toLowerCase() === String(want).toLowerCase(); }); });
                    if (hit) op = Array.prototype.find.call(c.options, function (o) { return ['sys_pk', 'value', 'id', 'serie', 'codigo'].some(function (k) { return hit[k] != null && String(hit[k]) === o.value; }); });
                }
                if (!op || op.value === c.value) return false;
                c.value = op.value; RU.fire(c); return true;
            }
            if (c.type === 'checkbox') { var b = !!Number(v); if (c.checked === b) return false; c.checked = b; RU.fire(c); return true; }
            var s = v == null ? '' : String(v);
            if (c.type === 'date' && s.length > 10) s = s.slice(0, 10);
            if (String(c.value) === s) return false;
            c.value = s; RU.fire(c); return true;
        },
        // ---- correr
        apply: async function (r, depth) {
            if ((depth || 0) > 12) return;
            try {
                if (r.lines) return RU.applyLines(r);
                if (r.options) return await RU.applyOptions(r, depth);
                if (r.readonly) return RU.lock(r);
                var c = RU.control(r.field);
                // bloqueado por las partidas (readonly: "lines") no es lo mismo que bloqueado por el estado: la persona no
                // lo cambia, pero lo que trae una referencia sí entra (la divisa del proveedor o del cliente, como hoy)
                var porPartidas = c && c.hasAttribute('data-mv-locked') && !c.__mvBase;
                if (!c || (!RU.editable(c) && !porPartidas)) return;
                if (RU.touched[r.field] && r.manual !== 'replace') return;
                var v = r.__x ? RU.eval(r.__x.tree) : null;
                if (v === null && r.__x && !r.clear) return;   // falta un dato: no se toca
                if (await RU.set(r, c, v)) await RU.changed(r.field, (depth || 0) + 1);
            } catch (e) { console.error('V12Document.rules', r, e); }
        },
        applyLines: function (r) {
            var cap = D.capture; if (!cap || !cap.rows) return;
            var vals = {};
            Object.keys(r.lines).forEach(function (f) { var v = RU.eval(r.__lx[f].tree); if (v !== null) vals[f] = v; });
            if (!Object.keys(vals).length) return;
            cap.rows().forEach(function (row) { if (row && V12Capture.get(row, cap._c.o.codeField)) cap.setFields(row, vals); });
        },
        applyOptions: async function (r, depth) {
            var c = RU.control(r.field); if (!c || c.tagName !== 'SELECT') return;
            var o = r.options, padre = RU.resolve(r.from)[1];
            var seq = r.__seq = (r.__seq || 0) + 1;
            var l = [];
            if (!isEmpty(padre)) {
                // la página es ./_new/ o ./<id>/: el buscador va a la lista de la entidad (../), como los input-key
                l = await request('../?_view=buscar-' + encodeURIComponent(o.source) + '&size=' + (o.size || 500) + '&f.' + encodeURIComponent(o.filter) + '=' + encodeURIComponent(padre), 'GET');
                l = Array.isArray(l) ? l : [];
            }
            if (seq !== r.__seq) return;   // cambió otra vez mientras llegaba
            var vf = o.value || 'sys_pk', tf = o.text || 'nombre', keep = c.value;
            c.replaceChildren.apply(c, l.map(function (x) { return new Option(x[tf] == null ? '' : String(x[tf]), x[vf]); }));
            c.setAttribute('data-mv-options', JSON.stringify(l));
            if (l.some(function (x) { return String(x[vf]) === String(keep); })) c.value = keep;
            if (c.value !== keep) { RU.fire(c); await RU.changed(r.field, (depth || 0) + 1); }
        },
        lock: function (r) {
            var c = RU.control(r.field); if (!c) return;
            var hay = false, cap = D.capture;
            if (r.readonly === 'lines' && cap && cap.rows) hay = cap.rows().some(function (row) { return row && V12Capture.get(row, cap._c.o.codeField); });
            if (hay && typeof RU.free[r.field] === 'function' && RU.free[r.field]()) hay = false;
            // __mvBase: lo que dejó el motor (element.client.js decide disabled por estado y operación); al liberar se vuelve a eso
            var base = c.hasAttribute('data-mv-locked') ? !!c.__mvBase : c.disabled;
            if (hay) { c.__mvBase = base; c.disabled = true; c.setAttribute('data-mv-locked', ''); }
            else if (c.hasAttribute('data-mv-locked')) { c.disabled = base; c.removeAttribute('data-mv-locked'); }
        },
        changed: async function (key, depth) {
            for (var i = 0; i < RU.list.length; i++) {
                var r = RU.list[i];
                if (r.__deps.indexOf(key) >= 0 && r.field !== key) await RU.apply(r, depth);
            }
        },
        // clave del control de cada nombre que usa la regla
        keyOf: function (name) { var x = RU.resolve(name)[0]; if (x) return x; var ps = name.split('.'); return ps[0]; },
        // el control ya trae un valor (un registro elegido en un input-key, una opción, un texto)
        trae: function (n) {
            var c = RU.control(n); if (!c) return false;
            if (c.tagName === 'INPUT-KEY') return !!RU.item(c);
            return !isEmpty(c.value);
        },
        init: function (rules) {
            var nuevo = !Number(D.form.getAttribute('data-el-id') || 0);
            RU.list = (rules || []).map(function (r0) {
                var r = Object.assign({}, r0), deps = [];
                try {
                    if (r.value != null) { r.__x = RU.parse(r.value); deps = deps.concat(r.__x.deps); }
                    if (r.lines) { r.__lx = {}; Object.keys(r.lines).forEach(function (f) { r.__lx[f] = RU.parse(r.lines[f]); deps = deps.concat(r.__lx[f].deps); }); }
                    if (r.from) deps.push(r.from);
                } catch (e) { console.error('V12Document.rules: ' + e.message); }
                r.__deps = deps.concat(r.on || []).map(RU.keyOf);
                return r;
            });
            // lo que cambia la persona: marca lo escrito a mano y sigue la cadena
            var fromUser = function (ev) {
                if (RU.quiet) return;
                var el = ev.target; if (!el) return;
                var n = el.name ? el.name.replace(/\.sys_pk$/, '') : (el.id ? '#' + el.id : '');
                if (!n) return;
                RU.list.forEach(function (r) { if (r.field === n || r.field === el.name) RU.touched[r.field] = true; });
                if (ev.type === 'change') RU.changed(n, 0);
            };
            D.form.addEventListener('change', fromUser);
            D.form.addEventListener('input', function (ev) { if (RU.quiet) return; var el = ev.target; if (el && el.name) RU.list.forEach(function (r) { if (r.field === el.name) RU.touched[r.field] = true; }); });
            // input-key: change_event (elegir en el buscador o escribir el código)
            D.form.querySelectorAll('input-key[id^="ik_"]').forEach(function (ik) {
                var n = ik.id.slice(3).replace(/_/g, '.');
                var k = RU.keyOf(ik.id.slice(3));
                var prev = ik.change_event;
                var clave = function () { var it = RU.item(ik); return it ? JSON.stringify(it[(ik.getAttribute('data-key') || 'codigo').toLowerCase()]) : ''; };
                var ultimo = clave();
                ik.change_event = function (v) {
                    var r0 = typeof prev === 'function' ? prev(v) : undefined;
                    // el input-key vuelve a avisar al salir con el mismo registro: solo cuenta si cambió
                    var ahora = clave();
                    if (ahora === ultimo) return r0;
                    ultimo = ahora;
                    if (!RU.quiet) RU.list.forEach(function (r) { if (r.field === k || r.field === n) RU.touched[r.field] = true; });
                    setTimeout(function () { RU.changed(k, 0); }, 0);
                    return r0;
                };
            });
            // bloqueos por partidas: con cada cambio de la tabla
            var locks = RU.list.filter(function (r) { return r.readonly; });
            if (locks.length) {
                var again = function () { setTimeout(function () { locks.forEach(RU.lock); }, 0); };
                if (D.table) ['fieldupdated', 'rowdeleted', 'rowadded'].forEach(function (evn) {
                    var hook = function () {
                        if (!D.table.Events) return setTimeout(hook, 50);
                        var prev = D.table.Events[evn];
                        D.table.Events[evn] = function (e) { again(); if (typeof prev === 'function') return prev(e); };
                    };
                    hook();
                });
                D.form.addEventListener('change', again);
                D.form.addEventListener('focusin', again);
                // el motor recalcula disabled de los select en cada recálculo (gates) y avisa con el-recalc: lo que acaba de
                // poner es la base; el bloqueo se aplica encima, en el mismo momento
                D.form.addEventListener('el-recalc', function () {
                    locks.forEach(function (r) {
                        var c = RU.control(r.field);
                        if (c && c.hasAttribute('data-mv-locked')) { c.__mvBase = c.disabled; c.removeAttribute('data-mv-locked'); }
                        RU.lock(r);
                    });
                });
                again();
            }
            // al abrir: un documento nuevo corre todas en orden; uno guardado, solo los bloqueos y las listas en cascada
            (async function () {
                RU.ready = false;
                for (var i = 0; i < RU.list.length; i++) {
                    var r = RU.list[i];
                    // keep: lo que la pantalla ya trae de otro documento (exportar, ?src=) no lo pisa la primera corrida;
                    // después sigue la cadena como siempre. La pantalla lo pone antes de las reglas (V12Document.rules.keep)
                    if (nuevo && r.field && RU.keep.indexOf(r.field) >= 0 && !r.options && !r.readonly && RU.trae(r.field)) continue;
                    if (nuevo || r.options || r.readonly) {
                        if (r.options && !nuevo) { await RU.applyOptions(r, 0); continue; }
                        await RU.apply(r, 0);
                    }
                }
                RU.ready = true;
                document.dispatchEvent(new CustomEvent('v12rulesready'));
            })();
        }
    };
    D.rules = RU;

    // ------------------------------------------------------------------ lista

    var L = {
        table: null,
        init: function (o) {
            o = o || {};
            L.table = $(o.table);
            L.base = baseOf(global.location.pathname, false);
            KEEP.qs = o.keep || '';
            showNotice();
            if (L.table && o.cards) {
                var set = function () { if (L.table.isConnected) L.table.CardsMode = o.cards; };
                if (global.customElements && customElements.whenDefined) customElements.whenDefined('edit-table').then(set); else set();
            }
        },
        // Exportar la lista a CSV (botón de vista.json list.csv), con la fila de totales, como las listas de hoy
        csv: function (name) {
            var t = L.table;
            if (t && typeof t.downloadCSV === 'function') t.downloadCSV(name || 'lista.csv', { includeSummary: true });
        },
        current: function () {
            var t = L.table;
            var r = t && t.DataArray && typeof t.CurrentRowIndex === 'function' ? t.DataArray[t.CurrentRowIndex()] : null;
            return { item_id: r ? r.sys_pk : '', context: {} };
        }
    };

    // ------------------------------------------------------------------ operación (procesar, cancelar…)
    // Vista común operation.dk: cada opción es un formulario [data-mv-op-form]; al enviarlo manda en JSON sus campos con
    // name (los [data-mv-num] como número; los deshabilitados no) y sus data-mv-values a POST ./ (la operación sobre el
    // registro: /<lista>/<id>/<operación>/) y vuelve a la lista (o a data-mv-then, relativa a la lista). Si falla, el
    // mensaje va en #mv_error y el botón se vuelve a habilitar.
    var OP = {
        busy: false,
        data: function () {
            var c = $('mv_op');
            try { return JSON.parse((c && c.getAttribute('data-mv-data')) || '{}'); } catch (e) { return {}; }
        },
        init: function () {
            var c = $('mv_op');
            if (!c) return;
            var m = global.location.pathname.match(/^(.*\/)([^/]+)\/([^/]+)\/?$/);
            OP.base = m ? m[1] : baseOf(global.location.pathname, true);
            OP.then = (c.getAttribute('data-mv-then') || '').replace('{id}', m ? m[2] : '');      // {id}: el registro de la operación
            // Plegables: una abierta a la vez, también donde los <details> con el mismo name no se cierran solos
            var secs = document.querySelectorAll('#mv_op_opciones > details.mv-op-seccion');
            secs.forEach(function (sec) {
                sec.addEventListener('toggle', function () {
                    if (!sec.open) return;
                    secs.forEach(function (o) { if (o !== sec && o.open) o.open = false; });
                });
            });
            document.querySelectorAll('form[data-mv-op-form]').forEach(function (f) {
                f.addEventListener('submit', function (ev) { ev.preventDefault(); OP.submit(f, ev.submitter); });
            });
        },
        body: function (f) {
            var b = {};
            try { b = JSON.parse(f.getAttribute('data-mv-values') || '{}'); } catch (e) { b = {}; }
            Array.prototype.forEach.call(f.elements, function (el) {
                if (!el.name || el.disabled) return;
                if ((el.type === 'radio' || el.type === 'checkbox') && !el.checked) return;
                var v = el.value;
                if (el.hasAttribute('data-mv-num') && v !== '' && !isNaN(Number(v))) v = Number(v);
                b[el.name] = v;
            });
            return b;
        },
        submit: async function (f, btn) {
            if (OP.busy) return;
            if (typeof f.reportValidity === 'function' && !f.reportValidity()) { if (btn) btn.disabled = false; return; }
            OP.busy = true;
            if (btn) btn.disabled = true;
            D.clearError();
            try {
                // redirect: a dónde manda el controlador (la página de la que se llegó o la de un evento de V12); si no, la de siempre
                var res = await request('./', 'POST', OP.body(f), { follow: true });
                global.location.href = (res && res.redirect) || (OP.base + OP.then);
            } catch (e) {
                OP.busy = false;
                if (btn) btn.disabled = false;
                try { D.showError(e); } catch (x) { var box = $('mv_error'); if (box) { box.textContent = (e && e.message) || 'No se pudo completar la operación.'; box.hidden = false; } }
            }
        }
    };

    // ------------------------------------------------------------------ impresión del documento (Ctrl+P)
    // La hoja del documento (encabezado, notas, todas las partidas y totales) en vez de la pantalla, como las capturas de antes.
    // armar(): arma y devuelve el elemento con la hoja; se pone al imprimir y se quita al terminar. Si falla, sale la pantalla.
    D.printAs = function (armar) {
        var hoja = null, raiz = document.documentElement;
        var quita = function () { if (hoja) hoja.remove(); hoja = null; raiz.classList.remove('mv-hoja-impresa'); };
        global.addEventListener('beforeprint', function () {
            quita();
            try { if (D.table && D.table._f5AntesDeImprimir) D.table._f5AntesDeImprimir(); hoja = armar(); }
            catch (e) { hoja = null; if (global.console) console.error(e); }
            if (!hoja) return;
            hoja.querySelectorAll('.show-on-print').forEach(function (x) { x.classList.remove('show-on-print'); x.style.removeProperty('display'); });
            hoja.id = 'mv_hoja';
            document.body.appendChild(hoja);
            raiz.classList.add('mv-hoja-impresa');
        });
        global.addEventListener('afterprint', quita);
    };
    // JSON del servidor sin esperar: beforeprint no puede ser asíncrono
    D.readNow = function (url) {
        var x = new XMLHttpRequest();
        x.open('GET', url, false);
        x.setRequestHeader('Accept', 'application/json');
        x.send();
        if (x.status < 200 || x.status > 299) throw new Error('HTTP ' + x.status);
        return JSON.parse(x.responseText);
    };
    // Quita de la copia de una tabla las columnas que no se ven en la pantalla; siempre: campos que se dejan
    D.onlyVisible = function (copia, tabla, siempre) {
        var orig = tabla && tabla._shadow && tabla._shadow.getElementById(tabla.id);
        if (!copia || !orig) return;
        var fuera = [];
        Array.prototype.forEach.call(orig.querySelectorAll('thead tr:first-child > *'), function (h, i) {
            if (getComputedStyle(h).display === 'none' && (siempre || []).indexOf(h.getAttribute('field')) < 0) fuera.unshift(i);
        });
        if (fuera.length) copia.querySelectorAll('tr').forEach(function (tr) { fuera.forEach(function (i) { if (tr.children[i]) tr.children[i].remove(); }); });
    };

    global.V12Document = D;
    global.V12List = L;
    global.V12Operation = OP;
})(window);
