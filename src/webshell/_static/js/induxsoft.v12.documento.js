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

    var $ = function (id) { return document.getElementById(id); };
    var isEmpty = function (v) { return v === null || v === undefined || String(v).trim() === ''; };
    var isObject = function (v) { return v !== null && typeof v === 'object' && !Array.isArray(v); };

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

    // Petición JSON al enlace del elemento; devuelve data o lanza {code, message}
    async function request(url, method, body) {
        var r;
        try {
            r = await fetch(url, {
                method: method || 'GET', credentials: 'same-origin',
                // X-V12-View: la petición sale de una vista común (catalog.dkh la manda al elemento del DDM, no al model.dk de hoy)
                headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-V12-View': '1' },
                body: body ? JSON.stringify(body) : undefined
            });
        } catch (x) { throw { code: 0, message: 'No hay conexión con el servidor. Lo capturado sigue en la pantalla: inténtelo de nuevo.' }; }
        if (r.status === 204) return null;
        var t = await r.text(), j = null;
        try { j = JSON.parse(t); } catch (x) { /* no es JSON */ }
        if (j === null) throw { code: r.status, message: /perdido sesi/.test(t) ? 'La sesión terminó. Inicie sesión en otra pestaña y vuelva a intentarlo.' : 'El servidor no pudo completar la operación.' };
        if (j.ok === 0) throw j.error || { code: r.status, message: 'El servidor no pudo completar la operación.' };
        if (!r.ok) throw { code: r.status, message: j.message || (j.error && j.error.message) || 'El servidor no pudo completar la operación.' };
        return ('ok' in j) ? j.data : j;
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
            D.base = baseOf(global.location.pathname, true);
            if (o.lines) D.table = f.querySelector('edit-table[name="' + o.lines + '"]');
            var n = sessionStorage.getItem(NOTICE_KEY);
            if (n) { sessionStorage.removeItem(NOTICE_KEY); setTimeout(function () { toast(n); }, 50); }

            f.addEventListener('submit', function (ev) { ev.preventDefault(); D.save(); });
            // Cambios: controles, tablas (EdiTable dispara input/change en el host y sus eventos propios)
            var mark = function () { D.dirty = true; };
            f.addEventListener('input', mark);
            f.addEventListener('change', mark);
            f.querySelectorAll('edit-table').forEach(function (t) {
                t.addEventListener('keydown', function () { D.lastTableKey = Date.now(); }, true);
                var hook = function () {
                    if (!t.Events) return setTimeout(hook, 50);
                    ['fieldupdated', 'rowdeleted', 'rowadded'].forEach(function (ev) {
                        var prev = t.Events[ev];
                        t.Events[ev] = function (e) { D.dirty = true; if (typeof prev === 'function') return prev(e); };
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
                if (!D.dirty || D.busy) return;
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
                if (document.querySelector('.modal.show')) return;
                ev.preventDefault();
                D.exit();
            });
            // Botón Salir de la barra de V12
            document.querySelectorAll('#top_area a[href]').forEach(function (a) {
                if (!/salir|exit/i.test((a.title || '') + ' ' + (a.id || '') + ' ' + a.textContent)) return;
                a.addEventListener('click', function (ev) {
                    if (!D.dirty) return;
                    ev.preventDefault();
                    D.exit(a.href, a.target);
                });
            });

            D._tools();
            D._sums();
            var ready = function () { if (typeof D.hooks.ready === 'function') D.hooks.ready(D); };
            if (o.capture && D.table && global.V12Capture) {
                var cap = function () { D.capture = D.attachCapture(D.table, o.capture); ready(); };
                // element.client.js enlaza el formulario (form.__el) en DOMContentLoaded, registrado antes: esperarlo
                if (D.form.__el || document.readyState !== 'loading') cap(); else document.addEventListener('DOMContentLoaded', cap);
            } else if (document.readyState !== 'loading') ready(); else document.addEventListener('DOMContentLoaded', ready);
        },

        // Configuración de vista.json (document.capture) → V12Capture. Lo que llena al poner un producto sale de la
        // referencia declarada en el DDM (sus campos); el cálculo es el compute del DDM (element.client.js).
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
                onPendingChange: function (l) { D.form.classList.toggle('mv-pendientes', !!(l && l.length)); }
            };
            if (typeof D.hooks.capture === 'function') opts = D.hooks.capture(opts, D) || opts;
            return global.V12Capture.attach(t, opts);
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
                return null;
            };
            var clean = function (o) {
                var r = {};
                Object.keys(o).forEach(function (k) { if (k.indexOf('__') !== 0) r[k] = isObject(o[k]) ? ident(o[k]) : o[k]; });
                return r;
            };
            var doc = f.__el ? f.__el.readDoc() : Object.fromEntries(new FormData(f));
            var out = {};
            Object.keys(doc).forEach(function (k) { if (!Array.isArray(doc[k])) out[k] = doc[k]; });
            out = clean(out);
            Object.keys(out).forEach(function (k) { if (out[k] === null) out[k] = ''; });
            f.querySelectorAll('edit-table[name]').forEach(function (t) {
                var rows = (t.FormRows || t.DataArray || []).map(clean).filter(function (r) {
                    return Object.keys(r).some(function (k) { return k !== 'sys_pk' && k !== 'sys_guid' && k !== 'sys_recver' && !isEmpty(r[k]); });
                });
                out[t.getAttribute('name')] = rows;
            });
            return out;
        },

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
            if (box) { box.textContent = text; box.hidden = false; box.scrollIntoView({ block: 'nearest' }); }
            D.focusFor(raw);
            if (e && e.code === 212) D.explainDuplicate(raw, box);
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
                    Object.keys(o).forEach(function (k) {
                        if (isObject(o[k])) junta(o[k], n + 1);
                        else if (!(k.toLowerCase() in plano) && o[k] !== null && o[k] !== undefined) plano[k.toLowerCase()] = String(o[k]);
                    });
                })(j, 0);
                var hay = [], primero = null;
                D.form.querySelectorAll('input[name]:not([type=hidden]):not([type=checkbox]),textarea[name]').forEach(function (c) {
                    var v = String(c.value || '').trim(), k = c.name.split('.').pop().toLowerCase();
                    if (v === '' || !(k in plano) || plano[k].trim().toLowerCase() !== v.toLowerCase()) return;
                    var l = D.form.querySelector('label[for="' + c.id + '"]');
                    hay.push((l ? l.textContent.replace(/:\s*$/, '').trim() : c.name) + ' «' + v + '»');
                    if (!primero) primero = c;
                });
                if (!hay.length || box.hidden) return;
                box.textContent = 'Ya existe otro registro con ' + hay.join(' y ') + '.';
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
            var miss = Array.from(f.querySelectorAll('[required]')).find(function (c) { return c.matches('input,select,textarea') && isEmpty(c.value) && !c.readOnly && !(c.disabled && c.hasAttribute('data-uf')); });
            if (miss) {
                var req = D.requires.find(function (r) { return r.fields.indexOf(miss.name) >= 0; });
                var uf = D.ufLabel(miss);
                D.showError({ code: 210, message: uf ? 'Falta capturar \'' + uf + '\'' : (req ? req.message : 'Falta \'' + miss.name + '\'') });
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
            if (notice) sessionStorage.setItem(NOTICE_KEY, notice);
            D.dirty = false; D.busy = true;
            global.location.href = url;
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
            if (D.dirty && !(await ask('Hay cambios sin guardar. ¿Salir sin guardarlos?', { okText: 'Salir', cancelText: 'Seguir aquí' }))) return;
            D.go(D.url(then));
        },

        // extra: valores que el botón fija al guardar (p. ej. el estado); then: a dónde ir después ({id})
        save: async function (extra, then) {
            if (D.busy) return;
            D.clearError();
            if (!D.check()) return;
            var id = Number(D.form.getAttribute('data-el-id') || 0);
            D.setBusy(true);
            try {
                var body = Object.assign(D.read(), extra || {});
                if (typeof D.hooks.beforeSave === 'function') body = D.hooks.beforeSave(body, { id: id, extra: extra }) || body;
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

        remove: async function (id) {
            id = id || Number(D.form && D.form.getAttribute('data-el-id') || 0);
            if (!id || D.busy) return;
            D.busy = true;   // dos clics en Eliminar: una sola confirmación y un solo envío
            var o = D.form && D.form.__el ? (D.form.__el.meta.operations || {}).delete : null;
            var text = (o && o.confirm) || '¿Eliminar el registro?';
            if (!(await ask(text, { okText: 'Eliminar', cancelText: 'No', danger: true }))) { D.busy = false; return; }
            D.clearError();
            D.setBusy(true);
            try {
                await request(D.base + id + '/delete/', 'POST', {});
                D.go(D.base, NOTICES.remove);
            } catch (e) { D.setBusy(false); D.showError(e); }
        },

        exit: async function (url, target) {
            url = url || D.base;
            if (D.dirty && !(await ask('Hay cambios sin guardar. ¿Salir sin guardarlos?', { okText: 'Salir', cancelText: 'Seguir aquí' }))) return;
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
                Array.prototype.forEach.call(tbody.children, function (tr, k) { tr.classList.toggle('table-active', k === sel); if (k === sel) tr.scrollIntoView({ block: 'nearest' }); });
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
            inp.addEventListener('input', function () { clearTimeout(timer); timer = setTimeout(function () { load(inp.value.trim()); }, 250); });
            inp.addEventListener('keydown', function (ev) {
                if (ev.key === 'ArrowDown') { ev.preventDefault(); mark(sel + 1); }
                else if (ev.key === 'ArrowUp') { ev.preventDefault(); mark(sel - 1); }
                else if (ev.key === 'Enter') { ev.preventDefault(); if (sel >= 0) pick(sel); else load(inp.value.trim()); }
            });
            return D.dialog({
                title: o.title || 'Elegir', element: box, size: 'lg',
                buttons: [{ text: 'Cancelar', value: null }],
                onOpen: function (h) { handle = h; inp.focus(); load(inp.value.trim()); }
            });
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
            var handle = null;
            val.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); var p = plan(); if (p.error) err.textContent = p.error; else handle.close('ok'); } });
            var r = await D.dialog({
                title: 'Descuento global', element: box, size: 'sm',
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
        _tools: function () {
            document.querySelectorAll('[data-mv-menu]').forEach(function (b) {
                var l = document.getElementById(b.getAttribute('data-mv-menu'));
                if (!l) return;
                var cerrar = function () { l.hidden = true; b.setAttribute('aria-expanded', 'false'); };
                b.addEventListener('click', function (ev) { ev.stopPropagation(); l.hidden = !l.hidden; b.setAttribute('aria-expanded', l.hidden ? 'false' : 'true'); if (!l.hidden) { var x = l.querySelector('button:not([hidden]):not([disabled])'); if (x) x.focus(); } });
                l.addEventListener('click', cerrar);
                l.addEventListener('keydown', function (ev) {
                    var bs = Array.prototype.filter.call(l.querySelectorAll('button'), function (x) { return !x.hidden && !x.disabled; });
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

    // ------------------------------------------------------------------ lista

    var L = {
        table: null,
        init: function (o) {
            o = o || {};
            L.table = $(o.table);
            L.base = baseOf(global.location.pathname, false);
            var n = sessionStorage.getItem(NOTICE_KEY);
            if (n) { sessionStorage.removeItem(NOTICE_KEY); setTimeout(function () { toast(n); }, 50); }
            if (L.table && o.cards) {
                var set = function () { if (L.table.isConnected) L.table.CardsMode = o.cards; };
                if (global.customElements && customElements.whenDefined) customElements.whenDefined('edit-table').then(set); else set();
            }
        },
        current: function () {
            var t = L.table;
            var r = t && t.DataArray && typeof t.CurrentRowIndex === 'function' ? t.DataArray[t.CurrentRowIndex()] : null;
            return { item_id: r ? r.sys_pk : '', context: {} };
        }
    };

    global.V12Document = D;
    global.V12List = L;
})(window);
