/* Generado por tools/office-build.mjs desde src/office/js y src/office/css: no editar aquí. */
/* ===== src/office/js/00-core.js ===== */
/*!
 * InduxsoftOffice: interfaz de escritorio estilo Microsoft 365 para las apps de Induxsoft (AppDesk y navegador).
 * Contrato: docs/office/contrato-0.1.md. Sin dependencias; JS clásico (no módulo).
 *
 * Este archivo (00-core) define el espacio de nombres, utilidades, el registro de comandos, los contextos, los
 * atajos, los íconos, los menús emergentes, el tema y createApp. Las demás partes (cinta, shell, tablas) se
 * registran con InduxsoftOffice._module(nombre, orden, instalar) y reciben el objeto `api` interno.
 * Licencia: Apache 2.0 (la del repo). Los íconos: ver src/office/icons/LICENSE.
 */
(function ()
{
    'use strict';
    var VERSION = '1.1.0';
    var CONTRACT = '1.0';
    if (typeof window === 'undefined') return;
    var w = window, d = document;

    function cmpVer(a, b)
    {
        var x = String(a || '0').split(/[.-]/), y = String(b || '0').split(/[.-]/);
        for (var i = 0; i < 3; i++)
        {
            var p = parseInt(x[i], 10) || 0, q = parseInt(y[i], 10) || 0;
            if (p !== q) return p < q ? -1 : 1;
        }
        return 0;
    }
    var prev = w.InduxsoftOffice;
    if (prev && prev.version && cmpVer(prev.version, VERSION) > 0) return;

    // ------------------------------------------------------------------ utilidades
    /** h('div', {class, style:{}, dataset:{}, onclick}, hijos…) */
    function h(tag, attrs)
    {
        var el = d.createElement(tag);
        if (attrs) for (var k in attrs)
        {
            var v = attrs[k];
            if (v === undefined || v === null || v === false) continue;
            if (k === 'class') el.className = v;
            else if (k === 'style' && typeof v === 'object') for (var s in v) { if (s.indexOf('--') === 0) el.style.setProperty(s, v[s]); else el.style[s] = v[s]; }
            else if (k === 'dataset') for (var ds in v) el.dataset[ds] = v[ds];
            else if (k.indexOf('on') === 0 && typeof v === 'function') el.addEventListener(k.slice(2), v);
            else if (k === 'html') el.innerHTML = v;
            else if (k === 'text') el.textContent = v;
            else if (v === true) el.setAttribute(k, '');
            else el.setAttribute(k, v);
        }
        for (var i = 2; i < arguments.length; i++) append(el, arguments[i]);
        return el;
    }
    function append(el, c)
    {
        if (c === null || c === undefined || c === false) return;
        if (Array.isArray(c)) { c.forEach(function (x) { append(el, x); }); return; }
        el.append(c instanceof Node ? c : d.createTextNode(String(c)));
    }
    var uidN = 0;
    function uid(p) { uidN += 1; return (p || 'ox') + '-' + uidN; }
    function isFn(f) { return typeof f === 'function'; }
    /** Valor dinámico: booleano/valor o función(ctx). */
    function val(x, a, b) { if (isFn(x)) { try { return x(a, b); } catch (e) { console.error('[ox]', e); return undefined; } } return x; }
    function warn(msg) { console.warn('[ox] ' + msg); }

    /** Elemento con foco real, atravesando shadow roots. */
    function deepActive()
    {
        var a = d.activeElement, r;
        // edit-table usa shadow cerrado y lo guarda en _shadow: se cruza también para saber si se edita una celda.
        while (a && (r = a.shadowRoot || (a.localName === 'edit-table' ? a._shadow : null)) && r.activeElement) a = r.activeElement;
        return a;
    }
    function isTyping(el)
    {
        el = el || deepActive();
        if (!el) return false;
        if (el.isContentEditable) return true;
        var t = (el.tagName || '').toLowerCase();
        if (t === 'textarea' || t === 'select') return true;
        if (t === 'input')
        {
            var ty = (el.type || 'text').toLowerCase();
            return ['button', 'checkbox', 'radio', 'submit', 'reset', 'color', 'range', 'file', 'image'].indexOf(ty) < 0;
        }
        return false;
    }

    // ------------------------------------------------------------------ emisor de eventos
    function Emitter(host)
    {
        var map = {};
        this.on = function (n, fn) { (map[n] = map[n] || []).push(fn); var self = this; return function () { self.off(n, fn); }; };
        this.off = function (n, fn) { var l = map[n]; if (l) { var i = l.indexOf(fn); if (i >= 0) l.splice(i, 1); } };
        /** emit(n, detalle, cancelable) -> false si alguien llamó preventDefault. */
        this.emit = function (n, detail, cancelable)
        {
            var canceled = false;
            var ev = { type: n, detail: detail || {}, defaultPrevented: false, preventDefault: function () { if (cancelable) { canceled = true; ev.defaultPrevented = true; } } };
            for (var k in ev.detail) if (!(k in ev)) ev[k] = ev.detail[k];
            (map[n] || []).slice().forEach(function (fn) { try { fn(ev); } catch (e) { console.error('[ox] evento ' + n, e); } });
            if (host)
            {
                var ce = new CustomEvent('ox-' + n, { detail: detail || {}, bubbles: true, cancelable: !!cancelable });
                host.dispatchEvent(ce);
                if (ce.defaultPrevented) canceled = true;
            }
            return !canceled;
        };
    }

    // ------------------------------------------------------------------ atajos
    var KEY_ALIAS = {
        supr: 'Delete', del: 'Delete', delete: 'Delete', insert: 'Insert', ins: 'Insert', inicio: 'Home', home: 'Home',
        fin: 'End', end: 'End', 'repág': 'PageUp', repag: 'PageUp', pageup: 'PageUp', 'avpág': 'PageDown', avpag: 'PageDown',
        pagedown: 'PageDown', intro: 'Enter', enter: 'Enter', esc: 'Escape', escape: 'Escape', tab: 'Tab',
        espacio: 'Space', space: 'Space', ' ': 'Space', '↑': 'ArrowUp', up: 'ArrowUp', arrowup: 'ArrowUp', '↓': 'ArrowDown',
        down: 'ArrowDown', arrowdown: 'ArrowDown', '←': 'ArrowLeft', left: 'ArrowLeft', arrowleft: 'ArrowLeft', '→': 'ArrowRight',
        right: 'ArrowRight', arrowright: 'ArrowRight', retroceso: 'Backspace', backspace: 'Backspace', '+': 'Plus', plus: 'Plus',
        '-': 'Minus', minus: 'Minus', '/': 'Slash', slash: 'Slash'
    };
    /** 'Ctrl+Mayús+s' -> 'Ctrl+Shift+S' (forma canónica). */
    function normCombo(s)
    {
        if (!s) return '';
        var parts = String(s).split('+'), mods = { Ctrl: false, Shift: false, Alt: false }, key = '';
        // '+' como tecla: 'Ctrl++'
        if (/\+\+$/.test(s)) { parts = String(s).slice(0, -2).split('+'); parts.push('+'); }
        parts.forEach(function (p)
        {
            var t = p.trim(), lo = t.toLowerCase();
            if (!t && p !== ' ') return;
            if (lo === 'ctrl' || lo === 'control' || lo === 'cmd' || lo === 'meta') mods.Ctrl = true;
            else if (lo === 'shift' || lo === 'mayús' || lo === 'mayus') mods.Shift = true;
            else if (lo === 'alt') mods.Alt = true;
            else key = KEY_ALIAS[lo] || (t.length === 1 ? t.toUpperCase() : (/^f\d{1,2}$/i.test(t) ? t.toUpperCase() : t));
        });
        return (mods.Ctrl ? 'Ctrl+' : '') + (mods.Shift ? 'Shift+' : '') + (mods.Alt ? 'Alt+' : '') + key;
    }
    function comboOfEvent(e)
    {
        var k = e.key;
        if (k === 'Control' || k === 'Shift' || k === 'Alt' || k === 'Meta') return '';
        var key, shift = e.shiftKey;
        // Puntuación por la tecla producida (en teclado español «/» es Mayús+7): no cuenta Mayús.
        if (k === '/' || k === '+' || k === '-') { shift = false; key = k === '/' ? 'Slash' : (k === '+' ? 'Plus' : 'Minus'); }
        else if (e.code && /^Key[A-Z]$/.test(e.code)) key = e.code.slice(3);
        else if (e.code && /^Digit\d$/.test(e.code)) key = e.code.slice(5);
        else if (k === ' ') key = 'Space';
        else if (k === '+' || e.code === 'NumpadAdd') key = 'Plus';
        else if (k === '-' || e.code === 'NumpadSubtract') key = 'Minus';
        else if (k === '/' || e.code === 'NumpadDivide') key = 'Slash';
        else if (k && k.length === 1) key = k.toUpperCase();
        else key = k;
        return (e.ctrlKey || e.metaKey ? 'Ctrl+' : '') + (shift ? 'Shift+' : '') + (e.altKey ? 'Alt+' : '') + key;
    }
    // Atajos que en un campo de texto son del campo.
    var TEXT_COMBOS = ['Ctrl+C', 'Ctrl+V', 'Ctrl+X', 'Ctrl+Z', 'Ctrl+Y', 'Ctrl+A', 'Delete', 'Backspace', 'Home', 'End',
        'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Shift+Home', 'Shift+End', 'Ctrl+ArrowLeft', 'Ctrl+ArrowRight',
        'Shift+ArrowLeft', 'Shift+ArrowRight', 'Ctrl+Shift+ArrowLeft', 'Ctrl+Shift+ArrowRight', 'Enter', 'Space', 'Tab', 'Shift+Tab'];
    // Reservados por AppDesk (manual §5.6).
    var RESERVED = ['Alt+F4', 'Alt+Home', 'Alt+ArrowLeft', 'Alt+ArrowRight'];

    // ------------------------------------------------------------------ íconos
    var ICONS = {};          // nombre -> svg (texto)
    var ICON_URL = {};       // caché nombre -> url(data:…)
    function iconUrl(name)
    {
        if (!name) return '';
        if (/^url\(/.test(name)) return name;
        if (/^img\(/.test(name)) return 'url' + name.slice(3);   // imagen a color: ver esColor()
        if (ICON_URL[name]) return ICON_URL[name];
        var svg = ICONS[name];
        if (!svg) return '';
        if (svg.indexOf('xmlns') < 0) svg = svg.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
        ICON_URL[name] = 'url("data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg) + '")';
        return ICON_URL[name];
    }
    /** img(ruta): imagen con sus propios colores (PNG o SVG), sin máscara. */
    function esColor(name) { return /^img\(/.test(name || ''); }
    /** Ícono monocromo (máscara con currentColor), o a color con img(…). size: 16 | 20 | 24 | 32. */
    function icon(name, size, extra)
    {
        size = size || 16;
        var s = h('span', { class: ('ox-ico ox-ico-' + size + ' ' + (extra || '')).trim(), 'aria-hidden': 'true' });
        if (name)
        {
            var u = iconUrl(name);
            if (u) { s.style.setProperty('--ico', u); if (esColor(name)) s.classList.add('ox-ico-color'); }
            else { s.classList.add('ox-ico-missing'); if (!/^url\(/.test(name)) s.dataset.icon = name; }
        }
        return s;
    }
    var icons = {
        add: function (name, svg) { if (typeof name === 'object') { for (var k in name) icons.add(k, name[k]); return; } ICONS[name] = String(svg); delete ICON_URL[name]; },
        has: function (n) { return !!ICONS[n]; },
        names: function () { return Object.keys(ICONS).sort(); },
        svg: function (n) { return ICONS[n] || null; },
        url: iconUrl,
        isColor: esColor
    };

    // ------------------------------------------------------------------ flotantes y menús
    var openPopups = [];   // pila de { el, close }
    /** Coloca pop (fijo) junto a anchor (elemento o rect). place: 'below' | 'right' | 'point'. */
    function place(pop, anchor, o)
    {
        o = o || {};
        var r = anchor.getBoundingClientRect ? anchor.getBoundingClientRect() : { left: anchor.x, right: anchor.x, top: anchor.y, bottom: anchor.y, width: 0, height: 0 };
        pop.style.position = 'fixed';
        pop.style.visibility = 'hidden';
        pop.style.left = '0px'; pop.style.top = '0px';
        if (!pop.isConnected) (o.container || d.body).append(pop);
        var pr = pop.getBoundingClientRect(), vw = w.innerWidth, vh = w.innerHeight, gap = o.gap == null ? 2 : o.gap, left, top;
        if (o.place === 'right')
        {
            left = r.right - 2; top = r.top - 4;
            if (left + pr.width > vw - 4) left = r.left - pr.width + 2;
        }
        else
        {
            left = o.align === 'right' ? r.right - pr.width : r.left;
            top = (o.place === 'point' ? r.top : r.bottom + gap);
        }
        left = Math.max(4, Math.min(left, vw - pr.width - 4));
        if (top + pr.height > vh - 4) top = Math.max(4, (o.place === 'below' || !o.place ? r.top - pr.height - gap : vh - pr.height - 4));
        pop.style.left = Math.round(left) + 'px';
        pop.style.top = Math.round(top) + 'px';
        pop.style.visibility = '';
    }
    /** Cierra el flotante al hacer clic fuera o con Esc. Devuelve la función para quitar los escuchas. */
    function dismissOnOutside(el, close, except)
    {
        except = except || [];
        var onDown = function (e)
        {
            var path = e.composedPath ? e.composedPath() : [e.target];
            if (path.indexOf(el) >= 0 || except.some(function (x) { return x && path.indexOf(x) >= 0; })) return;
            // Los submenús y demás flotantes abiertos cuentan como «dentro».
            if (openPopups.some(function (p) { return p.el && path.indexOf(p.el) >= 0; })) return;
            close('outside');
        };
        var onKey = function (e) { if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); close('escape'); } };
        var onBlur = function () { close('blur'); };
        var t = setTimeout(function ()
        {
            d.addEventListener('pointerdown', onDown, true);
            d.addEventListener('keydown', onKey, true);
            w.addEventListener('blur', onBlur);
        }, 0);
        return function ()
        {
            clearTimeout(t);
            d.removeEventListener('pointerdown', onDown, true);
            d.removeEventListener('keydown', onKey, true);
            w.removeEventListener('blur', onBlur);
        };
    }
    function closeAllPopups() { while (openPopups.length) openPopups[openPopups.length - 1].close(); }

    // ------------------------------------------------------------------ createApp
    var MODULES = [];
    function defineModule(name, order, install) { MODULES = MODULES.filter(function (m) { return m.name !== name; }); MODULES.push({ name: name, order: order, install: install }); MODULES.sort(function (a, b) { return a.order - b.order; }); }

    var KNOWN = ['id', 'title', 'appMark', 'theme', 'density', 'accent', 'quickAccess', 'search', 'titleEnd', 'backstage',
        'ribbon', 'panes', 'documents', 'statusbar', 'commands', 'keymap', 'tables', 'corners', 'embedded'];

    function createApp(host, def)
    {
        if (!host) throw new Error('InduxsoftOffice.createApp: falta el elemento host');
        def = def || {};
        if (!def.id) throw new Error('InduxsoftOffice.createApp: falta def.id');
        Object.keys(def).forEach(function (k) { if (KNOWN.indexOf(k) < 0) warn('campo desconocido: ' + k); });

        var root = h('div', { class: 'ox-app', 'data-ox-app': def.id });
        var regions = {
            top: h('div', { class: 'ox-top' }),
            main: h('div', { class: 'ox-main' }),
            status: h('div', { class: 'ox-status-host' }),
            overlay: h('div', { class: 'ox-overlay-host' })
        };
        root.append(regions.top, regions.main, regions.status, regions.overlay);
        host.classList.add('ox-host');
        // Solo la cinta, dentro de una página que ya existe (contrato §21)
        if (def.embedded) { host.classList.add('is-embedded'); root.classList.add('is-embedded'); }
        if (def.corners === 'square') d.documentElement.setAttribute('data-ox-corners', 'square');
        host.append(root);

        var emitter = new Emitter(host);
        var app = { el: root, host: host, def: def, version: VERSION };
        app.on = function (n, fn) { return emitter.on(n, fn); };
        app.off = function (n, fn) { emitter.off(n, fn); };

        // ---------- almacenamiento ----------
        var store = {
            get: function (k, dflt) { try { var v = w.localStorage.getItem(def.id + '.ox.' + k); return v == null ? dflt : JSON.parse(v); } catch (e) { return dflt; } },
            set: function (k, v) { try { if (v === undefined) w.localStorage.removeItem(def.id + '.ox.' + k); else w.localStorage.setItem(def.id + '.ox.' + k, JSON.stringify(v)); } catch (e) { } }
        };

        // ---------- refresco agrupado ----------
        var updaters = [], pending = false, destroyed = false;
        function refreshNow()
        {
            pending = false;
            if (destroyed) return;
            updaters.slice().forEach(function (u) { try { u(); } catch (e) { console.error('[ox] refresco', e); } });
        }
        function invalidate() { if (pending) return; pending = true; queueMicrotask(refreshNow); }

        // ---------- contexto ----------
        var ctxFlags = {};
        var context = {
            set: function (n, v) { v = !!v; if (ctxFlags[n] === v) return; ctxFlags[n] = v; emitter.emit('contextchange', { name: n, value: v }); invalidate(); },
            get: function (n) { return !!ctxFlags[n]; },
            all: function () { var o = {}; for (var k in ctxFlags) o[k] = ctxFlags[k]; return o; }
        };
        app.context = context;

        // ---------- comandos ----------
        var registry = {};
        function baseCtx(extra)
        {
            var c = { app: app, source: 'api', control: null, table: app.tables ? app.tables.active : null, document: app.documents ? app.documents.active : null };
            if (extra) for (var k in extra) c[k] = extra[k];
            return c;
        }
        var commands = {
            register: function (id, cd)
            {
                if (id && typeof id === 'object') { for (var k in id) commands.register(k, id[k]); return; }
                if (!cd || !isFn(cd.run)) { warn('comando sin run: ' + id); cd = cd || {}; }
                registry[id] = cd;
                if (cd.shortcut) shortcuts.add(cd.shortcut, id, undefined, { whileTyping: cd.whileTyping, source: 'command' });
                invalidate();
            },
            unregister: function (id) { delete registry[id]; shortcuts.removeCommand(id); invalidate(); },
            get: function (id) { return registry[id] || null; },
            has: function (id) { return !!registry[id]; },
            list: function () { return Object.keys(registry); },
            state: function (id, arg, ctx)
            {
                var c = registry[id];
                if (!c) return { exists: false, enabled: false, checked: false, value: undefined };
                ctx = ctx || baseCtx();
                var en = c.enabled === undefined ? true : !!val(c.enabled, arg, ctx);
                var ch = c.checked === undefined ? false : !!val(c.checked, arg, ctx);
                var v = c.value === undefined ? undefined : val(c.value, ctx);
                return { exists: true, enabled: en, checked: ch, value: v };
            },
            run: function (id, arg, ctxExtra)
            {
                var c = registry[id];
                var ctx = baseCtx(ctxExtra);
                if (!c) { warn('comando sin registrar: ' + id); return Promise.resolve(undefined); }
                if (c.enabled !== undefined && !val(c.enabled, arg, ctx)) return Promise.resolve(undefined);
                if (!emitter.emit('command', { id: id, arg: arg, source: ctx.source }, true)) return Promise.resolve(undefined);
                var p;
                try { p = Promise.resolve(c.run(arg, ctx)); }
                catch (e) { p = Promise.reject(e); }
                return p.then(function (res)
                {
                    emitter.emit('commanddone', { id: id, arg: arg, result: res });
                    invalidate();
                    return res;
                }, function (err)
                {
                    console.error('[ox] comando ' + id, err);
                    emitter.emit('error', { id: id, error: err });
                    invalidate();
                    return undefined;
                });
            },
            invalidate: invalidate,
            /** Para los controles: texto, ícono y atajo por omisión del comando. */
            meta: function (id) { var c = registry[id]; return c ? { label: c.label, icon: c.icon, shortcut: c.shortcut, description: c.description } : {}; }
        };
        app.commands = commands;

        // ---------- atajos ----------
        var bindings = [];   // { combo, command, arg, when, whileTyping, source }
        var shortcuts = {
            add: function (combo, command, arg, o)
            {
                o = o || {};
                var c = normCombo(combo);
                if (!c) return;
                if (RESERVED.indexOf(c) >= 0) { warn('atajo reservado por AppDesk: ' + combo); return; }
                bindings.push({ combo: c, display: combo, command: command, arg: arg, when: o.when, whileTyping: !!o.whileTyping, source: o.source || 'keymap', scope: o.scope || null });
            },
            removeCommand: function (id) { bindings = bindings.filter(function (b) { return b.command !== id; }); },
            list: function ()
            {
                var seen = {}, out = [];
                bindings.forEach(function (b)
                {
                    var k = b.combo + '|' + b.command;
                    if (seen[k]) return; seen[k] = 1;
                    var m = commands.meta(b.command);
                    out.push({ combo: b.combo, display: b.display, command: b.command, label: m.label || b.command });
                });
                return out;
            },
            normalize: normCombo
        };
        var modalCheck = function () { return null; };   // la parte shell lo reemplaza: devuelve el diálogo modal abierto
        function onKeyDown(e)
        {
            if (destroyed || e.defaultPrevented) return;
            var combo = comboOfEvent(e);
            if (!combo) return;
            var modal = modalCheck();
            var typing = isTyping();
            for (var i = bindings.length - 1; i >= 0; i--)
            {
                var b = bindings[i];
                if (b.combo !== combo) continue;
                if (modal && b.scope !== modal) continue;
                if (!modal && b.scope) continue;
                if (typing && !b.whileTyping && TEXT_COMBOS.indexOf(combo) >= 0) continue;
                if (typing && !b.whileTyping && combo.length === 1) continue;
                if (b.when && !val(b.when, e)) continue;
                var st = commands.state(b.command, b.arg);
                if (!st.exists || !st.enabled) continue;
                e.preventDefault();
                e.stopPropagation();
                commands.run(b.command, b.arg, { source: 'shortcut' });
                return;
            }
            // Ctrl+A sin campo de texto ni tabla con el foco: en una app de escritorio no se selecciona toda la interfaz.
            if (combo === 'Ctrl+A' && !typing)
            {
                var fa = d.activeElement;
                if (!(fa && (fa.tagName === 'EDIT-TABLE' || (fa.closest && fa.closest('edit-table'))))) e.preventDefault();
            }
        }
        d.addEventListener('keydown', onKeyDown, true);   // captura: edit-table detiene la propagación de Ctrl+letra
        if (def.keymap) for (var km in def.keymap)
        {
            var kv = def.keymap[km];
            if (typeof kv === 'string') shortcuts.add(km, kv);
            else if (kv) shortcuts.add(km, kv.command, kv.arg, kv);
        }

        // ---------- menús (compartidos por la cinta, los menús contextuales y Archivo) ----------
        /**
         * openMenu(items, anchor, {place, align, ctx, onClose, keytips}) -> { el, close }
         * items: elementos de menú del contrato §4.3 ('-' = separador, {type:'header'}).
         */
        function openMenu(items, anchor, o)
        {
            o = o || {};
            var level = o.level || 0;
            if (!level) closeAllPopups();
            var list = val(items, baseCtx(o.ctx)) || [];
            var m = h('div', { class: 'ox-menu', role: 'menu', tabindex: '-1' });
            var entries = [];
            var sub = null;
            list.forEach(function (it)
            {
                if (it === '-' || (it && it.type === 'separator')) { m.append(h('div', { class: 'ox-menu-sep', role: 'separator' })); return; }
                if (!it) return;
                if (it.type === 'header') { m.append(h('div', { class: 'ox-menu-header' }, it.label)); return; }
                if (it.visible !== undefined && !val(it.visible, baseCtx(o.ctx))) return;
                var meta = it.command ? commands.meta(it.command) : {};
                var st = it.command ? commands.state(it.command, it.arg) : { exists: true, enabled: true, checked: false };
                var en = it.enabled !== undefined ? !!val(it.enabled, baseCtx(o.ctx)) : (it.command ? st.enabled : !!(it.items || it.run));
                var ch = it.checked !== undefined ? !!val(it.checked, baseCtx(o.ctx)) : st.checked;
                var label = it.label || meta.label || it.command;
                var ic = it.icon !== undefined ? it.icon : meta.icon;
                var sc = it.shortcut || meta.shortcut;
                var hasSub = !!(it.items);
                var b = h('button', {
                    class: 'ox-menu-item' + (ch ? ' is-checked' : '') + (it.description ? ' has-desc' : ''), type: 'button',
                    role: ch || it.checked !== undefined ? 'menuitemcheckbox' : 'menuitem', 'aria-checked': (ch || it.checked !== undefined) ? String(ch) : null,
                    'aria-haspopup': hasSub ? 'menu' : null, disabled: !en, 'data-ox-id': it.id || it.command || null, tabindex: '-1'
                },
                    h('span', { class: 'ox-menu-icon' }, ch && !ic ? icon('check', 16) : (ic ? icon(ic, it.description ? 32 : 16) : null)),
                    h('span', { class: 'ox-menu-text' }, h('span', { class: 'ox-menu-label' }, label), it.description ? h('span', { class: 'ox-menu-desc' }, it.description) : null),
                    sc ? h('span', { class: 'ox-menu-hint' }, sc) : null,
                    hasSub ? h('span', { class: 'ox-menu-sub', 'aria-hidden': 'true' }, icon('chev-der', 12)) : null);
                var openSub = function ()
                {
                    if (sub && sub.owner === b) return;
                    if (sub) sub.close();
                    sub = openMenu(it.items, b, { place: 'right', level: level + 1, ctx: o.ctx, parent: handle });
                    sub.owner = b;
                };
                b.addEventListener('click', function ()
                {
                    if (hasSub) { openSub(); sub && sub.focusFirst(); return; }
                    handle.closeAll();
                    if (it.command) commands.run(it.command, it.arg, { source: o.source || 'menu' });
                    else if (isFn(it.run)) it.run(it.arg);
                });
                b.addEventListener('pointerenter', function ()
                {
                    if (hasSub && en) openSub(); else if (sub) { sub.close(); sub = null; }
                    if (en) b.focus({ preventScroll: true });
                });
                if (it.keytip) b.dataset.keytip = it.keytip;
                entries.push({ el: b, it: it, en: en, hasSub: hasSub, open: openSub });
                m.append(b);
            });
            if (!entries.length) m.append(h('div', { class: 'ox-menu-empty' }, 'Sin opciones'));
            m.addEventListener('keydown', function (e)
            {
                var act = entries.filter(function (x) { return x.en; });
                var i = act.findIndex(function (x) { return x.el === d.activeElement; });
                if (e.key === 'ArrowDown') { e.preventDefault(); (act[(i + 1) % act.length] || {}).el && act[(i + 1) % act.length].el.focus(); }
                else if (e.key === 'ArrowUp') { e.preventDefault(); var j = i <= 0 ? act.length - 1 : i - 1; act[j] && act[j].el.focus(); }
                else if (e.key === 'Home') { e.preventDefault(); act[0] && act[0].el.focus(); }
                else if (e.key === 'End') { e.preventDefault(); act.length && act[act.length - 1].el.focus(); }
                else if (e.key === 'ArrowRight' && i >= 0 && act[i].hasSub) { e.preventDefault(); act[i].open(); sub && sub.focusFirst(); }
                else if ((e.key === 'ArrowLeft' || e.key === 'Escape') && level > 0) { e.preventDefault(); e.stopPropagation(); var own = handle.owner; handle.close(); own && own.focus(); }
                else if (e.key === 'Tab') { e.preventDefault(); handle.closeAll(); }
                else if (e.key.length === 1 && !e.ctrlKey && !e.altKey)
                {
                    // Letra: elemento con ese keytip, o el siguiente que empiece con esa letra.
                    var ch2 = e.key.toUpperCase();
                    var hit = act.find(function (x) { return (x.it.keytip || '').toUpperCase() === ch2; });
                    if (hit) { e.preventDefault(); hit.el.click(); return; }
                    var from = i + 1;
                    for (var n = 0; n < act.length; n++)
                    {
                        var x = act[(from + n) % act.length];
                        var lb = (x.el.querySelector('.ox-menu-label') || {}).textContent || '';
                        if (lb.charAt(0).toUpperCase() === ch2) { e.preventDefault(); x.el.focus(); break; }
                    }
                }
            });
            if (o.className) m.classList.add(o.className);
            place(m, anchor, { place: o.place || 'below', align: o.align, container: regions.overlay });
            if (anchor && anchor.classList) anchor.classList.add('is-open');
            var undo = level ? function () { } : dismissOnOutside(m, function () { handle.closeAll(); }, [anchor && anchor.nodeType ? anchor : null]);
            var closed = false;
            var handle = {
                el: m, level: level, owner: null,
                close: function ()
                {
                    if (closed) return; closed = true;
                    if (sub) sub.close();
                    undo(); m.remove();
                    if (anchor && anchor.classList) anchor.classList.remove('is-open');
                    var k = openPopups.indexOf(handle); if (k >= 0) openPopups.splice(k, 1);
                    if (o.onClose) o.onClose();
                },
                closeAll: function () { var p = handle; while (p.parent) p = p.parent; p.close(); },
                focusFirst: function () { var f = entries.find(function (x) { return x.en; }); if (f) f.el.focus(); else m.focus(); },
                parent: o.parent || null,
                entries: entries
            };
            openPopups.push(handle);
            if (o.focus !== false && !level) setTimeout(function () { if (!closed && o.focusFirst) handle.focusFirst(); else if (!closed) m.focus({ preventScroll: true }); }, 0);
            return handle;
        }

        // ---------- tema y densidad ----------
        var mql = w.matchMedia ? w.matchMedia('(prefers-color-scheme: dark)') : null;
        var coarse = w.matchMedia ? w.matchMedia('(pointer: coarse)') : null;
        var fine = w.matchMedia ? w.matchMedia('(any-pointer: fine)') : null;
        var themePref = store.get('theme', def.theme || 'auto');
        var densityPref = store.get('density', def.density || 'normal');
        var OFFICE_THEMES = {
            claro: {
                'color-scheme': 'light', bg: '#FFFFFF', fg: '#242424', 'muted-fg': '#616161', 'header-bg': '#FAFAFA', 'header-fg': '#424242',
                'header-border': '#E0E0E0', border: '#EBEBEB', 'row-alt-bg': '#FAFAFA', 'hover-bg': '#F5F5F5', 'sel-bg': '#0F6CBD', 'sel-fg': '#FFFFFF',
                'sel-bg-soft': '#EBF3FC', 'active-cell': '#0F6CBD', accent: '#0F6CBD', 'focus-ring': '#0F6CBD', 'input-border': '#D1D1D1',
                'menu-bg': '#FFFFFF', 'panel-bg': '#FAFAFA', radius: '4px'
            },
            oscuro: {
                'color-scheme': 'dark', bg: '#292929', fg: '#FFFFFF', 'muted-fg': '#ADADAD', 'header-bg': '#2E2E2E', 'header-fg': '#D6D6D6',
                'header-border': '#3D3D3D', border: '#383838', 'row-alt-bg': '#2E2E2E', 'hover-bg': '#333333', 'sel-bg': '#479EF5', 'sel-fg': '#0A0A0A',
                'sel-bg-soft': '#0E3A5E', 'active-cell': '#62ABF5', accent: '#479EF5', 'focus-ring': '#62ABF5', 'input-bg': '#1F1F1F', 'input-fg': '#FFFFFF',
                'input-border': '#5C5C5C', 'menu-bg': '#2E2E2E', 'panel-bg': '#2E2E2E', radius: '4px'
            }
        };
        var themesDefined = false;
        function effectiveTheme() { return themePref === 'auto' ? (mql && mql.matches ? 'oscuro' : 'claro') : (themePref === 'oscuro' ? 'oscuro' : 'claro'); }
        function effectiveDensity() { return densityPref === 'auto' ? ((coarse && coarse.matches && !(fine && fine.matches)) ? 'tactil' : 'normal') : (densityPref === 'tactil' ? 'tactil' : 'normal'); }
        function applyTheme(silent)
        {
            var ef = effectiveTheme(), dn = effectiveDensity(), html = d.documentElement;
            html.setAttribute('data-ox-theme', ef);
            html.setAttribute('data-ox-density', dn);
            if (!def.embedded) html.style.colorScheme = ef === 'oscuro' ? 'dark' : 'light';
            if (def.accent) root.style.setProperty('--ox-accent', def.accent);
            var T = w.InduxsoftTheme;
            if (T && T.define && T.set && !def.embedded)
            {
                try
                {
                    if (!themesDefined)
                    {
                        T.define('office-claro', OFFICE_THEMES.claro, { base: 'claro' });
                        T.define('office-oscuro', OFFICE_THEMES.oscuro, { base: 'oscuro' });
                        themesDefined = true;
                    }
                    T.set(ef === 'oscuro' ? 'office-oscuro' : 'office-claro');
                    if (T.setDensity) T.setDensity(dn === 'tactil' ? 'comoda' : 'normal');
                }
                catch (e) { console.error('[ox] InduxsoftTheme', e); }
            }
            context.set('touch', dn === 'tactil');
            if (!silent) emitter.emit('themechange', { theme: themePref, effective: ef, density: densityPref, effectiveDensity: dn });
            invalidate();
        }
        function onScheme() { if (themePref === 'auto' || densityPref === 'auto') applyTheme(); }
        if (mql && mql.addEventListener) mql.addEventListener('change', onScheme);
        if (coarse && coarse.addEventListener) coarse.addEventListener('change', onScheme);
        app.setTheme = function (t) { t = ['auto', 'claro', 'oscuro'].indexOf(t) >= 0 ? t : 'auto'; themePref = t; store.set('theme', t); applyTheme(); };
        app.setDensity = function (t) { t = ['auto', 'normal', 'tactil'].indexOf(t) >= 0 ? t : 'normal'; densityPref = t; store.set('density', t); applyTheme(); };
        Object.defineProperty(app, 'theme', { get: function () { return themePref; } });
        Object.defineProperty(app, 'effectiveTheme', { get: effectiveTheme });
        Object.defineProperty(app, 'density', { get: function () { return densityPref; } });
        commands.register('ox.theme', { label: 'Tema', icon: 'modo-oscuro', run: function (a) { app.setTheme(a); }, checked: function (a) { return a === themePref; } });
        commands.register('ox.density', { label: 'Modo táctil', icon: 'tactil', run: function (a) { app.setDensity(a === undefined ? (effectiveDensity() === 'tactil' ? 'normal' : 'tactil') : a); }, checked: function (a) { return a === undefined ? effectiveDensity() === 'tactil' : a === densityPref; } });

        // ---------- regiones de foco (F6) ----------
        var focusRegions = [];   // { name, el: () => elemento, focus: () => void }
        function cycleRegions(back)
        {
            var list = focusRegions.filter(function (r) { var el = r.el(); return el && el.isConnected && el.offsetParent !== null; });
            if (!list.length) return;
            var a = deepActive();
            var i = list.findIndex(function (r) { var el = r.el(); return el.contains(a) || (a && a.getRootNode && a.getRootNode().host && el.contains(a.getRootNode().host)); });
            var j = back ? (i <= 0 ? list.length - 1 : i - 1) : (i + 1) % list.length;
            var r = list[j];
            if (r.focus) r.focus(); else focusFirstIn(r.el());
        }
        function focusFirstIn(el)
        {
            var f = el.querySelector('[tabindex="0"], button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"]), edit-table');
            if (f) f.focus(); else { if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '-1'); el.focus(); }
        }
        commands.register('ox.focus.next', { label: 'Siguiente región', shortcut: 'F6', whileTyping: true, run: function () { cycleRegions(false); } });
        commands.register('ox.focus.prev', { label: 'Región anterior', shortcut: 'Shift+F6', whileTyping: true, run: function () { cycleRegions(true); } });

        // ---------- refresco automático ----------
        function onFocusIn() { invalidate(); }
        function onSel() { invalidate(); }
        d.addEventListener('focusin', onFocusIn);
        d.addEventListener('selectionchange', onSel);

        // ---------- API interna para las partes ----------
        var api = {
            h: h, icon: icon, uid: uid, val: val, isFn: isFn, warn: warn, deepActive: deepActive, isTyping: isTyping,
            emit: function (n, dt, c) { return emitter.emit(n, dt, c); },
            regions: regions, store: store, def: def,
            onRefresh: function (fn) { updaters.push(fn); return function () { var i = updaters.indexOf(fn); if (i >= 0) updaters.splice(i, 1); }; },
            invalidate: invalidate,
            shortcuts: shortcuts,
            setModalCheck: function (fn) { modalCheck = fn; },
            place: place, dismissOnOutside: dismissOnOutside, openMenu: openMenu, closeAllPopups: closeAllPopups,
            registerPopup: function (hd) { openPopups.push(hd); return function () { var k = openPopups.indexOf(hd); if (k >= 0) openPopups.splice(k, 1); }; },
            addFocusRegion: function (r) { focusRegions.push(r); focusRegions.sort(function (a, b) { return (a.order || 0) - (b.order || 0); }); },
            focusFirstIn: focusFirstIn,
            ctx: baseCtx,
            normCombo: normCombo,
            cleanup: [],
            // Tipos de elemento de la barra de estado que aportan otras partes (p. ej. 'table-summary' de tables):
            // statusTypes[tipo] = function (el, item, app, api) { return { update: function () {…} } | void }.
            statusTypes: {},
            // ready(fn): fn corre después de instalar todas las partes y registrar def.commands.
            ready: function (fn) { readyFns.push(fn); }
        };
        var readyFns = [];
        app.shortcuts = { list: shortcuts.list };
        app.contextMenu = function (where, items, o)
        {
            var anchor = where && where.clientX !== undefined ? { x: where.clientX, y: where.clientY } : where;
            if (where && where.preventDefault) where.preventDefault();
            return openMenu(items, anchor, Object.assign({ place: 'point', source: 'context', focusFirst: true }, o || {}));
        };
        app.invalidate = invalidate;
        app.destroy = function ()
        {
            destroyed = true;
            closeAllPopups();
            d.removeEventListener('keydown', onKeyDown, true);
            d.removeEventListener('focusin', onFocusIn);
            d.removeEventListener('selectionchange', onSel);
            if (mql && mql.removeEventListener) mql.removeEventListener('change', onScheme);
            if (coarse && coarse.removeEventListener) coarse.removeEventListener('change', onScheme);
            api.cleanup.forEach(function (f) { try { f(); } catch (e) { } });
            root.remove();
            host.classList.remove('ox-host', 'is-embedded');
        };

        // ---------- partes ----------
        applyTheme(true);
        MODULES.forEach(function (m)
        {
            try { m.install(app, def, api); }
            catch (e) { console.error('[ox] parte ' + m.name, e); }
        });
        if (def.commands) commands.register(def.commands);
        readyFns.forEach(function (f) { try { f(); } catch (e) { console.error('[ox] ready', e); } });
        invalidate();   // en microtask: las funciones de la app pueden usar `app` ya asignado
        return app;
    }

    var NS = {
        version: VERSION,
        contract: CONTRACT,
        createApp: createApp,
        icon: icon,
        icons: icons,
        h: h,
        normalizeShortcut: normCombo,
        _module: defineModule,
        _util: { h: h, icon: icon, uid: uid, val: val, place: place, dismissOnOutside: dismissOnOutside, deepActive: deepActive, isTyping: isTyping, comboOfEvent: comboOfEvent }
    };
    w.InduxsoftOffice = NS;
})();

/* ===== src/office/js/10-icons.js ===== */
/* Generado por tools/office-icons.mjs: no editar. Íconos basados en Fluent UI System Icons (MIT, Microsoft); ver src/office/icons/LICENSE. */
(function () {
    'use strict';
    if (!window.InduxsoftOffice) return;
    InduxsoftOffice.icons.add({
        "abrir": "<svg viewBox=\"0 0 20 20\"><path d=\"M3 5.5v6.6l1.5-2.6A3 3 0 0 1 7.1 8H15v-.5c0-.83-.67-1.5-1.5-1.5h-4a.5.5 0 0 1-.35-.15l-1.71-1.7A.5.5 0 0 0 7.09 4H4.5C3.67 4 3 4.67 3 5.5m1.28 10.48.22.02h9.4a2 2 0 0 0 1.73-1l2.17-3.75A1.5 1.5 0 0 0 16.5 9H7.1a2 2 0 0 0-1.73 1L3.2 13.75a1.5 1.5 0 0 0 1.08 2.23M2 14.46V5.5A2.5 2.5 0 0 1 4.5 3h2.59c.4 0 .78.16 1.06.44L9.7 5h3.79A2.5 2.5 0 0 1 16 7.5V8h.5a2.5 2.5 0 0 1 2.16 3.75L16.5 15.5a3 3 0 0 1-2.6 1.5H4.5a2.5 2.5 0 0 1-1.62-.6A2.5 2.5 0 0 1 2 14.46\"/></svg>",
        "acoplar": "<svg viewBox=\"0 0 20 20\"><path d=\"M3 4c-.83 0-1.5.67-1.5 1.5v2C1.5 8.33 2.17 9 3 9h2c.83 0 1.5-.67 1.5-1.5v-2C6.5 4.67 5.83 4 5 4zm-.5 1.5c0-.28.22-.5.5-.5h2c.28 0 .5.22.5.5v2A.5.5 0 0 1 5 8H3a.5.5 0 0 1-.5-.5zM3 10c-.83 0-1.5.67-1.5 1.5v2c0 .83.67 1.5 1.5 1.5h2c.83 0 1.5-.67 1.5-1.5v-2c0-.83-.67-1.5-1.5-1.5zm-.5 1.5c0-.28.22-.5.5-.5h2c.28 0 .5.22.5.5v2a.5.5 0 0 1-.5.5H3a.5.5 0 0 1-.5-.5zm5-6C7.5 4.67 8.17 4 9 4h2c.83 0 1.5.67 1.5 1.5v2c0 .83-.67 1.5-1.5 1.5H9a1.5 1.5 0 0 1-1.5-1.5zM9 5a.5.5 0 0 0-.5.5v2c0 .28.22.5.5.5h2a.5.5 0 0 0 .5-.5v-2A.5.5 0 0 0 11 5zm0 5c-.83 0-1.5.67-1.5 1.5v2c0 .83.67 1.5 1.5 1.5h2c.83 0 1.5-.67 1.5-1.5v-2c0-.83-.67-1.5-1.5-1.5zm-.5 1.5c0-.28.22-.5.5-.5h2c.28 0 .5.22.5.5v2a.5.5 0 0 1-.5.5H9a.5.5 0 0 1-.5-.5zm5-6c0-.83.67-1.5 1.5-1.5h2c.83 0 1.5.67 1.5 1.5v2c0 .83-.67 1.5-1.5 1.5h-2a1.5 1.5 0 0 1-1.5-1.5zM15 5a.5.5 0 0 0-.5.5v2c0 .28.22.5.5.5h2a.5.5 0 0 0 .5-.5v-2A.5.5 0 0 0 17 5zm0 5c-.83 0-1.5.67-1.5 1.5v2c0 .83.67 1.5 1.5 1.5h2c.83 0 1.5-.67 1.5-1.5v-2c0-.83-.67-1.5-1.5-1.5zm-.5 1.5c0-.28.22-.5.5-.5h2c.28 0 .5.22.5.5v2a.5.5 0 0 1-.5.5h-2a.5.5 0 0 1-.5-.5z\"/></svg>",
        "actualizar": "<svg viewBox=\"0 0 20 20\"><path d=\"M4 10a6 6 0 0 1 10.47-4H12.5a.5.5 0 0 0 0 1h3a.5.5 0 0 0 .5-.5v-3a.5.5 0 0 0-1 0v1.6a7 7 0 1 0 1.98 4.36.5.5 0 1 0-1 .08L16 10a6 6 0 0 1-12 0\"/></svg>",
        "advertencia": "<svg viewBox=\"0 0 20 20\"><path d=\"M7.37 3.56a3 3 0 0 1 5.26 0l5.5 10A3 3 0 0 1 15.5 18h-11a3 3 0 0 1-2.63-4.44zm4.38.48a2 2 0 0 0-3.5 0l-5.5 10A2 2 0 0 0 4.5 17h11a2 2 0 0 0 1.75-2.96zM10 12.75a.75.75 0 1 1 0 1.5.75.75 0 0 1 0-1.5m0-6.25c.28 0 .5.22.5.5v4a.5.5 0 0 1-1 0V7c0-.28.22-.5.5-.5\"/></svg>",
        "agregar": "<svg viewBox=\"0 0 20 20\"><path d=\"M10 2.5c.28 0 .5.22.5.5v6.5H17a.5.5 0 0 1 0 1h-6.5V17a.5.5 0 0 1-1 0v-6.5H3a.5.5 0 0 1 0-1h6.5V3c0-.28.22-.5.5-.5\"/></svg>",
        "agrupar": "<svg viewBox=\"0 0 20 20\"><path d=\"M7 4.5q0 .26-.05.5H10a1 1 0 0 1 1 1v2h-1a2 2 0 0 0-2 2v1H6a1 1 0 0 1-1-1V6.95a3 3 0 0 1-1 0V10c0 1.1.9 2 2 2h2v2c0 1.1.9 2 2 2h3.05a3 3 0 0 1 0-1H10a1 1 0 0 1-1-1v-2h1a2 2 0 0 0 2-2V9h2a1 1 0 0 1 1 1v3.05a3 3 0 0 1 1 0V10a2 2 0 0 0-2-2h-2V6a2 2 0 0 0-2-2H6.95q.05.24.05.5M11 9v1a1 1 0 0 1-1 1H9v-1a1 1 0 0 1 1-1zM6 4.5a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0m11 11a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0m0-11a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0m-11 11a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0\"/></svg>",
        "alin-centro": "<svg viewBox=\"0 0 20 20\"><path d=\"M4 4.5c0-.28.22-.5.5-.5h11a.5.5 0 0 1 0 1h-11a.5.5 0 0 1-.5-.5m-2 5c0-.28.22-.5.5-.5h15a.5.5 0 0 1 0 1h-15a.5.5 0 0 1-.5-.5M6.5 14a.5.5 0 0 0 0 1h7a.5.5 0 0 0 0-1z\"/></svg>",
        "alin-der": "<svg viewBox=\"0 0 20 20\"><path d=\"M6 4.5c0-.28.22-.5.5-.5h11a.5.5 0 0 1 0 1h-11a.5.5 0 0 1-.5-.5m-4 5c0-.28.22-.5.5-.5h15a.5.5 0 0 1 0 1h-15a.5.5 0 0 1-.5-.5M9.5 14a.5.5 0 0 0 0 1h8a.5.5 0 0 0 0-1z\"/></svg>",
        "alin-izq": "<svg viewBox=\"0 0 20 20\"><path d=\"M2 4.5c0-.28.22-.5.5-.5h11a.5.5 0 0 1 0 1h-11a.5.5 0 0 1-.5-.5m0 5c0-.28.22-.5.5-.5h15a.5.5 0 0 1 0 1h-15a.5.5 0 0 1-.5-.5m.5 4.5a.5.5 0 0 0 0 1h9a.5.5 0 0 0 0-1z\"/></svg>",
        "alin-just": "<svg viewBox=\"0 0 20 20\"><path d=\"M2 4.5c0-.28.22-.5.5-.5h15a.5.5 0 0 1 0 1h-15a.5.5 0 0 1-.5-.5m0 5c0-.28.22-.5.5-.5h15a.5.5 0 0 1 0 1h-15a.5.5 0 0 1-.5-.5m.5 4.5a.5.5 0 0 0 0 1h15a.5.5 0 0 0 0-1z\"/></svg>",
        "aplicaciones": "<svg viewBox=\"0 0 20 20\"><path d=\"M2 3.5C2 2.67 2.67 2 3.5 2h1C5.33 2 6 2.67 6 3.5v1C6 5.33 5.33 6 4.5 6h-1A1.5 1.5 0 0 1 2 4.5zM3.5 3a.5.5 0 0 0-.5.5v1c0 .28.22.5.5.5h1a.5.5 0 0 0 .5-.5v-1a.5.5 0 0 0-.5-.5zM2 9.5C2 8.67 2.67 8 3.5 8h1C5.33 8 6 8.67 6 9.5v1c0 .83-.67 1.5-1.5 1.5h-1A1.5 1.5 0 0 1 2 10.5zM3.5 9a.5.5 0 0 0-.5.5v1c0 .28.22.5.5.5h1a.5.5 0 0 0 .5-.5v-1a.5.5 0 0 0-.5-.5zM2 15.5c0-.83.67-1.5 1.5-1.5h1c.83 0 1.5.67 1.5 1.5v1c0 .83-.67 1.5-1.5 1.5h-1A1.5 1.5 0 0 1 2 16.5zm1.5-.5a.5.5 0 0 0-.5.5v1c0 .28.22.5.5.5h1a.5.5 0 0 0 .5-.5v-1a.5.5 0 0 0-.5-.5zM8 4.5c0-.28.22-.5.5-.5h9a.5.5 0 0 1 0 1h-9a.5.5 0 0 1-.5-.5m0 6c0-.28.22-.5.5-.5h9a.5.5 0 0 1 0 1h-9a.5.5 0 0 1-.5-.5m0 6c0-.28.22-.5.5-.5h9a.5.5 0 0 1 0 1h-9a.5.5 0 0 1-.5-.5\"/></svg>",
        "archivo-nuevo": "<svg viewBox=\"0 0 20 20\"><path d=\"M6 2a2 2 0 0 0-2 2v5.2q.49-.13 1-.18V4a1 1 0 0 1 1-1h4v3.5c0 .83.67 1.5 1.5 1.5H15v8a1 1 0 0 1-1 1h-3.6q-.27.54-.66 1H14a2 2 0 0 0 2-2V7.41c0-.4-.16-.78-.44-1.06l-3.91-3.91A1.5 1.5 0 0 0 10.59 2zm8.8 5h-3.3a.5.5 0 0 1-.5-.5V3.2zM10 14.5a4.5 4.5 0 1 1-9 0 4.5 4.5 0 0 1 9 0m-4-2a.5.5 0 0 0-1 0V14H3.5a.5.5 0 0 0 0 1H5v1.5a.5.5 0 0 0 1 0V15h1.5a.5.5 0 0 0 0-1H6z\"/></svg>",
        "atras": "<svg viewBox=\"0 0 20 20\"><path d=\"M9.16 16.87a.5.5 0 1 0 .67-.74L3.67 10.5H17.5a.5.5 0 0 0 0-1H3.67l6.16-5.63a.5.5 0 0 0-.67-.74L2.24 9.44a.75.75 0 0 0 0 1.11z\"/></svg>",
        "ayuda": "<svg viewBox=\"0 0 20 20\"><path d=\"M10 2a8 8 0 1 1 0 16 8 8 0 0 1 0-16m0 1a7 7 0 1 0 0 14 7 7 0 0 0 0-14m0 10.5a.75.75 0 1 1 0 1.5.75.75 0 0 1 0-1.5m0-8a2.5 2.5 0 0 1 1.65 4.38l-.15.12-.22.17-.09.07-.16.15c-.33.36-.53.85-.53 1.61a.5.5 0 0 1-1 0 3.2 3.2 0 0 1 1.16-2.62l.25-.19.12-.1A1.5 1.5 0 0 0 10 6.5c-.83 0-1.5.67-1.5 1.5a.5.5 0 0 1-1 0A2.5 2.5 0 0 1 10 5.5\"/></svg>",
        "balanza": "<svg viewBox=\"0 0 20 20\"><path d=\"M5 3a2 2 0 0 0-2 2v10a2 2 0 1 0 4 0V5a2 2 0 0 0-2-2M4 5a1 1 0 0 1 2 0v10a1 1 0 1 1-2 0zm4 3a2 2 0 1 1 4 0v7a2 2 0 1 1-4 0zm2-1a1 1 0 0 0-1 1v7a1 1 0 1 0 2 0V8a1 1 0 0 0-1-1m3 4a2 2 0 1 1 4 0v4a2 2 0 1 1-4 0zm2-1a1 1 0 0 0-1 1v4a1 1 0 1 0 2 0v-4a1 1 0 0 0-1-1\"/></svg>",
        "banco": "<svg viewBox=\"0 0 20 20\"><path d=\"M10 5.87a.83.83 0 1 0 0-1.66.83.83 0 0 0 0 1.66m6 7.47V8h.1a.92.92 0 0 0 .52-1.67l-5.85-4.15a1.3 1.3 0 0 0-1.54 0L3.38 6.33A.92.92 0 0 0 3.9 8H4v5.34c-.6.38-1 1.06-1 1.83v1.33c0 .28.22.5.5.5h13a.5.5 0 0 0 .5-.5v-1.33c0-.77-.4-1.45-1-1.83M9.8 3a.3.3 0 0 1 .4 0l5.63 4H4.17zM15 8v5h-2V8zM5 13V8h2v5H5m.17 1h9.66c.65 0 1.17.52 1.17 1.17V16H4v-.83c0-.65.52-1.17 1.17-1.17m4.33-1H8V8h1.5zm1 0V8H12v5z\"/></svg>",
        "base-datos": "<svg viewBox=\"0 0 20 20\"><path d=\"M4 5c0-1 .88-1.76 1.9-2.22C6.98 2.28 8.43 2 10 2s3.02.29 4.1.78C15.12 3.24 16 3.99 16 5v10c0 1-.88 1.76-1.9 2.22-1.08.5-2.53.78-4.1.78s-3.02-.29-4.1-.78C4.88 16.76 4 16.01 4 15zm1 0c0 .37.36.88 1.32 1.31.91.42 2.22.69 3.68.69s2.77-.27 3.68-.69C14.64 5.88 15 5.37 15 5s-.36-.88-1.32-1.31A9 9 0 0 0 10 3c-1.46 0-2.77.27-3.68.69C5.36 4.12 5 4.63 5 5m10 1.7q-.41.3-.9.52c-1.08.5-2.53.78-4.1.78s-3.02-.29-4.1-.78A5 5 0 0 1 5 6.7V15c0 .37.36.88 1.32 1.31.91.42 2.22.69 3.68.69s2.77-.27 3.68-.69c.96-.43 1.32-.94 1.32-1.31z\"/></svg>",
        "bordes": "<svg viewBox=\"0 0 20 20\"><path d=\"M3 6a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3zm3-2a2 2 0 0 0-2 2v3.5h5.5V4zm4.5 0v5.5H16V6a2 2 0 0 0-2-2zm5.5 6.5h-5.5V16H14a2 2 0 0 0 2-2zM9.5 16v-5.5H4V14c0 1.1.9 2 2 2z\"/></svg>",
        "buscar": "<svg viewBox=\"0 0 20 20\"><path d=\"M13.73 14.44a6.5 6.5 0 1 1 .7-.7l3.42 3.4a.5.5 0 0 1-.63.77l-.07-.06zm-.71-.71A5.5 5.5 0 0 0 15 9.5a5.5 5.5 0 1 0-1.98 4.23\"/></svg>",
        "calculadora": "<svg viewBox=\"0 0 20 20\"><path d=\"M8 11a1 1 0 1 1-2 0 1 1 0 0 1 2 0m0 3a1 1 0 1 1-2 0 1 1 0 0 1 2 0m5-2a1 1 0 1 0 0-2 1 1 0 0 0 0 2m1 2a1 1 0 1 1-2 0 1 1 0 0 1 2 0m-4-2a1 1 0 1 0 0-2 1 1 0 0 0 0 2m1 2a1 1 0 1 1-2 0 1 1 0 0 1 2 0M7.5 4C6.67 4 6 4.67 6 5.5v1C6 7.33 6.67 8 7.5 8h5c.83 0 1.5-.67 1.5-1.5v-1c0-.83-.67-1.5-1.5-1.5zM7 5.5c0-.28.22-.5.5-.5h5c.28 0 .5.22.5.5v1a.5.5 0 0 1-.5.5h-5a.5.5 0 0 1-.5-.5zm9 10a2.5 2.5 0 0 1-2.5 2.5h-7A2.5 2.5 0 0 1 4 15.5v-11A2.5 2.5 0 0 1 6.5 2h7A2.5 2.5 0 0 1 16 4.5zm-1-11c0-.83-.67-1.5-1.5-1.5h-7C5.67 3 5 3.67 5 4.5v11c0 .83.67 1.5 1.5 1.5h7c.83 0 1.5-.67 1.5-1.5z\"/></svg>",
        "calendario": "<svg viewBox=\"0 0 20 20\"><path d=\"M7 11a1 1 0 1 0 0-2 1 1 0 0 0 0 2m1 2a1 1 0 1 1-2 0 1 1 0 0 1 2 0m2-2a1 1 0 1 0 0-2 1 1 0 0 0 0 2m1 2a1 1 0 1 1-2 0 1 1 0 0 1 2 0m2-2a1 1 0 1 0 0-2 1 1 0 0 0 0 2m4-5.5A2.5 2.5 0 0 0 14.5 3h-9A2.5 2.5 0 0 0 3 5.5v9A2.5 2.5 0 0 0 5.5 17h9a2.5 2.5 0 0 0 2.5-2.5zM4 7h12v7.5c0 .83-.67 1.5-1.5 1.5h-9A1.5 1.5 0 0 1 4 14.5zm1.5-3h9c.83 0 1.5.67 1.5 1.5V6H4v-.5C4 4.67 4.67 4 5.5 4\"/></svg>",
        "cancelar-cfdi": "<svg viewBox=\"0 0 20 20\"><path d=\"M6 2a2 2 0 0 0-2 2v5.2q.49-.13 1-.18V4a1 1 0 0 1 1-1h4v3.5c0 .83.67 1.5 1.5 1.5H15v8a1 1 0 0 1-1 1h-3.6q-.27.54-.66 1H14a2 2 0 0 0 2-2V7.41c0-.4-.16-.78-.44-1.06l-3.91-3.91A1.5 1.5 0 0 0 10.59 2zm8.8 5h-3.3a.5.5 0 0 1-.5-.5V3.2zM8.67 17.68a4.5 4.5 0 1 0-6.36-6.36 4.5 4.5 0 0 0 6.36 6.36m-4.95-4.95c.2-.2.51-.2.7 0L5.5 13.8l1.06-1.06a.5.5 0 1 1 .7.7L6.22 14.5l1.06 1.06a.5.5 0 1 1-.71.7L5.5 15.22l-1.06 1.06a.5.5 0 1 1-.7-.71l1.05-1.06-1.06-1.06a.5.5 0 0 1 0-.7\"/></svg>",
        "candado": "<svg viewBox=\"0 0 20 20\"><path d=\"M10 1a4 4 0 0 1 4 4v2.05a2.5 2.5 0 0 1 2 2.45v6a2.5 2.5 0 0 1-2.5 2.5h-7A2.5 2.5 0 0 1 4 15.5v-6c0-1.2.86-2.22 2-2.45V5a4 4 0 0 1 4-4M6.5 8C5.67 8 5 8.67 5 9.5v6c0 .83.67 1.5 1.5 1.5h7c.83 0 1.5-.67 1.5-1.5v-6c0-.83-.67-1.5-1.5-1.5zm3.5 3.5a1 1 0 1 1 0 2 1 1 0 0 1 0-2M10 2a3 3 0 0 0-3 3v2h6V5a3 3 0 0 0-3-3\"/></svg>",
        "carpeta-abrir": "<svg viewBox=\"0 0 20 20\"><path d=\"M3 5.5v6.6l1.5-2.6A3 3 0 0 1 7.1 8H15v-.5c0-.83-.67-1.5-1.5-1.5h-4a.5.5 0 0 1-.35-.15l-1.71-1.7A.5.5 0 0 0 7.09 4H4.5C3.67 4 3 4.67 3 5.5m1.28 10.48.22.02h9.4a2 2 0 0 0 1.73-1l2.17-3.75A1.5 1.5 0 0 0 16.5 9H7.1a2 2 0 0 0-1.73 1L3.2 13.75a1.5 1.5 0 0 0 1.08 2.23M2 14.46V5.5A2.5 2.5 0 0 1 4.5 3h2.59c.4 0 .78.16 1.06.44L9.7 5h3.79A2.5 2.5 0 0 1 16 7.5V8h.5a2.5 2.5 0 0 1 2.16 3.75L16.5 15.5a3 3 0 0 1-2.6 1.5H4.5a2.5 2.5 0 0 1-1.62-.6A2.5 2.5 0 0 1 2 14.46\"/></svg>",
        "carpeta": "<svg viewBox=\"0 0 20 20\"><path d=\"M4.5 3A2.5 2.5 0 0 0 2 5.5v9A2.5 2.5 0 0 0 4.5 17h11a2.5 2.5 0 0 0 2.5-2.5v-7A2.5 2.5 0 0 0 15.5 5H9.7L8.23 3.51A1.8 1.8 0 0 0 6.98 3zM3 5.5C3 4.67 3.67 4 4.5 4h2.48q.32 0 .53.22L8.8 5.5 7.44 6.85a.5.5 0 0 1-.35.15H3zM3 8h4.09c.4 0 .78-.16 1.06-.44L9.7 6h5.79c.83 0 1.5.67 1.5 1.5v7c0 .83-.67 1.5-1.5 1.5h-11A1.5 1.5 0 0 1 3 14.5z\"/></svg>",
        "cerrar": "<svg viewBox=\"0 0 20 20\"><path d=\"m4.09 4.22.06-.07a.5.5 0 0 1 .63-.06l.07.06L10 9.29l5.15-5.14a.5.5 0 0 1 .63-.06l.07.06c.18.17.2.44.06.63l-.06.07L10.71 10l5.14 5.15c.18.17.2.44.06.63l-.06.07a.5.5 0 0 1-.63.06l-.07-.06L10 10.71l-5.15 5.14a.5.5 0 0 1-.63.06l-.07-.06a.5.5 0 0 1-.06-.63l.06-.07L9.29 10 4.15 4.85a.5.5 0 0 1-.06-.63l.06-.07z\"/></svg>",
        "check": "<svg viewBox=\"0 0 20 20\"><path d=\"M3.37 10.17a.5.5 0 0 0-.74.66l4 4.5c.19.22.52.23.72.02l10.5-10.5a.5.5 0 0 0-.7-.7L7.02 14.27z\"/></svg>",
        "chev-abajo": "<svg viewBox=\"0 0 20 20\"><path d=\"M15.85 7.65c.2.2.2.5 0 .7l-5.46 5.49a.55.55 0 0 1-.78 0L4.15 8.35a.5.5 0 1 1 .7-.7L10 12.8l5.15-5.16c.2-.2.5-.2.7 0\"/></svg>",
        "chev-arriba": "<svg viewBox=\"0 0 20 20\"><path d=\"M4.15 12.35a.5.5 0 0 1 0-.7L9.6 6.16a.55.55 0 0 1 .78 0l5.47 5.49a.5.5 0 0 1-.71.7L10 7.2l-5.15 5.16a.5.5 0 0 1-.7 0\"/></svg>",
        "chev-der": "<svg viewBox=\"0 0 20 20\"><path d=\"M7.65 4.15c.2-.2.5-.2.7 0l5.49 5.46c.21.22.21.57 0 .78l-5.49 5.47a.5.5 0 0 1-.7-.71L12.8 10 7.65 4.85a.5.5 0 0 1 0-.7\"/></svg>",
        "chev-doble-abajo": "<svg viewBox=\"0 0 20 20\"><path d=\"M15.15 9.65a.5.5 0 1 1 .7.7l-5.5 5.5a.5.5 0 0 1-.7 0l-5.5-5.5a.5.5 0 1 1 .7-.7L10 14.79zm0-5a.5.5 0 1 1 .7.7l-5.5 5.5a.5.5 0 0 1-.7 0l-5.5-5.5a.5.5 0 1 1 .7-.7L10 9.79z\"/></svg>",
        "chev-izq": "<svg viewBox=\"0 0 20 20\"><path d=\"M12.35 15.85a.5.5 0 0 1-.7 0L6.16 10.4a.55.55 0 0 1 0-.78l5.49-5.46a.5.5 0 1 1 .7.7L7.2 10l5.16 5.15c.2.2.2.5 0 .7\"/></svg>",
        "chispa": "<svg viewBox=\"0 0 20 20\"><path d=\"M7.4 12.8a1.04 1.04 0 0 0 1.59-.51l.45-1.37a2.3 2.3 0 0 1 1.47-1.48l1.4-.45A1.04 1.04 0 0 0 12.25 7l-1.37-.45A2.3 2.3 0 0 1 9.4 5.08L8.95 3.7a1 1 0 0 0-.82-.68 1.04 1.04 0 0 0-1.15.7l-.46 1.4a2.3 2.3 0 0 1-1.44 1.45L3.7 7a1.04 1.04 0 0 0 .02 1.97l1.37.45a2.3 2.3 0 0 1 1.48 1.48l.46 1.4q.1.3.38.5m.08-7.4.53-1.38.44 1.37a3.3 3.3 0 0 0 2.12 2.12l1.4.53-1.38.45a3.3 3.3 0 0 0-2.11 2.11l-.53 1.38-.45-1.38a3.3 3.3 0 0 0-2.1-2.12L4 7.96 5.4 7.5a3.4 3.4 0 0 0 2.08-2.12m6.06 11.45a.8.8 0 0 0 1.22-.4l.25-.76a1.1 1.1 0 0 1 .68-.68l.77-.25a.8.8 0 0 0-.02-1.52l-.77-.25a1.1 1.1 0 0 1-.68-.68l-.25-.77a.8.8 0 0 0-1.52.01l-.24.76a1.1 1.1 0 0 1-.67.68l-.77.25a.8.8 0 0 0 0 1.52l.77.25a1.1 1.1 0 0 1 .68.68l.25.77q.09.25.3.4m-.92-2.8-.18-.05.19-.06a2.1 2.1 0 0 0 1.3-1.32l.06-.18.05.18a2 2 0 0 0 1.32 1.32l.2.06-.18.06a2 2 0 0 0-1.32 1.32l-.06.18-.06-.18a2 2 0 0 0-1.32-1.32\"/></svg>",
        "cinta": "<svg viewBox=\"0 0 20 20\"><path d=\"M16 8c0 1.78-.77 3.37-2 4.47v5.03a.5.5 0 0 1-.75.43L10 16.08l-3.25 1.85A.5.5 0 0 1 6 17.5v-5.03A5.98 5.98 0 0 1 10 2a6 6 0 0 1 6 6m-6 6c-1.1 0-2.12-.3-3-.8v3.44l2.75-1.57a.5.5 0 0 1 .5 0L13 16.64V13.2c-.88.5-1.9.8-3 .8m0-1a5 5 0 1 0 0-10 5 5 0 0 0 0 10\"/></svg>",
        "codigo-barras": "<svg viewBox=\"0 0 20 20\"><path d=\"M2 5.5A2.5 2.5 0 0 1 4.5 3h1a.5.5 0 0 1 0 1h-1C3.67 4 3 4.67 3 5.5v1a.5.5 0 0 1-1 0zm12-2c0-.28.22-.5.5-.5h1A2.5 2.5 0 0 1 18 5.5v1a.5.5 0 0 1-1 0v-1c0-.83-.67-1.5-1.5-1.5h-1a.5.5 0 0 1-.5-.5M2.5 13c.28 0 .5.22.5.5v1c0 .83.67 1.5 1.5 1.5h1a.5.5 0 0 1 0 1h-1A2.5 2.5 0 0 1 2 14.5v-1c0-.28.22-.5.5-.5m15 0c.28 0 .5.22.5.5v1a2.5 2.5 0 0 1-2.5 2.5h-1a.5.5 0 0 1 0-1h1c.83 0 1.5-.67 1.5-1.5v-1c0-.28.22-.5.5-.5m-12-7c.28 0 .5.22.5.5v7a.5.5 0 0 1-1 0v-7c0-.28.22-.5.5-.5m3.5.5a.5.5 0 0 0-1 0v7a.5.5 0 0 0 1 0zm2.5-.5c.28 0 .5.22.5.5v7a.5.5 0 0 1-1 0v-7c0-.28.22-.5.5-.5m3.5.5a.5.5 0 0 0-1 0v7a.5.5 0 0 0 1 0z\"/></svg>",
        "color-fondo": "<svg viewBox=\"0 0 20 20\"><path d=\"M9 2.5a.5.5 0 0 0-1 0V4q-.31.1-.56.35L2.35 9.44a1.5 1.5 0 0 0 0 2.12L6.7 15.9a1.5 1.5 0 0 0 2.12 0l5.09-5.09a1.5 1.5 0 0 0 0-2.12L9.56 4.35A2 2 0 0 0 9 4zM8 5.2v1.3a.5.5 0 0 0 1 0V5.2l4.19 4.2a.5.5 0 0 1 .08.6H3.2zm-.6 9.99L3.2 11h9.1l-4.2 4.19a.5.5 0 0 1-.7 0m8.62-3.8a.6.6 0 0 0-1.04 0l-1.65 2.83a2.51 2.51 0 1 0 4.34 0zm-1.82 3.34 1.3-2.24 1.3 2.24a1.51 1.51 0 1 1-2.6 0\"/></svg>",
        "color-texto": "<svg viewBox=\"0 0 20 20\"><path d=\"M10.46 2.31a.5.5 0 0 0-.92 0l-3 7.5a.5.5 0 1 0 .92.38L8.54 7.5h2.92l1.08 2.69a.5.5 0 1 0 .92-.38zM10 3.85l1.06 2.65H8.94zM4.5 12c-.83 0-1.5.67-1.5 1.5v3c0 .83.67 1.5 1.5 1.5h11c.83 0 1.5-.67 1.5-1.5v-3c0-.83-.67-1.5-1.5-1.5zM4 13.5c0-.28.22-.5.5-.5h11c.28 0 .5.22.5.5v3a.5.5 0 0 1-.5.5h-11a.5.5 0 0 1-.5-.5z\"/></svg>",
        "columna-insertar": "<svg viewBox=\"0 0 20 20\"><path d=\"M4 3.5a.5.5 0 0 0-1 0v13a.5.5 0 0 0 1 0zm13 0a.5.5 0 0 0-1 0v13a.5.5 0 0 0 1 0zM9 3a2 2 0 0 0-2 2v10c0 1.1.9 2 2 2h2a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2zm-1 9V8h4v4zm4-7v2H8V5a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1m-4 8h4v2a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1z\"/></svg>",
        "columnas": "<svg viewBox=\"0 0 20 20\"><path d=\"M3 17a2 2 0 0 1-2-2V5c0-1.1.9-2 2-2h1a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2zm-1-2a1 1 0 0 0 1 1h1a1 1 0 0 0 1-1V5a1 1 0 0 0-1-1H3a1 1 0 0 0-1 1zm7 2a2 2 0 0 1-2-2V5c0-1.1.9-2 2-2h1a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2zm-1-2a1 1 0 0 0 1 1h1a1 1 0 0 0 1-1V5a1 1 0 0 0-1-1H9a1 1 0 0 0-1 1zm7 2a2 2 0 0 1-2-2V5c0-1.1.9-2 2-2h1a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2zm-1-2a1 1 0 0 0 1 1h1a1 1 0 0 0 1-1V5a1 1 0 0 0-1-1h-1a1 1 0 0 0-1 1z\"/></svg>",
        "compartir": "<svg viewBox=\"0 0 20 20\"><path d=\"M9.5 3a.5.5 0 0 1 0 1H6a2 2 0 0 0-2 2v8c0 1.1.9 2 2 2h8a2 2 0 0 0 2-2v-1.5a.5.5 0 0 1 1 0V14a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3zm3.8-.96a.5.5 0 0 1 .53.09l5 4.5a.5.5 0 0 1 0 .74l-5 4.5a.5.5 0 0 1-.83-.37V9.34c-1.4.13-2.67.78-3.7 1.6a10 10 0 0 0-2.2 2.5l-.15.28A.5.5 0 0 1 6 13.5c0-2.05.38-4.28 1.52-6.02A6.6 6.6 0 0 1 13 4.5V2.43a.5.5 0 0 1 .3-.39M14 5a.5.5 0 0 1-.5.5c-2.59 0-4.18 1.05-5.14 2.52a9 9 0 0 0-1.25 3.69 11 11 0 0 1 1.56-1.54 7.8 7.8 0 0 1 4.83-1.85c.28 0 .5.22.5.5v1.56L17.75 7 14 3.62z\"/></svg>",
        "configuracion": "<svg viewBox=\"0 0 20 20\"><path d=\"M1.91 7.38A8.5 8.5 0 0 1 3.7 4.3a.5.5 0 0 1 .54-.13l1.92.68a1 1 0 0 0 1.32-.76l.36-2a.5.5 0 0 1 .4-.4 9 9 0 0 1 3.55 0q.32.08.38.4l.37 2a1 1 0 0 0 1.32.76l1.92-.68a.5.5 0 0 1 .54.13 8.5 8.5 0 0 1 1.78 3.08q.08.31-.15.54l-1.56 1.32a1 1 0 0 0 0 1.52l1.56 1.32a.5.5 0 0 1 .15.54 8.5 8.5 0 0 1-1.78 3.08.5.5 0 0 1-.54.13l-1.92-.68a1 1 0 0 0-1.32.76l-.37 2a.5.5 0 0 1-.38.4 8.5 8.5 0 0 1-3.56 0 .5.5 0 0 1-.39-.4l-.36-2a1 1 0 0 0-1.32-.76l-1.92.68a.5.5 0 0 1-.54-.13 8.5 8.5 0 0 1-1.78-3.08.5.5 0 0 1 .15-.54l1.56-1.32a1 1 0 0 0 0-1.52L2.06 7.92a.5.5 0 0 1-.15-.54m1.06 0 1.3 1.1a2 2 0 0 1 0 3.04l-1.3 1.1q.45 1.19 1.25 2.16l1.6-.58a2 2 0 0 1 2.63 1.53l.3 1.67a8 8 0 0 0 2.5 0l.3-1.67a2 2 0 0 1 2.64-1.53l1.6.58a8 8 0 0 0 1.24-2.16l-1.3-1.1a2 2 0 0 1 0-3.04l1.3-1.1a8 8 0 0 0-1.25-2.16l-1.6.58a2 2 0 0 1-2.63-1.53l-.3-1.67a8 8 0 0 0-2.5 0l-.3 1.67A2 2 0 0 1 5.81 5.8l-1.6-.58a8 8 0 0 0-1.24 2.16M7.5 10a2.5 2.5 0 1 1 5 0 2.5 2.5 0 0 1-5 0m1 0a1.5 1.5 0 1 0 3 0 1.5 1.5 0 0 0-3 0\"/></svg>",
        "copiar": "<svg viewBox=\"0 0 20 20\"><path d=\"M7 7H5a2 2 0 0 0-2 2v6c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2h1a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3V9a3 3 0 0 1 3-3h2zm8-5a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3h-4a3 3 0 0 1-3-3V5a3 3 0 0 1 3-3zm-4 1a2 2 0 0 0-2 2v6c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2z\"/></svg>",
        "correo": "<svg viewBox=\"0 0 20 20\"><path d=\"M15.5 4A2.5 2.5 0 0 1 18 6.5v8a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 2 14.5v-8A2.5 2.5 0 0 1 4.5 4zM17 7.96l-6.75 3.97a.5.5 0 0 1-.42.04l-.08-.04L3 7.96v6.54c0 .83.67 1.5 1.5 1.5h11c.83 0 1.5-.67 1.5-1.5zM15.5 5h-11C3.67 5 3 5.67 3 6.5v.3l7 4.12 7-4.12v-.3c0-.83-.67-1.5-1.5-1.5\"/></svg>",
        "cortar": "<svg viewBox=\"0 0 20 20\"><path d=\"M5.92 2.23a.5.5 0 0 0-.84.54L9.4 9.43l-1.92 2.96a3 3 0 1 0 .78.64L10 10.35l1.74 2.68a3 3 0 1 0 .78-.64zM14 17a2 2 0 1 1 0-4 2 2 0 0 1 0 4M4 15a2 2 0 1 1 4 0 2 2 0 0 1-4 0m7.2-6.49-.6-.92 3.48-5.36a.5.5 0 0 1 .84.54z\"/></svg>",
        "csv": "<svg viewBox=\"0 0 20 20\"><path d=\"M6.5 10a.5.5 0 0 0 0 1h7a.5.5 0 0 0 0-1zm0 2a.5.5 0 0 0 0 1h7a.5.5 0 0 0 0-1zm0 2a.5.5 0 0 0 0 1h7a.5.5 0 0 0 0-1zM4 4c0-1.1.9-2 2-2h4.59q.62.01 1.06.44l3.91 3.91c.28.28.44.67.44 1.06V16a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zm2-1a1 1 0 0 0-1 1v12a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1V8h-3.5A1.5 1.5 0 0 1 10 6.5V3zm5.5 4h3.3L11 3.2v3.3c0 .28.22.5.5.5\"/></svg>",
        "cuadricula": "<svg viewBox=\"0 0 20 20\"><path d=\"M7.5 11c.83 0 1.5.67 1.5 1.5v4c0 .83-.67 1.5-1.5 1.5h-4A1.5 1.5 0 0 1 2 16.5v-4c0-.83.67-1.5 1.5-1.5zm9 0c.83 0 1.5.67 1.5 1.5v4c0 .83-.67 1.5-1.5 1.5h-4a1.5 1.5 0 0 1-1.5-1.5v-4c0-.83.67-1.5 1.5-1.5zm-9 1h-4a.5.5 0 0 0-.5.5v4c0 .28.22.5.5.5h4a.5.5 0 0 0 .5-.5v-4a.5.5 0 0 0-.5-.5m9 0h-4a.5.5 0 0 0-.5.5v4c0 .28.22.5.5.5h4a.5.5 0 0 0 .5-.5v-4a.5.5 0 0 0-.5-.5m-9-10C8.33 2 9 2.67 9 3.5v4C9 8.33 8.33 9 7.5 9h-4A1.5 1.5 0 0 1 2 7.5v-4C2 2.67 2.67 2 3.5 2zm9 0c.83 0 1.5.67 1.5 1.5v4c0 .83-.67 1.5-1.5 1.5h-4A1.5 1.5 0 0 1 11 7.5v-4c0-.83.67-1.5 1.5-1.5zm-9 1h-4a.5.5 0 0 0-.5.5v4c0 .28.22.5.5.5h4a.5.5 0 0 0 .5-.5v-4a.5.5 0 0 0-.5-.5m9 0h-4a.5.5 0 0 0-.5.5v4c0 .28.22.5.5.5h4a.5.5 0 0 0 .5-.5v-4a.5.5 0 0 0-.5-.5\"/></svg>",
        "cuenta": "<svg viewBox=\"0 0 20 20\"><path d=\"M7 7.5c0-.27.22-.5.5-.5h1.29l.22-1.1a.5.5 0 0 1 .98.2l-.18.9h.98l.22-1.1a.5.5 0 0 1 .98.2l-.18.9h.94a.5.5 0 0 1 0 1h-1.14l-.2 1h1.1a.5.5 0 1 1 0 1h-1.3L11 11.1a.5.5 0 0 1-.98-.2l.18-.9h-.98l-.22 1.1a.5.5 0 1 1-.98-.2l.18-.9h-.94a.5.5 0 0 1 0-1H8.4l.2-1H7.5a.5.5 0 0 1-.5-.5M10.4 9l.2-1H9.6l-.2 1zM6 2h8a2 2 0 0 1 2 2v11.5a.5.5 0 0 1-.5.5H5a1 1 0 0 0 1 1h9.5a.5.5 0 0 1 0 1H6a2 2 0 0 1-2-2V4c0-1.1.9-2 2-2M5 15h10V4a1 1 0 0 0-1-1H6a1 1 0 0 0-1 1z\"/></svg>",
        "cursiva": "<svg viewBox=\"0 0 20 20\"><path d=\"M16 3a.5.5 0 0 1 0 1h-3.16L8.23 16h3.27a.5.5 0 0 1 0 1H4a.5.5 0 0 1 0-1h3.16l4.61-12H8.5a.5.5 0 0 1 0-1z\"/></svg>",
        "desagrupar": "<svg viewBox=\"0 0 20 20\"><path d=\"M7 4.5q0 .26-.05.5H10a1 1 0 0 1 1 1v2h-1a2 2 0 0 0-2 2v1H6a1 1 0 0 1-1-1V6.95a3 3 0 0 1-1 0V10c0 1.1.9 2 2 2h2v2a2 2 0 0 0 1.16 1.81A6 6 0 0 1 9 14v-4a1 1 0 0 1 1-1h4l.15.01a6 6 0 0 1 1.66.15A2 2 0 0 0 14 8h-2V6a2 2 0 0 0-2-2H6.95q.05.24.05.5m-1 0a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0m11 0a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0m-11 11a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0m13-1a4.5 4.5 0 1 1-9 0 4.5 4.5 0 0 1 9 0m-2.65-1.15a.5.5 0 0 0-.7-.7l-1.15 1.14-1.15-1.14a.5.5 0 0 0-.7.7l1.14 1.15-1.14 1.15a.5.5 0 0 0 .7.7l1.15-1.14 1.15 1.14a.5.5 0 0 0 .7-.7l-1.14-1.15z\"/></svg>",
        "descargar": "<svg viewBox=\"0 0 20 20\"><path d=\"M15.5 17a.5.5 0 0 1 .09 1H4.5a.5.5 0 0 1-.09-1H15.5M10 2a.5.5 0 0 1 .5.41V14.3l3.64-3.65a.5.5 0 0 1 .64-.06l.07.06c.17.17.2.44.06.63l-.06.07-4.5 4.5a.5.5 0 0 1-.25.14L10 16a.5.5 0 0 1-.4-.2l-4.46-4.45a.5.5 0 0 1 .64-.76l.07.06 3.65 3.64V2.5c0-.27.22-.5.5-.5\"/></svg>",
        "deshacer": "<svg viewBox=\"0 0 20 20\"><path d=\"M5 2.5a.5.5 0 0 0-1 0v4.9c0 .33.27.6.6.6h4.9a.5.5 0 0 0 0-1H5.9l3.48-3.02a4 4 0 0 1 5.25 6.04l-8.17 7.1a.5.5 0 0 0 .65.76l8.17-7.1a5 5 0 0 0-6.56-7.55L5 6.46z\"/></svg>",
        "dinero": "<svg viewBox=\"0 0 20 20\"><path d=\"M7 9a2 2 0 1 1 4 0 2 2 0 0 1-4 0m2-1a1 1 0 1 0 0 2 1 1 0 0 0 0-2M3.5 4C2.67 4 2 4.67 2 5.5v7c0 .83.67 1.5 1.5 1.5h11c.83 0 1.5-.67 1.5-1.5v-7c0-.83-.67-1.5-1.5-1.5zM3 5.5c0-.28.22-.5.5-.5H5v1a1 1 0 0 1-1 1H3zM3 8h1a2 2 0 0 0 2-2V5h6v1c0 1.1.9 2 2 2h1v2h-1a2 2 0 0 0-2 2v1H6v-1a2 2 0 0 0-2-2H3zm10-3h1.5c.28 0 .5.22.5.5V7h-1a1 1 0 0 1-1-1zm2 6v1.5a.5.5 0 0 1-.5.5H13v-1a1 1 0 0 1 1-1zM5 13H3.5a.5.5 0 0 1-.5-.5V11h1a1 1 0 0 1 1 1zm12-.5a2.5 2.5 0 0 1-2.5 2.5H4.09c.2.58.76 1 1.41 1h9a3.5 3.5 0 0 0 3.5-3.5v-5c0-.65-.42-1.2-1-1.41z\"/></svg>",
        "documento": "<svg viewBox=\"0 0 20 20\"><path d=\"M6 2a2 2 0 0 0-2 2v12c0 1.1.9 2 2 2h8a2 2 0 0 0 2-2V7.41c0-.4-.16-.78-.44-1.06l-3.91-3.91A1.5 1.5 0 0 0 10.59 2zM5 4a1 1 0 0 1 1-1h4v3.5c0 .83.67 1.5 1.5 1.5H15v8a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1zm9.8 3h-3.3a.5.5 0 0 1-.5-.5V3.2z\"/></svg>",
        "documentos": "<svg viewBox=\"0 0 20 20\"><path d=\"M4 4c0-1.1.9-2 2-2h3.59c.4 0 .78.16 1.06.44l3.91 3.91c.28.28.44.67.44 1.06V14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zm2-1a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h7a1 1 0 0 0 1-1V8h-3.5A1.5 1.5 0 0 1 9 6.5V3zm4 .2v3.3c0 .28.22.5.5.5h3.3zM17 9a1 1 0 0 0-1-1v6a3 3 0 0 1-3 3H6a1 1 0 0 0 1 1h6.06A3.94 3.94 0 0 0 17 14.06z\"/></svg>",
        "editar": "<svg viewBox=\"0 0 20 20\"><path d=\"M17.18 2.93a2.97 2.97 0 0 0-4.26-.06l-9.37 9.38q-.5.5-.66 1.2l-.88 3.94a.5.5 0 0 0 .6.6l3.93-.87c.46-.1.9-.34 1.23-.68l9.36-9.36a2.97 2.97 0 0 0 .05-4.15m-3.55.65a1.97 1.97 0 1 1 2.8 2.8l-.68.66-2.8-2.79zm-1.38 1.38 2.8 2.8-7.99 7.97q-.31.31-.74.41l-3.16.7.7-3.18q.1-.41.4-.7z\"/></svg>",
        "eliminar": "<svg viewBox=\"0 0 20 20\"><path d=\"M8.5 4h3a1.5 1.5 0 0 0-3 0m-1 0a2.5 2.5 0 0 1 5 0h5a.5.5 0 0 1 0 1h-1.05l-1.2 10.34A3 3 0 0 1 12.27 18H7.73a3 3 0 0 1-2.98-2.66L3.55 5H2.5a.5.5 0 0 1 0-1zM5.74 15.23A2 2 0 0 0 7.73 17h4.54a2 2 0 0 0 1.99-1.77L15.44 5H4.56zM8.5 7.5c.28 0 .5.22.5.5v6a.5.5 0 0 1-1 0V8c0-.28.22-.5.5-.5M12 8a.5.5 0 0 0-1 0v6a.5.5 0 0 0 1 0z\"/></svg>",
        "empleado": "<svg viewBox=\"0 0 20 20\"><path d=\"M10 2a4 4 0 1 0 0 8 4 4 0 0 0 0-8M7 6a3 3 0 1 1 6 0 3 3 0 0 1-6 0m-2 5a2 2 0 0 0-2 2c0 1.7.83 2.97 2.13 3.8A9 9 0 0 0 10 18c1.85 0 3.58-.39 4.87-1.2A4.4 4.4 0 0 0 17 13a2 2 0 0 0-2-2zm-1 2a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1c0 1.3-.62 2.28-1.67 2.95A8 8 0 0 1 10 17a8 8 0 0 1-4.33-1.05A3.4 3.4 0 0 1 4 13\"/></svg>",
        "empleados": "<svg viewBox=\"0 0 20 20\"><path d=\"M4.5 6.75a2.25 2.25 0 1 1 4.5 0 2.25 2.25 0 0 1-4.5 0M6.75 3.5a3.25 3.25 0 1 0 0 6.5 3.25 3.25 0 0 0 0-6.5m5.69 11.65q.79.33 2.06.35c1.88 0 2.92-.67 3.47-1.43a3 3 0 0 0 .53-1.5v-.07c0-.83-.67-1.5-1.5-1.5h-4.63q.36.44.53 1H17c.28 0 .5.22.5.5v.1l-.04.22q-.05.29-.3.66c-.33.46-1.04 1.02-2.66 1.02q-1.08-.01-1.69-.28-.12.43-.37.93M1.5 13c0-1.1.9-2 2-2H10a2 2 0 0 1 2 2v.08l-.01.18q-.01.17-.08.45c-.08.37-.25.86-.6 1.36-.7 1.01-2.05 1.93-4.56 1.93s-3.87-.92-4.57-1.93a4 4 0 0 1-.68-1.99V13m1 .06v.1l.06.33c.07.27.2.64.45 1C3.49 15.2 4.5 16 6.75 16s3.26-.8 3.74-1.5a3 3 0 0 0 .5-1.42l.01-.02V13a1 1 0 0 0-1-1H3.5a1 1 0 0 0-1 1zM13 7.5a1.5 1.5 0 1 1 3 0 1.5 1.5 0 0 1-3 0M14.5 5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5\"/></svg>",
        "empresa": "<svg viewBox=\"0 0 20 20\"><path d=\"M6.75 6.5a.75.75 0 1 0 0-1.5.75.75 0 0 0 0 1.5m.75 2.25a.75.75 0 1 1-1.5 0 .75.75 0 0 1 1.5 0m-.75 3.75a.75.75 0 1 0 0-1.5.75.75 0 0 0 0 1.5m3.75-6.75a.75.75 0 1 1-1.5 0 .75.75 0 0 1 1.5 0M9.75 9.5a.75.75 0 1 0 0-1.5.75.75 0 0 0 0 1.5m.75 2.25a.75.75 0 1 1-1.5 0 .75.75 0 0 1 1.5 0m2.25.75a.75.75 0 1 0 0-1.5.75.75 0 0 0 0 1.5M4.5 18a.5.5 0 0 1-.5-.5v-14C4 2.67 4.67 2 5.5 2h6c.83 0 1.5.67 1.5 1.5V8h1.5c.83 0 1.5.67 1.5 1.5v8a.5.5 0 0 1-.5.5zM5 3.5V17h2v-2.5c0-.28.22-.5.5-.5h5c.28 0 .5.22.5.5V17h2V9.5a.5.5 0 0 0-.5-.5h-2a.5.5 0 0 1-.5-.5v-5a.5.5 0 0 0-.5-.5h-6a.5.5 0 0 0-.5.5M12 15h-1.5v2H12zm-2.5 0H8v2h1.5z\"/></svg>",
        "enlace": "<svg viewBox=\"0 0 20 20\"><path d=\"M8 6a.5.5 0 0 1 .09 1H6a3 3 0 0 0-.2 6H8a.5.5 0 0 1 .09 1H6a4 4 0 0 1-.22-8H8m6 0a4 4 0 0 1 .22 8H12a.5.5 0 0 1-.09-1H14a3 3 0 0 0 .2-6H12a.5.5 0 0 1-.09-1H14M6 9.5h8a.5.5 0 0 1 .09 1H6a.5.5 0 0 1-.09-1zh8z\"/></svg>",
        "error": "<svg viewBox=\"0 0 20 20\"><path d=\"M10 2a8 8 0 1 1 0 16 8 8 0 0 1 0-16m0 1a7 7 0 1 0 0 14 7 7 0 0 0 0-14m0 9.5a.75.75 0 1 1 0 1.5.75.75 0 0 1 0-1.5M10 6a.5.5 0 0 1 .5.41V11a.5.5 0 0 1-1 .09V6.5c0-.28.22-.5.5-.5\"/></svg>",
        "etiqueta": "<svg viewBox=\"0 0 20 20\"><path d=\"M14 7a1 1 0 1 0 0-2 1 1 0 0 0 0 2m-2.87-5a2 2 0 0 0-1.43.58L3.02 9.25a2 2 0 0 0 0 2.83l4.95 4.95a2 2 0 0 0 2.83 0l6.63-6.63A2 2 0 0 0 18 8.98V4.03a2 2 0 0 0-1.99-2zm-.72 1.3a1 1 0 0 1 .71-.3l4.9.03a1 1 0 0 1 .99 1v4.95a1 1 0 0 1-.29.7l-6.63 6.64a1 1 0 0 1-1.41 0l-4.95-4.95a1 1 0 0 1 0-1.41z\"/></svg>",
        "excel": "<svg viewBox=\"0 0 20 20\"><path d=\"M6 10.5C6 9.67 6.67 9 7.5 9h5c.83 0 1.5.67 1.5 1.5v4c0 .83-.67 1.5-1.5 1.5h-5A1.5 1.5 0 0 1 6 14.5zM8 15v-2H7v1.5c0 .28.22.5.5.5zm1-3h4v-1.5a.5.5 0 0 0-.5-.5H9zm0 3h3.5a.5.5 0 0 0 .5-.5V13H9zm-1.5-5a.5.5 0 0 0-.5.5V12h1v-2zM6 2a2 2 0 0 0-2 2v12c0 1.1.9 2 2 2h8a2 2 0 0 0 2-2V7.41c0-.4-.16-.78-.44-1.06l-3.91-3.91A1.5 1.5 0 0 0 10.59 2zM5 4a1 1 0 0 1 1-1h4v3.5c0 .83.67 1.5 1.5 1.5H15v8a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1zm9.8 3h-3.3a.5.5 0 0 1-.5-.5V3.2z\"/></svg>",
        "exito": "<svg viewBox=\"0 0 20 20\"><path d=\"M10 2a8 8 0 1 1 0 16 8 8 0 0 1 0-16m0 1a7 7 0 1 0 0 14 7 7 0 0 0 0-14m3.36 4.65c.17.17.2.44.06.63l-.06.07-4 4a.5.5 0 0 1-.64.07l-.07-.06-2-2a.5.5 0 0 1 .63-.77l.07.06L9 11.3l3.65-3.65c.2-.2.51-.2.7 0\"/></svg>",
        "exportar": "<svg viewBox=\"0 0 20 20\"><path d=\"M2.5 4c.28 0 .5.22.5.5v11a.5.5 0 0 1-1 0v-11c0-.28.22-.5.5-.5M5 10c0-.28.22-.5.5-.5h10.8l-3.15-3.15a.5.5 0 0 1 .7-.7l4 4a.5.5 0 0 1 0 .7l-4 4a.5.5 0 0 1-.7-.7l3.14-3.15H5.5A.5.5 0 0 1 5 10\"/></svg>",
        "factura": "<svg viewBox=\"0 0 20 20\"><path d=\"M3 5c0-1.1.9-2 2-2h7a2 2 0 0 1 2 2v7h3v2a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3zm11 8v3a2 2 0 0 0 2-2v-1zm-1 3V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v9c0 1.1.9 2 2 2zM6 6.5c0-.28.22-.5.5-.5h4a.5.5 0 0 1 0 1h-4a.5.5 0 0 1-.5-.5m0 3c0-.28.22-.5.5-.5h4a.5.5 0 0 1 0 1h-4a.5.5 0 0 1-.5-.5m0 3c0-.28.22-.5.5-.5h2a.5.5 0 0 1 0 1h-2a.5.5 0 0 1-.5-.5\"/></svg>",
        "favorito": "<svg viewBox=\"0 0 20 20\"><path d=\"M9.1 2.9a1 1 0 0 1 1.8 0l1.93 3.91 4.31.63a1 1 0 0 1 .56 1.7l-3.12 3.05.73 4.3a1 1 0 0 1-1.45 1.05L10 15.51l-3.86 2.03a1 1 0 0 1-1.45-1.05l.74-4.3L2.3 9.14a1 1 0 0 1 .56-1.7l4.31-.63zm.9.44L8.07 7.25a1 1 0 0 1-.75.55L3 8.43l3.12 3.04a1 1 0 0 1 .3.89l-.75 4.3 3.87-2.03a1 1 0 0 1 .93 0l3.86 2.03-.74-4.3a1 1 0 0 1 .29-.89L17 8.43l-4.32-.63a1 1 0 0 1-.75-.55z\"/></svg>",
        "fila-eliminar": "<svg viewBox=\"0 0 20 20\"><path d=\"M16.5 2c.28 0 .5.22.5.5V4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V2.5a.5.5 0 0 1 1 0V4a1 1 0 0 0 1 1h2V2.5a.5.5 0 0 1 1 0V5h4V2.5a.5.5 0 0 1 1 0V5h2a1 1 0 0 0 1-1V2.5c0-.28.22-.5.5-.5m0 16a.5.5 0 0 0 .5-.5V16a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v1.5a.5.5 0 0 0 1 0V16a1 1 0 0 1 1-1h2v2.5a.5.5 0 0 0 1 0V15h4v2.5a.5.5 0 0 0 1 0V15h2a1 1 0 0 1 1 1v1.5c0 .28.22.5.5.5m1-7.5a.5.5 0 0 0 0-1h-4.89a5 5 0 0 1-.48.5l.14.13q.19.18.35.37zm-15-1h4.89l.34.35.14.14-.14.14q-.19.18-.35.37H2.5a.5.5 0 0 1 0-1m9.35 2.35a.5.5 0 0 0 0-.7L10.71 10l1.14-1.15a.5.5 0 0 0-.7-.7L10 9.29 8.85 8.15a.5.5 0 1 0-.7.7L9.29 10l-1.14 1.15a.5.5 0 0 0 .7.7L10 10.71l1.15 1.14c.2.2.5.2.7 0\"/></svg>",
        "fila-insertar": "<svg viewBox=\"0 0 20 20\"><path d=\"M3.5 16a.5.5 0 0 0 0 1h13a.5.5 0 0 0 0-1zm0-13a.5.5 0 0 0 0 1h13a.5.5 0 0 0 0-1zM3 11c0 1.1.9 2 2 2h10a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2zm9 1H8V8h4zM5 8h2v4H5a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1m8 4V8h2a1 1 0 0 1 1 1v2a1 1 0 0 1-1 1z\"/></svg>",
        "filtrar": "<svg viewBox=\"0 0 20 20\"><path d=\"M7.5 13h5a.5.5 0 0 1 .09 1H7.5a.5.5 0 0 1-.09-1zh5zm-2-4h9a.5.5 0 0 1 .09 1H5.5a.5.5 0 0 1-.09-1zh9zm-2-4h13a.5.5 0 0 1 .09 1H3.5a.5.5 0 0 1-.09-1zh13z\"/></svg>",
        "filtro-embudo": "<svg viewBox=\"0 0 20 20\"><path d=\"M7.5 13h5a.5.5 0 0 1 .09 1H7.5a.5.5 0 0 1-.09-1zh5zm-2-4h9a.5.5 0 0 1 .09 1H5.5a.5.5 0 0 1-.09-1zh9zm-2-4h13a.5.5 0 0 1 .09 1H3.5a.5.5 0 0 1-.09-1zh13z\"/></svg>",
        "filtro-quitar": "<svg viewBox=\"0 0 20 20\"><path d=\"M12.5 15a.5.5 0 0 1 .09 1H7.5a.5.5 0 0 1-.09-1h5.09m2-4a.5.5 0 0 1 .09 1H5.5a.5.5 0 0 1-.09-1h9.09m0-10a4.5 4.5 0 1 1 0 9 4.5 4.5 0 0 1 0-9M9.2 7q.16.52.4 1H3.5a.5.5 0 0 1-.09-1H9.2m7.15-3.35a.5.5 0 0 0-.7 0L14.5 4.79l-1.15-1.14a.5.5 0 1 0-.7.7l1.14 1.15-1.14 1.15a.5.5 0 1 0 .7.7l1.15-1.14 1.15 1.14a.5.5 0 1 0 .7-.7L15.21 5.5l1.14-1.15a.5.5 0 0 0 0-.7\"/></svg>",
        "flecha-abajo": "<svg viewBox=\"0 0 20 20\"><path d=\"M16.87 10.84a.5.5 0 1 0-.74-.68l-5.63 6.17V2.5a.5.5 0 0 0-1 0v13.83l-5.63-6.17a.5.5 0 0 0-.74.68l6.31 6.91a.75.75 0 0 0 1.11 0z\"/></svg>",
        "flecha-arriba": "<svg viewBox=\"0 0 20 20\"><path d=\"M3.13 9.16a.5.5 0 1 0 .74.68L9.5 3.67V17.5a.5.5 0 1 0 1 0V3.67l5.63 6.17a.5.5 0 0 0 .74-.68l-6.32-6.92a.75.75 0 0 0-1.1 0z\"/></svg>",
        "flecha-der": "<svg viewBox=\"0 0 20 20\"><path d=\"M10.84 3.13a.5.5 0 0 0-.68.74l6.17 5.63H2.5a.5.5 0 0 0 0 1h13.83l-6.17 5.63a.5.5 0 0 0 .68.74l6.91-6.32a.75.75 0 0 0 0-1.1z\"/></svg>",
        "flecha-izq": "<svg viewBox=\"0 0 20 20\"><path d=\"M9.16 16.87a.5.5 0 1 0 .67-.74L3.67 10.5H17.5a.5.5 0 0 0 0-1H3.67l6.16-5.63a.5.5 0 0 0-.67-.74L2.24 9.44a.75.75 0 0 0 0 1.11z\"/></svg>",
        "fuente": "<svg viewBox=\"0 0 20 20\"><path d=\"M6 2c.2 0 .4.13.47.32L8.9 8.57v.02l.18.44-.53 1.4-.46-1.17H3.91l-.94 2.42a.5.5 0 1 1-.94-.36L3.1 8.59v-.02l2.43-6.25A.5.5 0 0 1 6 2M4.3 8.26h3.4L6 3.88zm8.17-2.94a.5.5 0 0 0-.94 0L7.15 17H6.5a.5.5 0 0 0 0 1h2a.5.5 0 0 0 0-1h-.28l1.13-3h5.37l1.15 3h-.37a.5.5 0 1 0 0 1h2a.5.5 0 1 0 0-1h-.56zM14.34 13H9.72l2.29-6.09z\"/></svg>",
        "grafica-barras": "<svg viewBox=\"0 0 20 20\"><path d=\"M5 3a2 2 0 0 0-2 2v10a2 2 0 1 0 4 0V5a2 2 0 0 0-2-2M4 5a1 1 0 0 1 2 0v10a1 1 0 1 1-2 0zm4 3a2 2 0 1 1 4 0v7a2 2 0 1 1-4 0zm2-1a1 1 0 0 0-1 1v7a1 1 0 1 0 2 0V8a1 1 0 0 0-1-1m3 4a2 2 0 1 1 4 0v4a2 2 0 1 1-4 0zm2-1a1 1 0 0 0-1 1v4a1 1 0 1 0 2 0v-4a1 1 0 0 0-1-1\"/></svg>",
        "grafica-lineas": "<svg viewBox=\"0 0 20 20\"><path d=\"M15.5 4a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3M13 5.5a2.5 2.5 0 1 1 1.56 2.32l-1.29 1.92A2.5 2.5 0 0 1 11.5 14a2.5 2.5 0 0 1-2.05-1.08L6.95 14A2.5 2.5 0 0 1 4.5 17a2.5 2.5 0 1 1 2.05-3.92L9.05 12A2.5 2.5 0 0 1 11.5 9q.5 0 .94.18l1.29-1.92A2.5 2.5 0 0 1 13 5.5m-3 6a1.5 1.5 0 1 0 3 0 1.5 1.5 0 0 0-3 0m-7 3a1.5 1.5 0 1 0 3 0 1.5 1.5 0 0 0-3 0\"/></svg>",
        "grafica-pastel": "<svg viewBox=\"0 0 20 20\"><path d=\"M18 9.14c-.01.5-.44.86-.94.86H11a1 1 0 0 1-1-1V2.94c0-.5.37-.93.86-.94H11a7 7 0 0 1 7 7.14M11 3v6h6a6 6 0 0 0-6-6M9 4.52a.5.5 0 0 0-.54-.5 7 7 0 1 0 7.52 7.52.5.5 0 0 0-.5-.54H10.5A1.5 1.5 0 0 1 9 9.5zM3 11a6 6 0 0 1 5-5.92V9.5a2.5 2.5 0 0 0 2.5 2.5h4.42A6 6 0 0 1 3 11\"/></svg>",
        "guardar-como": "<svg viewBox=\"0 0 20 20\"><path d=\"M15.81 10.55a1.87 1.87 0 1 1 2.64 2.64l-4.82 4.83a2 2 0 0 1-1.03.58l-1.5.37a.9.9 0 0 1-1.07-1.07l.37-1.5q.16-.6.58-1.02zM13.38 3a2 2 0 0 1 1.41.59l1.62 1.62A2 2 0 0 1 17 6.62v2.39q-.52.02-1 .22v-2.6a1 1 0 0 0-.3-.72L14.1 4.3a1 1 0 0 0-.71-.29H13v2.5c0 .83-.67 1.5-1.5 1.5h-4A1.5 1.5 0 0 1 6 6.5V4H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1v-4.5c0-.83.67-1.5 1.5-1.5h7q.61.02 1.03.41l-.7.71a.5.5 0 0 0-.33-.12h-7a.5.5 0 0 0-.5.5V16h3.48l-.05.16-.2.84H5a2 2 0 0 1-2-2V5c0-1.1.9-2 2-2zM7 6.5c0 .28.22.5.5.5h4a.5.5 0 0 0 .5-.5V4H7z\"/></svg>",
        "guardar-todo": "<svg viewBox=\"0 0 20 20\"><path d=\"M5 3a2 2 0 0 0-2 2v8c0 1.1.9 2 2 2h8a2 2 0 0 0 2-2V6.62a2 2 0 0 0-.59-1.41L12.8 3.59A2 2 0 0 0 11.38 3zM4 5a1 1 0 0 1 1-1h1v1.5C6 6.33 6.67 7 7.5 7h2c.83 0 1.5-.67 1.5-1.5V4h.38a1 1 0 0 1 .7.3l1.63 1.61a1 1 0 0 1 .29.71V13a1 1 0 0 1-1 1v-3.5c0-.83-.67-1.5-1.5-1.5h-5C5.67 9 5 9.67 5 10.5V14a1 1 0 0 1-1-1zm3 .5V4h3v1.5a.5.5 0 0 1-.5.5h-2a.5.5 0 0 1-.5-.5m5 5V14H6v-3.5c0-.28.22-.5.5-.5h5c.28 0 .5.22.5.5M8.5 17c-.95 0-1.82-.38-2.45-1h7.45a2.5 2.5 0 0 0 2.5-2.5V6.05c.62.63 1 1.5 1 2.45v5a3.5 3.5 0 0 1-3.5 3.5z\"/></svg>",
        "guardar": "<svg viewBox=\"0 0 20 20\"><path d=\"M3 5c0-1.1.9-2 2-2h8.38a2 2 0 0 1 1.41.59l1.62 1.62A2 2 0 0 1 17 6.62V15a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zm2-1a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1v-4.5c0-.83.67-1.5 1.5-1.5h7c.83 0 1.5.67 1.5 1.5V16a1 1 0 0 0 1-1V6.62a1 1 0 0 0-.3-.7L14.1 4.28a1 1 0 0 0-.71-.29H13v2.5c0 .83-.67 1.5-1.5 1.5h-4A1.5 1.5 0 0 1 6 6.5V4zm2 0v2.5c0 .28.22.5.5.5h4a.5.5 0 0 0 .5-.5V4zm7 12v-4.5a.5.5 0 0 0-.5-.5h-7a.5.5 0 0 0-.5.5V16z\"/></svg>",
        "historial": "<svg viewBox=\"0 0 20 20\"><path d=\"M10 4a6 6 0 1 1-5.98 5.54.5.5 0 1 0-1-.08L3 10a7 7 0 1 0 2-4.9V3.5a.5.5 0 0 0-1 0v3c0 .28.22.5.5.5h3a.5.5 0 0 0 0-1H5.53c1.1-1.23 2.7-2 4.47-2m0 2.5a.5.5 0 0 0-1 0v4c0 .28.22.5.5.5h3a.5.5 0 0 0 0-1H10z\"/></svg>",
        "importar": "<svg viewBox=\"0 0 20 20\"><path d=\"M17.5 4c.28 0 .5.22.5.5v11a.5.5 0 0 1-1 0v-11c0-.28.22-.5.5-.5M2 10c0-.28.22-.5.5-.5h10.8l-3.15-3.15a.5.5 0 0 1 .7-.7l4 4A.5.5 0 0 1 15 10a.5.5 0 0 1-.15.35l-4 4a.5.5 0 0 1-.7-.7l3.14-3.15H2.5A.5.5 0 0 1 2 10\"/></svg>",
        "impresora": "<svg viewBox=\"0 0 20 20\"><path d=\"M5 4.5C5 3.67 5.67 3 6.5 3h7c.83 0 1.5.67 1.5 1.5V5h.5A2.5 2.5 0 0 1 18 7.5v5c0 .83-.67 1.5-1.5 1.5H15v1.5c0 .83-.67 1.5-1.5 1.5h-7A1.5 1.5 0 0 1 5 15.5V14H3.5A1.5 1.5 0 0 1 2 12.5v-5A2.5 2.5 0 0 1 4.5 5H5zM6 5h8v-.5a.5.5 0 0 0-.5-.5h-7a.5.5 0 0 0-.5.5zm-1 8v-1.5c0-.83.67-1.5 1.5-1.5h7c.83 0 1.5.67 1.5 1.5V13h1.5a.5.5 0 0 0 .5-.5v-5c0-.83-.67-1.5-1.5-1.5h-11C3.67 6 3 6.67 3 7.5v5c0 .28.22.5.5.5zm1.5-2a.5.5 0 0 0-.5.5v4c0 .28.22.5.5.5h7a.5.5 0 0 0 .5-.5v-4a.5.5 0 0 0-.5-.5z\"/></svg>",
        "imprimir": "<svg viewBox=\"0 0 20 20\"><path d=\"M5 4.5C5 3.67 5.67 3 6.5 3h7c.83 0 1.5.67 1.5 1.5V5h.5A2.5 2.5 0 0 1 18 7.5v5c0 .83-.67 1.5-1.5 1.5H15v1.5c0 .83-.67 1.5-1.5 1.5h-7A1.5 1.5 0 0 1 5 15.5V14H3.5A1.5 1.5 0 0 1 2 12.5v-5A2.5 2.5 0 0 1 4.5 5H5zM6 5h8v-.5a.5.5 0 0 0-.5-.5h-7a.5.5 0 0 0-.5.5zm-1 8v-1.5c0-.83.67-1.5 1.5-1.5h7c.83 0 1.5.67 1.5 1.5V13h1.5a.5.5 0 0 0 .5-.5v-5c0-.83-.67-1.5-1.5-1.5h-11C3.67 6 3 6.67 3 7.5v5c0 .28.22.5.5.5zm1.5-2a.5.5 0 0 0-.5.5v4c0 .28.22.5.5.5h7a.5.5 0 0 0 .5-.5v-4a.5.5 0 0 0-.5-.5z\"/></svg>",
        "informacion": "<svg viewBox=\"0 0 20 20\"><path d=\"M10.5 8.91a.5.5 0 0 0-1 .09v4.6a.5.5 0 0 0 1-.1V8.91m.3-2.16a.75.75 0 1 0-1.5 0 .75.75 0 0 0 1.5 0M18 10a8 8 0 1 0-16 0 8 8 0 0 0 16 0M3 10a7 7 0 1 1 14 0 7 7 0 0 1-14 0\"/></svg>",
        "inicio": "<svg viewBox=\"0 0 20 20\"><path d=\"M9 2.39a1.5 1.5 0 0 1 2 0l5.5 4.94c.32.28.5.69.5 1.12v7.05c0 .83-.67 1.5-1.5 1.5H13a1.5 1.5 0 0 1-1.5-1.5V12a.5.5 0 0 0-.5-.5H9a.5.5 0 0 0-.5.5v3.5c0 .83-.67 1.5-1.5 1.5H4.5A1.5 1.5 0 0 1 3 15.5V8.45c0-.43.18-.84.5-1.12zm1.33.74a.5.5 0 0 0-.66 0l-5.5 4.94a.5.5 0 0 0-.17.38v7.05c0 .28.22.5.5.5H7a.5.5 0 0 0 .5-.5V12c0-.83.67-1.5 1.5-1.5h2c.83 0 1.5.67 1.5 1.5v3.5c0 .28.22.5.5.5h2.5a.5.5 0 0 0 .5-.5V8.45a.5.5 0 0 0-.17-.38z\"/></svg>",
        "libro": "<svg viewBox=\"0 0 20 20\"><path d=\"M10 16c-.46.6-1.18 1-2 1H3.5A1.5 1.5 0 0 1 2 15.5v-11C2 3.67 2.67 3 3.5 3H8c.82 0 1.54.4 2 1 .46-.6 1.18-1 2-1h4.5c.83 0 1.5.67 1.5 1.5v11c0 .83-.67 1.5-1.5 1.5H12a2.5 2.5 0 0 1-2-1M3 4.5v11c0 .28.22.5.5.5H8c.83 0 1.5-.67 1.5-1.5v-9C9.5 4.67 8.83 4 8 4H3.5a.5.5 0 0 0-.5.5m7.5 10c0 .83.67 1.5 1.5 1.5h4.5a.5.5 0 0 0 .5-.5v-11a.5.5 0 0 0-.5-.5H12c-.83 0-1.5.67-1.5 1.5z\"/></svg>",
        "licencia": "<svg viewBox=\"0 0 20 20\"><path d=\"M10.32 2.01 10 2a4 4 0 0 0-3.84 5.13l-3.98 3.99a.6.6 0 0 0-.18.42v2.86c0 .33.27.6.6.6h2.8a.6.6 0 0 0 .6-.6V13h1.9a.6.6 0 0 0 .6-.6v-1.7l.73-.73q-.32-.39-.56-.84l-1 .99a.6.6 0 0 0-.17.42V12H5.6a.6.6 0 0 0-.6.6V14H3v-2.3L7.32 7.4l-.12-.3a3 3 0 0 1 1.96-3.97q.5-.64 1.16-1.1m3.18 4.24a.75.75 0 1 0 0-1.5.75.75 0 0 0 0 1.5M9 6.5a4.5 4.5 0 1 1 7 3.74v2.05l.78.79a.6.6 0 0 1 0 .84L15.71 15l1.06 1.07a.6.6 0 0 1-.04.89l-2.36 1.88a.6.6 0 0 1-.74 0l-2.4-1.92a.6.6 0 0 1-.23-.47v-6.2A4.5 4.5 0 0 1 9 6.5M13.5 3a3.5 3.5 0 0 0-1.75 6.53.5.5 0 0 1 .25.43v6.3l2 1.6 1.75-1.4-1.03-1.04a.6.6 0 0 1 0-.84l1.07-1.08-.61-.62a.6.6 0 0 1-.18-.42v-2.5q.01-.28.25-.43A3.5 3.5 0 0 0 13.5 3\"/></svg>",
        "lista": "<svg viewBox=\"0 0 20 20\"><path d=\"M2 4.5c0-.28.22-.5.5-.5h11a.5.5 0 0 1 0 1h-11a.5.5 0 0 1-.5-.5m0 10c0-.28.22-.5.5-.5h10a.5.5 0 0 1 0 1h-10a.5.5 0 0 1-.5-.5M2.5 9a.5.5 0 0 0 0 1h15a.5.5 0 0 0 0-1z\"/></svg>",
        "llave": "<svg viewBox=\"0 0 20 20\"><path d=\"M15 6a1 1 0 1 1-2 0 1 1 0 0 1 2 0m-2.5-4a5.45 5.45 0 0 0-5.38 6.67q.08.42-.14.64l-4.54 4.54A1.5 1.5 0 0 0 2 14.91v1.59c0 .83.67 1.5 1.5 1.5h2c.83 0 1.5-.67 1.5-1.5V16h1a1 1 0 0 0 1-1v-1h1a1 1 0 0 0 1-1v-.18q.75.19 1.5.18c3.08 0 5.5-2.42 5.5-5.5S15.58 2 12.5 2M8 7.5C8 4.98 9.98 3 12.5 3S17 4.98 17 7.5 15.02 12 12.5 12q-1 .01-1.78-.35a.5.5 0 0 0-.72.45v.9H9a1 1 0 0 0-1 1v1H7a1 1 0 0 0-1 1v.5a.5.5 0 0 1-.5.5h-2a.5.5 0 0 1-.5-.5v-1.59a.5.5 0 0 1 .15-.35l4.54-4.54c.43-.43.52-1.04.4-1.56Q8 8 8 7.5\"/></svg>",
        "mas-vertical": "<svg viewBox=\"0 0 20 20\"><path d=\"M10 6a1.25 1.25 0 1 1 0-2.5A1.25 1.25 0 0 1 10 6m0 5.25a1.25 1.25 0 1 1 0-2.5 1.25 1.25 0 0 1 0 2.5m-1.25 4a1.25 1.25 0 1 0 2.5 0 1.25 1.25 0 0 0-2.5 0\"/></svg>",
        "mas": "<svg viewBox=\"0 0 20 20\"><path d=\"M6.25 10a1.25 1.25 0 1 1-2.5 0 1.25 1.25 0 0 1 2.5 0m5 0a1.25 1.25 0 1 1-2.5 0 1.25 1.25 0 0 1 2.5 0M15 11.25a1.25 1.25 0 1 0 0-2.5 1.25 1.25 0 0 0 0 2.5\"/></svg>",
        "maximizar": "<svg viewBox=\"0 0 20 20\"><path d=\"M15.5 4c.28 0 .5.22.5.5v6a.5.5 0 0 1-1 0V5.7L5.7 15h4.8a.5.5 0 0 1 0 1h-6a.5.5 0 0 1-.5-.5v-6a.5.5 0 0 1 1 0v4.8L14.3 5H9.5a.5.5 0 0 1 0-1z\"/></svg>",
        "mensaje": "<svg viewBox=\"0 0 20 20\"><path d=\"M10 2a8 8 0 1 1-3.61 15.14l-.12-.07-3.65.92a.5.5 0 0 1-.62-.45v-.08l.01-.08.92-3.64-.07-.12a8 8 0 0 1-.83-2.9l-.02-.37L2 10a8 8 0 0 1 8-8m0 1a7 7 0 0 0-6.1 10.42.5.5 0 0 1 .06.28l-.02.1-.75 3.01 3.02-.75.19-.01.09.02.09.04A7 7 0 1 0 10 3m.5 8a.5.5 0 0 1 .09 1H7.5a.5.5 0 0 1-.09-1h3.09m2-3a.5.5 0 0 1 .09 1H7.5a.5.5 0 0 1-.09-1h5.09\"/></svg>",
        "menu": "<svg viewBox=\"0 0 20 20\"><path d=\"M2 4.5c0-.28.22-.5.5-.5h15a.5.5 0 0 1 0 1h-15a.5.5 0 0 1-.5-.5m0 5c0-.28.22-.5.5-.5h15a.5.5 0 0 1 0 1h-15a.5.5 0 0 1-.5-.5m.5 4.5a.5.5 0 0 0 0 1h15a.5.5 0 0 0 0-1z\"/></svg>",
        "modo-claro": "<svg viewBox=\"0 0 20 20\"><path d=\"M10 2c.28 0 .5.22.5.5v1a.5.5 0 0 1-1 0v-1c0-.28.22-.5.5-.5m0 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8m0-1a3 3 0 1 1 0-6 3 3 0 0 1 0 6m7.5-2.5a.5.5 0 0 0 0-1h-1a.5.5 0 0 0 0 1zM10 16c.28 0 .5.22.5.5v1a.5.5 0 0 1-1 0v-1c0-.28.22-.5.5-.5m-6.5-5.5a.5.5 0 0 0 0-1H2.46a.5.5 0 0 0 0 1zm.65-6.35c.2-.2.5-.2.7 0l1 1a.5.5 0 1 1-.7.7l-1-1a.5.5 0 0 1 0-.7m.7 11.7a.5.5 0 0 1-.7-.7l1-1a.5.5 0 0 1 .7.7zm11-11.7a.5.5 0 0 0-.7 0l-1 1a.5.5 0 0 0 .7.7l1-1a.5.5 0 0 0 0-.7m-.7 11.7a.5.5 0 0 0 .7-.7l-1-1a.5.5 0 0 0-.7.7z\"/></svg>",
        "modo-oscuro": "<svg viewBox=\"0 0 20 20\"><path d=\"M15.5 13.5A6.98 6.98 0 0 1 4 14.39c2.83-1.09 4.56-2.42 5.6-4.4 1.04-2 1.33-4.16.75-6.9q1.36.17 2.58.87a7 7 0 0 1 2.55 9.54M5.45 16.92A7.98 7.98 0 1 0 9.88 2.04a.6.6 0 0 0-.61.73c.69 2.82.43 4.88-.55 6.76-.94 1.78-2.55 3.03-5.55 4.1a.6.6 0 0 0-.3.9 8 8 0 0 0 2.59 2.39\"/></svg>",
        "negrita": "<svg viewBox=\"0 0 20 20\"><path d=\"M5.5 4.25C5.5 3.56 6.06 3 6.75 3h3.5a4 4 0 0 1 3.17 6.44c.9.7 1.58 1.8 1.58 3.31A4.23 4.23 0 0 1 10.75 17h-4c-.69 0-1.25-.56-1.25-1.25zM8 11v3.5h2.75c.81 0 1.75-.62 1.75-1.75S11.56 11 10.75 11zm0-2.5h2.25a1.5 1.5 0 1 0 0-3H8z\"/></svg>",
        "nomina": "<svg viewBox=\"0 0 20 20\"><path d=\"M4.5 5.75a2.25 2.25 0 1 1 4.5 0 2.25 2.25 0 0 1-4.5 0M6.75 2.5a3.25 3.25 0 1 0 0 6.5 3.25 3.25 0 0 0 0-6.5M10 10a2 2 0 0 1 .7.13q-.74.26-1.2.87h-6a1 1 0 0 0-1 1v.16l.06.33c.07.27.2.64.45 1C3.49 14.2 4.5 15 6.75 15q1.42-.01 2.25-.37v1.06q-.91.3-2.25.31c-2.51 0-3.87-.92-4.57-1.93a4 4 0 0 1-.68-1.99V12c0-1.1.9-2 2-2zm3-3.5a1.5 1.5 0 1 1 3 0 1.5 1.5 0 0 1-3 0M14.5 4a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5M10 12.5c0-.83.67-1.5 1.5-1.5h6c.83 0 1.5.67 1.5 1.5v3c0 .83-.67 1.5-1.5 1.5h-6a1.5 1.5 0 0 1-1.5-1.5zm1 0v1c.83 0 1.5-.67 1.5-1.5h-1a.5.5 0 0 1-.5.5m7 1v-1a.5.5 0 0 1-.5-.5h-1c0 .83.67 1.5 1.5 1.5M16.5 16h1c0-.28.22-.5.5-.5v-1c-.83 0-1.5.67-1.5 1.5M11 14.5v1c.28 0 .5.22.5.5h1c0-.83-.67-1.5-1.5-1.5m3.5 1a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3\"/></svg>",
        "notificacion": "<svg viewBox=\"0 0 20 20\"><path d=\"M10 2a5.9 5.9 0 0 1 5.98 5.36l.02.22v3.82l.92 2.22.06.17.01.08.01.13a1 1 0 0 1-.75.97l-.11.02L16 15h-3.5v.17a2.5 2.5 0 0 1-5 0V15H4l-.26-.03-.13-.04a1 1 0 0 1-.6-1.05l.02-.13.05-.13L4 11.4V7.57A5.9 5.9 0 0 1 10 2m1.5 13h-3v.15a1.5 1.5 0 0 0 1.36 1.34l.14.01c.78 0 1.42-.6 1.5-1.36zM10 3a4.9 4.9 0 0 0-4.98 4.38L5 7.6v3.9l-.04.2L4 14h12l-.96-2.3-.04-.2V7.61A4.9 4.9 0 0 0 10 3\"/></svg>",
        "nube-desconectada": "<svg viewBox=\"0 0 20 20\"><path d=\"M2.85 2.15a.5.5 0 1 0-.7.7l3.67 3.67q-.37.8-.47 1.73H5.1A3.34 3.34 0 0 0 2 11.62 3.33 3.33 0 0 0 5.28 15h9.01l2.86 2.85a.5.5 0 0 0 .7-.7zM13.3 14h-8A2.33 2.33 0 0 1 3 11.62a2.33 2.33 0 0 1 2.28-2.37h.07a1 1 0 0 0 1-.9q.06-.57.23-1.06zM17 11.62c0 .9-.48 1.68-1.18 2.08l.73.73a3.4 3.4 0 0 0 1.45-2.8 3.33 3.33 0 0 0-3.28-3.38h-.07C14.4 5.92 12.82 4 10 4c-1.2 0-2.2.35-2.94.94l.71.71A3.8 3.8 0 0 1 10 5c2.1 0 3.45 1.32 3.65 3.35a1 1 0 0 0 1 .9h.07A2.33 2.33 0 0 1 17 11.62\"/></svg>",
        "nube": "<svg viewBox=\"0 0 20 20\"><path d=\"M10 4c2.82 0 4.41 1.92 4.65 4.25h.07A3.33 3.33 0 0 1 18 11.62 3.33 3.33 0 0 1 14.72 15H5.28A3.33 3.33 0 0 1 2 11.62c0-1.8 1.37-3.27 3.1-3.37h.25C5.6 5.9 7.18 4 10 4m0 1C7.89 5 6.55 6.32 6.35 8.35a1 1 0 0 1-1 .9h-.07A2.33 2.33 0 0 0 3 11.62 2.33 2.33 0 0 0 5.28 14h9.44A2.33 2.33 0 0 0 17 11.62a2.33 2.33 0 0 0-2.28-2.37h-.07a1 1 0 0 1-1-.9C13.45 6.32 12.11 5 10 5\"/></svg>",
        "opciones": "<svg viewBox=\"0 0 20 20\"><path d=\"M14.95 5a2.5 2.5 0 0 0-4.9 0H2.5a.5.5 0 0 0 0 1h7.55a2.5 2.5 0 0 0 4.9 0h2.55a.5.5 0 0 0 0-1zM12.5 7a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3m-2.55 7a2.5 2.5 0 0 0-4.9 0H2.5a.5.5 0 0 0 0 1h2.55a2.5 2.5 0 0 0 4.9 0h7.55a.5.5 0 0 0 0-1zM7.5 16a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3\"/></svg>",
        "ordenar-asc": "<svg viewBox=\"0 0 20 20\"><path d=\"M6.47 2.32a.5.5 0 0 0-.94 0l-2.75 7a.5.5 0 0 0 .94.36L4.38 8h3.24l.66 1.68a.5.5 0 0 0 .94-.36zM6 3.87 7.23 7H4.77zM4 11a.5.5 0 0 0 0 1h3.07l-3.49 5.22A.5.5 0 0 0 4 18h4a.5.5 0 0 0 0-1H4.93l3.49-5.22A.5.5 0 0 0 8 11zm10.5-9c.28 0 .5.22.5.5v13.8l2.15-2.15a.5.5 0 0 1 .7.7l-3 3a.5.5 0 0 1-.7 0l-3-3a.5.5 0 0 1 .7-.7L14 16.29V2.5c0-.28.22-.5.5-.5\"/></svg>",
        "ordenar-desc": "<svg viewBox=\"0 0 20 20\"><path d=\"M4 2a.5.5 0 0 0 0 1h3.07L3.58 8.22A.5.5 0 0 0 4 9h4a.5.5 0 1 0 0-1H4.93l3.49-5.22A.5.5 0 0 0 8 2zm2.47 8.32a.5.5 0 0 0-.94 0l-2.75 7a.5.5 0 1 0 .94.36L4.38 16h3.24l.66 1.68a.5.5 0 0 0 .94-.36zM6 11.87 7.23 15H4.77zM14.5 2c.28 0 .5.22.5.5v13.8l2.15-2.15a.5.5 0 0 1 .7.7l-3 3a.5.5 0 0 1-.7 0l-3-3a.5.5 0 0 1 .7-.7L14 16.29V2.5c0-.28.22-.5.5-.5\"/></svg>",
        "ordenar": "<svg viewBox=\"0 0 20 20\"><path d=\"M2.35 7.35 5 4.71V16.5a.5.5 0 0 0 1 0V4.7l2.65 2.65a.5.5 0 0 0 .7-.7l-3.49-3.5A.5.5 0 0 0 5.5 3a.5.5 0 0 0-.39.18L1.65 6.65a.5.5 0 1 0 .7.7m15.3 5.3L15 15.29V3.5a.5.5 0 0 0-1 0v11.8l-2.65-2.65a.5.5 0 0 0-.7.7l3.49 3.5a.5.5 0 0 0 .36.15.5.5 0 0 0 .39-.18l3.46-3.47a.5.5 0 1 0-.7-.7\"/></svg>",
        "pago": "<svg viewBox=\"0 0 20 20\"><path d=\"M13.5 13a.5.5 0 0 0 0 1h2a.5.5 0 0 0 0-1zM2 6.75A2.75 2.75 0 0 1 4.75 4h10.5A2.75 2.75 0 0 1 18 6.75v6.5A2.75 2.75 0 0 1 15.25 16H4.75A2.75 2.75 0 0 1 2 13.25zM4.75 5C3.78 5 3 5.78 3 6.75V8h14V6.75C17 5.78 16.22 5 15.25 5zM17 9H3v4.25c0 .97.78 1.75 1.75 1.75h10.5c.97 0 1.75-.78 1.75-1.75z\"/></svg>",
        "panel-der": "<svg viewBox=\"0 0 20 20\"><path d=\"M18 6a3 3 0 0 0-3-3H5a3 3 0 0 0-3 3v7a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3zm-6.5-2v11H5a2 2 0 0 1-2-2V6c0-1.1.9-2 2-2zm1 0H15a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-2.5z\"/></svg>",
        "panel-inferior": "<svg viewBox=\"0 0 20 20\"><path d=\"M5 3a3 3 0 0 0-3 3v7a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3V6a3 3 0 0 0-3-3zM3 6c0-1.1.9-2 2-2h10a2 2 0 0 1 2 2v5H3zm0 6h14v1a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z\"/></svg>",
        "panel-izq": "<svg viewBox=\"0 0 20 20\"><path d=\"M15 4a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3zM8.5 15H15a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2H8.5zM5 5a2 2 0 0 0-2 2v6c0 1.1.9 2 2 2h2.5V5z\"/></svg>",
        "pantalla-completa": "<svg viewBox=\"0 0 20 20\"><path d=\"M3 5c0-1.1.9-2 2-2h2a.5.5 0 0 1 0 1H5a1 1 0 0 0-1 1v2a.5.5 0 0 1-1 0zm9.5-1.5c0-.28.22-.5.5-.5h2a2 2 0 0 1 2 2v2a.5.5 0 0 1-1 0V5a1 1 0 0 0-1-1h-2a.5.5 0 0 1-.5-.5m-9 9c.28 0 .5.22.5.5v2a1 1 0 0 0 1 1h2a.5.5 0 0 1 0 1H5a2 2 0 0 1-2-2v-2c0-.28.22-.5.5-.5m13 0c.28 0 .5.22.5.5v2a2 2 0 0 1-2 2h-2a.5.5 0 0 1 0-1h2a1 1 0 0 0 1-1v-2c0-.28.22-.5.5-.5\"/></svg>",
        "pdf": "<svg viewBox=\"0 0 20 20\"><path d=\"M3 12a2 2 0 1 1 0 4H2v1.5a.5.5 0 0 1-1 0v-5c0-.28.22-.5.5-.5zm-1 3h1a1 1 0 1 0 0-2H2zm6-3a2 2 0 0 1 2 2v2a2 2 0 0 1-2 2H6.5a.5.5 0 0 1-.5-.5v-5c0-.28.22-.5.5-.5zm-1 5h1a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1H7zm7.1-4.99a.5.5 0 0 1 0 .98L14 13h-2v1.5h1.5a.5.5 0 0 1 0 1H12v2a.5.5 0 0 1-1 0v-5c0-.28.22-.5.5-.5H14zM10.6 2c.4 0 .78.16 1.06.44l3.91 3.91c.28.28.44.67.44 1.06V16a2 2 0 0 1-2 2h-1.09q.09-.23.09-.5V17h1a1 1 0 0 0 1-1v-2.39a1.5 1.5 0 0 0 0-2.23V8h-3.5A1.5 1.5 0 0 1 10 6.5V3H6a1 1 0 0 0-1 1v7.63a3 3 0 0 0-1-.52V4c0-1.1.9-2 2-2zM11 6.5c0 .28.22.5.5.5h3.3L11 3.2z\"/></svg>",
        "pegar-especial": "<svg viewBox=\"0 0 20 20\"><path d=\"M7.09 3c.2-.58.76-1 1.41-1h3c.65 0 1.2.42 1.41 1h1.59c.83 0 1.5.67 1.5 1.5v4.7q-.49-.13-1-.18V4.5a.5.5 0 0 0-.5-.5h-1.59c-.2.58-.76 1-1.41 1h-3a1.5 1.5 0 0 1-1.41-1H5.5a.5.5 0 0 0-.5.5v12c0 .28.22.5.5.5h4.1q.27.54.66 1H5.5A1.5 1.5 0 0 1 4 16.5v-12C4 3.67 4.67 3 5.5 3zM8.5 3a.5.5 0 0 0 0 1h3a.5.5 0 0 0 0-1zm3.57 8.44a2 2 0 0 1-1.44 2.48l-.46.12a5 5 0 0 0 .01 1.01l.35.09A2 2 0 0 1 12 17.66l-.13.42q.39.3.84.52l.32-.35a2 2 0 0 1 2.91 0l.34.36q.45-.2.82-.5l-.15-.55a2 2 0 0 1 1.43-2.48l.46-.12a5 5 0 0 0-.01-1.01l-.35-.09A2 2 0 0 1 17 11.34l.13-.42q-.39-.3-.84-.52l-.32.35a2 2 0 0 1-2.91 0l-.34-.36q-.45.2-.82.5zm2.43 4.06a1 1 0 1 1 0-2 1 1 0 0 1 0 2\"/></svg>",
        "pegar": "<svg viewBox=\"0 0 20 20\"><path d=\"M4.5 4h1.59c.2.58.76 1 1.41 1h3c.65 0 1.2-.42 1.41-1h1.59c.28 0 .5.22.5.5v1a.5.5 0 0 0 1 0v-1c0-.83-.67-1.5-1.5-1.5h-1.59c-.2-.58-.76-1-1.41-1h-3c-.65 0-1.2.42-1.41 1H4.5C3.67 3 3 3.67 3 4.5v12c0 .83.67 1.5 1.5 1.5h3a.5.5 0 0 0 0-1h-3a.5.5 0 0 1-.5-.5v-12c0-.28.22-.5.5-.5m3 0a.5.5 0 0 1 0-1h3a.5.5 0 0 1 0 1zm3 3C9.67 7 9 7.67 9 8.5v8c0 .83.67 1.5 1.5 1.5h5c.83 0 1.5-.67 1.5-1.5v-8c0-.83-.67-1.5-1.5-1.5zM10 8.5c0-.28.22-.5.5-.5h5c.28 0 .5.22.5.5v8a.5.5 0 0 1-.5.5h-5a.5.5 0 0 1-.5-.5z\"/></svg>",
        "pestana": "<svg viewBox=\"0 0 20 20\"><path d=\"M3 5.5A2.5 2.5 0 0 1 5.5 3h9A2.5 2.5 0 0 1 17 5.5v9a2.5 2.5 0 0 1-2.5 2.5h-9A2.5 2.5 0 0 1 3 14.5zM16 6v-.5c0-.83-.67-1.5-1.5-1.5H9v1.5c0 .28.22.5.5.5zM8 4H5.5C4.67 4 4 4.67 4 5.5v9c0 .83.67 1.5 1.5 1.5h9c.83 0 1.5-.67 1.5-1.5V7H9.5A1.5 1.5 0 0 1 8 5.5z\"/></svg>",
        "pin": "<svg viewBox=\"0 0 20 20\"><path d=\"M10.12 3.14a2 2 0 0 1 3.2-.52l4.06 4.05a2 2 0 0 1-.52 3.2l-3.46 1.74a1.5 1.5 0 0 0-.72.78L11.25 16a1 1 0 0 1-1.64.33L7 13.7 3.7 17H3v-.7L6.3 13l-2.62-2.61a1 1 0 0 1 .34-1.64L7.6 7.32q.52-.23.78-.72zm2.5.18a1 1 0 0 0-1.6.26L9.29 7.04a2.5 2.5 0 0 1-1.31 1.2L4.39 9.69l5.93 5.93 1.43-3.59a2.5 2.5 0 0 1 1.2-1.3l3.47-1.74a1 1 0 0 0 .25-1.6z\"/></svg>",
        "poliza": "<svg viewBox=\"0 0 20 20\"><path d=\"M6 10.5a.5.5 0 1 1 1 0 .5.5 0 0 1-1 0m.5 1.5a.5.5 0 1 0 0 1 .5.5 0 0 0 0-1M6 14.5a.5.5 0 1 1 1 0 .5.5 0 0 1-1 0M8.5 10a.5.5 0 0 0 0 1h5a.5.5 0 0 0 0-1zM8 12.5c0-.28.22-.5.5-.5h5a.5.5 0 0 1 0 1h-5a.5.5 0 0 1-.5-.5m.5 1.5a.5.5 0 0 0 0 1h5a.5.5 0 0 0 0-1zM6 2a2 2 0 0 0-2 2v12c0 1.1.9 2 2 2h8a2 2 0 0 0 2-2V7.41c0-.4-.16-.78-.44-1.06l-3.91-3.91A1.5 1.5 0 0 0 10.59 2zM5 4a1 1 0 0 1 1-1h4v3.5c0 .83.67 1.5 1.5 1.5H15v8a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1zm9.8 3h-3.3a.5.5 0 0 1-.5-.5V3.2z\"/></svg>",
        "portapapeles": "<svg viewBox=\"0 0 20 20\"><path d=\"M7.09 3c.2-.58.76-1 1.41-1h3c.65 0 1.2.42 1.41 1h1.59c.83 0 1.5.67 1.5 1.5v12c0 .83-.67 1.5-1.5 1.5h-9A1.5 1.5 0 0 1 4 16.5v-12C4 3.67 4.67 3 5.5 3zM8.5 3a.5.5 0 0 0 0 1h3a.5.5 0 0 0 0-1zM7.09 4H5.5a.5.5 0 0 0-.5.5v12c0 .28.22.5.5.5h9a.5.5 0 0 0 .5-.5v-12a.5.5 0 0 0-.5-.5h-1.59c-.2.58-.76 1-1.41 1h-3a1.5 1.5 0 0 1-1.41-1\"/></svg>",
        "quitar": "<svg viewBox=\"0 0 20 20\"><path d=\"M3 10c0-.28.22-.5.5-.5h13a.5.5 0 0 1 0 1h-13A.5.5 0 0 1 3 10\"/></svg>",
        "recibo": "<svg viewBox=\"0 0 20 20\"><path d=\"M4 5c0-1.1.9-2 2-2h7a2 2 0 0 1 2 2v7h3v2a3 3 0 0 1-3 3h-4.05q.05-.24.05-.5V16h3V5a1 1 0 0 0-1-1H6a1 1 0 0 0-1 1v6H4zm13 8h-2v3a2 2 0 0 0 2-2zM7 6.5c0-.28.22-.5.5-.5h4a.5.5 0 0 1 0 1h-4a.5.5 0 0 1-.5-.5m0 3c0-.28.22-.5.5-.5h4a.5.5 0 0 1 0 1h-4a.5.5 0 0 1-.5-.5m3 4c0-.83-.67-1.5-1.5-1.5h-6c-.83 0-1.5.67-1.5 1.5v3c0 .83.67 1.5 1.5 1.5h6c.83 0 1.5-.67 1.5-1.5zm-1 2v1a.5.5 0 0 0-.5.5h-1c0-.83.67-1.5 1.5-1.5M8.5 13c0 .28.22.5.5.5v1A1.5 1.5 0 0 1 7.5 13zm-6.5.5a.5.5 0 0 0 .5-.5h1c0 .83-.67 1.5-1.5 1.5zm.5 3.5a.5.5 0 0 0-.5-.5v-1c.83 0 1.5.67 1.5 1.5zM4 15a1.5 1.5 0 1 1 3 0 1.5 1.5 0 0 1-3 0\"/></svg>",
        "recientes": "<svg viewBox=\"0 0 20 20\"><path d=\"M10 2a8 8 0 1 1 0 16 8 8 0 0 1 0-16m0 1a7 7 0 1 0 0 14 7 7 0 0 0 0-14m-.5 2a.5.5 0 0 1 .5.41V10h2.5a.5.5 0 0 1 .09 1H9.5a.5.5 0 0 1-.5-.41V5.5c0-.28.22-.5.5-.5\"/></svg>",
        "reemplazar": "<svg viewBox=\"0 0 20 20\"><path d=\"M12.15 3.15c.2-.2.5-.2.7 0l3 3c.2.2.2.5 0 .7l-3 3a.5.5 0 0 1-.7-.7L14.29 7H4.5a.5.5 0 0 1 0-1h9.8l-2.15-2.15a.5.5 0 0 1 0-.7m-4.3 7c.2.2.2.5 0 .7L5.71 13h9.79a.5.5 0 0 1 0 1H5.7l2.15 2.15a.5.5 0 0 1-.7.7l-3-3a.5.5 0 0 1 0-.7l3-3c.2-.2.5-.2.7 0\"/></svg>",
        "rehacer": "<svg viewBox=\"0 0 20 20\"><path d=\"M15 2.5a.5.5 0 0 1 1 0v4.9a.6.6 0 0 1-.6.6h-4.9a.5.5 0 0 1 0-1h3.6l-3.48-3.02a4 4 0 1 0-5.24 6.04l8.17 7.1a.5.5 0 1 1-.66.76l-8.17-7.1a5 5 0 1 1 6.56-7.55L15 6.46z\"/></svg>",
        "reloj": "<svg viewBox=\"0 0 20 20\"><path d=\"M10 2a8 8 0 1 1 0 16 8 8 0 0 1 0-16m0 1a7 7 0 1 0 0 14 7 7 0 0 0 0-14m-.5 2a.5.5 0 0 1 .5.41V10h2.5a.5.5 0 0 1 .09 1H9.5a.5.5 0 0 1-.5-.41V5.5c0-.28.22-.5.5-.5\"/></svg>",
        "renombrar": "<svg viewBox=\"0 0 20 20\"><path d=\"M11.5 2a.5.5 0 0 1 0 1h-1v14h1a.5.5 0 0 1 0 1h-3a.5.5 0 0 1 0-1h1V3h-1a.5.5 0 0 1 0-1zm-3 3H5a2 2 0 0 0-2 2v6c0 1.1.9 2 2 2h3.5v1H5a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3h3.5zM15 4a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3h-3.5v-1H15a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-3.5V4z\"/></svg>",
        "reporte": "<svg viewBox=\"0 0 20 20\"><path d=\"M6.5 10a.5.5 0 0 0 0 1h7a.5.5 0 0 0 0-1zm0 2a.5.5 0 0 0 0 1h7a.5.5 0 0 0 0-1zm0 2a.5.5 0 0 0 0 1h7a.5.5 0 0 0 0-1zM4 4c0-1.1.9-2 2-2h4.59q.62.01 1.06.44l3.91 3.91c.28.28.44.67.44 1.06V16a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zm2-1a1 1 0 0 0-1 1v12a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1V8h-3.5A1.5 1.5 0 0 1 10 6.5V3zm5.5 4h3.3L11 3.2v3.3c0 .28.22.5.5.5\"/></svg>",
        "seleccionar-todo": "<svg viewBox=\"0 0 20 20\"><path d=\"M12.33 6.62c.2.19.23.5.05.7l-3.5 4a.5.5 0 0 1-.73.03l-2-2a.5.5 0 1 1 .7-.7l1.63 1.62 3.14-3.6a.5.5 0 0 1 .7-.05M3 6a3 3 0 0 1 3-3h6a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3zm3-2a2 2 0 0 0-2 2v6c0 1.1.9 2 2 2h6a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2zm-.25 12A3 3 0 0 0 8 17h4.5a4.5 4.5 0 0 0 4.5-4.5V8a3 3 0 0 0-1-2.23v6.73a3.5 3.5 0 0 1-3.5 3.5H5.75\"/></svg>",
        "sello": "<svg viewBox=\"0 0 20 20\"><path d=\"M4 3a2 2 0 0 0-2 2v3.67q.43-.53 1-.91V5a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H9.24l-.24.33V15h7a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2zm1 3.5c0-.28.22-.5.5-.5h9a.5.5 0 0 1 0 1h-9a.5.5 0 0 1-.5-.5m.5 8.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7m-2.5.24a4.5 4.5 0 0 0 5 0V18a.5.5 0 0 1-.8.4l-1.4-1.05a.5.5 0 0 0-.6 0L3.8 18.4A.5.5 0 0 1 3 18zM10.5 10a.5.5 0 0 0 0 1h4a.5.5 0 0 0 0-1z\"/></svg>",
        "sincronizar": "<svg viewBox=\"0 0 20 20\"><path d=\"M11.41 3.64a.5.5 0 0 0 0-.71L9.3.8a.5.5 0 0 0-.7.7l1 1a7.5 7.5 0 0 0-4.08 13.5.5.5 0 0 0 .6-.8A6.5 6.5 0 0 1 10.14 3.5L8.59 5.04a.5.5 0 0 0 .7.7zM8.6 16.36a.5.5 0 0 0 0 .71l2.12 2.12a.5.5 0 0 0 .7-.7l-1-1a7.5 7.5 0 0 0 4.07-13.5.5.5 0 1 0-.59.8q.37.28.7.61a6.5 6.5 0 0 1-4.73 11.1l1.55-1.55a.5.5 0 1 0-.7-.7z\"/></svg>",
        "subir": "<svg viewBox=\"0 0 20 20\"><path d=\"M15 3a.5.5 0 0 0 .09-.99H4a.5.5 0 0 0-.09.98L4 3zM9.5 18a.5.5 0 0 0 .5-.41V5.7l3.64 3.65c.17.18.44.2.64.06l.07-.06a.5.5 0 0 0 .06-.63l-.06-.07-4.5-4.5A.5.5 0 0 0 9.6 4h-.1a.5.5 0 0 0-.4.19L4.64 8.65a.5.5 0 0 0 .64.76l.07-.06L9 5.71V17.5c0 .28.22.5.5.5\"/></svg>",
        "subrayado": "<svg viewBox=\"0 0 20 20\"><path d=\"M6 3.5a.5.5 0 0 0-1 0v6.45A5 5 0 0 0 10 15c2.77 0 5-2.26 5-5.05V3.5a.5.5 0 0 0-1 0v6.45C14 12.2 12.2 14 10 14s-4-1.8-4-4.05zm-1 13c0-.28.22-.5.5-.5h9a.5.5 0 0 1 0 1h-9a.5.5 0 0 1-.5-.5\"/></svg>",
        "sumatoria": "<svg viewBox=\"0 0 20 20\"><path d=\"M4.04 3.8a.5.5 0 0 1 .46-.3h11a.5.5 0 1 1 0 1H5.67l4.56 4.73a.5.5 0 0 1 .02.67l-4.68 5.6h9.93a.5.5 0 1 1 0 1h-11a.5.5 0 0 1-.38-.82L9.2 9.6 4.14 4.35a.5.5 0 0 1-.1-.55\"/></svg>",
        "tabla": "<svg viewBox=\"0 0 20 20\"><path d=\"M17 5.5A2.5 2.5 0 0 0 14.5 3h-9A2.5 2.5 0 0 0 3 5.5v9A2.5 2.5 0 0 0 5.5 17h9a2.5 2.5 0 0 0 2.5-2.5zm-13 9V13h3v3H5.36A1.5 1.5 0 0 1 4 14.5m8-1.5v3H8v-3zm2.5 3H13v-3h3v1.64A1.5 1.5 0 0 1 14.5 16M12 8v4H8V8zm1 0h3v4h-3zm-1-4v3H8V4zm1 0h1.64A1.5 1.5 0 0 1 16 5.5V7h-3zM7 4v3H4V5.36A1.5 1.5 0 0 1 5.5 4zm0 4v4H4V8z\"/></svg>",
        "tablero": "<svg viewBox=\"0 0 20 20\"><path d=\"M3 6a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3zm3-2a2 2 0 0 0-2 2v1.06L9.5 7V4zm4.5 0v8H16V6a2 2 0 0 0-2-2zm5.5 9h-5.5v3H14a2 2 0 0 0 2-2zm-6.5 3V8L4 8.06V14c0 1.1.9 2 2 2z\"/></svg>",
        "tactil": "<svg viewBox=\"0 0 20 20\"><path d=\"M16 12.02q0 1.6-.6 3.08l-.6 1.42a2.6 2.6 0 0 1-1.17 1.29q-.4.21-.86.21h-2.55c-.77 0-1.49-.41-1.87-1.08-.5-.87-1.02-1.7-1.72-2.43l-1.32-1.39c-.44-.46-.97-.84-1.49-1.23l-.59-.45a.6.6 0 0 1-.23-.47c0-.75.54-1.57 1.22-1.79A3.3 3.3 0 0 1 7 9.47V4.5a1.5 1.5 0 0 1 2.05-1.4 1.5 1.5 0 0 1 2.9 0A1.5 1.5 0 0 1 14 4.5v.09A1.5 1.5 0 0 1 16 6zM12 4.5v4a.5.5 0 0 1-1 0v-5a.5.5 0 0 0-1 0v5a.5.5 0 0 1-1 0v-4a.5.5 0 0 0-1 0v6a.5.5 0 0 1-.85.37h-.01q-.31-.35-.72-.58c-.7-.35-2.22-.57-2.4.5l.53.4c.52.4 1.04.78 1.48 1.24l1.33 1.38c.75.79 1.31 1.7 1.85 2.63.21.36.6.58 1.01.58h2.55q.2 0 .4-.1.49-.26.71-.78l.59-1.42q.53-1.3.53-2.7V6a.5.5 0 0 0-1 0v3.5a.5.5 0 0 1-1 0v-5a.5.5 0 0 0-1 0\"/></svg>",
        "teclado": "<svg viewBox=\"0 0 20 20\"><path d=\"M5 12.5c0-.28.22-.5.5-.5h9a.5.5 0 0 1 0 1h-9a.5.5 0 0 1-.5-.5M11.5 8a.75.75 0 1 0 0-1.5.75.75 0 0 0 0 1.5m3.75-.75a.75.75 0 1 1-1.5 0 .75.75 0 0 1 1.5 0M5.5 8a.75.75 0 1 0 0-1.5.75.75 0 0 0 0 1.5m2.25 1.75a.75.75 0 1 1-1.5 0 .75.75 0 0 1 1.5 0m2.25.75A.75.75 0 1 0 10 9a.75.75 0 0 0 0 1.5m3.76-.75a.75.75 0 1 1-1.5 0 .75.75 0 0 1 1.5 0M8.5 8a.75.75 0 1 0 0-1.5.75.75 0 0 0 0 1.5M2 5.5C2 4.67 2.67 4 3.5 4h13c.83 0 1.5.67 1.5 1.5v8c0 .83-.67 1.5-1.5 1.5h-13A1.5 1.5 0 0 1 2 13.5zM3.5 5a.5.5 0 0 0-.5.5v8c0 .28.22.5.5.5h13a.5.5 0 0 0 .5-.5v-8a.5.5 0 0 0-.5-.5z\"/></svg>",
        "telefono": "<svg viewBox=\"0 0 20 20\"><path d=\"m6.99 2.07-.72.21a3.5 3.5 0 0 0-2.45 2.86q-.44 3.1 1.96 7.25t5.3 5.33a3.5 3.5 0 0 0 3.7-.7l.55-.52a2 2 0 0 0 .25-2.62L14.22 12a1.5 1.5 0 0 0-1.65-.56l-2.05.63-.06.01c-.22.04-.74-.45-1.4-1.58-.67-1.18-.82-1.87-.63-2.04l1.05-.98a2.5 2.5 0 0 0 .57-2.85l-.66-1.47a2 2 0 0 0-2.4-1.1m1.49 1.5.66 1.47a1.5 1.5 0 0 1-.35 1.71l-1.04.98c-.67.63-.45 1.71.45 3.27.85 1.47 1.62 2.19 2.45 2.06l.12-.02 2.09-.64a.5.5 0 0 1 .55.19l1.36 1.88a1 1 0 0 1-.13 1.3l-.54.52a2.5 2.5 0 0 1-2.65.5q-2.55-1.01-4.8-4.9T4.81 5.28a2.5 2.5 0 0 1 1.75-2.04l.72-.22a1 1 0 0 1 1.2.55\"/></svg>",
        "timbrar": "<svg viewBox=\"0 0 20 20\"><path d=\"M6 2a2 2 0 0 0-2 2v5.13A4 4 0 0 1 5 9V4a1 1 0 0 1 1-1h4v3.5c0 .83.67 1.5 1.5 1.5H15v8a1 1 0 0 1-1 1H8v1h6a2 2 0 0 0 2-2V7.4c0-.4-.16-.78-.44-1.06l-3.91-3.91A1.5 1.5 0 0 0 10.59 2zm8.8 5h-3.3a.5.5 0 0 1-.5-.5V3.2zM8 13a3 3 0 1 1-6 0 3 3 0 0 1 6 0m-1 3.46a4 4 0 0 1-4 0v2.29c0 .2.21.31.38.21L5 18l1.62.96c.17.1.38-.02.38-.21z\"/></svg>",
        "usuario": "<svg viewBox=\"0 0 20 20\"><path d=\"M10 2a4 4 0 1 0 0 8 4 4 0 0 0 0-8M7 6a3 3 0 1 1 6 0 3 3 0 0 1-6 0m-2 5a2 2 0 0 0-2 2c0 1.7.83 2.97 2.13 3.8A9 9 0 0 0 10 18c1.85 0 3.58-.39 4.87-1.2A4.4 4.4 0 0 0 17 13a2 2 0 0 0-2-2zm-1 2a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1c0 1.3-.62 2.28-1.67 2.95A8 8 0 0 1 10 17a8 8 0 0 1-4.33-1.05A3.4 3.4 0 0 1 4 13\"/></svg>",
        "usuarios": "<svg viewBox=\"0 0 20 20\"><path d=\"M10 3a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3M7.5 4.5a2.5 2.5 0 1 1 5 0 2.5 2.5 0 0 1-5 0m8-.5a1 1 0 1 0 0 2 1 1 0 0 0 0-2m-2 1a2 2 0 1 1 4 0 2 2 0 0 1-4 0m-10 0a1 1 0 1 1 2 0 1 1 0 0 1-2 0m1-2a2 2 0 1 0 0 4 2 2 0 0 0 0-4m.6 12H5a2 2 0 0 1-2-2V9.25c0-.14.11-.25.25-.25h1.76q.06-.55.37-1H3.25C2.56 8 2 8.56 2 9.25V13a3 3 0 0 0 3.4 2.97 5 5 0 0 1-.3-.97m9.5.97q.2.03.4.03a3 3 0 0 0 3-3V9.25C18 8.56 17.44 8 16.75 8h-2.13q.3.45.37 1h1.76q.23.02.25.25V13a2 2 0 0 1-2.1 2q-.1.5-.3.97M7.25 8C6.56 8 6 8.56 6 9.25V14a4 4 0 0 0 8 0V9.25C14 8.56 13.44 8 12.75 8zM7 9.25c0-.14.11-.25.25-.25h5.5q.23.02.25.25V14a3 3 0 1 1-6 0z\"/></svg>",
        "validar": "<svg viewBox=\"0 0 20 20\"><path d=\"M9.72 2.08a.5.5 0 0 1 .56 0q2.9 1.94 6.3 2.43A.5.5 0 0 1 17 5v4.6q-.48-.25-1-.4V5.44a16 16 0 0 1-5.6-2.08L10 3.1l-.4.25A16 16 0 0 1 4 5.43V9.5c0 3.24 1.8 5.64 5.48 7.25q.3.65.74 1.2l-.04.02a.5.5 0 0 1-.36 0C5.31 16.23 3 13.39 3 9.5V5a.5.5 0 0 1 .43-.5 15 15 0 0 0 6.3-2.42M19 14.5a4.5 4.5 0 1 1-9 0 4.5 4.5 0 0 1 9 0m-2.15-1.85a.5.5 0 0 0-.7 0l-2.65 2.64-.65-.64a.5.5 0 0 0-.7.7l1 1c.2.2.5.2.7 0l3-3a.5.5 0 0 0 0-.7\"/></svg>",
        "ventana": "<svg viewBox=\"0 0 20 20\"><path d=\"M6 3a3 3 0 0 0-3 3v8a3 3 0 0 0 3 3h8a3 3 0 0 0 3-3V6a3 3 0 0 0-3-3zM4 6c0-1.1.9-2 2-2h8a2 2 0 0 1 2 2zm0 1h12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z\"/></svg>",
        "vista-previa": "<svg viewBox=\"0 0 20 20\"><path d=\"M4 4c0-1.1.9-2 2-2h4.59q.62.01 1.06.44l3.91 3.91c.28.28.44.67.44 1.06V16a2 2 0 0 1-2 2h-2.09a2 2 0 0 0-.35-.56l-.44-.44H14a1 1 0 0 0 1-1V8h-3.5A1.5 1.5 0 0 1 10 6.5V3H6a1 1 0 0 0-1 1v5.03q-.52.05-1 .23zm7.5 3h3.3L11 3.2v3.3c0 .28.22.5.5.5m-6 10q1.2-.02 2.1-.7l2.55 2.55a.5.5 0 1 0 .7-.7L8.3 15.6A3.5 3.5 0 1 0 5.5 17m0-1a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5\"/></svg>",
        "xml": "<svg viewBox=\"0 0 20 20\"><path d=\"M12.64 1.02a.5.5 0 0 1 .34.62l-5 17a.5.5 0 0 1-.96-.28l5-17a.5.5 0 0 1 .62-.34M5.13 5.17a.5.5 0 0 1 .74.66L2.17 10l3.7 4.17a.5.5 0 0 1-.74.66l-4-4.5a.5.5 0 0 1 0-.66zm9.04-.04a.5.5 0 0 1 .7.04l4 4.5a.5.5 0 0 1 0 .66l-4 4.5a.5.5 0 0 1-.74-.66l3.7-4.17-3.7-4.17a.5.5 0 0 1 .04-.7\"/></svg>",
        "zip": "<svg viewBox=\"0 0 20 20\"><path d=\"M6.98 3c.47 0 .91.18 1.24.51L9.71 5h5.79A2.5 2.5 0 0 1 18 7.5v7a2.5 2.5 0 0 1-2.5 2.5H15v.54c0 .25-.2.46-.46.46h-3.08l-.1-.01a.46.46 0 0 1-.36-.45V17H4.5A2.5 2.5 0 0 1 2 14.5v-9A2.5 2.5 0 0 1 4.5 3zM13 13a1 1 0 0 0-1 1v3h2v-3a1 1 0 0 0-1-1M8.15 7.56A1.5 1.5 0 0 1 7.09 8H3v6.5c0 .83.67 1.5 1.5 1.5H11v-2a2 2 0 1 1 4 0v2h.5c.83 0 1.5-.67 1.5-1.5v-7c0-.83-.67-1.5-1.5-1.5H9.7zM13 12h-1.5a.5.5 0 0 1 0-1H13zm1.5-2a.5.5 0 0 1 0 1H13v-1zM13 10h-1.5a.5.5 0 0 1 0-1H13zm1.5-2a.5.5 0 0 1 0 1H13V8zM13 8h-1.5a.5.5 0 0 1 0-1H13zM4.5 4C3.67 4 3 4.67 3 5.5V7h4.09a.5.5 0 0 0 .35-.15L8.79 5.5 7.51 4.22A.8.8 0 0 0 6.98 4z\"/></svg>",
        "zoom-mas": "<svg viewBox=\"0 0 20 20\"><path d=\"M8.5 5.5c.28 0 .5.22.5.5v2h2a.5.5 0 0 1 0 1H9v2a.5.5 0 0 1-1 0V9H6a.5.5 0 0 1 0-1h2V6c0-.28.22-.5.5-.5m0-3.5a6.5 6.5 0 0 1 4.94 10.73l3.41 3.42a.5.5 0 0 1-.63.76l-.07-.06-3.42-3.41A6.5 6.5 0 1 1 8.5 2m0 1a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11\"/></svg>",
        "zoom-menos": "<svg viewBox=\"0 0 20 20\"><path d=\"M11 8a.5.5 0 0 1 0 1H6a.5.5 0 0 1 0-1zM8.5 2a6.5 6.5 0 0 1 4.94 10.73l3.41 3.42a.5.5 0 0 1-.63.76l-.07-.06-3.42-3.41A6.5 6.5 0 1 1 8.5 2m0 1a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11\"/></svg>"
    });
})();

/* ===== src/office/js/20-ribbon.js ===== */
/*!
 * InduxsoftOffice · parte 20-ribbon: barra de título (marca, acceso rápido, título, búsqueda, extremo derecho),
 * fila de pestañas (Archivo, normales, contextuales, contraer), cinta adaptable con todos los controles del contrato
 * §4.3, información sobre herramientas enriquecida, KeyTips (Alt / F10), teclado y foco (F6).
 * Contrato: docs/office/contrato-0.1.md §3, §4, §5.3, §6, §11, §12, §15. Basada en la cinta de Códice XML Reports.
 */
(function ()
{
    'use strict';
    if (typeof window === 'undefined' || !window.InduxsoftOffice) return;
    var NS = window.InduxsoftOffice;
    var d = document, w = window;

    var SIZES = ['large', 'medium', 'small'];
    var ROWS = 3;                       // filas por columna dentro de un grupo
    var TIP_DELAY = 500;                // retardo de la descripción emergente (ms)

    // Paleta tipo Office: colores del tema (10) con 5 tonos cada uno, y colores estándar.
    var THEME = ['ffffff', '000000', 'e8e8e8', '0e2841', '156082', 'e97132', '196b24', '0f9ed5', 'a02b93', '4ea72e'];
    var STANDARD = ['c00000', 'ff0000', 'ffc000', 'ffff00', '92d050', '00b050', '00b0f0', '0070c0', '002060', '7030a0'];
    var COLOR_NAMES = { c00000: 'Rojo oscuro', ff0000: 'Rojo', ffc000: 'Naranja', ffff00: 'Amarillo', '92d050': 'Verde claro', '00b050': 'Verde',
        '00b0f0': 'Azul claro', '0070c0': 'Azul', '002060': 'Azul oscuro', '7030a0': 'Púrpura', ffffff: 'Blanco', '000000': 'Negro' };
    function shade(hex, f)
    {
        var n = parseInt(hex, 16), r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
        if (f > 0) { r += (255 - r) * f; g += (255 - g) * f; b += (255 - b) * f; }
        else { r *= 1 + f; g *= 1 + f; b *= 1 + f; }
        return [r, g, b].map(function (x) { return ('0' + Math.round(x).toString(16)).slice(-2); }).join('');
    }
    function normHex(v)
    {
        var s = String(v == null ? '' : v).trim().replace(/^#/, '');
        if (/^[0-9a-f]{8}$/i.test(s)) s = s.slice(2);
        if (/^[0-9a-f]{3}$/i.test(s)) s = s.split('').map(function (c) { return c + c; }).join('');
        return /^[0-9a-f]{6}$/i.test(s) ? '#' + s.toLowerCase() : null;
    }
    function strip(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase(); }
    function argKey(a) { return a === undefined ? '' : ':' + (typeof a === 'object' ? JSON.stringify(a) : String(a)); }
    function ctlId(c) { return c.id || (c.command ? c.command + argKey(c.arg) : null); }

    InduxsoftOffice._module('ribbon', 20, function install(app, def, api)
    {
        var h = api.h, icon = api.icon, val = api.val, isFn = api.isFn;
        var commands = app.commands;
        var top = api.regions.top;
        var ribbonDef = normRibbon(def.ribbon);
        var tipOf = new WeakMap();          // elemento -> () => {title, description, shortcut}
        var controls = {};                  // id -> [C]
        var allControls = [];               // C de todas las pestañas
        var tabs = [];                      // T: { t, id, set, btn, panel, groups:[G], visible }
        var sets = [];                      // conjuntos contextuales: { s, el, label, tabs:[T], visible }
        var activeId = null;
        var collapsed = !!api.store.get('ribbon.collapsed', !!ribbonDef.collapsed);
        var popped = false;
        var qatPrefs = api.store.get('qat', null) || { hide: [], below: false };
        if (!Array.isArray(qatPrefs.hide)) qatPrefs.hide = [];
        var myBindings = {};                // combo|comando -> { alive }
        var built = false;
        var booted = false;                 // true cuando createApp ya devolvió (primer refresco)

        function normRibbon(r)
        {
            if (Array.isArray(r)) r = { tabs: r };
            r = r || {};
            return { tabs: r.tabs || [], contextual: r.contextual || [], collapsed: r.collapsed, simplified: r.simplified };
        }
        function cmdMeta(id) { return id ? commands.meta(id) : {}; }
        function ctxFor(C, source) { return api.ctx({ source: source || 'ribbon', control: C ? ctlRef(C) : null }); }
        function ctlRef(C) { return { id: C.id, type: C.type, el: C.el, def: C.c }; }

        // ================================================================== estructura
        var markEl = h('div', { class: 'ox-app-mark', 'aria-hidden': 'true', 'data-ox-id': 'app-mark' });
        var qatEl = h('div', { class: 'ox-qat', role: 'toolbar', 'aria-label': 'Barra de herramientas de acceso rápido', 'data-ox-id': 'qat' });
        var titleEl = h('div', { class: 'ox-title', 'data-ox-id': 'title' });
        var searchEl = null, searchInput = null;
        var endEl = h('div', { class: 'ox-titlebar-end', 'data-ox-id': 'title-end' });
        var leftEl = h('div', { class: 'ox-titlebar-start' }, markEl, qatEl);
        var centerEl = h('div', { class: 'ox-titlebar-center' });
        var titlebar = h('div', { class: 'ox-titlebar', 'data-ox-id': 'titlebar' }, leftEl, centerEl, endEl);

        var fileBtn = h('button', { class: 'ox-tab ox-tab-file', type: 'button', 'data-ox-id': 'tab-file', 'aria-haspopup': 'true' }, (def.backstage && def.backstage.title) || 'Archivo');
        var tablist = h('div', { class: 'ox-tablist', role: 'tablist', 'aria-label': 'Cinta de opciones' });
        var moreBtn = h('button', { class: 'ox-tab ox-tab-more', type: 'button', 'data-ox-id': 'tab-more', 'aria-haspopup': 'menu', 'aria-expanded': 'false', hidden: true }, 'Más', icon('chev-abajo', 12));
        var pinBtn = h('button', { class: 'ox-ribbon-pin', type: 'button', 'data-ox-id': 'ribbon-toggle' });
        var tabrow = h('div', { class: 'ox-tabrow', 'data-ox-id': 'tabrow' }, fileBtn, tablist, moreBtn, h('div', { class: 'ox-tabrow-fill' }), pinBtn);
        var panelHost = h('div', { class: 'ox-ribbon-panels' });
        var card = h('div', { class: 'ox-ribbon-card', 'data-ox-id': 'ribbon' }, panelHost);
        var qatBelow = h('div', { class: 'ox-qat-below', hidden: true });
        var ribbonEl = h('div', { class: 'ox-ribbon' }, titlebar, tabrow, card, qatBelow);
        top.append(ribbonEl);
        if (!ribbonDef.tabs.length && !ribbonDef.contextual.length) { tabrow.hidden = true; card.hidden = true; }

        // ------------------------------------------------------------------ marca
        (function ()
        {
            var m = def.appMark;
            if (!m) { markEl.hidden = true; return; }
            if (typeof m === 'string') m = { text: m };
            if (m.color) markEl.style.background = m.color;
            if (m.src) { markEl.classList.add('has-img'); markEl.append(h('img', { src: m.src, alt: '' })); }
            else if (m.icon) markEl.append(icon(m.icon, 16));
            else markEl.textContent = String(m.text || '').slice(0, 3);
            if (m.text && String(m.text).length > 2) markEl.classList.add('is-wide');
        })();

        // ------------------------------------------------------------------ búsqueda
        if (def.search)
        {
            var sd = def.search === true ? {} : def.search;
            searchInput = h('input', { class: 'ox-search-input', type: 'search', placeholder: sd.placeholder || 'Buscar (Alt+Q)', 'aria-label': sd.label || 'Buscar', spellcheck: 'false', autocomplete: 'off', 'data-ox-id': 'search', 'aria-keyshortcuts': 'Alt+Q' });
            searchEl = h('div', { class: 'ox-search' }, icon('buscar', 16), searchInput);
            searchInput.addEventListener('keydown', function (e)
            {
                if (e.key === 'Enter') { e.preventDefault(); var txt = searchInput.value; if (sd.command) commands.run(sd.command, txt, { source: 'ribbon', control: { id: 'search', type: 'search', el: searchInput, def: sd } }); }
                else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); searchInput.value = ''; searchInput.blur(); }
            });
            centerEl.append(searchEl);
            leftEl.append(titleEl);
            titlebar.classList.add('has-search');
        }
        else centerEl.append(titleEl);

        // ------------------------------------------------------------------ extremo derecho
        function buildTitleEnd()
        {
            endEl.replaceChildren();
            (def.titleEnd || []).forEach(function (c)
            {
                if (!c) return;
                var C = { c: c, id: ctlId(c) || api.uid('te'), type: c.type || 'button', dead: false };
                var lab = h('span', { class: 'ox-tb-label' });
                var ic = icon(null, 20);
                var b = h('button', { class: 'ox-tb-btn', type: 'button', 'data-ox-id': C.id }, ic, lab);
                C.el = b;
                b.addEventListener('click', function ()
                {
                    if (c.items) { openItems(C, c.items, b, false); return; }
                    runCmd(C, c.command, c.arg, 'ribbon');
                });
                if (c.items) b.setAttribute('aria-haspopup', 'menu');
                C.update = function ()
                {
                    var m = cmdMeta(c.command), label = c.label || m.label || '';
                    lab.textContent = c.showLabel === false ? '' : label;
                    lab.hidden = !lab.textContent;
                    b.setAttribute('aria-label', label);
                    setIcon(ic, c.icon !== undefined ? c.icon : m.icon);
                    var st = stateOf(C);
                    b.disabled = !st.enabled;
                    b.hidden = !st.visible;
                };
                tipOf.set(b, function () { return tipData(C); });
                endEl.append(b);
                if (booted) C.update();
                titleEndCtls.push(C);
            });
        }
        var titleEndCtls = [];

        // ================================================================== estado de controles
        function stateOf(C, argOverride)
        {
            var c = C.c, ctx = ctxFor(C), arg = argOverride !== undefined ? argOverride : c.arg;
            var st = c.command ? commands.state(c.command, arg, ctx) : null;
            var en;
            if (c.enabled !== undefined) en = !!val(c.enabled, ctx);
            else if (c.command) en = st.exists && st.enabled;
            else if (c.items) en = anyEnabled(c.items, ctx);
            else en = true;
            if (c.command && !st.exists) en = false;
            var ch = c.checked !== undefined ? !!val(c.checked, ctx) : (st ? st.checked : false);
            var vis = c.visible !== undefined ? !!val(c.visible, ctx) : true;
            var v;
            if (isFn(c.value)) v = val(c.value, ctx);
            else if (typeof c.value === 'string' && commands.has(c.value)) v = commands.state(c.value, undefined, ctx).value;
            else if (st && st.value !== undefined) v = st.value;
            else v = c.value;
            return { enabled: en, checked: ch, visible: vis, value: v, exists: st ? st.exists : true };
        }
        function anyEnabled(items, ctx)
        {
            var list = val(items, ctx) || [];
            return list.some(function (x)
            {
                if (!x || x === '-' || x.type === 'header' || x.type === 'separator') return false;
                if (x.enabled !== undefined) return !!val(x.enabled, ctx);
                if (x.items) return true;
                if (x.command) return commands.state(x.command, x.arg).enabled;
                return isFn(x.run);
            });
        }
        function labelOf(C) { var c = C.c; return c.label || cmdMeta(c.command).label || (C.type === 'gallery' ? ((C.group && C.group.g.label) || 'Galería') : '') || c.command || ''; }
        function iconOf(C) { var c = C.c; return c.icon !== undefined ? c.icon : cmdMeta(c.command).icon; }
        function shortcutOf(C) { var c = C.c; return c.shortcut || cmdMeta(c.command).shortcut || ''; }
        function tipData(C)
        {
            var c = C.c, t = c.tooltip, m = cmdMeta(c.command);
            var o = { title: labelOf(C), description: m.description || '', shortcut: shortcutOf(C) };
            if (typeof t === 'string') o.description = t;
            else if (t && typeof t === 'object') { if (t.title) o.title = t.title; if (t.description) o.description = t.description; if (t.image) o.image = t.image; }
            return o;
        }
        function setIcon(span, name)
        {
            if (!span) return;
            if (span._ico === name) return;
            span._ico = name;
            var u = name ? NS.icons.url(name) : '';
            span.classList.toggle('ox-ico-missing', !!name && !u);
            if (u) span.style.setProperty('--ico', u); else span.style.removeProperty('--ico');
            span.classList.toggle('ox-ico-color', !!u && NS.icons.isColor(name));
            span.classList.toggle('ox-ico-none', !name);
        }
        function setIcoSize(span, n)
        {
            if (!span) return;
            span.classList.remove('ox-ico-12', 'ox-ico-16', 'ox-ico-20', 'ox-ico-24', 'ox-ico-32');
            span.classList.add('ox-ico-' + n);
        }

        // ================================================================== ejecutar
        function runCmd(C, cmd, arg, source)
        {
            if (!cmd) return Promise.resolve();
            hideTip();
            var p = commands.run(cmd, arg, { source: source || 'ribbon', control: C ? ctlRef(C) : null });
            afterRun();
            return p;
        }
        function afterRun()
        {
            if (flyout) flyout.close();
            if (popped) setPopped(false);
        }

        // ================================================================== menús
        /** Copia los elementos y asigna keytips de una letra a los que no traen (para mostrar globos). */
        function withKeytips(items, ctx)
        {
            var list = val(items, ctx) || [];
            var used = {};
            list.forEach(function (x) { if (x && x.keytip) used[strip(x.keytip)] = 1; });
            return list.map(function (x)
            {
                if (!x || typeof x !== 'object' || x.type === 'header' || x.type === 'separator') return x;
                var y = Object.assign({}, x);
                if (y.items) y.items = withKeytips(y.items, ctx);
                if (!y.keytip)
                {
                    var lab = strip(y.label || cmdMeta(y.command).label || ''), k = null;
                    for (var i = 0; i < lab.length && !k; i++) { var ch = lab.charAt(i); if (/[A-Z0-9]/.test(ch) && !used[ch]) k = ch; }
                    for (var n = 1; n <= 9 && !k; n++) if (!used[String(n)]) k = String(n);
                    if (k) { used[k] = 1; y.keytip = k; }
                }
                return y;
            });
        }
        var menuHandle = null;
        function openItems(C, items, anchor, viaKey, focusFirst)
        {
            if (menuHandle && anchor.classList.contains('is-open')) { menuHandle.closeAll(); menuHandle = null; return; }
            hideTip();
            var ctx = ctxFor(C);
            var list = viaKey ? withKeytips(items, ctx) : items;
            var parentFly = flyout;
            anchor.setAttribute('aria-expanded', 'true');
            menuHandle = api.openMenu(list, anchor, {
                source: viaKey ? 'keytip' : 'ribbon', ctx: { control: ctlRef(C) }, focusFirst: !!(viaKey || focusFirst),
                className: viaKey ? 'ox-kt-show' : null,
                onClose: function () { anchor.setAttribute('aria-expanded', 'false'); menuHandle = null; restoreFocus(anchor); }
            });
            if (menuHandle && menuHandle.el)
            {
                // Al elegir un elemento, cerrar también la cinta emergente o el grupo plegado.
                menuHandle.el.addEventListener('click', function (e)
                {
                    var b = e.target.closest('.ox-menu-item');
                    if (b && !b.disabled && b.getAttribute('aria-haspopup') !== 'menu') setTimeout(function () { if (flyout === parentFly) afterRun(); }, 0);
                });
            }
            return menuHandle;
        }

        /** Al cerrar un menú o flotante, si el foco quedó en el aire, vuelve al control que lo abrió. */
        function restoreFocus(anchor)
        {
            setTimeout(function ()
            {
                var a = d.activeElement;
                if (a && a !== d.body && a.isConnected) return;
                if (!anchor || !anchor.isConnected || anchor.closest('[hidden]')) return;
                var f = anchor.matches('button, input, select') ? anchor : (anchor.querySelector('input, button:not([tabindex="-1"])') || anchor.querySelector('button'));
                if (f && !f.disabled) f.focus({ preventScroll: true });
            }, 0);
        }

        // ------------------------------------------------------------------ flotantes propios (galería, paleta)
        function openPopup(el, anchor, o)
        {
            o = o || {};
            api.closeAllPopups();
            hideTip();
            var closed = false;
            el.classList.add('ox-rb-pop');
            api.place(el, anchor, { place: 'below', align: o.align, container: api.regions.overlay });
            anchor.classList.add('is-open');
            anchor.setAttribute('aria-expanded', 'true');
            var undo = api.dismissOnOutside(el, function () { handle.close(); }, [anchor]);
            var unreg;
            var handle = {
                el: el,
                close: function ()
                {
                    if (closed) return; closed = true;
                    undo(); el.remove(); unreg();
                    anchor.classList.remove('is-open');
                    anchor.setAttribute('aria-expanded', 'false');
                    restoreFocus(anchor);
                    if (o.onClose) o.onClose();
                },
                closeAll: function () { handle.close(); }
            };
            unreg = api.registerPopup(handle);
            return handle;
        }

        // ================================================================== controles
        /**
         * Crea el objeto de control C = { c, id, type, el, update(), setLevel(n), slot(), targets(), focusEl }.
         * o.inRow: dentro de un stack de fila (botones solo ícono, sin etiqueta visible en campos).
         */
        function buildControl(c, o)
        {
            o = o || {};
            if (typeof c === 'string') c = c === '-' || c === '|' ? { type: 'separator' } : { command: c };
            var type = c.type || 'button';
            var C = { c: c, type: type, id: ctlId(c) || api.uid('ctl'), level: 0, inRow: !!o.inRow, dead: false, children: [], tab: o.tab, group: o.group };
            C.baseSize = SIZES.indexOf(c.size) >= 0 ? c.size : (type === 'color' ? 'small' : 'medium');
            if (o.inRow && (type === 'button' || type === 'toggle' || type === 'menu' || type === 'split' || type === 'color')) C.baseSize = 'small';
            C.size = C.baseSize;
            var f = BUILD[type];
            if (!f) { api.warn('tipo de control desconocido: ' + type); f = BUILD.label; }
            f(C);
            if (C.el && !C.el.hasAttribute('data-ox-id')) C.el.setAttribute('data-ox-id', C.id);
            if (C.el) C.el.classList.add('ox-rb-ctl');
            C.setLevel = C.setLevel || function () { };
            C.slot = C.slot || function () { return 'row'; };
            C.targets = C.targets || function () { return []; };
            (controls[C.id] = controls[C.id] || []).push(C);
            allControls.push(C);
            regShortcut(C);
            return C;
        }
        function sizeFor(C, lvl)
        {
            if (C.inRow) return 'small';
            var i = SIZES.indexOf(C.baseSize) + (lvl >= 2 ? 2 : lvl);
            var s = SIZES[Math.min(2, i)];
            if (s === 'small' && !iconOf(C) && C.type !== 'color') s = 'medium';
            return s;
        }
        function regShortcut(C)
        {
            var c = C.c;
            if (!c.shortcut || !c.command) return;
            var combo = api.normCombo(c.shortcut);
            var cd = commands.get(c.command);
            if (cd && cd.shortcut && api.normCombo(cd.shortcut) === combo) return;
            var key = combo + '|' + c.command + argKey(c.arg);
            if (myBindings[key]) { myBindings[key].owners.push(C); return; }
            var rec = myBindings[key] = { owners: [C] };
            api.shortcuts.add(c.shortcut, c.command, c.arg, {
                source: 'ribbon',
                when: function () { return rec.owners.some(function (x) { return !x.dead; }); }
            });
        }
        /** Botón genérico con ícono y texto. */
        function mkButton(C, cls, extra)
        {
            var ic = icon(null, 16);
            var lab = h('span', { class: 'ox-rb-label' });
            var b = h('button', Object.assign({ class: 'ox-rb ' + (cls || ''), type: 'button' }, extra || {}), ic, lab);
            b._ic = ic; b._lab = lab;
            tipOf.set(b, function () { return tipData(C); });
            return b;
        }
        function paintButton(C, b, size, withCaret)
        {
            var lab = labelOf(C);
            b._lab.textContent = lab;
            if (withCaret && !b._caret) { b._caret = h('span', { class: 'ox-caret', 'aria-hidden': 'true' }); }
            if (b._caret) { if (size === 'large') b._lab.append(b._caret); else b.append(b._caret); }
            setIcon(b._ic, iconOf(C));
            setIcoSize(b._ic, size === 'large' ? 32 : 16);
            b.setAttribute('aria-label', lab);
            var sc = shortcutOf(C);
            if (sc) b.setAttribute('aria-keyshortcuts', sc); else b.removeAttribute('aria-keyshortcuts');
        }
        function setSizeClass(el, size)
        {
            el.classList.remove('ox-sz-large', 'ox-sz-medium', 'ox-sz-small');
            el.classList.add('ox-sz-' + size);
        }

        var BUILD = {};

        // --- button / toggle -------------------------------------------------------------------
        BUILD.button = function (C)
        {
            var c = C.c, b = mkButton(C, 'ox-rb-btn');
            C.el = b; C.focusEl = b;
            if (C.type === 'toggle') b.setAttribute('aria-pressed', 'false');
            b.addEventListener('click', function () { runCmd(C, c.command, c.arg, 'ribbon'); });
            C.setLevel = function (lvl) { C.level = lvl; C.size = sizeFor(C, lvl); setSizeClass(b, C.size); paintButton(C, b, C.size); };
            C.slot = function () { return C.size === 'large' ? 'tall' : 'row'; };
            C.update = function ()
            {
                var st = stateOf(C);
                b.disabled = !st.enabled;
                var showChk = C.type === 'toggle' || (c.checked !== undefined);
                b.classList.toggle('is-checked', st.checked && (showChk || st.checked));
                if (C.type === 'toggle') b.setAttribute('aria-pressed', st.checked ? 'true' : 'false');
                if (b._lab.textContent !== labelOf(C) || b._ic._ico !== iconOf(C)) paintButton(C, b, C.size);
                return setVis(C, st.visible);
            };
            C.targets = function () { return [{ el: b, key: c.keytip, C: C, act: function () { runCmd(C, c.command, c.arg, 'keytip'); } }]; };
            C.setLevel(0);
        };
        BUILD.toggle = BUILD.button;

        function setVis(C, v)
        {
            var was = !C.el.hidden;
            C.el.hidden = !v;
            return was !== !!v;
        }

        // --- checkbox --------------------------------------------------------------------------
        BUILD.checkbox = function (C)
        {
            var c = C.c;
            var box = h('span', { class: 'ox-rb-box', 'aria-hidden': 'true' }, icon('check', 12));
            var lab = h('span', { class: 'ox-rb-label' });
            var b = h('button', { class: 'ox-rb ox-rb-check ox-sz-medium', type: 'button', role: 'checkbox', 'aria-checked': 'false' }, box, lab);
            tipOf.set(b, function () { return tipData(C); });
            C.el = b; C.focusEl = b;
            b.addEventListener('click', function () { runCmd(C, c.command, c.arg, 'ribbon'); });
            C.update = function ()
            {
                var st = stateOf(C);
                b.disabled = !st.enabled;
                b.setAttribute('aria-checked', st.checked ? 'true' : 'false');
                b.classList.toggle('is-checked', st.checked);
                lab.textContent = labelOf(C);
                return setVis(C, st.visible);
            };
            C.targets = function () { return [{ el: b, key: c.keytip, C: C, act: function () { runCmd(C, c.command, c.arg, 'keytip'); } }]; };
        };

        // --- menu ------------------------------------------------------------------------------
        BUILD.menu = function (C)
        {
            var c = C.c, b = mkButton(C, 'ox-rb-btn ox-rb-menu', { 'aria-haspopup': 'menu', 'aria-expanded': 'false' });
            C.el = b; C.focusEl = b;
            b.addEventListener('click', function (e) { openItems(C, c.items || [], b, false, e.detail === 0); });
            b.addEventListener('keydown', function (e) { if (e.key === 'ArrowDown') { e.preventDefault(); e.stopPropagation(); openItems(C, c.items || [], b, false, true); } });
            C.setLevel = function (lvl) { C.level = lvl; C.size = sizeFor(C, lvl); setSizeClass(b, C.size); paintButton(C, b, C.size, true); };
            C.slot = function () { return C.size === 'large' ? 'tall' : 'row'; };
            C.update = function ()
            {
                var st = stateOf(C);
                b.disabled = !st.enabled;
                if (b._lab.firstChild && b._lab.firstChild.nodeValue !== labelOf(C)) paintButton(C, b, C.size, true);
                return setVis(C, st.visible);
            };
            C.targets = function () { return [{ el: b, key: c.keytip, C: C, act: function () { openItems(C, c.items || [], b, true); } }]; };
            C.setLevel(0);
        };

        // --- split -----------------------------------------------------------------------------
        BUILD.split = function (C)
        {
            var c = C.c;
            var main = mkButton(C, 'ox-rb-split-main');
            var arrow = h('button', { class: 'ox-rb ox-rb-split-arrow', type: 'button', 'aria-haspopup': 'menu', 'aria-expanded': 'false', tabindex: '-1' }, h('span', { class: 'ox-caret', 'aria-hidden': 'true' }));
            var wrap = h('div', { class: 'ox-rb-split' }, main, arrow);
            tipOf.set(arrow, function () { var t = tipData(C); return { title: t.title, description: t.description || 'Más opciones', shortcut: t.shortcut }; });
            C.el = wrap; C.focusEl = main;
            main.addEventListener('click', function () { runCmd(C, c.command, c.arg, 'ribbon'); });
            arrow.addEventListener('click', function (e) { openItems(C, c.items || [], wrap, false, e.detail === 0); });
            main.addEventListener('keydown', function (e) { if (e.key === 'ArrowDown') { e.preventDefault(); e.stopPropagation(); openItems(C, c.items || [], wrap, false, true); } });
            C.setLevel = function (lvl)
            {
                C.level = lvl; C.size = sizeFor(C, lvl); setSizeClass(wrap, C.size); setSizeClass(main, C.size);
                paintButton(C, main, C.size);
                if (C.size === 'large') arrow.prepend(main._lab); else main.append(main._lab);
                arrow.setAttribute('aria-label', labelOf(C) + ': más opciones');
            };
            C.slot = function () { return C.size === 'large' ? 'tall' : 'row'; };
            C.update = function ()
            {
                var st = stateOf(C);
                main.disabled = !st.enabled;
                arrow.disabled = !anyEnabled(c.items || [], ctxFor(C)) && !st.enabled;
                wrap.classList.toggle('is-disabled', main.disabled && arrow.disabled);
                return setVis(C, st.visible);
            };
            C.targets = function () { return [{ el: wrap, key: c.keytip, C: C, act: function () { openItems(C, c.items || [], wrap, true); } }]; };
            C.setLevel(0);
        };

        // --- color -----------------------------------------------------------------------------
        BUILD.color = function (C)
        {
            var c = C.c;
            var current = normHex(c.value) || '#c00000';
            var bar = h('span', { class: 'ox-rb-colorbar' });
            var main = mkButton(C, 'ox-rb-split-main ox-rb-colormain');
            main._ic.after(bar);
            var icoWrap = h('span', { class: 'ox-rb-colorico' });
            main.insertBefore(icoWrap, main._ic); icoWrap.append(main._ic, bar);
            var arrow = h('button', { class: 'ox-rb ox-rb-split-arrow', type: 'button', 'aria-haspopup': 'dialog', 'aria-expanded': 'false', tabindex: '-1' }, h('span', { class: 'ox-caret', 'aria-hidden': 'true' }));
            var wrap = h('div', { class: 'ox-rb-split ox-rb-color' }, main, arrow);
            tipOf.set(arrow, function () { var t = tipData(C); return { title: t.title, description: 'Elegir otro color' }; });
            C.el = wrap; C.focusEl = main;
            var paint = function () { bar.style.background = current; main.dataset.value = current; };
            paint();
            main.addEventListener('click', function () { runCmd(C, c.command, current, 'ribbon'); });
            var open = function (viaKey)
            {
                if (arrow.classList.contains('is-open')) { api.closeAllPopups(); return; }
                var pop = colorPalette(c.palette, current, function (hex)
                {
                    current = hex; paint(); hd.close();
                    runCmd(C, c.command, hex, viaKey ? 'keytip' : 'ribbon');
                }, labelOf(C));
                var hd = openPopup(pop, wrap, {});
                setTimeout(function () { var f = pop.querySelector('.ox-swatch.is-checked') || pop.querySelector('.ox-swatch'); if (f && (viaKey || viaKey === 0)) f.focus(); }, 0);
            };
            arrow.addEventListener('click', function (e) { open(e.detail === 0 ? 0 : false); });
            main.addEventListener('keydown', function (e) { if (e.key === 'ArrowDown') { e.preventDefault(); e.stopPropagation(); open(0); } });
            C.setLevel = function (lvl)
            {
                C.level = lvl; C.size = sizeFor(C, lvl); setSizeClass(wrap, C.size); setSizeClass(main, C.size);
                paintButton(C, main, C.size);
                if (C.size === 'large') arrow.prepend(main._lab); else main.append(main._lab);
                arrow.setAttribute('aria-label', labelOf(C) + ': elegir color');
            };
            C.slot = function () { return C.size === 'large' ? 'tall' : 'row'; };
            C.update = function ()
            {
                var st = stateOf(C, current);
                var v = normHex(st.value);
                if (v && v !== current) { current = v; paint(); }
                main.disabled = !st.enabled; arrow.disabled = !st.enabled;
                return setVis(C, st.visible);
            };
            C.targets = function () { return [{ el: wrap, key: c.keytip, C: C, act: function () { open(true); } }]; };
            C.setLevel(0);
        };

        function colorPalette(kind, current, onPick, label)
        {
            var pop = h('div', { class: 'ox-menu ox-palette', role: 'dialog', 'aria-label': label || 'Colores' });
            var grids = [];
            var sw = function (hex, title)
            {
                var hx = '#' + hex;
                var b = h('button', { class: 'ox-swatch' + (hx === current ? ' is-checked' : ''), type: 'button', title: title || hx, 'aria-label': title || hx, 'data-color': hx, style: { background: hx }, tabindex: '-1' });
                b.addEventListener('click', function () { onPick(hx); });
                return b;
            };
            var addGrid = function (title, list, cls)
            {
                if (title) pop.append(h('div', { class: 'ox-palette-title' }, title));
                var g = h('div', { class: 'ox-swatches' + (cls ? ' ' + cls : '') });
                list.forEach(function (x) { g.append(sw(x[0], x[1])); });
                pop.append(g); grids.push(g);
            };
            if (Array.isArray(kind))
                addGrid('Colores', kind.map(function (x) { var n = normHex(x) || '#000000'; return [n.slice(1), n]; }));
            else
            {
                if (kind !== 'estandar')
                {
                    addGrid('Colores del tema', THEME.map(function (x) { return [x, COLOR_NAMES[x] || ('#' + x)]; }));
                    var tints = [];
                    [0.8, 0.6, 0.4, -0.25, -0.5].forEach(function (f, i)
                    {
                        THEME.forEach(function (x)
                        {
                            var ff = x === 'ffffff' ? -[0.05, 0.15, 0.25, 0.35, 0.5][i] : (x === '000000' && f < 0 ? -f / 2 + 0.25 : f);
                            if (x === '000000' && f > 0) ff = [0.5, 0.35, 0.25, 0.15, 0.05][i];
                            var r = shade(x, ff);
                            tints.push([r, '#' + r]);
                        });
                    });
                    addGrid(null, tints, 'ox-swatches-tints');
                }
                addGrid('Colores estándar', STANDARD.map(function (x) { return [x, COLOR_NAMES[x] || ('#' + x)]; }));
            }
            pop.append(h('div', { class: 'ox-menu-sep' }));
            var native = h('input', { type: 'color', class: 'ox-color-native', value: current || '#000000', tabindex: '-1', 'aria-hidden': 'true' });
            native.addEventListener('change', function () { onPick(native.value.toLowerCase()); });
            var more = h('button', { class: 'ox-menu-item ox-palette-more', type: 'button' }, h('span', { class: 'ox-menu-icon' }, icon('color-fondo', 16)), h('span', { class: 'ox-menu-text' }, h('span', { class: 'ox-menu-label' }, 'Más colores…')));
            more.addEventListener('click', function () { if (native.showPicker) { try { native.showPicker(); return; } catch (e) { } } native.click(); });
            pop.append(more, native);
            // Flechas entre muestras (10 columnas).
            pop.addEventListener('keydown', function (e)
            {
                var all = Array.prototype.slice.call(pop.querySelectorAll('.ox-swatch'));
                var i = all.indexOf(d.activeElement);
                if (i < 0) { if (e.key === 'ArrowDown') { e.preventDefault(); all[0] && all[0].focus(); } return; }
                var n = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 10, ArrowUp: -10 }[e.key];
                if (n) { e.preventDefault(); var j = i + n; if (j >= all.length) { more.focus(); return; } if (j >= 0) all[j].focus(); }
                else if (e.key === 'Home') { e.preventDefault(); all[0].focus(); }
            });
            more.addEventListener('keydown', function (e) { if (e.key === 'ArrowUp') { e.preventDefault(); var a = pop.querySelectorAll('.ox-swatch'); a[a.length - 1].focus(); } });
            return pop;
        }

        // --- combo -----------------------------------------------------------------------------
        function fieldLabel(C)
        {
            if (C.inRow || C.c.showLabel === false) return null;
            return h('label', { class: 'ox-rb-flabel' });
        }
        BUILD.combo = function (C)
        {
            var c = C.c;
            var input = h('input', { class: 'ox-rb-input', type: 'text', spellcheck: 'false', autocomplete: 'off', role: 'combobox', 'aria-expanded': 'false', 'aria-autocomplete': 'list', style: { width: (c.width || 120) + 'px' } });
            if (c.editable === false) { input.readOnly = true; input.classList.add('is-readonly'); }
            var arrow = h('button', { class: 'ox-rb-drop', type: 'button', tabindex: '-1', 'aria-label': 'Abrir lista' }, icon('chev-abajo', 12));
            var box = h('div', { class: 'ox-rb-field' }, input, arrow);
            var lab = fieldLabel(C);
            var wrap = h('div', { class: 'ox-rb-combo' }, lab, box);
            tipOf.set(wrap, function () { return tipData(C); });
            C.el = wrap; C.focusEl = input;
            var last = '';
            var commit = function (v)
            {
                v = String(v == null ? '' : v).trim();
                input.value = v;
                if (v === '' || v === last) return;
                last = v;
                runCmd(C, c.command, v, 'ribbon');
            };
            var openList = function (focusFirst)
            {
                if (box.classList.contains('is-open')) { api.closeAllPopups(); return; }
                var opts = val(c.options, ctxFor(C)) || [];
                var cur = input.value;
                var items = opts.map(function (op)
                {
                    var v = Array.isArray(op) ? op[0] : op, t = Array.isArray(op) ? op[1] : op;
                    return { label: String(t), checked: String(v) === cur, run: function () { commit(v); input.focus(); } };
                });
                var hd = openItems(C, items, box, false, focusFirst);
                if (hd && hd.el) { hd.el.classList.add('ox-rb-list'); hd.el.style.minWidth = Math.max(box.offsetWidth, 80) + 'px'; input.setAttribute('aria-expanded', 'true'); var ck = hd.el.querySelector('.is-checked'); if (ck) ck.scrollIntoView({ block: 'nearest' }); }
            };
            arrow.addEventListener('click', function () { openList(false); });
            input.addEventListener('click', function () { if (input.readOnly) openList(false); });
            input.addEventListener('focus', function () { if (!input.readOnly) input.select(); });
            input.addEventListener('change', function () { commit(input.value); });
            input.addEventListener('keydown', function (e)
            {
                if (e.key === 'Enter') { e.preventDefault(); commit(input.value); }
                else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); input.value = last; input.blur(); }
                else if (e.key === 'ArrowDown' && e.altKey || (e.key === 'ArrowDown' && input.readOnly)) { e.preventDefault(); e.stopPropagation(); openList(true); }
                else if (e.key === 'F4') { e.preventDefault(); openList(true); }
            });
            C.setLevel = function (lvl) { C.level = lvl; if (lab) lab.hidden = lvl >= 2; };
            C.update = function ()
            {
                var st = stateOf(C);
                input.disabled = !st.enabled; arrow.disabled = !st.enabled;
                wrap.classList.toggle('is-disabled', !st.enabled);
                var label = labelOf(C);
                input.setAttribute('aria-label', label);
                if (lab && lab.textContent !== label) lab.textContent = label;
                if (d.activeElement !== input)
                {
                    var v = st.value == null ? '' : String(st.value);
                    input.value = v; last = v;
                }
                return setVis(C, st.visible);
            };
            C.targets = function () { return [{ el: box, key: c.keytip, C: C, act: function () { input.focus(); input.select(); } }]; };
        };

        // --- select ----------------------------------------------------------------------------
        BUILD.select = function (C)
        {
            var c = C.c;
            var sel = h('select', { class: 'ox-rb-select', style: { width: (c.width || 100) + 'px' } });
            var lab = fieldLabel(C);
            var wrap = h('div', { class: 'ox-rb-combo' }, lab, sel);
            tipOf.set(wrap, function () { return tipData(C); });
            C.el = wrap; C.focusEl = sel;
            var sig = '';
            var fill = function ()
            {
                var opts = val(c.options, ctxFor(C)) || [];
                var s = JSON.stringify(opts);
                if (s === sig) return; sig = s;
                sel.replaceChildren();
                opts.forEach(function (op) { var v = Array.isArray(op) ? op[0] : op, t = Array.isArray(op) ? op[1] : op; sel.append(h('option', { value: String(v) }, String(t))); });
            };
            sel.addEventListener('change', function () { runCmd(C, c.command, sel.value, 'ribbon'); });
            C.setLevel = function (lvl) { C.level = lvl; if (lab) lab.hidden = lvl >= 2; };
            C.update = function ()
            {
                fill();
                var st = stateOf(C);
                sel.disabled = !st.enabled;
                var label = labelOf(C);
                sel.setAttribute('aria-label', label);
                if (lab && lab.textContent !== label) lab.textContent = label;
                var v = st.value == null ? '' : String(st.value);
                if (d.activeElement !== sel && sel.value !== v) sel.value = v;
                return setVis(C, st.visible);
            };
            C.targets = function () { return [{ el: sel, key: c.keytip, C: C, act: function () { sel.focus(); } }]; };
        };

        // --- spin ------------------------------------------------------------------------------
        BUILD.spin = function (C)
        {
            var c = C.c;
            var input = h('input', { class: 'ox-rb-input', type: 'text', inputmode: 'decimal', role: 'spinbutton', spellcheck: 'false', autocomplete: 'off', style: { width: (c.width || 64) + 'px' } });
            var up = h('button', { class: 'ox-rb-spinbtn', type: 'button', tabindex: '-1', 'aria-label': 'Aumentar' }, icon('chev-arriba', 12));
            var dn = h('button', { class: 'ox-rb-spinbtn', type: 'button', tabindex: '-1', 'aria-label': 'Disminuir' }, icon('chev-abajo', 12));
            var unit = c.unit ? h('span', { class: 'ox-rb-unit' }) : null;
            var box = h('div', { class: 'ox-rb-field ox-rb-spinbox' }, input, unit, h('span', { class: 'ox-rb-spinbtns' }, up, dn));
            var lab = fieldLabel(C);
            var wrap = h('div', { class: 'ox-rb-combo ox-rb-spin' }, lab, box);
            tipOf.set(wrap, function () { return tipData(C); });
            C.el = wrap; C.focusEl = input;
            var last = '';
            var step = Number(c.step) || 1;
            var decs = (String(step).split('.')[1] || '').length;
            var clamp = function (n)
            {
                if (c.min !== undefined && n < c.min) n = c.min;
                if (c.max !== undefined && n > c.max) n = c.max;
                return Number(n.toFixed(decs));
            };
            var commit = function (n)
            {
                if (!isFinite(n)) { input.value = last; return; }
                n = clamp(n);
                input.value = String(n);
                input.setAttribute('aria-valuenow', String(n));
                if (String(n) === last) return;
                last = String(n);
                runCmd(C, c.command, n, 'ribbon');
            };
            var parse = function () { return parseFloat(String(input.value).replace(',', '.')); };
            var bump = function (k) { var n = parse(); if (!isFinite(n)) n = Number(last) || (c.min || 0); commit(n + k * step); };
            up.addEventListener('click', function () { bump(1); });
            dn.addEventListener('click', function () { bump(-1); });
            input.addEventListener('change', function () { commit(parse()); });
            input.addEventListener('focus', function () { input.select(); });
            input.addEventListener('keydown', function (e)
            {
                if (e.key === 'Enter') { e.preventDefault(); commit(parse()); }
                else if (e.key === 'ArrowUp') { e.preventDefault(); e.stopPropagation(); bump(1); }
                else if (e.key === 'ArrowDown') { e.preventDefault(); e.stopPropagation(); bump(-1); }
                else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); input.value = last; input.blur(); }
            });
            if (c.min !== undefined) input.setAttribute('aria-valuemin', c.min);
            if (c.max !== undefined) input.setAttribute('aria-valuemax', c.max);
            C.setLevel = function (lvl) { C.level = lvl; if (lab) lab.hidden = lvl >= 2; };
            C.update = function ()
            {
                var st = stateOf(C);
                input.disabled = up.disabled = dn.disabled = !st.enabled;
                wrap.classList.toggle('is-disabled', !st.enabled);
                var label = labelOf(C);
                input.setAttribute('aria-label', label);
                if (lab && lab.textContent !== label) lab.textContent = label;
                if (unit) unit.textContent = val(c.unit, ctxFor(C)) || '';
                if (d.activeElement !== input)
                {
                    var v = st.value == null ? '' : String(st.value);
                    input.value = v; last = v;
                    if (v !== '') input.setAttribute('aria-valuenow', v);
                }
                return setVis(C, st.visible);
            };
            C.targets = function () { return [{ el: box, key: c.keytip, C: C, act: function () { input.focus(); input.select(); } }]; };
        };

        // --- gallery ---------------------------------------------------------------------------
        BUILD.gallery = function (C)
        {
            var c = C.c;
            var big = c.itemSize === 'large';
            var cols = Math.max(1, c.columns || (big ? 4 : 6));
            var rows = Math.max(1, c.rows || (big ? 1 : 3));
            var inline = c.inline !== false;
            var row = 0, visCols = cols;
            var items = function () { return val(c.items, ctxFor(C)) || []; };
            var itemArg = function (x) { return x.arg !== undefined ? x.arg : x.id; };
            var itemChecked = function (x)
            {
                if (x.checked !== undefined) return !!val(x.checked, ctxFor(C));
                return c.command ? commands.state(c.command, itemArg(x)).checked : false;
            };
            var mkItem = function (x, inPop)
            {
                var lab = x.label || x.id || '';
                var b = h('button', { class: 'ox-gal-item' + (big ? ' is-large' : ''), type: 'button', role: 'option', 'aria-selected': 'false', 'aria-label': lab, tabindex: '-1', 'data-ox-id': C.id + ':' + (x.id || lab) },
                    x.preview ? h('span', { class: 'ox-gal-preview', html: String(x.preview) }) : (x.icon ? icon(x.icon, big ? 32 : 20) : null),
                    big || !x.icon && !x.preview ? h('span', { class: 'ox-gal-label' }, lab) : null);
                tipOf.set(b, function () { return { title: lab, description: x.description || '' }; });
                b.addEventListener('click', function () { if (inPop && popH) popH.close(); runCmd(C, c.command, itemArg(x), inPop === 'key' ? 'keytip' : 'ribbon'); });
                b._x = x;
                return b;
            };
            var view = h('div', { class: 'ox-gal-view', role: 'listbox', 'aria-orientation': 'horizontal' });
            var upB = h('button', { class: 'ox-gal-nav', type: 'button', tabindex: '-1', 'aria-label': 'Fila anterior' }, icon('chev-arriba', 12));
            var dnB = h('button', { class: 'ox-gal-nav', type: 'button', tabindex: '-1', 'aria-label': 'Fila siguiente' }, icon('chev-abajo', 12));
            var moreB = h('button', { class: 'ox-gal-nav ox-gal-more', type: 'button', tabindex: '-1', 'aria-label': 'Más', 'aria-haspopup': 'listbox', 'aria-expanded': 'false' }, h('span', { class: 'ox-gal-more-glyph' }));
            tipOf.set(moreB, function () { return { title: 'Más', description: labelOf(C) }; });
            var nav = h('div', { class: 'ox-gal-navs' }, upB, dnB, moreB);
            var strip_ = h('div', { class: 'ox-gal-inline' }, view, nav);
            var dropB = mkButton(C, 'ox-rb-btn ox-rb-menu ox-gal-dropbtn', { 'aria-haspopup': 'listbox', 'aria-expanded': 'false' });
            var wrap = h('div', { class: 'ox-rb-gallery' + (big ? ' is-large' : ''), style: { '--cols': cols, '--rows': rows } }, strip_, dropB);
            C.el = wrap; C.focusEl = null;
            var nodes = [];
            var sig = '';
            var rebuild = function ()
            {
                var list = items();
                var s = list.map(function (x) { return (x.id || '') + '|' + (x.label || ''); }).join('\n');
                if (s === sig) return; sig = s;
                nodes = list.map(function (x) { return mkItem(x, false); });
                view.replaceChildren.apply(view, nodes);
                showRow();
            };
            var maxRow = function () { return Math.max(0, Math.ceil(nodes.length / visCols) - rows); };
            var showRow = function ()
            {
                row = Math.max(0, Math.min(row, maxRow()));
                var a = row * visCols, z = a + rows * visCols;
                nodes.forEach(function (n, i) { n.hidden = i < a || i >= z; n.tabIndex = -1; });
                var f = nodes.slice(a, z).find(function (n) { return n.classList.contains('is-checked'); }) || nodes[a];
                if (f) f.tabIndex = 0;
                upB.disabled = row <= 0 || wrap._dis;
                dnB.disabled = row >= maxRow() || wrap._dis;
                wrap.style.setProperty('--vcols', visCols);
            };
            upB.addEventListener('click', function () { row--; showRow(); });
            dnB.addEventListener('click', function () { row++; showRow(); });
            var popH = null;
            var openDrop = function (anchor, viaKey)
            {
                if (popH) { popH.close(); return; }
                var pop = h('div', { class: 'ox-menu ox-gal-pop' + (viaKey ? ' ox-kt-show' : ''), role: 'listbox', 'aria-label': labelOf(C), style: { '--cols': cols } });
                var grid = h('div', { class: 'ox-gal-grid' + (big ? ' is-large' : '') });
                var list = items(), used = {};
                var pnodes = list.map(function (x)
                {
                    var b = mkItem(x, viaKey ? 'key' : true);
                    var chk = itemChecked(x);
                    b.classList.toggle('is-checked', chk); b.setAttribute('aria-selected', String(chk));
                    var k = x.keytip ? strip(x.keytip) : null;
                    if (!k) { var lb = strip(x.label || x.id); for (var i = 0; i < lb.length && !k; i++) if (/[A-Z0-9]/.test(lb[i]) && !used[lb[i]]) k = lb[i]; }
                    if (k) { used[k] = 1; b.dataset.keytip = k; }
                    grid.append(b);
                    return b;
                });
                pop.append(grid);
                pop.addEventListener('keydown', function (e)
                {
                    var i = pnodes.indexOf(d.activeElement);
                    var n = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols }[e.key];
                    if (n) { e.preventDefault(); var j = i < 0 ? 0 : Math.max(0, Math.min(pnodes.length - 1, i + n)); pnodes[j] && pnodes[j].focus(); return; }
                    if (e.key === 'Home') { e.preventDefault(); pnodes[0] && pnodes[0].focus(); return; }
                    if (e.key === 'End') { e.preventDefault(); pnodes.length && pnodes[pnodes.length - 1].focus(); return; }
                    if (e.key.length === 1 && !e.ctrlKey && !e.altKey)
                    {
                        var hit = pnodes.find(function (b) { return b.dataset.keytip === strip(e.key); });
                        if (hit) { e.preventDefault(); hit.click(); }
                    }
                });
                popH = openPopup(pop, anchor === dropB ? dropB : strip_, { onClose: function () { popH = null; moreB.setAttribute('aria-expanded', 'false'); } });
                if (anchor !== dropB) { pop.style.minWidth = strip_.offsetWidth + 'px'; api.place(pop, strip_, { place: 'point', container: api.regions.overlay }); }
                moreB.setAttribute('aria-expanded', 'true');
                setTimeout(function () { var f = pnodes.find(function (b) { return b.classList.contains('is-checked'); }) || pnodes[0]; if (f) f.focus(); }, 0);
            };
            moreB.addEventListener('click', function () { openDrop(strip_, false); });
            dropB.addEventListener('click', function () { openDrop(dropB, false); });
            dropB.addEventListener('keydown', function (e) { if (e.key === 'ArrowDown') { e.preventDefault(); e.stopPropagation(); openDrop(dropB, false); } });
            view.addEventListener('keydown', function (e)
            {
                var vis = nodes.filter(function (n) { return !n.hidden; });
                var i = vis.indexOf(d.activeElement);
                if (i < 0) return;
                if (e.key === 'ArrowRight' && i < vis.length - 1) { e.preventDefault(); e.stopPropagation(); vis[i + 1].focus(); }
                else if (e.key === 'ArrowLeft' && i > 0) { e.preventDefault(); e.stopPropagation(); vis[i - 1].focus(); }
                else if (e.key === 'ArrowDown') { e.preventDefault(); e.stopPropagation(); if (row < maxRow()) { row++; showRow(); (nodes[row * visCols] || {}).focus && nodes[row * visCols].focus(); } else openDrop(strip_, false); }
                else if (e.key === 'ArrowUp' && row > 0) { e.preventDefault(); e.stopPropagation(); row--; showRow(); nodes[row * visCols].focus(); }
            });
            var mode = 'inline';
            C.setLevel = function (lvl)
            {
                C.level = lvl;
                mode = !inline || lvl >= 2 ? 'drop' : 'inline';
                visCols = lvl >= 1 ? Math.max(2, cols - 2) : cols;
                if (visCols > cols) visCols = cols;
                wrap.classList.toggle('is-drop', mode === 'drop');
                strip_.hidden = mode === 'drop';
                dropB.hidden = mode !== 'drop';
                var sz = !inline ? sizeFor(C, lvl) : (lvl >= 3 ? 'medium' : 'large');
                C.size = sz;
                setSizeClass(dropB, sz);
                paintButton(C, dropB, sz, true);
                if (dropB._ic && !iconOf(C)) setIcon(dropB._ic, 'chispa');
                showRow();
            };
            C.slot = function () { return mode === 'inline' || C.size === 'large' ? 'tall' : 'row'; };
            C.update = function ()
            {
                rebuild();
                var st = stateOf(C);
                wrap._dis = !st.enabled;
                nodes.forEach(function (n) { var chk = itemChecked(n._x); n.classList.toggle('is-checked', chk); n.setAttribute('aria-selected', String(chk)); n.disabled = !st.enabled; });
                moreB.disabled = !st.enabled; dropB.disabled = !st.enabled;
                view.setAttribute('aria-label', labelOf(C));
                showRow();
                return setVis(C, st.visible);
            };
            C.targets = function ()
            {
                var el = mode === 'drop' ? dropB : strip_;
                return [{ el: el, key: c.keytip, C: C, act: function () { openDrop(mode === 'drop' ? dropB : strip_, true); } }];
            };
            rebuild();
            C.setLevel(0);
        };

        // --- label / separator / custom -------------------------------------------------------
        BUILD.label = function (C)
        {
            var c = C.c, el = h('span', { class: 'ox-rb-text' });
            C.el = el;
            C.update = function () { el.textContent = val(c.label, ctxFor(C)) || ''; return setVis(C, c.visible === undefined ? true : !!val(c.visible, ctxFor(C))); };
        };
        BUILD.separator = function (C)
        {
            C.el = h('div', { class: 'ox-rb-sep', role: 'separator', 'aria-orientation': 'vertical' });
            C.update = function () { return false; };
            C.slot = function () { return 'sep'; };
        };
        BUILD.custom = function (C)
        {
            var c = C.c, el = h('div', { class: 'ox-rb-custom' });
            C.el = el;
            if (c.width) el.style.width = c.width + 'px';
            try { if (isFn(c.render)) c.render(el, ctxFor(C)); }
            catch (e) { console.error('[ox] control custom', e); }
            C.update = function () { return setVis(C, c.visible === undefined ? true : !!val(c.visible, ctxFor(C))); };
            C.slot = function () { return c.size === 'large' || !c.size ? 'tall' : 'row'; };
            C.targets = function ()
            {
                if (!c.keytip) return [];
                return [{ el: el, key: c.keytip, C: C, act: function () { api.focusFirstIn(el); } }];
            };
        };

        // --- stack -----------------------------------------------------------------------------
        BUILD.stack = function (C)
        {
            var c = C.c, row = c.direction !== 'column';
            var el = h('div', { class: row ? 'ox-rb-row' : 'ox-rb-stackcol', role: 'group' });
            if (c.label) el.setAttribute('aria-label', c.label);
            C.el = el;
            C.children = (c.controls || []).map(function (x) { return buildControl(x, { inRow: row, tab: C.tab, group: C.group }); });
            C.children.forEach(function (k) { el.append(k.el); });
            C.setLevel = function (lvl) { C.level = lvl; C.children.forEach(function (k) { k.setLevel(lvl); }); };
            C.slot = function () { return row ? 'row' : 'tall'; };
            C.update = function ()
            {
                var ch = false;
                C.children.forEach(function (k) { if (k.update()) ch = true; });
                var anyVis = C.children.some(function (k) { return !k.el.hidden && k.type !== 'separator'; });
                if (setVis(C, anyVis && (c.visible === undefined || !!val(c.visible, ctxFor(C))))) ch = true;
                return ch;
            };
            C.targets = function () { var out = []; C.children.forEach(function (k) { if (!k.el.hidden) out = out.concat(k.targets()); }); return out; };
        };

        // ================================================================== grupos
        function buildGroup(g, T, idx)
        {
            var G = { g: g, T: T, idx: idx, level: 0, ctrls: [], prio: g.priority !== undefined ? Number(g.priority) : idx, id: g.id || api.uid('grp') };
            var body = h('div', { class: 'ox-rgroup-body' });
            var labTxt = h('span', { class: 'ox-rgroup-text' }, g.label || '');
            var label = h('div', { class: 'ox-rgroup-label', 'aria-hidden': 'true' }, labTxt);
            var el = h('div', { class: 'ox-rgroup', role: 'group', 'aria-label': g.label || '', 'data-ox-id': 'group-' + G.id }, body, label);
            G.el = el; G.body = body; G.labelEl = label;
            if (g.launcher)
            {
                var L = g.launcher;
                G.launcher = h('button', { class: 'ox-rgroup-launcher', type: 'button', 'aria-label': L.label || g.label, 'data-ox-id': 'launcher-' + G.id }, h('span', { class: 'ox-launcher-glyph', 'aria-hidden': 'true' }));
                var LC = { c: L, id: 'launcher-' + G.id, type: 'launcher', el: G.launcher };
                tipOf.set(G.launcher, function () { return { title: L.label || g.label, description: L.description || '' }; });
                G.launcher.addEventListener('click', function () { runCmd(LC, L.command, L.arg, 'ribbon'); });
                G.launcherC = LC;
                label.append(G.launcher);
                el.classList.add('has-launcher');
            }
            // Botón del grupo plegado.
            var cb = h('button', { class: 'ox-rb ox-rb-btn ox-sz-large ox-rgroup-collapsed', type: 'button', 'aria-haspopup': 'true', 'aria-expanded': 'false', 'data-ox-id': 'group-btn-' + G.id, hidden: true },
                icon(g.collapseIcon || (g.controls && g.controls[0] && (g.controls[0].icon || cmdMeta(g.controls[0].command).icon)) || 'mas', 32),
                h('span', { class: 'ox-rb-label' }, g.label || '', h('span', { class: 'ox-caret', 'aria-hidden': 'true' })));
            cb.setAttribute('aria-label', g.label || '');
            tipOf.set(cb, function () { return { title: g.label || '', description: '' }; });
            cb.addEventListener('click', function (e) { openFlyout(G, e.detail === 0); });
            cb.addEventListener('keydown', function (e) { if (e.key === 'ArrowDown') { e.preventDefault(); e.stopPropagation(); openFlyout(G, true); } });
            G.collapsedBtn = cb;
            el.append(cb);
            G.ctrls = (g.controls || []).map(function (c) { return buildControl(c, { tab: T, group: G }); });
            G.setLevel = function (lvl)
            {
                if (flyout && flyout.G === G) flyout.close();
                G.level = lvl;
                var col = lvl >= 3;
                el.classList.toggle('is-collapsed', col);
                cb.hidden = !col;
                body.hidden = col; label.hidden = col;
                if (!col) { G.ctrls.forEach(function (C) { C.setLevel(lvl); }); pack(G); }
            };
            G.update = function ()
            {
                var ch = false;
                G.ctrls.forEach(function (C) { if (C.update()) ch = true; });
                if (G.launcher)
                {
                    var L = g.launcher, ex = L.command ? commands.has(L.command) : false;
                    G.launcher.disabled = !(ex && (L.enabled !== undefined ? !!val(L.enabled, api.ctx()) : commands.state(L.command, L.arg).enabled));
                }
                var vis = (g.visible === undefined || !!val(g.visible, api.ctx())) && G.ctrls.some(function (C) { return !C.el.hidden; });
                if (el.hidden === vis) { el.hidden = !vis; ch = true; }
                return ch;
            };
            pack(G);
            return G;
        }
        /** Acomoda los controles del grupo: los altos solos, los de una fila en columnas de hasta 3. */
        function pack(G)
        {
            var body = G.body;
            var cols = [];
            var col = null, n = 0;
            var frag = d.createDocumentFragment();
            G.ctrls.forEach(function (C)
            {
                var s = C.slot();
                if (C.el.hidden) { frag.append(C.el); return; }
                if (s === 'tall' || s === 'sep') { col = null; frag.append(C.el); return; }
                if (!col || n >= ROWS) { col = h('div', { class: 'ox-rb-col' }); cols.push(col); frag.append(col); n = 0; }
                col.append(C.el); n++;
            });
            body.replaceChildren(frag);
        }

        // ------------------------------------------------------------------ grupo plegado (flotante)
        var flyout = null;
        function openFlyout(G, focus, viaKey)
        {
            if (flyout) { var same = flyout.G === G; flyout.close(); if (same) return; }
            api.closeAllPopups();
            hideTip();
            var body = G.body, label = G.labelEl;
            var pop = h('div', { class: 'ox-rgroup-flyout', role: 'group', 'aria-label': G.g.label || '' });
            var inner = h('div', { class: 'ox-rgroup ox-rgroup-pop' }, body, label);
            pop.append(inner);
            body.hidden = false; label.hidden = false;
            G.ctrls.forEach(function (C) { C.setLevel(0); });
            pack(G);
            api.place(pop, G.collapsedBtn, { place: 'below', container: api.regions.overlay });
            G.collapsedBtn.classList.add('is-open');
            G.collapsedBtn.setAttribute('aria-expanded', 'true');
            var onDown = function (e)
            {
                var path = e.composedPath ? e.composedPath() : [e.target];
                if (path.indexOf(pop) >= 0 || path.indexOf(G.collapsedBtn) >= 0) return;
                if (path.some(function (x) { return x && x.classList && (x.classList.contains('ox-menu') || x.classList.contains('ox-rb-pop')); })) return;
                fl.close();
            };
            var onKey = function (e)
            {
                if (e.key !== 'Escape' || KT.open) return;
                if (api.regions.overlay.querySelector('.ox-menu')) return;
                e.preventDefault(); e.stopPropagation(); fl.close(); G.collapsedBtn.focus();
            };
            d.addEventListener('pointerdown', onDown, true);
            d.addEventListener('keydown', onKey, true);
            w.addEventListener('blur', onBlurFly);
            function onBlurFly() { fl.close(); }
            var fl = flyout = {
                G: G, el: pop,
                close: function ()
                {
                    if (fl.closed) return; fl.closed = true;
                    d.removeEventListener('pointerdown', onDown, true);
                    d.removeEventListener('keydown', onKey, true);
                    w.removeEventListener('blur', onBlurFly);
                    G.el.insertBefore(label, G.collapsedBtn);
                    G.el.insertBefore(body, label);
                    G.ctrls.forEach(function (C) { C.setLevel(G.level); });
                    body.hidden = label.hidden = G.level >= 3;
                    pack(G);
                    pop.remove();
                    G.collapsedBtn.classList.remove('is-open');
                    G.collapsedBtn.setAttribute('aria-expanded', 'false');
                    if (flyout === fl) flyout = null;
                }
            };
            pop.addEventListener('keydown', panelKeys);
            if (focus) setTimeout(function () { var f = focusables(pop)[0]; if (f) f.focus(); }, 0);
            if (viaKey) ktOpen('group', G);
            return fl;
        }

        // ================================================================== pestañas
        function buildTab(t, set)
        {
            var T = { t: t, id: t.id || api.uid('tab'), set: set || null, groups: [], visible: true };
            var bid = api.uid('oxtab');
            var pid = api.uid('oxpanel');
            T.btn = h('button', { class: 'ox-tab', type: 'button', role: 'tab', id: bid, 'aria-selected': 'false', 'aria-controls': pid, tabindex: '-1', 'data-ox-id': 'tab-' + T.id }, h('span', { class: 'ox-tab-text', 'data-text': t.label || '' }, t.label || T.id));
            T.btn.addEventListener('click', function () { onTabClick(T); });
            T.btn.addEventListener('dblclick', function () { setCollapsed(!collapsed); });
            var bar = h('div', { class: 'ox-rgroups', role: 'toolbar', 'aria-label': t.label || T.id });
            T.panel = h('div', { class: 'ox-tabpanel', role: 'tabpanel', id: pid, 'aria-labelledby': bid, 'data-ox-id': 'panel-' + T.id, hidden: true }, bar);
            T.bar = bar;
            if (set) T.panel.classList.add('ox-ctx-' + (set.s.color || 'azul'));
            T.groups = (t.groups || []).map(function (g, i) { return buildGroup(g, T, i); });
            T.groups.forEach(function (G) { bar.append(G.el); });
            T.panel.addEventListener('keydown', panelKeys);
            panelHost.append(T.panel);
            tabs.push(T);
            return T;
        }
        function buildAll()
        {
            // Limpia lo anterior.
            allControls.forEach(function (C) { C.dead = true; });
            allControls = []; controls = {}; tabs = []; sets = [];
            tablist.replaceChildren(); panelHost.replaceChildren();
            ribbonDef.tabs.forEach(function (t) { var T = buildTab(t, null); tablist.append(T.btn); });
            ribbonDef.contextual.forEach(function (s)
            {
                var S = { s: s, id: s.id || api.uid('ctx'), tabs: [], visible: false };
                var lab = h('div', { class: 'ox-ctxset-label', 'aria-hidden': 'true' }, s.label || '');
                var row = h('div', { class: 'ox-ctxset-tabs' });
                S.el = h('div', { class: 'ox-ctxset ox-ctx-' + (s.color || 'azul'), role: 'presentation', 'data-ox-id': 'ctxset-' + S.id, hidden: true }, lab, row);
                (s.tabs || []).forEach(function (t)
                {
                    var T = buildTab(t, S);
                    T.btn.classList.add('ox-tab-contextual');
                    T.btn.setAttribute('aria-description', s.label || '');
                    row.append(T.btn);
                    S.tabs.push(T);
                });
                tablist.append(S.el);
                sets.push(S);
            });
            var first = tabs.find(function (T) { return !T.set && tabVisible(T); });
            var keep = activeId && tabs.find(function (T) { return T.id === activeId; });
            activeId = null;
            refreshTabs();
            setActive(keep && keep.visible ? keep.id : (first ? first.id : null), true);
            built = true;
        }
        function tabVisible(T)
        {
            if (T.set)
            {
                var wn = T.set.s.when;
                var on = wn === undefined ? true : (typeof wn === 'string' ? app.context.get(wn) : !!val(wn, api.ctx()));
                if (!on) return false;
            }
            return T.t.visible === undefined ? true : !!val(T.t.visible, api.ctx());
        }
        function refreshTabs()
        {
            tabs.forEach(function (T) { T.visible = tabVisible(T); T.btn.hidden = !T.visible || !!T.over; });
            sets.forEach(function (S) { S.visible = S.tabs.some(function (T) { return T.visible; }); S.el.hidden = !S.visible; });
            var A = activeTab();
            if (activeId && (!A || !A.visible))
            {
                var first = tabs.find(function (T) { return !T.set && T.visible; }) || tabs.find(function (T) { return T.visible; });
                setActive(first ? first.id : null);
            }
        }
        /**
         * Pestañas que no caben: pasan a «Más», de la última hacia atrás. La activa siempre queda a la vista.
         * Las contextuales no se pliegan.
         */
        function layoutTabs()
        {
            if (!tabrow.clientWidth) return;
            var list = tabs.filter(function (T) { return T.visible && !T.set; });
            tabs.forEach(function (T) { T.over = false; T.btn.hidden = !T.visible; });
            moreBtn.hidden = true;
            var fits = function () { return tablist.scrollWidth <= tablist.clientWidth + 1; };
            if (!fits())
            {
                moreBtn.hidden = false;
                for (var i = list.length - 1; i >= 0 && !fits(); i--)
                {
                    if (list[i].id === activeId) continue;
                    list[i].over = true; list[i].btn.hidden = true;
                }
            }
        }
        function overTabs() { return tabs.filter(function (T) { return T.over && T.visible; }); }
        function openMore(byKey)
        {
            var hd = api.openMenu(overTabs().map(function (T) { return { label: T.t.label, run: function () { onTabClick(T); T.btn.focus(); } }; }), moreBtn,
                { focusFirst: !!byKey, onClose: function () { moreBtn.setAttribute('aria-expanded', 'false'); } });
            moreBtn.setAttribute('aria-expanded', 'true');
            return hd;
        }
        moreBtn.addEventListener('click', function (e) { openMore(e.detail === 0); });
        function activeTab() { return tabs.find(function (T) { return T.id === activeId; }) || null; }
        function setActive(id, silent)
        {
            var prev = activeId;
            var T = tabs.find(function (x) { return x.id === id; });
            if (id && !T) { api.warn('pestaña desconocida: ' + id); return false; }
            if (flyout) flyout.close();
            activeId = T ? T.id : null;
            tabs.forEach(function (x)
            {
                var on = x === T;
                x.btn.classList.toggle('is-active', on);
                x.btn.setAttribute('aria-selected', on ? 'true' : 'false');
                x.btn.tabIndex = on ? 0 : -1;
                x.panel.hidden = !on;
            });
            ribbonEl.dataset.activeTab = activeId || '';
            if (T && T.over) layoutTabs();
            if (prev !== activeId)
            {
                scheduleLayout(true);
                api.invalidate();
                if (!silent) api.emit('tabchange', { tab: activeId, previous: prev });
            }
            return true;
        }
        function onTabClick(T)
        {
            if (collapsed)
            {
                if (popped && activeId === T.id) { setPopped(false); return; }
                setActive(T.id);
                setPopped(true);
            }
            else setActive(T.id);
        }

        // ------------------------------------------------------------------ Archivo
        fileBtn.addEventListener('click', function ()
        {
            if (!commands.has('ox.backstage')) return;
            if (popped) setPopped(false);
            commands.run('ox.backstage', undefined, { source: 'ribbon', control: { id: 'tab-file', type: 'file', el: fileBtn, def: null } });
        });
        tipOf.set(fileBtn, function () { return def.backstage && def.backstage.title ? { title: def.backstage.title, shortcut: 'Alt+F' } : { title: 'Archivo', description: 'Abrir, guardar, imprimir, opciones y más.', shortcut: 'Alt+F' }; });

        // ------------------------------------------------------------------ contraer y emergente
        pinBtn.addEventListener('click', function ()
        {
            if (collapsed && popped) { setCollapsed(false); return; }
            setCollapsed(!collapsed);
        });
        tipOf.set(pinBtn, function ()
        {
            if (collapsed && popped) return { title: 'Fijar la cinta', description: 'Mantener la cinta siempre visible.', shortcut: 'Ctrl+F1' };
            if (collapsed) return { title: 'Mostrar la cinta', description: 'Mostrar las pestañas y los comandos.', shortcut: 'Ctrl+F1' };
            return { title: 'Contraer la cinta', description: 'Mostrar solo los nombres de las pestañas. También con doble clic en una pestaña.', shortcut: 'Ctrl+F1' };
        });
        function paintPin()
        {
            pinBtn.replaceChildren(icon(collapsed ? (popped ? 'pin' : 'chev-abajo') : 'chev-arriba', 16));
            var t = collapsed ? (popped ? 'Fijar la cinta' : 'Mostrar la cinta') : 'Contraer la cinta';
            pinBtn.setAttribute('aria-label', t);
            pinBtn.setAttribute('aria-pressed', collapsed ? 'false' : 'true');
        }
        function setCollapsed(v)
        {
            v = !!v;
            if (popped) setPopped(false);
            collapsed = v;
            api.store.set('ribbon.collapsed', v);
            ribbonEl.classList.toggle('is-collapsed', v);
            tablist.classList.toggle('no-active', v);
            paintPin();
            if (!v) scheduleLayout(true);
            api.invalidate();
        }
        var undoPop = null;
        function setPopped(v)
        {
            if (popped === !!v) return;
            popped = !!v;
            ribbonEl.classList.toggle('is-popped', popped);
            tablist.classList.toggle('no-active', collapsed && !popped);
            if (undoPop) { undoPop(); undoPop = null; }
            if (popped)
            {
                var onDown = function (e)
                {
                    var path = e.composedPath ? e.composedPath() : [e.target];
                    if (path.indexOf(card) >= 0 || path.indexOf(tabrow) >= 0) return;
                    if (path.some(function (x) { return x && x.classList && (x.classList.contains('ox-menu') || x.classList.contains('ox-rb-pop') || x.classList.contains('ox-rgroup-flyout')); })) return;
                    setPopped(false);
                };
                var onKey = function (e)
                {
                    if (e.key !== 'Escape' || KT.open || flyout) return;
                    if (api.regions.overlay.querySelector('.ox-menu')) return;
                    e.preventDefault(); setPopped(false);
                    var A = activeTab(); if (A) A.btn.focus();
                };
                setTimeout(function () { if (!popped) return; d.addEventListener('pointerdown', onDown, true); d.addEventListener('keydown', onKey, true); }, 0);
                undoPop = function () { d.removeEventListener('pointerdown', onDown, true); d.removeEventListener('keydown', onKey, true); };
                layoutNow();
            }
            paintPin();
        }
        var ribbonVisible = function () { return !card.hidden && (!collapsed || popped); };

        // ================================================================== disposición adaptable
        var layoutQueued = false;
        function scheduleLayout()
        {
            if (layoutQueued) return;
            layoutQueued = true;
            w.requestAnimationFrame(function () { layoutQueued = false; layoutNow(); });
        }
        function layoutNow()
        {
            layoutTabs();
            var T = activeTab();
            if (!T || !ribbonVisible()) return;
            if (flyout) flyout.close();
            var groups = T.groups.filter(function (G) { return !G.el.hidden; });
            panelHost.classList.remove('is-overflow');
            groups.forEach(function (G) { G.setLevel(0); });
            var fits = function () { return panelHost.scrollWidth <= panelHost.clientWidth + 1; };
            if (fits()) return;
            var order = groups.slice().sort(function (a, b) { return (b.prio - a.prio) || (b.idx - a.idx); });
            for (var lvl = 1; lvl <= 3; lvl++)
            {
                for (var i = 0; i < order.length; i++)
                {
                    var G = order[i];
                    if (G.level >= lvl) continue;
                    G.setLevel(lvl);
                    if (fits()) { restore(order); return; }
                }
            }
            panelHost.classList.add('is-overflow');
        }
        /** Tras encajar, devuelve tamaño a los grupos más importantes mientras siga cabiendo (aprovecha el sobrante). */
        function restore(order)
        {
            var fits = function () { return panelHost.scrollWidth <= panelHost.clientWidth + 1; };
            for (var i = order.length - 1; i >= 0; i--)
            {
                var G = order[i];
                while (G.level > 0)
                {
                    var was = G.level;
                    G.setLevel(was - 1);
                    if (!fits()) { G.setLevel(was); break; }
                }
            }
        }
        if (w.ResizeObserver)
        {
            var lastW = 0;
            var ro = new ResizeObserver(function () { var wd = panelHost.clientWidth; if (wd !== lastW) { lastW = wd; scheduleLayout(); } });
            ro.observe(panelHost);
            var lastR = 0;
            var roTabs = new ResizeObserver(function () { var wd = tabrow.clientWidth; if (wd !== lastR) { lastR = wd; layoutTabs(); } });
            roTabs.observe(tabrow);
            api.cleanup.push(function () { roTabs.disconnect(); });
            api.cleanup.push(function () { ro.disconnect(); });
        }
        else { w.addEventListener('resize', scheduleLayout); api.cleanup.push(function () { w.removeEventListener('resize', scheduleLayout); }); }
        app.on('themechange', function () { scheduleLayout(); });
        if (d.fonts && d.fonts.ready) d.fonts.ready.then(function () { scheduleLayout(); });

        // ================================================================== acceso rápido
        var qatItems = [];
        function qatList() { return def.quickAccess || []; }
        function buildQat()
        {
            qatEl.replaceChildren();
            qatItems = [];
            var list = qatList();
            list.forEach(function (q)
            {
                if (!q) return;
                if (typeof q === 'string') q = { command: q };
                var c = { command: q.command, arg: q.arg, icon: q.icon, label: q.label, id: q.id };
                var C = { c: c, id: q.id || (q.command + argKey(q.arg)), type: 'qat', dead: false };
                var ic = icon(null, 16);
                var b = h('button', { class: 'ox-qat-btn', type: 'button', 'data-ox-id': 'qat-' + C.id }, ic);
                C.el = b;
                tipOf.set(b, function () { return tipData(C); });
                b.addEventListener('click', function () { runCmd(C, c.command, c.arg, 'qat'); });
                C.update = function ()
                {
                    var st = stateOf(C);
                    b.disabled = !st.enabled;
                    b.classList.toggle('is-checked', st.checked);
                    setIcon(ic, iconOf(C) || 'mas');
                    b.setAttribute('aria-label', labelOf(C));
                    b.hidden = qatPrefs.hide.indexOf(C.id) >= 0;
                };
                qatItems.push(C);
                qatEl.append(b);
                if (booted) C.update();
            });
            var cust = h('button', { class: 'ox-qat-btn ox-qat-custom', type: 'button', 'aria-haspopup': 'menu', 'aria-label': 'Personalizar barra de herramientas de acceso rápido', 'data-ox-id': 'qat-customize' }, icon('chev-abajo', 12));
            tipOf.set(cust, function () { return { title: 'Personalizar barra de herramientas de acceso rápido' }; });
            cust.addEventListener('click', function ()
            {
                var items = [{ type: 'header', label: 'Personalizar barra de herramientas de acceso rápido' }];
                qatItems.forEach(function (C)
                {
                    items.push({ id: 'qat-show-' + C.id, label: labelOf(C), checked: qatPrefs.hide.indexOf(C.id) < 0, run: function ()
                    {
                        var i = qatPrefs.hide.indexOf(C.id);
                        if (i >= 0) qatPrefs.hide.splice(i, 1); else qatPrefs.hide.push(C.id);
                        saveQat(); C.update();
                    } });
                });
                items.push('-');
                items.push({ id: 'qat-below', label: qatPrefs.below ? 'Mostrar encima de la cinta' : 'Mostrar debajo de la cinta', run: function () { qatPrefs.below = !qatPrefs.below; saveQat(); placeQat(); } });
                openItems({ c: {}, id: 'qat-customize', type: 'qat', el: cust }, items, cust, false);
            });
            qatEl.append(cust);
            qatEl.hidden = !list.length;
            placeQat();
        }
        function saveQat() { api.store.set('qat', { hide: qatPrefs.hide.slice(), below: !!qatPrefs.below }); }
        function placeQat()
        {
            var below = !!qatPrefs.below && qatList().length > 0;
            if (below) qatBelow.append(qatEl);
            else leftEl.insertBefore(qatEl, markEl.nextSibling);
            qatBelow.hidden = !below;
            ribbonEl.classList.toggle('qat-below', below);
        }

        // ================================================================== refresco
        function refresh()
        {
            if (!built || !booted) return;
            var t = val(def.title, api.ctx());
            t = t == null ? '' : String(t);
            if (titleEl.textContent !== t) titleEl.textContent = t;
            if (t && !def.embedded && d.title !== t) d.title = t;
            var hasBs = commands.has('ox.backstage');
            fileBtn.disabled = !hasBs;
            refreshTabs();
            qatItems.forEach(function (C) { C.update(); });
            titleEndCtls.forEach(function (C) { C.update(); });
            var relayout = false;
            tabs.forEach(function (T)
            {
                T.groups.forEach(function (G) { if (G.update() && T.id === activeId) relayout = true; });
            });
            if (relayout) scheduleLayout();
        }
        api.onRefresh(refresh);

        // ================================================================== descripción emergente (tooltip)
        var tipEl = h('div', { class: 'ox-tooltip', role: 'tooltip', hidden: true });
        var tipTimer = null, tipFor = null;
        function findTip(el)
        {
            while (el && el !== d.body)
            {
                if (tipOf.has(el)) return el;
                el = el.parentElement;
            }
            return null;
        }
        function showTip(el)
        {
            var f = tipOf.get(el);
            if (!f || !el.isConnected || KT.open) return;
            var o = f() || {};
            if (!o.title && !o.description) return;
            // replaceChildren convierte null en el texto «null»: solo se pasan nodos.
            var partes = [h('div', { class: 'ox-tooltip-title' }, o.title || '', o.shortcut ? h('span', { class: 'ox-tooltip-sc' }, ' (' + o.shortcut + ')') : null)];
            if (o.description) partes.push(h('div', { class: 'ox-tooltip-desc' }, o.description));
            tipEl.replaceChildren.apply(tipEl, partes);
            tipEl.hidden = false;
            var inRibbon = card.contains(el) && !el.closest('.ox-rgroup-flyout');
            api.place(tipEl, inRibbon && !popped ? { getBoundingClientRect: function () { var r = el.getBoundingClientRect(), rc = card.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: rc.bottom + 2, width: r.width, height: 0 }; } } : el,
                { place: 'below', gap: 6, container: api.regions.overlay });
        }
        function hideTip() { clearTimeout(tipTimer); tipTimer = null; tipFor = null; tipEl.hidden = true; }
        function onOver(e)
        {
            var el = findTip(e.target);
            if (el === tipFor) return;
            hideTip();
            if (!el) return;
            tipFor = el;
            tipTimer = setTimeout(function () { showTip(el); }, TIP_DELAY);
        }
        api.regions.overlay.append(tipEl);
        top.addEventListener('pointerover', onOver);
        top.addEventListener('pointerleave', hideTip);
        api.regions.overlay.addEventListener('pointerover', function (e) { if (e.target.closest && e.target.closest('.ox-rgroup-flyout')) onOver(e); else if (e.target !== tipEl) hideTip(); });
        d.addEventListener('pointerdown', hideTip, true);
        d.addEventListener('keydown', hideTip, true);
        api.cleanup.push(function () { d.removeEventListener('pointerdown', hideTip, true); d.removeEventListener('keydown', hideTip, true); tipEl.remove(); });

        // ================================================================== teclado
        function focusables(root)
        {
            return Array.prototype.slice.call(root.querySelectorAll('button, input, select, [tabindex="0"]')).filter(function (el)
            {
                if (el.disabled || el.tabIndex < 0) return false;
                if (el.closest('[hidden]')) return false;
                return el.offsetParent !== null || el.getClientRects().length > 0;
            });
        }
        function panelKeys(e)
        {
            if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
            var t = e.target;
            var typing = api.isTyping(t);
            var k = e.key;
            if (k === 'Escape')
            {
                if (typing) return;
                e.preventDefault();
                if (flyout && flyout.el.contains(t)) { var gb = flyout.G.collapsedBtn; flyout.close(); gb.focus(); return; }
                var A = activeTab(); if (A) A.btn.focus();
                if (popped) setPopped(false);
                return;
            }
            if (typing && (k === 'ArrowLeft' || k === 'ArrowRight' || k === 'ArrowUp' || k === 'ArrowDown')) return;
            var dir = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 1, ArrowUp: -1 }[k];
            if (!dir) return;
            if (k === 'ArrowDown' && t.getAttribute && t.getAttribute('aria-haspopup')) { e.preventDefault(); t.click(); return; }
            var root = e.currentTarget;
            var list = focusables(root);
            var i = list.indexOf(t);
            if (i < 0) return;
            e.preventDefault();
            var j = i + dir;
            if (j < 0) j = list.length - 1;
            if (j >= list.length) j = 0;
            list[j].focus();
        }
        tabrow.addEventListener('keydown', function (e)
        {
            if (e.altKey || e.ctrlKey || e.metaKey) return;
            var vis = [fileBtn].concat(tabs.filter(function (T) { return T.visible && !T.over; }).map(function (T) { return T.btn; }), moreBtn.hidden ? [] : [moreBtn]).filter(function (b) { return !b.disabled; });
            var i = vis.indexOf(e.target);
            if (i < 0) return;
            var go = function (j) { var b = vis[(j + vis.length) % vis.length]; b.focus(); var T = tabs.find(function (x) { return x.btn === b; }); if (T && !collapsed) setActive(T.id); };
            if (e.key === 'ArrowRight') { e.preventDefault(); go(i + 1); }
            else if (e.key === 'ArrowLeft') { e.preventDefault(); go(i - 1); }
            else if (e.key === 'Home') { e.preventDefault(); go(0); }
            else if (e.key === 'End') { e.preventDefault(); go(vis.length - 1); }
            else if (e.key === 'ArrowDown' || (e.key === 'Tab' && !e.shiftKey && e.target !== fileBtn))
            {
                var T = tabs.find(function (x) { return x.btn === e.target; });
                if (!T) return;
                if (collapsed && !popped) { setActive(T.id); setPopped(true); }
                var f = focusables(T.panel)[0];
                if (f) { e.preventDefault(); f.focus(); }
            }
            else if ((e.key === 'Enter' || e.key === ' ') && e.target !== fileBtn) { e.preventDefault(); e.target.click(); }
        });
        api.addFocusRegion({
            name: 'ribbon', order: 10,
            el: function () { return ribbonEl; },
            focus: function () { var A = activeTab(); if (A && !A.btn.hidden) A.btn.focus(); else api.focusFirstIn(tabrow); }
        });

        // ================================================================== KeyTips
        var KT = { open: false, level: null, G: null, buf: '', items: [], layer: null, timer: null };
        var ktLayer = h('div', { class: 'ox-keytips', 'aria-hidden': 'true', 'data-ox-id': 'keytips', hidden: true });
        api.regions.overlay.append(ktLayer);
        api.cleanup.push(function () { ktLayer.remove(); });

        function assignKeys(items, reserved)
        {
            var used = {};
            (reserved || []).forEach(function (k) { used[k] = 1; });
            items.forEach(function (it) { if (it.key) { it.key = strip(it.key); used[it.key] = 1; } });
            var conflicts = function (k)
            {
                for (var u in used) if (u === k || u.indexOf(k) === 0 || k.indexOf(u) === 0) return true;
                return false;
            };
            items.forEach(function (it)
            {
                if (it.key) return;
                var lab = strip(it.label || '').replace(/[^A-Z0-9 ]/g, '');
                var words = lab.split(/\s+/).filter(Boolean);
                var cands = [];
                if (words[0]) cands.push(words[0][0]);
                if (words.length > 1) cands.push(words[0][0] + words[1][0]);
                var flat = words.join('');
                for (var i = 1; i < flat.length; i++) cands.push(flat[0] + flat[i]);
                for (var a = 0; a < flat.length; a++) cands.push(flat[a]);
                'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').forEach(function (x) { cands.push((flat[0] || 'Z') + x); });
                'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').forEach(function (x) { cands.push('Y' + x); });
                var k = cands.find(function (c2) { return /^[A-Z0-9]{1,2}$/.test(c2) && !conflicts(c2); });
                if (k) { it.key = k; used[k] = 1; }
            });
            return items.filter(function (it) { return it.key; });
        }
        function rootTargets()
        {
            var out = [];
            if (!fileBtn.hidden) out.push({ el: fileBtn, key: 'F', disabled: fileBtn.disabled, act: function () { ktClose(); commands.run('ox.backstage', undefined, { source: 'keytip', control: { id: 'tab-file', type: 'file', el: fileBtn, def: null } }); } });
            tabs.forEach(function (T)
            {
                if (!T.visible || T.over) return;
                out.push({ el: T.btn, key: T.t.keytip, label: T.t.label, tab: true, act: function () { goTab(T); } });
            });
            if (!moreBtn.hidden) out.push({ el: moreBtn, label: 'Más', act: function () { ktClose(); openMore(true); } });
            var n = 0;
            qatItems.forEach(function (C)
            {
                if (C.el.hidden || !qatEl.isConnected) return;
                n++;
                var key = n <= 9 ? String(n) : ('0' + String.fromCharCode(64 + n - 9));
                out.push({ el: C.el, key: key, disabled: C.el.disabled, act: function () { ktClose(); runCmd(C, C.c.command, C.c.arg, 'keytip'); } });
            });
            if (searchInput && !out.some(function (x) { return strip(x.key || '') === 'Q'; })) out.push({ el: searchEl, key: 'Q', act: function () { ktClose(); searchInput.focus(); searchInput.select(); } });
            return assignKeys(out, ['F'].concat(searchInput ? ['Q'] : []));
        }
        function goTab(T)
        {
            setActive(T.id);
            if (collapsed) setPopped(true);
            layoutNow();
            ktOpen('tab');
        }
        function groupTargets(G, inFly)
        {
            var out = [];
            if (G.level >= 3 && !inFly)
            {
                out.push({ el: G.collapsedBtn, key: G.g.keytip, label: G.g.label, act: function () { ktHide(); openFlyout(G, false, true); } });
                return out;
            }
            G.ctrls.forEach(function (C)
            {
                if (C.el.hidden) return;
                C.targets().forEach(function (x)
                {
                    if (!x.C) x.C = C;
                    x.label = x.label || labelOf(x.C);
                    x.disabled = isDisabled(x.el);
                    var act = x.act;
                    x.act = function () { if (!/^(combo|select|spin|custom)$/.test(x.C.type)) ktClose(); else ktClose(true); act(); };
                    out.push(x);
                });
            });
            if (G.launcher)
            {
                var L = G.g.launcher;
                out.push({ el: G.launcher, key: L.keytip, label: L.label || G.g.label, disabled: G.launcher.disabled, act: function () { ktClose(); runCmd(G.launcherC, L.command, L.arg, 'keytip'); } });
            }
            return out;
        }
        function isDisabled(el)
        {
            if (el.disabled) return true;
            var f = el.querySelector && el.querySelector('button:not(:disabled), input:not(:disabled), select:not(:disabled)');
            return el.tagName !== 'BUTTON' && el.tagName !== 'SELECT' && !f;
        }
        function tabTargets()
        {
            var T = activeTab();
            if (!T) return [];
            var out = [];
            T.groups.forEach(function (G) { if (!G.el.hidden) out = out.concat(groupTargets(G, false)); });
            return assignKeys(out);
        }
        function ktOpen(level, G)
        {
            if (!ribbonEl.isConnected) return;
            clearTimeout(KT.timer);
            hideTip();
            KT.level = level; KT.G = G || null; KT.buf = '';
            if (level === 'root') KT.items = rootTargets();
            else if (level === 'tab') KT.items = tabTargets();
            else KT.items = assignKeys(groupTargets(G, true));
            renderKeytips();
            if (!KT.open)
            {
                KT.open = true;
                ribbonEl.classList.add('is-keytips');
                d.addEventListener('keydown', ktKey, true);
                d.addEventListener('pointerdown', ktDown, true);
                w.addEventListener('blur', ktBlur);
                w.addEventListener('resize', ktBlur);
                api.emit('keytips', { open: true, level: level });
            }
        }
        function ktHide() { ktLayer.replaceChildren(); ktLayer.hidden = true; }
        function ktClose(keepFocus)
        {
            clearTimeout(KT.timer);
            ktHide();
            if (!KT.open) return;
            KT.open = false; KT.items = []; KT.buf = '';
            ribbonEl.classList.remove('is-keytips');
            d.removeEventListener('keydown', ktKey, true);
            d.removeEventListener('pointerdown', ktDown, true);
            w.removeEventListener('blur', ktBlur);
            w.removeEventListener('resize', ktBlur);
            api.emit('keytips', { open: false });
        }
        function ktBlur() { ktClose(); }
        function ktDown(e)
        {
            ktClose();
        }
        function renderKeytips()
        {
            ktLayer.replaceChildren();
            ktLayer.hidden = false;
            KT.items.forEach(function (it)
            {
                var r = it.el.getBoundingClientRect();
                if (!r.width && !r.height) return;
                var g = h('div', { class: 'ox-keytip' + (it.disabled ? ' is-disabled' : ''), 'data-key': it.key, 'data-for': (it.el.getAttribute && it.el.getAttribute('data-ox-id')) || '' }, it.key);
                var x, y;
                var large = it.el.classList && (it.el.classList.contains('ox-sz-large') || it.el.classList.contains('ox-gal-inline'));
                if (it.tab || it.el === fileBtn) { x = r.left + r.width / 2; y = r.bottom - 2; }
                else if (it.el.closest && it.el.closest('.ox-qat')) { x = r.left + r.width / 2; y = r.bottom; }
                else if (large) { x = r.left + r.width / 2; y = r.bottom + 1; }
                else if (it.el.classList && it.el.classList.contains('ox-rgroup-launcher')) { x = r.left + r.width / 2; y = r.bottom; }
                else if (it.el.classList && it.el.classList.contains('ox-sz-small')) { x = r.left + r.width / 2; y = r.bottom - 1; }
                else { x = r.left + Math.min(12, r.width / 2); y = r.bottom - 1; }
                g.style.left = Math.round(x) + 'px';
                g.style.top = Math.round(y) + 'px';
                it.globe = g;
                ktLayer.append(g);
            });
            filterGlobes();
        }
        function filterGlobes()
        {
            KT.items.forEach(function (it)
            {
                if (!it.globe) return;
                var m = it.key.indexOf(KT.buf) === 0;
                it.globe.hidden = !m;
                if (m && KT.buf) it.globe.replaceChildren(h('span', { class: 'ox-keytip-typed' }, it.key.slice(0, KT.buf.length)), it.key.slice(KT.buf.length));
                else it.globe.textContent = it.key;
            });
        }
        function fire(it)
        {
            clearTimeout(KT.timer);
            KT.buf = '';
            if (it.disabled) { filterGlobes(); return; }
            it.act();
        }
        function ktKey(e)
        {
            if (!KT.open) return;
            var k = e.key;
            if (k === 'Shift' || k === 'Control' || k === 'Meta' || k === 'CapsLock') return;
            if (k === 'Alt' || k === 'F10') { e.preventDefault(); e.stopPropagation(); ktClose(); altArmed = false; suppressAltUp = true; return; }
            if (k === 'Escape')
            {
                e.preventDefault(); e.stopPropagation();
                if (KT.buf) { KT.buf = ''; clearTimeout(KT.timer); filterGlobes(); return; }
                if (KT.level === 'group') { if (flyout) flyout.close(); ktOpen('tab'); }
                else if (KT.level === 'tab') { if (popped) setPopped(false); ktOpen('root'); }
                else ktClose();
                return;
            }
            if (k === 'Backspace') { e.preventDefault(); e.stopPropagation(); KT.buf = KT.buf.slice(0, -1); filterGlobes(); return; }
            if (k === 'Enter' && KT.buf)
            {
                e.preventDefault(); e.stopPropagation();
                var ex = KT.items.find(function (x) { return x.key === KT.buf; });
                if (ex) fire(ex);
                return;
            }
            if (e.ctrlKey || e.metaKey || (e.altKey && k !== 'Alt')) { ktClose(); return; }
            var ch = null;
            if (e.code && /^Key[A-Z]$/.test(e.code)) ch = e.code.slice(3);
            else if (e.code && /^(Digit|Numpad)\d$/.test(e.code)) ch = e.code.slice(-1);
            else if (k && k.length === 1 && /[a-zñ0-9]/i.test(k)) ch = strip(k);
            if (!ch) { ktClose(); return; }
            e.preventDefault(); e.stopPropagation();
            var buf = KT.buf + ch;
            var cands = KT.items.filter(function (x) { return x.key.indexOf(buf) === 0; });
            if (!cands.length) return;   // tecla sin destino: se ignora (Office suena)
            KT.buf = buf;
            var exact = cands.find(function (x) { return x.key === buf; });
            clearTimeout(KT.timer);
            if (exact && cands.length === 1) { fire(exact); return; }
            filterGlobes();
            if (exact) KT.timer = setTimeout(function () { if (KT.open && KT.buf === buf) fire(exact); }, 900);
        }

        // Alt suelto / F10 / Alt+letra.
        var altArmed = false, suppressAltUp = false;
        function canKeytips()
        {
            if (!ribbonEl.isConnected || card.hidden) return false;
            if (app.context.get('backstage.open')) return false;
            if (d.querySelector('[aria-modal="true"]:not([hidden])')) return false;
            return true;
        }
        function onKeyDownCap(e)
        {
            if (e.key === 'Alt') { altArmed = !e.ctrlKey && !e.shiftKey && !e.metaKey && !KT.open; return; }
            altArmed = false;
            // Alt+Q: a la búsqueda (contrato §11); tiene precedencia sobre un keymap de la app.
            if (searchInput && e.altKey && !e.ctrlKey && !e.shiftKey && !e.metaKey && e.code === 'KeyQ' && !KT.open)
            {
                e.preventDefault(); e.stopPropagation(); searchInput.focus(); searchInput.select(); return;
            }
            if (e.key === 'F10' && !e.shiftKey && !e.ctrlKey && !e.altKey && !e.metaKey && !KT.open)
            {
                if (!canKeytips()) return;
                e.preventDefault(); e.stopPropagation();
                api.closeAllPopups();
                ktOpen('root');
            }
        }
        function onKeyUpCap(e)
        {
            if (e.key !== 'Alt') return;
            if (suppressAltUp) { suppressAltUp = false; e.preventDefault(); return; }
            if (!altArmed) return;
            altArmed = false;
            e.preventDefault();
            if (KT.open) { ktClose(); return; }
            if (!canKeytips()) return;
            api.closeAllPopups();
            ktOpen('root');
        }
        function onKeyDownAlt(e)
        {
            if (e.defaultPrevented || !e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || KT.open) return;
            if (!e.code || !/^Key[A-Z]$/.test(e.code)) return;
            var L = e.code.slice(3);
            if (!canKeytips()) return;
            if (L === 'F')
            {
                if (commands.has('ox.backstage')) { e.preventDefault(); e.stopPropagation(); commands.run('ox.backstage', undefined, { source: 'keytip', control: { id: 'tab-file', type: 'file', el: fileBtn, def: null } }); }
                return;
            }
            var roots = rootTargets();
            var hit = roots.find(function (x) { return x.tab && x.key === L; });
            if (!hit) return;
            e.preventDefault(); e.stopPropagation();   // que no llegue a la edit-table (empezaría a editar con la letra)
            api.closeAllPopups();
            hit.act();
        }
        function onPointerAny() { altArmed = false; }
        d.addEventListener('keydown', onKeyDownCap, true);
        d.addEventListener('keyup', onKeyUpCap, true);
        // Alt+letra en captura: edit-table detiene la propagación de las teclas con el foco en ella. Los atajos del
        // núcleo (keymap de la app) escuchan antes en captura y, si atienden la tecla, la marcan defaultPrevented.
        d.addEventListener('keydown', onKeyDownAlt, true);
        d.addEventListener('pointerdown', onPointerAny, true);
        api.cleanup.push(function ()
        {
            ktClose();
            d.removeEventListener('keydown', onKeyDownCap, true);
            d.removeEventListener('keyup', onKeyUpCap, true);
            d.removeEventListener('keydown', onKeyDownAlt, true);
            d.removeEventListener('pointerdown', onPointerAny, true);
            if (undoPop) undoPop();
            if (flyout) flyout.close();
        });

        // ================================================================== comandos de la biblioteca
        commands.register('ox.ribbon.toggle', {
            label: 'Contraer la cinta', icon: 'cinta', shortcut: 'Ctrl+F1', whileTyping: true,
            description: 'Muestra solo los nombres de las pestañas para dejar más espacio al documento.',
            run: function () { setCollapsed(!collapsed); },
            checked: function () { return collapsed; }
        });
        commands.register('ox.keytips', {
            label: 'Mostrar KeyTips', icon: 'teclado', shortcut: undefined,
            description: 'Muestra las letras para usar la cinta con el teclado (también con Alt o F10).',
            run: function () { if (canKeytips()) setTimeout(function () { ktOpen('root'); }, 0); }
        });

        // ================================================================== API pública
        app.ribbon = {
            activate: function (id)
            {
                var T = tabs.find(function (x) { return x.id === id; });
                if (!T) { api.warn('pestaña desconocida: ' + id); return false; }
                refreshTabs();
                if (!T.visible) { api.warn('la pestaña no está visible: ' + id); return false; }
                return setActive(id);
            },
            get active() { return activeId; },
            collapse: function (v) { setCollapsed(v === undefined ? true : !!v); },
            get collapsed() { return collapsed; },
            get: function (id)
            {
                var l = controls[id];
                if (!l || !l.length) return null;
                var hit = l.find(function (C) { return C.tab && C.tab.id === activeId && !C.dead; }) || l.find(function (C) { return !C.dead; });
                return hit ? hit.el : null;
            },
            update: function (id, changes)
            {
                var l = (controls[id] || []).filter(function (C) { return !C.dead; });
                if (!l.length) { api.warn('control desconocido: ' + id); return false; }
                l.forEach(function (C)
                {
                    Object.assign(C.c, changes || {});
                    var G = C.group;
                    var parentList = null, idx = -1;
                    if (G) { idx = G.ctrls.indexOf(C); parentList = G.ctrls; }
                    if (idx < 0 && G) G.ctrls.forEach(function (S) { var j = S.children ? S.children.indexOf(C) : -1; if (j >= 0) { idx = j; parentList = S.children; } });
                    var N = buildControl(C.c, { inRow: C.inRow, tab: C.tab, group: G });
                    C.dead = true;
                    allControls.splice(allControls.indexOf(C), 1);
                    controls[id] = controls[id].filter(function (x) { return x !== C; });
                    if (parentList && idx >= 0) parentList[idx] = N;
                    if (C.el.parentNode) C.el.replaceWith(N.el);
                    N.setLevel(C.level);
                    N.update();
                });
                scheduleLayout();
                return true;
            },
            setTabs: function (r)
            {
                ribbonDef = normRibbon(r);
                tabrow.hidden = card.hidden = !ribbonDef.tabs.length && !ribbonDef.contextual.length;
                buildAll();
                refresh();
                scheduleLayout();
            },
            refresh: function () { api.invalidate(); scheduleLayout(); },
            keytips: function (open) { if (open === false) ktClose(); else ktOpen('root'); },
            get el() { return ribbonEl; }
        };
        app.quickAccess = {
            set: function (list) { def.quickAccess = list || []; buildQat(); api.invalidate(); },
            get list() { return qatList().slice(); }
        };

        // ================================================================== arranque
        ribbonEl.classList.toggle('is-collapsed', collapsed);
        tablist.classList.toggle('no-active', collapsed);
        paintPin();
        // Los comandos de def.commands se registran después de instalar las partes: se dibuja en ready.
        api.ready(function ()
        {
            buildTitleEnd();
            buildQat();
            buildAll();
            layoutNow();
            // El primer cálculo de estado va después de que createApp devuelve (las funciones de la app suelen usar `app`).
            queueMicrotask(function () { booted = true; refresh(); scheduleLayout(); });
        });
    });
})();

/* ===== src/office/js/30-shell.js ===== */
/*
 * InduxsoftOffice · parte «shell» (30): área principal (paneles acoplables, pestañas de documentos y área de trabajo),
 * Archivo (backstage), barra de estado, diálogos y la ayuda de atajos.
 * Contrato: docs/office/contrato-0.1.md §5.3, §7, §8, §9, §10, §11, §14, §15, §16 bis, §17.
 * Basado en la interfaz del Códice web (backstage, diálogo, barra de estado y distribución de paneles), generalizado.
 */
(function ()
{
    'use strict';
    if (!window.InduxsoftOffice) return;
    var w = window, d = document;

    /** el contiene a «a», aunque «a» esté dentro de un shadow (deepActive cruza el de edit-table). */
    function dentro(el, a)
    {
        while (a)
        {
            if (el.contains(a)) return true;
            var r = a.getRootNode ? a.getRootNode() : null;
            a = r && r.host ? r.host : null;
        }
        return false;
    }
    /** La edit-table que contiene a «a» (cruzando su shadow), o null. */
    function tablaDe(a)
    {
        while (a)
        {
            if (a.closest) { var t = a.closest('edit-table'); if (t) return t; }
            var r = a.getRootNode ? a.getRootNode() : null;
            a = r && r.host ? r.host : null;
        }
        return null;
    }

    InduxsoftOffice._module('shell', 30, function install(app, def, api)
    {
        var h = api.h, icon = api.icon, val = api.val, isFn = api.isFn;
        var cleanup = api.cleanup;
        function listen(target, type, fn, opt) { target.addEventListener(type, fn, opt); cleanup.push(function () { target.removeEventListener(type, fn, opt); }); }
        function appTitle() { var t = val(def.title); return t ? String(t) : 'Aplicación'; }
        function setInert(el, on) { if (!el) return; if (on) el.setAttribute('inert', ''); else el.removeAttribute('inert'); }
        function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

        // =====================================================================================================
        // 1. Distribución del área principal
        // =====================================================================================================
        var main = api.regions.main;
        var stripL = h('div', { class: 'ox-strips ox-strips-left', role: 'toolbar', 'aria-label': 'Paneles cerrados a la izquierda', hidden: true });
        var stripR = h('div', { class: 'ox-strips ox-strips-right', role: 'toolbar', 'aria-label': 'Paneles cerrados a la derecha', hidden: true });
        var stripB = h('div', { class: 'ox-strips ox-strips-bottom', role: 'toolbar', 'aria-label': 'Paneles cerrados abajo', hidden: true });
        var colL = h('div', { class: 'ox-pane-col ox-pane-col-left' });
        var colR = h('div', { class: 'ox-pane-col ox-pane-col-right' });
        var colB = h('div', { class: 'ox-pane-col ox-pane-col-bottom' });
        var center = h('div', { class: 'ox-center' });
        var row = h('div', { class: 'ox-shell-row' }, stripL, colL, center, colR, stripR);
        var shell = h('div', { class: 'ox-shell' }, row, colB, stripB);
        main.append(shell);

        // =====================================================================================================
        // 2. Paneles (§9)
        // =====================================================================================================
        var panes = [];          // objetos internos
        var paneById = {};
        var paneStore = api.store.get('panes', {}) || {};
        function savePanes()
        {
            var o = {};
            panes.forEach(function (p) { o[p.id] = { visible: p.visible, size: p.size }; });
            api.store.set('panes', o);
        }
        var SIDES = { left: 1, right: 1, bottom: 1 };
        (def.panes || []).forEach(function (pd)
        {
            if (!pd || !pd.id) { api.warn('panel sin id'); return; }
            var side = SIDES[pd.side] ? pd.side : 'left';
            var horiz = side === 'bottom';
            var saved = paneStore[pd.id] || {};
            var min = horiz ? (pd.minHeight || 80) : (pd.minWidth || 160);
            var p = {
                id: pd.id, def: pd, side: side, min: min,
                size: typeof saved.size === 'number' ? saved.size : (horiz ? (pd.height || 200) : (pd.width || 260)),
                visible: typeof saved.visible === 'boolean' ? saved.visible : pd.visible !== false
            };
            var titleId = api.uid('ox-pane-t');
            var close = h('button', { class: 'ox-pane-close', type: 'button', title: 'Cerrar panel', 'aria-label': 'Cerrar ' + (pd.title || pd.id) }, icon('cerrar', 16));
            close.addEventListener('click', function () { hidePane(p.id, true); });
            p.body = h('div', { class: 'ox-pane-body' });
            p.root = h('section', { class: 'ox-pane ox-pane-' + side, 'aria-labelledby': titleId, 'data-ox-pane': p.id },
                h('div', { class: 'ox-pane-head' }, h('span', { class: 'ox-pane-title', id: titleId }, pd.title || pd.id), close),
                p.body);
            p.split = h('div', {
                class: 'ox-splitter ox-splitter-' + side, role: 'separator', tabindex: '0',
                'aria-orientation': horiz ? 'horizontal' : 'vertical', 'aria-label': 'Cambiar el tamaño de ' + (pd.title || pd.id),
                'aria-valuemin': String(min)
            });
            p.strip = h('button', { class: 'ox-strip', type: 'button', title: 'Mostrar ' + (pd.title || pd.id), 'data-ox-pane': p.id },
                icon(side === 'left' ? 'panel-izq' : side === 'right' ? 'panel-der' : 'panel-inferior', 16), h('span', { class: 'ox-strip-text' }, pd.title || pd.id));
            p.strip.addEventListener('click', function () { showPane(p.id, true); });
            initSplitter(p);
            if (side === 'left') { colL.append(p.root, p.split); stripL.append(p.strip); }
            else if (side === 'right') { colR.append(p.split, p.root); stripR.append(p.strip); }
            else { colB.append(p.split, p.root); stripB.append(p.strip); }
            if (pd.content)
            {
                try
                {
                    if (isFn(pd.content)) pd.content(p.body, api.ctx());
                    else if (pd.content instanceof Node) p.body.append(pd.content);
                    else p.body.textContent = String(pd.content);
                }
                catch (e) { console.error('[ox] contenido del panel ' + p.id, e); }
            }
            panes.push(p); paneById[p.id] = p;
            api.addFocusRegion({ name: 'pane:' + p.id, order: side === 'left' ? 20 : side === 'right' ? 40 : 50, el: function () { return p.visible ? p.root : null; } });
        });
        function maxSize(p)
        {
            var r = main.getBoundingClientRect();
            return Math.max(p.min, Math.round(p.side === 'bottom' ? r.height * 0.7 : r.width * 0.6));
        }
        function applyPane(p)
        {
            p.root.hidden = !p.visible;
            p.split.hidden = !p.visible;
            p.strip.hidden = p.visible;
            if (p.side === 'bottom') p.root.style.height = p.size + 'px'; else p.root.style.width = p.size + 'px';
            p.split.setAttribute('aria-valuenow', String(Math.round(p.size)));
        }
        function layoutStrips()
        {
            [[stripL, 'left'], [stripR, 'right'], [stripB, 'bottom']].forEach(function (x)
            {
                x[0].hidden = !panes.some(function (p) { return p.side === x[1] && !p.visible; });
            });
            colL.hidden = !panes.some(function (p) { return p.side === 'left' && p.visible; });
            colR.hidden = !panes.some(function (p) { return p.side === 'right' && p.visible; });
            colB.hidden = !panes.some(function (p) { return p.side === 'bottom' && p.visible; });
        }
        function paneChanged(p)
        {
            applyPane(p); layoutStrips(); savePanes();
            api.emit('panechange', { id: p.id, visible: p.visible, size: p.size });
            api.invalidate();
        }
        function showPane(id, focus)
        {
            var p = paneById[id]; if (!p) { api.warn('panel desconocido: ' + id); return; }
            if (!p.visible) { p.visible = true; paneChanged(p); }
            if (focus) setTimeout(function () { api.focusFirstIn(p.root); }, 0);
        }
        function hidePane(id, fromUser)
        {
            var p = paneById[id]; if (!p) { api.warn('panel desconocido: ' + id); return; }
            if (!p.visible) return;
            var hadFocus = dentro(p.root, api.deepActive());
            p.visible = false; paneChanged(p);
            if (fromUser || hadFocus) setTimeout(function () { if (p.strip.offsetParent) p.strip.focus(); }, 0);
        }
        function initSplitter(p)
        {
            var horiz = p.side === 'bottom';
            // Signo: cuánto crece el panel al mover el puntero hacia +x/+y.
            var sign = p.side === 'left' ? 1 : -1;
            function resize(n, save)
            {
                p.size = Math.round(clamp(n, p.min, maxSize(p)));
                applyPane(p);
                if (save) { savePanes(); api.emit('panechange', { id: p.id, visible: p.visible, size: p.size }); }
            }
            p.split.addEventListener('pointerdown', function (e)
            {
                if (e.button !== 0) return;
                e.preventDefault();
                var start = horiz ? e.clientY : e.clientX, startSize = p.size;
                p.split.setPointerCapture(e.pointerId);
                p.split.classList.add('is-dragging');
                d.documentElement.classList.add(horiz ? 'ox-resizing-v' : 'ox-resizing-h');
                function move(ev) { var cur = horiz ? ev.clientY : ev.clientX; resize(startSize + (cur - start) * sign, false); }
                function up()
                {
                    p.split.removeEventListener('pointermove', move); p.split.removeEventListener('pointerup', up); p.split.removeEventListener('pointercancel', up);
                    p.split.classList.remove('is-dragging');
                    d.documentElement.classList.remove('ox-resizing-v', 'ox-resizing-h');
                    resize(p.size, true);
                }
                p.split.addEventListener('pointermove', move);
                p.split.addEventListener('pointerup', up);
                p.split.addEventListener('pointercancel', up);
            });
            p.split.addEventListener('keydown', function (e)
            {
                var step = e.shiftKey ? 50 : 10, delta = 0;
                if (horiz) { if (e.key === 'ArrowUp') delta = step; else if (e.key === 'ArrowDown') delta = -step; }
                else
                {
                    if (e.key === 'ArrowRight') delta = step * sign;
                    else if (e.key === 'ArrowLeft') delta = -step * sign;
                }
                if (e.key === 'Home') { e.preventDefault(); resize(p.min, true); return; }
                if (e.key === 'End') { e.preventDefault(); resize(maxSize(p), true); return; }
                if (!delta) return;
                e.preventDefault(); e.stopPropagation();
                resize(p.size + delta, true);
            });
            p.split.addEventListener('dblclick', function () { resize(p.side === 'bottom' ? (p.def.height || 200) : (p.def.width || 260), true); });
        }
        panes.forEach(applyPane);
        layoutStrips();

        app.panes = {
            show: function (id) { showPane(id, false); },
            hide: function (id) { hidePane(id, false); },
            toggle: function (id) { var p = paneById[id]; if (!p) { api.warn('panel desconocido: ' + id); return; } if (p.visible) hidePane(id); else showPane(id); },
            get: function (id)
            {
                var p = paneById[id]; if (!p) return null;
                return { id: p.id, el: p.body, root: p.root, side: p.side, title: p.def.title, get visible() { return p.visible; }, get size() { return p.size; } };
            },
            list: function () { return panes.map(function (p) { return p.id; }); },
            isVisible: function (id) { var p = paneById[id]; return !!(p && p.visible); }
        };
        app.commands.register('ox.pane', {
            label: 'Panel', icon: 'panel-izq',
            run: function (id) { app.panes.toggle(id); },
            enabled: function (id) { return !!paneById[id]; },
            checked: function (id) { var p = paneById[id]; return !!(p && p.visible); }
        });

        // =====================================================================================================
        // 3. Documentos y área de trabajo (§10)
        // =====================================================================================================
        var docDef = def.documents || {};
        var useTabs = docDef.tabs !== false;
        var docs = [];                 // internos, en orden de pestaña
        var docById = {};
        var activeDoc = null;
        var tabList = h('div', { class: 'ox-doctabs-list', role: 'tablist', 'aria-label': 'Documentos abiertos' });
        var moreBtn = h('button', { class: 'ox-doctabs-btn ox-doctabs-more', type: 'button', title: 'Más documentos', 'aria-label': 'Más documentos', 'aria-haspopup': 'menu', hidden: true }, icon('chev-abajo', 16));
        var newBtn = docDef.newCommand ? h('button', { class: 'ox-doctabs-btn ox-doctabs-new', type: 'button', title: 'Nuevo', 'aria-label': 'Nuevo documento' }, icon('agregar', 16)) : null;
        var tabsBar = h('div', { class: 'ox-doctabs' + (useTabs ? '' : ' is-off'), hidden: !useTabs }, tabList, moreBtn, newBtn);
        var docArea = h('div', { class: 'ox-docarea' });
        var emptyEl = h('div', { class: 'ox-doc-empty', hidden: true });
        if (useTabs) docArea.append(emptyEl);
        center.append(tabsBar, docArea);
        if (newBtn)
        {
            newBtn.addEventListener('click', function () { app.commands.run(docDef.newCommand, undefined, { source: 'api' }); });
            api.onRefresh(function () { var st = app.commands.state(docDef.newCommand); newBtn.disabled = !st.exists || !st.enabled; var m = app.commands.meta(docDef.newCommand); newBtn.title = (m.label || 'Nuevo') + (m.shortcut ? ' (' + m.shortcut + ')' : ''); });
        }
        moreBtn.addEventListener('click', function ()
        {
            api.openMenu(docs.map(function (dc)
            {
                return { label: (dc.dirty ? '• ' : '') + dc.title, icon: dc.icon || 'documento', checked: dc === activeDoc, run: function () { activate(dc.id, true); } };
            }), moreBtn, { align: 'right', focusFirst: true });
        });
        function renderEmpty()
        {
            emptyEl.replaceChildren();
            if (isFn(docDef.empty)) { try { docDef.empty(emptyEl); } catch (e) { console.error('[ox] documents.empty', e); } return; }
            var box = h('div', { class: 'ox-doc-empty-box' }, icon('documentos', 48), h('p', {}, docDef.empty ? String(docDef.empty) : 'Abra o cree un documento'));
            if (docDef.newCommand)
            {
                var m = app.commands.meta(docDef.newCommand);
                var b = h('button', { class: 'ox-button ox-button-primary', type: 'button' }, icon('agregar', 16), m.label || 'Nuevo');
                b.addEventListener('click', function () { app.commands.run(docDef.newCommand); });
                box.append(b);
            }
            emptyEl.append(box);
        }
        var emptyRendered = false;
        function updateEmpty()
        {
            if (!useTabs) return;
            var none = !docs.length;
            if (none && !emptyRendered) { renderEmpty(); emptyRendered = true; }
            if (!none) emptyRendered = false;
            emptyEl.hidden = !none;
        }
        function publicDoc(dc) { return dc ? dc.pub : null; }
        function makeTab(dc)
        {
            var closeB = h('button', { class: 'ox-doctab-close', type: 'button', tabindex: '-1', title: 'Cerrar (Ctrl+F4)', 'aria-label': 'Cerrar ' + dc.title }, icon('cerrar', 12));
            var t = h('div', {
                class: 'ox-doctab', role: 'tab', tabindex: '-1', id: api.uid('ox-doctab'), 'aria-selected': 'false', 'aria-controls': dc.el.id,
                'data-ox-doc': dc.id, title: dc.title
            },
                h('span', { class: 'ox-doctab-icon' }, icon(dc.icon || 'documento', 16)),
                h('span', { class: 'ox-doctab-title' }, dc.title),
                h('span', { class: 'ox-doctab-dirty', 'aria-hidden': 'true', title: 'Cambios sin guardar' }),
                closeB);
            dc.el.setAttribute('aria-labelledby', t.id);
            closeB.hidden = dc.closable === false;
            closeB.addEventListener('click', function (e) { e.stopPropagation(); closeDoc(dc.id, 'user'); });
            t.addEventListener('mousedown', function (e) { if (e.button === 1) e.preventDefault(); });
            t.addEventListener('auxclick', function (e) { if (e.button === 1 && dc.closable !== false) { e.preventDefault(); closeDoc(dc.id, 'user'); } });
            t.addEventListener('click', function () { activate(dc.id, true); });
            t.addEventListener('contextmenu', function (e)
            {
                app.contextMenu(e, [
                    { label: 'Cerrar', icon: 'cerrar', shortcut: 'Ctrl+F4', enabled: dc.closable !== false, run: function () { closeDoc(dc.id, 'user'); } },
                    { label: 'Cerrar los demás', enabled: docs.length > 1, run: function () { closeMany(docs.filter(function (x) { return x !== dc; })); } },
                    { label: 'Cerrar todos', run: function () { closeMany(docs.slice()); } }
                ]);
            });
            return t;
        }
        tabList.addEventListener('keydown', function (e)
        {
            if (!docs.length) return;
            var i = docs.indexOf(activeDoc), j = -1;
            if (e.key === 'ArrowRight') j = (i + 1) % docs.length;
            else if (e.key === 'ArrowLeft') j = (i - 1 + docs.length) % docs.length;
            else if (e.key === 'Home') j = 0;
            else if (e.key === 'End') j = docs.length - 1;
            else if (e.key === 'Delete' && activeDoc && activeDoc.closable !== false) { e.preventDefault(); closeDoc(activeDoc.id, 'user'); return; }
            if (j < 0) return;
            e.preventDefault();
            activate(docs[j].id, false);
            docs[j].tab.focus();
        });
        tabList.addEventListener('wheel', function (e) { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { tabList.scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });
        function updateOverflow()
        {
            if (!useTabs) return;
            moreBtn.hidden = !(docs.length > 1 && tabList.scrollWidth > tabList.clientWidth + 1);
        }
        if (w.ResizeObserver)
        {
            var ro = new ResizeObserver(function () { updateOverflow(); });
            ro.observe(tabList);
            cleanup.push(function () { ro.disconnect(); });
        }
        function syncDocContexts()
        {
            app.context.set('document.active', !!activeDoc);
            app.context.set('document.dirty', !!(activeDoc && activeDoc.dirty));
        }
        function addDoc(o)
        {
            o = o || {};
            var id = o.id || api.uid('doc');
            var dc = docById[id];
            if (dc)
            {
                updateDoc(id, o);
                if (o.activate) activate(id);
                return dc.pub;
            }
            dc = { id: id, title: o.title || 'Documento', icon: o.icon || 'documento', closable: o.closable !== false, data: o.data, dirty: !!o.dirty };
            dc.el = h('div', { class: 'ox-doc', role: useTabs ? 'tabpanel' : null, id: api.uid('ox-doc'), 'data-ox-doc': id, hidden: true });
            if (o.content)
            {
                try
                {
                    if (o.content instanceof Node) dc.el.append(o.content);
                    else if (isFn(o.content)) o.content(dc.el, api.ctx());
                    else dc.el.textContent = String(o.content);
                }
                catch (e) { console.error('[ox] contenido del documento ' + id, e); }
            }
            dc.pub = {
                get id() { return dc.id; }, get title() { return dc.title; }, get icon() { return dc.icon; },
                get dirty() { return dc.dirty; }, get closable() { return dc.closable; }, get el() { return dc.el; },
                get data() { return dc.data; }, set data(v) { dc.data = v; }
            };
            docArea.append(dc.el);
            if (useTabs) { dc.tab = makeTab(dc); tabList.append(dc.tab); }
            docs.push(dc); docById[id] = dc;
            updateDirtyUi(dc);
            updateEmpty();
            if (!activeDoc || o.activate) activate(id); else updateOverflow();
            api.invalidate();
            return dc.pub;
        }
        function updateDoc(id, o)
        {
            var dc = docById[id]; if (!dc) return;
            if (o.title !== undefined) dc.title = String(o.title);
            if (o.icon !== undefined) dc.icon = o.icon;
            if (o.closable !== undefined) dc.closable = o.closable !== false;
            if (o.data !== undefined) dc.data = o.data;
            if (dc.tab)
            {
                dc.tab.querySelector('.ox-doctab-title').textContent = dc.title;
                dc.tab.title = dc.title;
                var ic = dc.tab.querySelector('.ox-doctab-icon'); ic.replaceChildren(icon(dc.icon || 'documento', 16));
                dc.tab.querySelector('.ox-doctab-close').hidden = !dc.closable;
            }
            if (o.dirty !== undefined) setDirty(id, o.dirty);
            updateOverflow();
        }
        function activate(id, focusTab)
        {
            var dc = docById[id];
            if (!dc) { api.warn('documento desconocido: ' + id); return null; }
            var prev = activeDoc;
            if (prev === dc) { if (focusTab && dc.tab) dc.tab.focus(); return dc.pub; }
            activeDoc = dc;
            docs.forEach(function (x)
            {
                var on = x === dc;
                x.el.hidden = !on;
                if (x.tab) { x.tab.classList.toggle('is-active', on); x.tab.setAttribute('aria-selected', String(on)); x.tab.tabIndex = on ? 0 : -1; }
            });
            if (dc.tab)
            {
                // Dentro de la tira: solo desplazamiento horizontal.
                var tl = dc.tab.offsetLeft, tr = tl + dc.tab.offsetWidth;
                if (tl < tabList.scrollLeft) tabList.scrollLeft = tl - 8;
                else if (tr > tabList.scrollLeft + tabList.clientWidth) tabList.scrollLeft = tr - tabList.clientWidth + 8;
                if (focusTab) dc.tab.focus();
            }
            updateOverflow();
            syncDocContexts();
            api.emit('documentactivate', { id: dc.id, previous: prev ? prev.id : null });
            api.invalidate();
            return dc.pub;
        }
        function updateDirtyUi(dc)
        {
            if (dc.tab)
            {
                dc.tab.classList.toggle('is-dirty', dc.dirty);
                dc.tab.setAttribute('aria-label', dc.title + (dc.dirty ? ' (cambios sin guardar)' : ''));
            }
        }
        function setDirty(id, v)
        {
            var dc = docById[id]; if (!dc) return;
            v = !!v;
            if (dc.dirty === v) return;
            dc.dirty = v;
            updateDirtyUi(dc);
            if (dc === activeDoc) app.context.set('document.dirty', v);
            api.invalidate();
        }
        function anyDirty() { return docs.some(function (x) { return x.dirty; }); }
        /** Pregunta «Guardar / No guardar / Cancelar» y ejecuta file.save. Devuelve true si se puede seguir. */
        function askSave(dc)
        {
            if (dc) activate(dc.id);
            var name = dc ? '«' + dc.title + '»' : 'los documentos';
            return dialog({
                title: appTitle(), icon: null, width: 'sm',
                content: h('p', { class: 'ox-dlg-text' }, '¿Desea guardar los cambios de ' + name + '?'),
                buttons: [{ id: 'save', label: 'Guardar', primary: true }, { id: 'discard', label: 'No guardar' }, { id: 'cancel', label: 'Cancelar', cancel: true }]
            }).then(function (r)
            {
                if (r === 'cancel') return false;
                if (r === 'discard') return true;
                if (!app.commands.has('file.save')) return true;
                return app.commands.run('file.save', undefined, { source: 'api' }).then(function () { return !(dc ? dc.dirty : false); });
            });
        }
        function closeDoc(id, reason)
        {
            var dc = docById[id];
            if (!dc) return Promise.resolve(false);
            reason = reason || 'api';
            if (!api.emit('documentclosing', { id: id, reason: reason }, true)) return Promise.resolve(false);
            var go = (dc.dirty && docDef.guardOnClose && reason === 'user') ? askSave(dc) : Promise.resolve(true);
            return go.then(function (ok)
            {
                if (!ok || !docById[id]) return false;
                var i = docs.indexOf(dc);
                docs.splice(i, 1); delete docById[id];
                if (dc.tab) dc.tab.remove();
                dc.el.remove();
                var hadFocus = false;
                if (activeDoc === dc)
                {
                    activeDoc = null;
                    var next = docs[i] || docs[i - 1];
                    if (next) activate(next.id, reason === 'user' && useTabs);
                    else { syncDocContexts(); api.emit('documentactivate', { id: null, previous: id }); hadFocus = true; }
                }
                updateEmpty();
                updateOverflow();
                api.emit('documentclosed', { id: id });
                if (hadFocus && newBtn) newBtn.focus();
                api.invalidate();
                return true;
            });
        }
        function closeMany(list)
        {
            var p = Promise.resolve(true);
            list.forEach(function (dc) { p = p.then(function (ok) { return ok === false ? false : closeDoc(dc.id, 'user'); }); });
            return p;
        }
        app.documents = {
            add: addDoc,
            activate: function (id) { return activate(id, false); },
            setDirty: setDirty,
            update: updateDoc,
            close: function (id, o) { return closeDoc(id, (o && o.reason) || 'api'); },
            get: function (id) { var dc = docById[id]; return dc ? dc.pub : null; },
            list: function () { return docs.map(publicDoc); },
            get active() { return publicDoc(activeDoc); },
            get dirty() { return anyDirty(); }
        };
        Object.defineProperty(app, 'workspace', { configurable: true, get: function () { return useTabs ? (activeDoc ? activeDoc.el : docArea) : docArea; } });
        updateEmpty();
        syncDocContexts();
        app.commands.register({
            'ox.document.next': { label: 'Documento siguiente', icon: 'pestana', shortcut: 'Ctrl+Tab', whileTyping: true, enabled: function () { return docs.length > 1; },
                run: function () { var i = docs.indexOf(activeDoc); activate(docs[(i + 1) % docs.length].id, useTabs && dentro(tabList, api.deepActive())); } },
            'ox.document.prev': { label: 'Documento anterior', shortcut: 'Ctrl+Shift+Tab', whileTyping: true, enabled: function () { return docs.length > 1; },
                run: function () { var i = docs.indexOf(activeDoc); activate(docs[(i - 1 + docs.length) % docs.length].id, useTabs && dentro(tabList, api.deepActive())); } },
            'ox.document.close': { label: 'Cerrar documento', icon: 'cerrar', shortcut: 'Ctrl+F4', whileTyping: true, enabled: function () { return !!(activeDoc && activeDoc.closable !== false); },
                run: function (id) { var t = id && docById[id] ? id : (activeDoc && activeDoc.id); return t ? closeDoc(t, 'user') : false; } }
        });
        api.addFocusRegion({
            name: 'document', order: 30, el: function () { return center; },
            focus: function ()
            {
                var box = activeDoc ? activeDoc.el : (useTabs ? center : docArea);
                if (tryFocusIn(box)) return;
                if (activeDoc && activeDoc.tab) { activeDoc.tab.focus(); return; }
                if (!box.hasAttribute('tabindex')) box.setAttribute('tabindex', '-1');
                box.focus();
            }
        });

        /** Enfoca el primer elemento que de verdad acepte el foco (edit-table primero). */
        function tryFocusIn(box)
        {
            var sel = 'edit-table, [tabindex]:not([tabindex="-1"]), button:not([disabled]), [href], input:not([disabled]):not([type=hidden]), select:not([disabled]), textarea:not([disabled])';
            var list = box.querySelectorAll(sel);
            for (var i = 0; i < list.length && i < 50; i++)
            {
                var el = list[i];
                if (el.offsetParent === null) continue;
                try { el.focus({ preventScroll: false }); } catch (e) { continue; }
                var a = api.deepActive();
                if (a && a !== d.body && (box.contains(a) || (a.getRootNode && a.getRootNode().host && box.contains(a.getRootNode().host)))) return true;
            }
            return false;
        }

        // ---- Cierre de la ventana con cambios sin guardar (§10, §17) ----
        if (docDef.guardOnClose)
        {
            var ad = w.appdesk;
            if (ad && isFn(ad.on))
            {
                var asking = false;
                var onClosing = function (e)
                {
                    if (!anyDirty() || asking) { if (asking && e && e.preventDefault) e.preventDefault(); return; }
                    if (e && e.preventDefault) e.preventDefault();
                    asking = true;
                    var dirtyDocs = docs.filter(function (x) { return x.dirty; });
                    var p = Promise.resolve(true);
                    dirtyDocs.forEach(function (dc) { p = p.then(function (ok) { return ok ? askSave(dc) : false; }); });
                    p.then(function (ok)
                    {
                        asking = false;
                        if (!ok) return;
                        try { if (ad.windows && ad.windows.close) ad.windows.close(null, { force: true }); else w.close(); } catch (er) { console.error('[ox] appdesk.windows.close', er); }
                    }, function () { asking = false; });
                };
                ad.on('windows.closing', onClosing);
                cleanup.push(function () { try { if (isFn(ad.off)) ad.off('windows.closing', onClosing); } catch (e) { } });
            }
            else
            {
                listen(w, 'beforeunload', function (e) { if (anyDirty()) { e.preventDefault(); e.returnValue = ''; return ''; } });
            }
        }

        // =====================================================================================================
        // 4. Diálogos (§16 bis)
        // =====================================================================================================
        var dlgStack = [];       // { el, modal, scope, finish, primary, cancel }
        var zTop = 1;
        var WIDTHS = { sm: 360, md: 520, lg: 760 };
        var KIND_ICON = { info: 'informacion', ok: 'exito', warn: 'advertencia', error: 'error', question: 'ayuda' };
        function topModal() { for (var i = dlgStack.length - 1; i >= 0; i--) if (dlgStack[i].modal) return dlgStack[i]; return null; }
        api.setModalCheck(function () { var m = topModal(); return m ? m.scope : null; });
        function focusables(el)
        {
            return Array.prototype.filter.call(el.querySelectorAll('button, [href], input, select, textarea, edit-table, [tabindex]:not([tabindex="-1"])'), function (x)
            {
                return !x.disabled && x.tabIndex >= 0 && x.offsetParent !== null && !x.closest('[hidden]');
            });
        }
        function dialog(o)
        {
            o = o || {};
            var rec = null;
            var promise = new Promise(function (resolve)
            {
                var modal = o.modal !== false;
                var titleId = api.uid('ox-dlg-t');
                var prevFocus = api.deepActive();
                var width = typeof o.width === 'number' ? o.width : (WIDTHS[o.width] || 480);
                var btnDefs = Array.isArray(o.buttons) ? o.buttons : [{ id: 'ok', label: 'Aceptar', primary: true }];
                var closeX = h('button', { class: 'ox-dlg-hbtn ox-dlg-close', type: 'button', title: 'Cerrar (Esc)', 'aria-label': 'Cerrar' }, icon('cerrar', 16));
                var minB = modal ? null : h('button', { class: 'ox-dlg-hbtn ox-dlg-min', type: 'button', title: 'Minimizar a la barra de estado', 'aria-label': 'Minimizar' }, icon('quitar', 16));
                var header = h('div', { class: 'ox-dlg-header' },
                    o.icon ? h('span', { class: 'ox-dlg-icon' }, icon(o.icon, 20)) : null,
                    h('h2', { class: 'ox-dlg-title', id: titleId }, o.title || appTitle()), minB, closeX);
                var body = h('div', { class: 'ox-dlg-body' });
                var footer = h('div', { class: 'ox-dlg-footer' });
                var el = h('div', {
                    class: 'ox-dialog' + (modal ? ' is-modal' : ' is-modeless') + (o.className ? ' ' + o.className : ''), role: o.role || 'dialog',
                    'aria-modal': modal ? 'true' : null, 'aria-labelledby': titleId, tabindex: '-1', style: { width: width + 'px' }
                }, header, body, footer);
                var backdrop = modal ? h('div', { class: 'ox-dlg-backdrop' }, el) : null;
                var done = false, chip = null;
                var dlg = {
                    el: el, body: body,
                    close: function (id) { finish(id === undefined ? 'cancel' : id); },
                    setTitle: function (t) { header.querySelector('.ox-dlg-title').textContent = t; },
                    button: function (id) { return footer.querySelector('[data-ox-id="' + id + '"]'); },
                    get modal() { return modal; }
                };
                var btnEls = [];
                btnDefs.forEach(function (b)
                {
                    var be = h('button', {
                        class: 'ox-button' + (b.primary ? (b.danger ? ' ox-button-danger' : ' ox-button-primary') : (b.danger ? ' ox-button-danger-outline' : '')),
                        type: 'button', 'data-ox-id': b.id, disabled: b.enabled === false
                    }, b.icon ? icon(b.icon, 16) : null, b.label || b.id);
                    be.addEventListener('click', function () { press(b); });
                    btnEls.push({ def: b, el: be });
                    footer.append(be);
                });
                footer.hidden = !btnDefs.length;
                try
                {
                    var c = o.content;
                    if (c instanceof Node) body.append(c);
                    else if (isFn(c)) { var r = c(body, dlg); if (r instanceof Node) body.append(r); }
                    else if (c !== undefined && c !== null)
                    {
                        var s = String(c);
                        if (/^\s*</.test(s)) body.innerHTML = s;      // HTML propio de la app
                        else body.append(h('p', { class: 'ox-dlg-text' }, s));
                    }
                }
                catch (e) { console.error('[ox] contenido del diálogo', e); }

                var busy = false;
                function press(b)
                {
                    if (busy) return;
                    var r;
                    try { r = isFn(o.onButton) ? o.onButton(b.id, dlg) : true; }
                    catch (e) { console.error('[ox] onButton', e); r = false; }
                    if (r && isFn(r.then))
                    {
                        busy = true;
                        r.then(function (v) { busy = false; if (v !== false) finish(b.id); }, function (e) { busy = false; console.error('[ox] onButton', e); });
                        return;
                    }
                    if (r !== false) finish(b.id);
                }
                function finish(id)
                {
                    if (done) return; done = true;
                    (backdrop || el).remove();
                    if (chip) chip.remove();
                    var k = dlgStack.indexOf(rec); if (k >= 0) dlgStack.splice(k, 1);
                    if (prevFocus && prevFocus.isConnected && prevFocus.focus && !prevFocus.closest('[inert]')) { try { prevFocus.focus({ preventScroll: true }); } catch (e) { } }
                    api.invalidate();
                    resolve(id);
                }
                var primary = btnEls.find(function (x) { return x.def.primary; });
                var cancelB = btnEls.find(function (x) { return x.def.cancel; });
                rec = {
                    el: el, modal: modal, scope: api.uid('ox-dialog'),
                    finish: finish,
                    enter: function () { if (primary && !primary.el.disabled) press(primary.def); },
                    escape: function () { finish('cancel'); }
                };
                closeX.addEventListener('click', function () { finish('cancel'); });

                // Minimizar (no modal) a la barra de estado.
                if (minB) minB.addEventListener('click', function ()
                {
                    el.hidden = true;
                    chip = h('button', { class: 'ox-sb-chip', type: 'button', title: 'Restaurar «' + (o.title || '') + '»' }, o.icon ? icon(o.icon, 16) : icon('ventana', 16), h('span', {}, o.title || 'Diálogo'));
                    chip.addEventListener('click', function () { el.hidden = false; chip.remove(); chip = null; api.focusFirstIn(el); });
                    sbMinArea.append(chip);
                    sbMinArea.hidden = false;
                    if (prevFocus && prevFocus.isConnected && prevFocus.focus) try { prevFocus.focus(); } catch (e) { }
                });

                // Arrastrar por el título.
                header.addEventListener('pointerdown', function (e)
                {
                    if (e.button !== 0 || e.target.closest('button')) return;
                    var r = el.getBoundingClientRect();
                    var dx = e.clientX - r.left, dy = e.clientY - r.top;
                    el.style.position = 'fixed'; el.style.margin = '0';
                    el.style.left = r.left + 'px'; el.style.top = r.top + 'px';
                    el.classList.add('is-dragged');
                    header.setPointerCapture(e.pointerId);
                    function move(ev)
                    {
                        var x = clamp(ev.clientX - dx, 40 - r.width, w.innerWidth - 40);
                        var y = clamp(ev.clientY - dy, 0, w.innerHeight - 40);
                        el.style.left = x + 'px'; el.style.top = y + 'px';
                    }
                    function up() { header.removeEventListener('pointermove', move); header.removeEventListener('pointerup', up); header.removeEventListener('pointercancel', up); }
                    header.addEventListener('pointermove', move);
                    header.addEventListener('pointerup', up);
                    header.addEventListener('pointercancel', up);
                });
                // Traer al frente el no modal que se toca.
                if (!modal) el.addEventListener('pointerdown', function ()
                {
                    var k = dlgStack.indexOf(rec);
                    if (k >= 0 && k !== dlgStack.length - 1) { dlgStack.splice(k, 1); dlgStack.push(rec); }
                    zTop += 1; el.style.zIndex = String(zTop);   // sin mover el nodo (no rompe el clic)
                }, true);

                api.closeAllPopups();
                // Los modales siempre por encima de cualquier no modal (aunque el no modal se haya traído al frente).
                zTop += 1;
                (backdrop || el).style.zIndex = String(modal ? 100000 + zTop : zTop);
                api.regions.overlay.append(backdrop || el);
                if (!modal)
                {
                    // Posición inicial: centrado arriba, desplazado si hay otros.
                    var n = dlgStack.filter(function (x) { return !x.modal; }).length;
                    var r0 = el.getBoundingClientRect();
                    el.style.left = Math.max(8, Math.round((w.innerWidth - r0.width) / 2) + n * 24) + 'px';
                    el.style.top = Math.max(8, Math.round(w.innerHeight * 0.18) + n * 24) + 'px';
                }
                dlgStack.push(rec);
                function focoInicial()
                {
                    if (done) return;
                    var f = body.querySelector('[autofocus], input:not([type=hidden]):not([disabled]), select:not([disabled]), textarea:not([disabled])');
                    if (!f) f = primary ? primary.el : (btnEls[0] && btnEls[0].el);
                    (f || el).focus();
                    if (f && f.select && f.tagName === 'INPUT') try { f.select(); } catch (e) { }
                }
                // Modal: el foco entra de inmediato, para que una tecla oprimida justo después (Intro, Esc) no la reciba
                // el documento de atrás (p. ej. la edit-table que pidió la confirmación). Se repite tras el dibujo por si
                // el contenido enfoca algo propio.
                if (modal) focoInicial();
                setTimeout(function () { if (!dentro(el, api.deepActive())) focoInicial(); }, 0);
            });
            promise.close = function (id) { if (rec) rec.finish(id === undefined ? 'cancel' : id); };
            Object.defineProperty(promise, 'el', { get: function () { return rec ? rec.el : null; } });
            return promise;
        }
        // Teclado de los diálogos: Esc, Intro y atrapar el foco (captura, antes que los atajos globales).
        listen(d, 'keydown', function (e)
        {
            if (!dlgStack.length || e.defaultPrevented) return;
            var a = api.deepActive();
            var top = topModal();
            var target = top;
            if (!top)
            {
                // No modal: solo si el foco está dentro.
                for (var i = dlgStack.length - 1; i >= 0; i--) if (dentro(dlgStack[i].el, a)) { target = dlgStack[i]; break; }
                if (!target) return;
            }
            // Un menú abierto (p. ej. un combo dentro del diálogo) atiende su propio Esc.
            if (api.regions.overlay.querySelector('.ox-menu')) return;
            if (e.key === 'Escape')
            {
                var et = tablaDe(a);
                if (et && et.Editing) return;   // Esc cancela primero la edición de la celda (como Excel)
                e.preventDefault(); e.stopPropagation(); target.escape(); return;
            }
            if (e.key === 'Enter' && !e.ctrlKey && !e.altKey && !e.shiftKey)
            {
                var tag = a && a.tagName;
                if (tag === 'TEXTAREA' || tag === 'BUTTON' || tag === 'A' || (a && a.isContentEditable) || tablaDe(a)) return;
                if (tag === 'SELECT') return;
                if (!dentro(target.el, a) && a !== d.body) return;
                e.preventDefault(); e.stopPropagation();
                target.enter();
                return;
            }
            if (e.key === 'Tab' && top)
            {
                var f = focusables(top.el);
                if (!f.length) { e.preventDefault(); top.el.focus(); return; }
                var first = f[0], last = f[f.length - 1];
                var inside = dentro(top.el, a);
                if (!inside) { e.preventDefault(); first.focus(); }
                else if (e.shiftKey && (a === first || a === top.el)) { e.preventDefault(); last.focus(); }
                else if (!e.shiftKey && a === last) { e.preventDefault(); first.focus(); }
            }
        }, true);
        listen(d, 'focusin', function (e)
        {
            var top = topModal();
            if (!top) return;
            var t = e.target;
            if (top.el.contains(t)) return;
            if (t && t.closest && (t.closest('.ox-menu') || t.closest('.ox-dialog'))) return;
            var f = focusables(top.el);
            (f[0] || top.el).focus();
        });

        function kindBody(msg, kind)
        {
            var k = KIND_ICON[kind] ? kind : null;
            return h('div', { class: 'ox-msg' + (k ? ' ox-msg-' + k : '') },
                k ? h('span', { class: 'ox-msg-icon' }, icon(KIND_ICON[k], 32)) : null,
                h('p', { class: 'ox-msg-text' }, msg == null ? '' : String(msg)));
        }
        var KIND_TITLE = { info: 'Información', ok: 'Listo', warn: 'Advertencia', error: 'Error' };
        app.dialog = dialog;
        app.alert = function (msg, o)
        {
            o = o || {};
            var kind = o.kind || 'info';
            return dialog({ title: o.title || KIND_TITLE[kind] || appTitle(), width: o.width || 'sm', className: 'ox-dialog-msg', role: 'alertdialog',
                content: kindBody(msg, kind), buttons: [{ id: 'ok', label: o.okLabel || 'Aceptar', primary: true, cancel: true }] }).then(function () { return undefined; });
        };
        app.confirm = function (msg, o)
        {
            o = o || {};
            var kind = o.kind || (o.danger ? 'warn' : 'question');
            return dialog({ title: o.title || 'Confirmar', width: o.width || 'sm', className: 'ox-dialog-msg', role: 'alertdialog',
                content: kindBody(msg, kind),
                buttons: [{ id: 'ok', label: o.okLabel || 'Aceptar', primary: true, danger: !!o.danger },
                    { id: 'cancel', label: o.cancelLabel || 'Cancelar', cancel: true }] }).then(function (r) { return r === 'ok'; });
        };
        app.prompt = function (msg, o)
        {
            o = o || {};
            var input = o.multiline
                ? h('textarea', { class: 'ox-textarea', rows: '4', placeholder: o.placeholder || null })
                : h('input', { class: 'ox-input', type: o.type || 'text', placeholder: o.placeholder || null, spellcheck: 'false' });
            input.value = o.value == null ? '' : String(o.value);
            var lblId = api.uid('ox-prompt');
            var showLabel = !!o.title;
            if (!showLabel) input.setAttribute('aria-label', String(msg));
            else input.setAttribute('aria-labelledby', lblId);
            var content = h('div', { class: 'ox-form' },
                showLabel ? h('label', { class: 'ox-prompt-label', id: lblId }, String(msg)) : null, input,
                o.description ? h('p', { class: 'ox-muted ox-prompt-desc' }, o.description) : null);
            return dialog({ title: o.title || String(msg), width: o.width || 'sm', content: content,
                buttons: [{ id: 'ok', label: o.okLabel || 'Aceptar', primary: true }, { id: 'cancel', label: o.cancelLabel || 'Cancelar', cancel: true }],
                onButton: function (id) { return id !== 'ok' || !isFn(o.validate) || o.validate(input.value) !== false; } })
                .then(function (r) { return r === 'ok' ? input.value : null; });
        };

        // =====================================================================================================
        // 5. Barra de estado (§8)
        // =====================================================================================================
        var sbDef = def.statusbar || {};
        var sbLeft = h('div', { class: 'ox-sb-group ox-sb-left' });
        var sbRight = h('div', { class: 'ox-sb-group ox-sb-right' });
        var sbMsg = h('div', { class: 'ox-sb-msg', role: 'status', 'aria-live': 'polite', hidden: true });
        var sbMinArea = h('div', { class: 'ox-sb-min', hidden: true });
        var sbRoot = h('footer', { class: 'ox-statusbar', 'aria-label': 'Barra de estado', tabindex: '-1' }, sbLeft, sbMsg, sbMinArea, h('div', { class: 'ox-sb-fill' }), sbRight);
        api.regions.status.append(sbRoot);
        var sbItems = [];   // { id, item, side, el, upd, dynamic }
        var sbById = {};
        var sbHidden = (api.store.get('statusbar', {}) || {}).hidden || [];
        var TYPE_LABEL = { zoom: 'Zoom', progress: 'Progreso', 'table-summary': 'Resumen de la selección (Promedio, Recuento, Suma)', custom: 'Elemento' };
        function sbLabel(it)
        {
            if (it.label) return it.label;
            if (it.type && it.type !== 'text' && TYPE_LABEL[it.type]) return TYPE_LABEL[it.type];
            var t = typeof it.text === 'string' ? it.text : val(it.text, api.ctx());
            return t ? String(t) : it.id;
        }
        function sbVisible(rec)
        {
            if (sbHidden.indexOf(rec.id) >= 0) return false;
            if (rec.item.visible !== undefined && !val(rec.item.visible, api.ctx())) return false;
            return true;
        }
        function buildText(rec)
        {
            var it = rec.item;
            var el = rec.el;
            var isBtn = !!it.command;
            var inner = h(isBtn ? 'button' : 'span', { class: 'ox-sb-text' + (isBtn ? ' ox-sb-btn' : ''), type: isBtn ? 'button' : null });
            el.append(inner);
            if (isBtn) inner.addEventListener('click', function () { app.commands.run(rec.item.command, rec.item.arg, { source: 'statusbar' }); });
            var lastKey = null;
            return {
                update: function ()
                {
                    var it2 = rec.item;
                    var txt = val(it2.text, api.ctx());
                    // Solo se redibuja si cambió (redibujar en cada refresco rompe el clic: focusin → invalidate).
                    var key = (it2.icon || '') + '|' + (txt == null ? '' : String(txt));
                    if (key !== lastKey)
                    {
                        lastKey = key;
                        inner.replaceChildren();
                        if (it2.icon) inner.append(icon(it2.icon, 16));
                        if (txt != null && txt !== '') inner.append(h('span', { class: 'ox-sb-label' }, String(txt)));
                    }
                    var tip = it2.tooltip || (it2.command ? (app.commands.meta(it2.command).label || '') : '');
                    if (tip) inner.title = typeof tip === 'object' ? (tip.title || '') : String(tip); else inner.removeAttribute('title');
                    if (isBtn) { var st = app.commands.state(it2.command, it2.arg); inner.disabled = !st.exists || !st.enabled; if (!txt) inner.setAttribute('aria-label', tip || it2.id); }
                }
            };
        }
        function buildProgress(rec)
        {
            var lab = h('span', { class: 'ox-sb-label' });
            var bar = h('span', { class: 'ox-sb-progress-fill' });
            var track = h('span', { class: 'ox-sb-ptrack', role: 'progressbar', 'aria-valuemin': '0' }, bar);
            rec.el.append(lab, track);
            return {
                update: function ()
                {
                    var it = rec.item;
                    var label = val(it.label, api.ctx()) || val(it.text, api.ctx()) || '';
                    lab.textContent = label;
                    lab.hidden = !label;
                    track.setAttribute('aria-label', label || 'Progreso');
                    var max = Number(it.max) || 100;
                    var v = it.value;
                    if (v === null || v === undefined || isNaN(Number(v)))
                    {
                        track.classList.add('is-indeterminate');
                        bar.style.width = '';
                        track.removeAttribute('aria-valuenow');
                    }
                    else
                    {
                        track.classList.remove('is-indeterminate');
                        var pct = clamp(Number(v) / max * 100, 0, 100);
                        bar.style.width = pct + '%';
                        track.setAttribute('aria-valuemax', String(max));
                        track.setAttribute('aria-valuenow', String(Number(v)));
                        track.title = Math.round(pct) + ' %';
                    }
                }
            };
        }
        function zoomValue(it)
        {
            if (typeof it.value === 'number') return it.value;
            if (it.command) { var st = app.commands.state(it.command); if (typeof st.value === 'number') return st.value; if (st.value != null && !isNaN(Number(st.value))) return Number(st.value); }
            return 100;
        }
        function buildZoom(rec)
        {
            var minus = h('button', { class: 'ox-sb-btn ox-sb-zbtn', type: 'button', title: 'Alejar', 'aria-label': 'Alejar' }, icon('quitar', 16));
            var plus = h('button', { class: 'ox-sb-btn ox-sb-zbtn', type: 'button', title: 'Acercar', 'aria-label': 'Acercar' }, icon('agregar', 16));
            var slider = h('input', { class: 'ox-sb-slider', type: 'range', 'aria-label': 'Zoom' });
            var pct = h('button', { class: 'ox-sb-btn ox-sb-pct', type: 'button', title: 'Nivel de zoom (clic: 100 %)' }, '100 %');
            rec.el.append(minus, slider, plus, pct);
            function lim() { var it = rec.item; return { min: Number(it.min) || 10, max: Number(it.max) || 400, step: Number(it.step) || 10 }; }
            function setZ(v)
            {
                var L = lim();
                v = Math.round(clamp(v, L.min, L.max));
                var it = rec.item;
                if (v === zoomValue(it)) return;
                it.value = v;
                upd.update();
                if (it.command) app.commands.run(it.command, v, { source: 'statusbar' });
                api.emit('statuschange', { id: rec.id, value: v });
            }
            minus.addEventListener('click', function () { var L = lim(); setZ(zoomValue(rec.item) - L.step); });
            plus.addEventListener('click', function () { var L = lim(); setZ(zoomValue(rec.item) + L.step); });
            pct.addEventListener('click', function () { setZ(100); });
            slider.addEventListener('input', function () { setZ(Number(slider.value)); });
            var upd = {
                update: function ()
                {
                    var L = lim(), v = zoomValue(rec.item);
                    slider.min = String(L.min); slider.max = String(L.max); slider.step = '1';
                    if (d.activeElement !== slider) slider.value = String(v);
                    // Relleno de la pista hasta el valor (como Office).
                    slider.style.setProperty('--ox-pct', ((v - L.min) / (L.max - L.min) * 100) + '%');
                    pct.textContent = Math.round(v) + ' %';
                    minus.disabled = v <= L.min; plus.disabled = v >= L.max;
                }
            };
            return upd;
        }
        function buildCustom(rec)
        {
            var r;
            try { r = isFn(rec.item.render) ? rec.item.render(rec.el, api.ctx()) : null; } catch (e) { console.error('[ox] barra de estado ' + rec.id, e); }
            return r && isFn(r.update) ? r : null;
        }
        function buildItem(rec)
        {
            rec.el.replaceChildren();
            rec.pending = false;
            var t = rec.item.type || 'text';
            var u = null;
            try
            {
                if (t === 'text') u = buildText(rec);
                else if (t === 'progress') u = buildProgress(rec);
                else if (t === 'zoom') u = buildZoom(rec);
                else if (t === 'custom') u = buildCustom(rec);
                else if (isFn(api.statusTypes[t])) { var r = api.statusTypes[t](rec.el, rec.item, app, api); u = r && isFn(r.update) ? r : null; }
                else rec.pending = true;
            }
            catch (e) { console.error('[ox] barra de estado ' + rec.id, e); }
            rec.upd = u;
            rec.el.classList.toggle('is-empty', rec.pending);
            updateItem(rec);
        }
        function updateItem(rec)
        {
            var vis = sbVisible(rec) && !rec.pending;
            rec.el.hidden = !vis;
            if (vis && rec.upd) { try { rec.upd.update(); } catch (e) { console.error('[ox] barra de estado ' + rec.id, e); } }
        }
        function addSbItem(it, side, dynamic, before)
        {
            if (!it) return null;
            if (typeof it === 'string') it = { id: it, type: 'text', text: it };
            it = Object.assign({}, it);
            if (!it.id) it.id = api.uid('sb');
            if (sbById[it.id]) { api.warn('elemento repetido en la barra de estado: ' + it.id); return sbById[it.id]; }
            var rec = { id: it.id, item: it, side: side, dynamic: !!dynamic };
            rec.el = h('div', { class: 'ox-sb-item ox-sb-t-' + (it.type || 'text'), 'data-ox-id': it.id });
            var host = side === 'right' ? sbRight : sbLeft;
            if (before && before.parentNode === host) host.insertBefore(rec.el, before); else host.append(rec.el);
            sbItems.push(rec); sbById[it.id] = rec;
            buildItem(rec);
            return rec;
        }
        (sbDef.left || []).forEach(function (it) { addSbItem(it, 'left'); });
        (sbDef.right || []).forEach(function (it) { addSbItem(it, 'right'); });
        api.ready(function () { sbItems.forEach(function (rec) { if (rec.pending) buildItem(rec); }); });
        api.onRefresh(function () { sbItems.forEach(updateItem); });

        var msgTimer = null;
        var MSG_ICON = { info: 'informacion', ok: 'exito', warn: 'advertencia', error: 'error' };
        app.statusbar = {
            set: function (id, changes)
            {
                var rec = sbById[id];
                if (!rec)
                {
                    if (changes && changes.type) { var nv = Object.assign({ id: id }, changes); addSbItem(nv, changes.side === 'right' ? 'right' : 'left', true); return; }
                    api.warn('elemento de barra de estado desconocido: ' + id); return;
                }
                var rebuild = changes && ((changes.type && changes.type !== rec.item.type) || 'command' in changes || 'render' in changes);
                Object.assign(rec.item, changes || {});
                if (rebuild) buildItem(rec); else updateItem(rec);
            },
            get: function (id) { var rec = sbById[id]; return rec ? rec.el : null; },
            message: function (text, o)
            {
                o = o || {};
                clearTimeout(msgTimer);
                if (text === null || text === undefined || text === '') { sbMsg.hidden = true; sbMsg.replaceChildren(); return; }
                var kind = MSG_ICON[o.kind] ? o.kind : 'info';
                sbMsg.className = 'ox-sb-msg ox-sb-msg-' + kind;
                sbMsg.replaceChildren(icon(MSG_ICON[kind], 16), h('span', { class: 'ox-sb-label' }, String(text)));
                sbMsg.title = String(text);
                sbMsg.hidden = false;
                var t = o.timeout === undefined ? (kind === 'error' ? 8000 : 5000) : o.timeout;
                if (t > 0) msgTimer = setTimeout(function () { sbMsg.hidden = true; sbMsg.replaceChildren(); }, t);
                if (o.notify && w.appdesk && isFn(w.appdesk.notify))
                {
                    try { w.appdesk.notify({ title: o.title || appTitle(), body: String(text), url: o.url }); } catch (e) { console.error('[ox] appdesk.notify', e); }
                }
            },
            progress: function (id, o)
            {
                var rec = sbById[id];
                if (o === null || o === false)
                {
                    if (!rec) return;
                    if (rec.dynamic) { rec.el.remove(); sbItems.splice(sbItems.indexOf(rec), 1); delete sbById[id]; }
                    else { rec.item.value = null; rec.el.hidden = true; rec.item.visible = false; }
                    return;
                }
                o = o || {};
                if (!rec) { rec = addSbItem({ id: id, type: 'progress', label: o.label, value: o.value, max: o.max }, 'left', true, null); return; }
                if (rec.item.type !== 'progress') { api.warn('el elemento ' + id + ' no es de tipo progress'); return; }
                if (!rec.dynamic && rec.item.visible === false) delete rec.item.visible;
                ['value', 'max', 'label'].forEach(function (k) { if (k in o) rec.item[k] = o[k]; });
                updateItem(rec);
            },
            get el() { return sbRoot; }
        };
        // Personalizar barra de estado (clic derecho).
        sbRoot.addEventListener('contextmenu', function (e)
        {
            if (e.target.closest('input, textarea')) return;
            var items = [{ type: 'header', label: 'Personalizar barra de estado' }];
            sbItems.filter(function (r) { return !r.dynamic && !r.pending; }).forEach(function (rec)
            {
                items.push({
                    label: sbLabel(rec.item), checked: sbHidden.indexOf(rec.id) < 0, arg: rec.id,
                    run: function (id)
                    {
                        var k = sbHidden.indexOf(id);
                        if (k >= 0) sbHidden.splice(k, 1); else sbHidden.push(id);
                        api.store.set('statusbar', { hidden: sbHidden });
                        updateItem(sbById[id]);
                    }
                });
            });
            app.contextMenu(e, items, { className: 'ox-sb-menu' });
        });
        api.addFocusRegion({ name: 'statusbar', order: 60, el: function () { return sbRoot; } });
        app.on('error', function (e)
        {
            var err = e.error || (e.detail && e.detail.error);
            var lbl = e.id ? (app.commands.meta(e.id).label || e.id) : '';
            app.statusbar.message((lbl ? lbl + ': ' : '') + (err && err.message ? err.message : String(err || 'Error')), { kind: 'error' });
        });

        // =====================================================================================================
        // 6. Archivo / backstage (§7)
        // =====================================================================================================
        var bsDef = def.backstage || null;
        var bsItems = bsDef && Array.isArray(bsDef.items) ? bsDef.items : [];
        if (!bsItems.length) bsItems = [{ id: 'opciones', label: 'Opciones', icon: 'configuracion', page: { type: 'options' }, position: 'bottom' }];
        var bsTitle = (bsDef && bsDef.title) || 'Archivo';
        var bsBack = h('button', { class: 'ox-bs-back', type: 'button', title: 'Volver (Esc)', 'aria-label': 'Volver' }, icon('atras', 20));
        var bsNavTop = h('div', { class: 'ox-bs-navgroup' });
        var bsNavBottom = h('div', { class: 'ox-bs-navgroup ox-bs-navbottom' });
        var bsNav = h('nav', { class: 'ox-bs-nav', 'aria-label': bsTitle }, bsBack, h('div', { class: 'ox-bs-apptitle' }, bsTitle), bsNavTop, bsNavBottom);
        var bsContent = h('div', { class: 'ox-bs-content', role: 'region', 'aria-live': 'polite' });
        var bsRoot = h('div', { class: 'ox-backstage', role: 'dialog', 'aria-modal': 'true', 'aria-label': bsTitle, hidden: true }, bsNav, h('div', { class: 'ox-bs-main' }, bsContent));
        app.el.append(bsRoot);
        var bsButtons = [];   // { it, el }
        var bsCurrent = null, bsOpen = false, bsPrevFocus = null;
        bsItems.forEach(function (it)
        {
            var host = it && it.position === 'bottom' ? bsNavBottom : bsNavTop;
            if (it === '-' || (it && it.type === 'separator')) { host.append(h('div', { class: 'ox-bs-sep', role: 'separator' })); return; }
            if (!it) return;
            var meta = it.command ? app.commands.meta(it.command) : {};
            var b = h('button', { class: 'ox-bs-item', type: 'button', 'data-ox-id': it.id || it.command, 'aria-current': null },
                h('span', { class: 'ox-bs-item-icon' }, (it.icon || meta.icon) ? icon(it.icon || meta.icon, 20) : null),
                h('span', { class: 'ox-bs-item-label' }, it.label || meta.label || it.id));
            b.addEventListener('click', function ()
            {
                if (it.page) { selectPage(it.id); return; }
                if (it.command) { closeBackstage(true); app.commands.run(it.command, it.arg, { source: 'menu' }); return; }
                if (isFn(it.run)) { closeBackstage(true); it.run(it.arg); }
            });
            bsButtons.push({ it: it, el: b });
            host.append(b);
        });
        function bsRefresh()
        {
            if (!bsOpen) return;
            bsButtons.forEach(function (x)
            {
                var it = x.it;
                x.el.hidden = it.visible !== undefined && !val(it.visible, api.ctx());
                if (it.command && !it.page) { var st = app.commands.state(it.command, it.arg); x.el.disabled = !st.exists || !st.enabled; }
                else if (it.enabled !== undefined) x.el.disabled = !val(it.enabled, api.ctx());
            });
        }
        api.onRefresh(bsRefresh);
        bsNav.addEventListener('keydown', function (e)
        {
            if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'Home' && e.key !== 'End') return;
            var list = [bsBack].concat(bsButtons.map(function (x) { return x.el; })).filter(function (x) { return !x.disabled && !x.hidden; });
            var i = list.indexOf(d.activeElement);
            var j = e.key === 'Home' ? 0 : e.key === 'End' ? list.length - 1 : e.key === 'ArrowDown' ? (i + 1) % list.length : (i <= 0 ? list.length - 1 : i - 1);
            e.preventDefault();
            list[j].focus();
        });
        bsBack.addEventListener('click', function () { closeBackstage(); });
        function pageTitle(t) { return h('h1', { class: 'ox-bs-title' }, t); }
        function runAndClose(cmd, arg)
        {
            closeBackstage(true);
            if (cmd) app.commands.run(cmd, arg, { source: 'menu' });
        }
        function listRows(items, cls)
        {
            var list = h('div', { class: 'ox-bs-list' + (cls ? ' ' + cls : ''), role: 'list' });
            (items || []).forEach(function (r)
            {
                if (!r) return;
                var st = r.command ? app.commands.state(r.command, r.arg) : { exists: true, enabled: true };
                var row = h('button', { class: 'ox-bs-row', type: 'button', role: 'listitem', disabled: r.command ? (!st.exists || !st.enabled) : !isFn(r.run), title: r.description || r.label },
                    h('span', { class: 'ox-bs-row-icon' }, icon(r.icon || 'documento', 24)),
                    h('span', { class: 'ox-bs-row-text' }, h('span', { class: 'ox-bs-row-label' }, r.label || ''), r.description ? h('span', { class: 'ox-bs-row-desc' }, r.description) : null),
                    r.detail ? h('span', { class: 'ox-bs-row-detail' }, r.detail) : null);
                row.addEventListener('click', function () { if (r.command) runAndClose(r.command, r.arg); else { closeBackstage(true); r.run(r.arg); } });
                list.append(row);
            });
            if (!list.children.length) list.append(h('p', { class: 'ox-bs-none' }, 'No hay elementos.'));
            return list;
        }
        function greeting() { var hr = new Date().getHours(); return hr < 12 ? 'Buenos días' : hr < 19 ? 'Buenas tardes' : 'Buenas noches'; }
        function renderHome(el, it, pg)
        {
            el.append(h('h1', { class: 'ox-bs-title ox-bs-greeting' }, val(pg.greeting, api.ctx()) || greeting()));
            var templates = val(pg.templates, api.ctx());
            if (!templates && docDef.newCommand) templates = [{ label: 'Documento en blanco', icon: 'archivo-nuevo', command: docDef.newCommand }];
            if (templates && templates.length)
            {
                var tiles = h('div', { class: 'ox-bs-tiles', role: 'list' });
                templates.forEach(function (t)
                {
                    var st = t.command ? app.commands.state(t.command, t.arg) : { exists: true, enabled: true };
                    var tile = h('button', { class: 'ox-bs-tile', type: 'button', role: 'listitem', disabled: t.command ? (!st.exists || !st.enabled) : !isFn(t.run) },
                        h('span', { class: 'ox-bs-tile-thumb' }, t.image ? h('img', { src: t.image, alt: '' }) : icon(t.icon || 'archivo-nuevo', 32)),
                        h('span', { class: 'ox-bs-tile-label' }, t.label || ''),
                        t.description ? h('span', { class: 'ox-bs-tile-desc' }, t.description) : null);
                    tile.addEventListener('click', function () { if (t.command) runAndClose(t.command, t.arg); else { closeBackstage(true); t.run(t.arg); } });
                    tiles.append(tile);
                });
                el.append(h('section', { class: 'ox-bs-section' }, h('h2', { class: 'ox-bs-sub' }, pg.templatesTitle || 'Nuevo'), tiles));
            }
            var recent = val(pg.recent, api.ctx());
            if (recent)
            {
                var sec = h('section', { class: 'ox-bs-section' }, h('h2', { class: 'ox-bs-sub' }, pg.recentTitle || 'Recientes'));
                var fill = function (list) { sec.append(listRows(list, 'ox-bs-recent')); };
                if (isFn(recent.then)) recent.then(fill, function () { fill([]); }); else fill(recent);
                el.append(sec);
            }
            if (isFn(pg.render)) pg.render(el, api.ctx());
        }
        function renderList(el, it, pg)
        {
            el.append(pageTitle(pg.title || it.label));
            var items = val(pg.items, api.ctx());
            if (items && isFn(items.then)) { var ph = h('p', { class: 'ox-bs-none' }, 'Cargando…'); el.append(ph); items.then(function (l) { ph.replaceWith(listRows(l)); }); }
            else el.append(listRows(items));
        }
        function renderInfo(el, it, pg)
        {
            el.append(pageTitle(pg.title || it.label || 'Información'));
            if (isFn(pg.render)) { var box = h('div', { class: 'ox-bs-card' }); el.append(box); pg.render(box, api.ctx()); dedupTitle(el.querySelector('.ox-bs-title'), box); return; }
            var dc = activeDoc;
            el.append(h('div', { class: 'ox-bs-card ox-bs-facts' },
                fact('Aplicación', appTitle()),
                fact('Documento', dc ? dc.title : '(ninguno)'),
                fact('Estado', dc ? (dc.dirty ? 'Con cambios sin guardar' : 'Guardado') : '—'),
                fact('Biblioteca', 'InduxsoftOffice ' + InduxsoftOffice.version)));
        }
        function fact(l, v) { return h('div', { class: 'ox-bs-fact' }, h('span', { class: 'ox-bs-fact-label' }, l), h('span', { class: 'ox-bs-fact-value' }, v)); }
        function optSection(title, desc)
        {
            var body = h('div', { class: 'ox-bs-opt-body' });
            var sec = h('section', { class: 'ox-bs-opt' }, h('h2', { class: 'ox-bs-sub' }, title), desc ? h('p', { class: 'ox-muted ox-bs-opt-desc' }, desc) : null, body);
            return { el: sec, body: body };
        }
        function renderOptions(el, it, pg)
        {
            el.append(pageTitle(pg.title || it.label || 'Opciones'));
            var ap = optSection('Apariencia', 'Personalice el aspecto de ' + appTitle() + '.');
            var selId = api.uid('ox-opt');
            var sel = h('select', { class: 'ox-select ox-bs-opt-select', id: selId },
                h('option', { value: 'auto' }, 'Usar la configuración del sistema'),
                h('option', { value: 'claro' }, 'Claro'),
                h('option', { value: 'oscuro' }, 'Oscuro'));
            sel.value = app.theme;
            sel.addEventListener('change', function () { app.commands.run('ox.theme', sel.value, { source: 'menu' }); });
            var chk = h('input', { type: 'checkbox', class: 'ox-check', 'data-ox-id': 'opt-touch' });
            chk.checked = d.documentElement.getAttribute('data-ox-density') === 'tactil';
            chk.addEventListener('change', function () { app.commands.run('ox.density', chk.checked ? 'tactil' : 'normal', { source: 'menu' }); });
            ap.body.append(
                h('div', { class: 'ox-bs-opt-row' }, h('label', { for: selId, class: 'ox-bs-opt-label' }, 'Tema'), sel),
                h('div', { class: 'ox-bs-opt-row' }, h('span', { class: 'ox-bs-opt-label' }, 'Modo táctil'),
                    h('label', { class: 'ox-check-label' }, chk, h('span', {}, 'Optimizar para toque (botones y espacios más grandes)'))));
            var off = app.on('themechange', function () { sel.value = app.theme; chk.checked = d.documentElement.getAttribute('data-ox-density') === 'tactil'; });
            bsPageCleanup.push(off);
            el.append(ap.el);
            // Secciones de la app (0.2): page.sections = [{ title, description, render(el, ctx) }].
            (pg.sections || []).forEach(function (s)
            {
                if (!s) return;
                var sx = optSection(s.title || '', s.description);
                try { if (isFn(s.render)) s.render(sx.body, api.ctx()); } catch (e) { console.error('[ox] opciones', e); }
                el.append(sx.el);
            });
            if (isFn(pg.render)) pg.render(el, api.ctx());
        }
        function renderCustom(el, it, pg)
        {
            var t = pg.title !== undefined ? pg.title : it.label;
            var ttl = t ? pageTitle(t) : null;
            if (ttl) el.append(ttl);
            var box = h('div', { class: 'ox-bs-custom' });
            el.append(box);
            if (isFn(pg.render)) pg.render(box, api.ctx());
            dedupTitle(ttl, box);
        }
        // Si la página de la app ya trae su propio título igual (h1/h2 al principio), no se repite el nuestro.
        function dedupTitle(ttl, box)
        {
            if (!ttl || !box) return;
            var first = box.firstElementChild;
            while (first && !/^H[12]$/.test(first.tagName) && !first.textContent.trim()) first = first.nextElementSibling;
            if (first && /^H[12]$/.test(first.tagName) && first.textContent.trim().toLowerCase() === ttl.textContent.trim().toLowerCase()) ttl.remove();
        }
        var bsPageCleanup = [];
        function selectPage(id)
        {
            var x = bsButtons.find(function (b) { return b.it.page && b.it.id === id && !b.el.hidden; }) || bsButtons.find(function (b) { return b.it.page && !b.el.hidden; });
            if (!x) return null;
            bsPageCleanup.forEach(function (f) { try { f(); } catch (e) { } }); bsPageCleanup = [];
            bsCurrent = x.it.id;
            bsButtons.forEach(function (b) { var on = b === x; b.el.classList.toggle('is-active', on); if (on) b.el.setAttribute('aria-current', 'page'); else b.el.removeAttribute('aria-current'); });
            var pg = x.it.page || {};
            var t = pg.type || 'custom';
            var page = h('div', { class: 'ox-bs-page ox-bs-page-' + t, 'data-ox-page': x.it.id });
            bsContent.replaceChildren(page);
            bsContent.setAttribute('aria-label', x.it.label || x.it.id);
            bsContent.scrollTop = 0;
            try
            {
                if (t === 'home') renderHome(page, x.it, pg);
                else if (t === 'list') renderList(page, x.it, pg);
                else if (t === 'info') renderInfo(page, x.it, pg);
                else if (t === 'options') renderOptions(page, x.it, pg);
                else renderCustom(page, x.it, pg);
            }
            catch (e) { console.error('[ox] página de Archivo ' + x.it.id, e); }
            if (bsOpen) api.emit('backstage', { open: true, page: bsCurrent });
            return x;
        }
        function openBackstage(pageId)
        {
            var wasOpen = bsOpen;
            if (!wasOpen)
            {
                api.closeAllPopups();
                bsPrevFocus = api.deepActive();
                bsOpen = true;
                bsRoot.hidden = false;
                setInert(api.regions.top, true); setInert(api.regions.main, true); setInert(api.regions.status, true);
                bsRefresh();
            }
            var first = bsButtons.find(function (b) { return b.it.page; });
            var x = selectPage(pageId || (wasOpen ? bsCurrent : null) || (first && first.it.id));
            if (!wasOpen)
            {
                app.context.set('backstage.open', true);
                if (!x) api.emit('backstage', { open: true, page: null });
                setTimeout(function () { var f = x ? x.el : bsBack; if (bsOpen) f.focus(); }, 0);
            }
            else if (x) x.el.focus();
        }
        function closeBackstage(noRestore)
        {
            if (!bsOpen) return;
            bsOpen = false;
            bsPageCleanup.forEach(function (f) { try { f(); } catch (e) { } }); bsPageCleanup = [];
            bsRoot.hidden = true;
            setInert(api.regions.top, false); setInert(api.regions.main, false); setInert(api.regions.status, false);
            app.context.set('backstage.open', false);
            api.emit('backstage', { open: false, page: bsCurrent });
            if (!noRestore || !d.activeElement || d.activeElement === d.body || bsRoot.contains(d.activeElement))
            {
                var pf = bsPrevFocus;
                if (pf && pf.isConnected && pf.focus) try { pf.focus({ preventScroll: true }); } catch (e) { }
            }
            bsPrevFocus = null;
        }
        listen(d, 'keydown', function (e)
        {
            if (!bsOpen || e.key !== 'Escape' || e.defaultPrevented) return;
            if (dlgStack.length) return;
            if (api.regions.overlay.querySelector('.ox-menu')) return;
            var a = api.deepActive();
            if (a && a !== d.body && !dentro(bsRoot, a)) return;
            e.preventDefault();
            closeBackstage();
        });
        app.backstage = {
            open: function (pageId) { openBackstage(pageId); },
            close: function () { closeBackstage(); },
            get isOpen() { return bsOpen; },
            get page() { return bsOpen ? bsCurrent : null; },
            get el() { return bsRoot; }
        };
        app.commands.register('ox.backstage', {
            label: bsTitle, icon: 'documento', shortcut: 'Alt+F', whileTyping: true,
            run: function (pageId) { openBackstage(typeof pageId === 'string' ? pageId : undefined); },
            checked: function () { return bsOpen; }
        });

        // =====================================================================================================
        // 7. Ayuda: atajos de teclado (ox.help.shortcuts, Ctrl+/)
        // =====================================================================================================
        var KEY_SHOW = { ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Delete: 'Supr', Plus: '+', Minus: '-', Slash: '/',
            Escape: 'Esc', Enter: 'Intro', Home: 'Inicio', End: 'Fin', PageUp: 'RePág', PageDown: 'AvPág', Space: 'Espacio', Backspace: 'Retroceso' };
        function showCombo(c)
        {
            var parts = String(c).split('+');
            var key = parts.pop();
            if (key === '' && parts.length) { parts.pop(); key = '+'; }
            parts.push(KEY_SHOW[key] || key);
            return parts;
        }
        var GROUPS = { file: 'Archivo', edit: 'Edición', view: 'Vista', table: 'Tabla', app: 'Aplicación', ox: 'Interfaz' };
        function groupOf(cmd)
        {
            var p = String(cmd).split('.')[0];
            if (GROUPS[p]) return GROUPS[p];
            return 'Aplicación';
        }
        function shortcutsDialog()
        {
            var list = api.shortcuts.list();
            var byCmd = {}, order = [];
            list.forEach(function (s)
            {
                var k = s.command;
                if (!byCmd[k]) { byCmd[k] = { command: k, label: s.label, combos: [] }; order.push(k); }
                if (byCmd[k].combos.indexOf(s.combo) < 0) byCmd[k].combos.push(s.combo);
            });
            var rows = order.map(function (k) { return byCmd[k]; });
            var groupNames = ['Archivo', 'Edición', 'Vista', 'Tabla', 'Aplicación', 'Interfaz'];
            var search = h('input', { class: 'ox-input ox-sc-search', type: 'search', placeholder: 'Buscar un atajo o comando', 'aria-label': 'Buscar atajos', spellcheck: 'false' });
            var table = h('div', { class: 'ox-sc-list' });
            var count = h('p', { class: 'ox-muted ox-sc-count' });
            function draw()
            {
                var q = search.value.trim().toLowerCase();
                table.replaceChildren();
                var n = 0;
                groupNames.forEach(function (g)
                {
                    var rs = rows.filter(function (r) { return groupOf(r.command) === g; }).filter(function (r)
                    {
                        if (!q) return true;
                        return (r.label + ' ' + r.command + ' ' + r.combos.join(' ') + ' ' + r.combos.map(function (c) { return showCombo(c).join('+'); }).join(' ')).toLowerCase().indexOf(q) >= 0;
                    });
                    if (!rs.length) return;
                    rs.sort(function (a, b) { return String(a.label).localeCompare(String(b.label), 'es'); });
                    var tb = h('table', { class: 'ox-sc-table' }, h('caption', {}, g));
                    var tbody = h('tbody');
                    rs.forEach(function (r)
                    {
                        n++;
                        tbody.append(h('tr', {},
                            h('td', { class: 'ox-sc-label' }, r.label),
                            h('td', { class: 'ox-sc-keys' }, r.combos.map(function (c, i)
                            {
                                var ks = showCombo(c).map(function (p, j) { return [j ? h('span', { class: 'ox-sc-plus' }, '+') : null, h('kbd', { class: 'ox-kbd' }, p)]; });
                                return [i ? h('span', { class: 'ox-sc-or' }, ' o ') : null, h('span', { class: 'ox-sc-combo' }, ks)];
                            }))));
                    });
                    tb.append(tbody);
                    table.append(tb);
                });
                if (!n) table.append(h('p', { class: 'ox-bs-none' }, 'No se encontraron atajos.'));
                count.textContent = n + (n === 1 ? ' atajo' : ' atajos');
            }
            search.addEventListener('input', draw);
            draw();
            return dialog({
                title: 'Atajos de teclado', icon: 'teclado', width: 'lg', className: 'ox-dialog-shortcuts',
                content: h('div', { class: 'ox-sc' }, h('div', { class: 'ox-sc-head' }, search, count), table),
                buttons: [{ id: 'close', label: 'Cerrar', primary: true, cancel: true }]
            });
        }
        app.commands.register('ox.help.shortcuts', { label: 'Atajos de teclado', icon: 'teclado', shortcut: 'Ctrl+/', whileTyping: true, run: function () { return shortcutsDialog(); } });

    });
})();

/* ===== src/office/js/40-tables.js ===== */
/*
 * InduxsoftOffice · parte 40-tables: integración con <edit-table> (contrato §13).
 *
 * - app.tables { register, unregister, auto, active, list }: la tabla activa es la última edit-table que recibió el
 *   foco (focusin compuesto, cruza el shadow DOM); prende los contextos table.active y table.selection, sale en
 *   ctx.table y su cambio publica 'tablechange'.
 * - Comandos table.* (se deshabilitan sin tabla activa o si la versión de edit-table no tiene la función) y sus atajos
 *   (solo con el foco dentro de la tabla y sin editar una celda).
 * - Menú contextual por omisión de la tabla (opts.contextMenu: 'default' | false | items | (ctx) => items).
 * - Tipo 'table-summary' de la barra de estado (Promedio · Recuento · Suma, «N de M filas»).
 * - Ajuste de la paleta office-claro/office-oscuro de InduxsoftTheme para la tabla.
 */
(function ()
{
    'use strict';
    if (!window.InduxsoftOffice) return;
    var d = document, w = window;

    // Cifras de la barra de estado (orden de Excel).
    var CIFRAS = [
        { id: 'avg', label: 'Promedio' },
        { id: 'count', label: 'Recuento' },
        { id: 'numCount', label: 'Recuento numérico' },
        { id: 'min', label: 'Mínimo' },
        { id: 'max', label: 'Máximo' },
        { id: 'sum', label: 'Suma' }
    ];
    var CIFRAS_OMISION = ['avg', 'count', 'sum'];

    // Atajos que edit-table detiene dentro de su shadow (stopPropagation): se atienden en captura.
    var CAPTURA = { 'Ctrl+A': 'table.selectAll', 'Ctrl+F': 'table.find', 'Ctrl+X': 'table.cut', 'Ctrl+Insert': 'table.rowAdd', 'Ctrl+Delete': 'table.rowDelete' };

    // Ajustes de la paleta de la tabla sobre los temas office-* del núcleo (lo que el núcleo no da y toma de la base
    // claro/oscuro, que no es de Office): celda activa, filas alternas, pie de totales, campos y selección.
    var PALETA = {
        'office-claro': {
            'sel-bg': '#EBF3FC', 'sel-fg': '#242424',
            'active-bg': 'transparent', 'active-fg': '#242424', 'active-border': 'transparent',
            'header-weight': '600', 'footer-bg': '#F5F5F5', 'footer-fg': '#242424',
            'input-bg': '#FFFFFF', 'input-fg': '#242424', 'input-disabled-bg': '#F5F5F5',
            'checked-bg': '#CFE4FA', 'group-bg': '#F5F5F5', 'mark-bg': '#FFF4CE', 'mark-fg': '#242424',
            'tooltip-bg': '#242424', 'tooltip-fg': '#FFFFFF', 'chip-radius': '4px'
        },
        'office-oscuro': {
            'sel-bg': '#082338', 'sel-fg': '#FFFFFF',
            'active-bg': 'transparent', 'active-fg': '#FFFFFF', 'active-border': 'transparent',
            'header-weight': '600', 'footer-bg': '#333333', 'footer-fg': '#FFFFFF',
            'input-disabled-bg': '#333333', 'checked-bg': '#0E3A5E', 'group-bg': '#333333',
            'mark-bg': '#5C4B00', 'mark-fg': '#FFF4CE', 'tooltip-bg': '#FFFFFF', 'tooltip-fg': '#242424',
            'badge-bg': '#5C5C5C', 'chip-radius': '4px',
            'select-arrow': "url(\"data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3e%3cpath fill='none' stroke='%23D6D6D6' stroke-linecap='round' stroke-linejoin='round' stroke-width='2' d='M2 5l6 6 6-6'/%3e%3c/svg%3e\")"
        }
    };

    function esTabla(n) { return !!(n && n.nodeType === 1 && n.localName === 'edit-table'); }
    function tablaDe(e)
    {
        var p = e && e.composedPath ? e.composedPath() : [];
        for (var i = 0; i < p.length; i++) if (esTabla(p[i])) return p[i];
        return null;
    }
    function fn(t, n) { return !!(t && typeof t[n] === 'function'); }
    function seguro(f, dflt) { try { return f(); } catch (e) { return dflt; } }
    function sombra(t) { return t ? (t._shadow || t.shadowRoot || null) : null; }
    function tipo(c) { return String((c && c.type) || '').toLowerCase(); }

    // edit-table no es enfocable por sí misma (sin tabindex ni delegatesFocus): su teclado vive en el selector de la
    // celda, dentro del shadow. focus() sobre la tabla (F6 al documento, Tab de la app, código) enfoca su celda activa
    // o la primera celda visible, como Excel al volver a la hoja. Si no hay celdas, se comporta como siempre.
    function instalarFoco()
    {
        var C = w.customElements && w.customElements.get('edit-table');
        if (!C || C.prototype.__oxFoco) return;
        var nativo = HTMLElement.prototype.focus;
        Object.defineProperty(C.prototype, '__oxFoco', { value: true });
        Object.defineProperty(C.prototype, 'focus', {
            configurable: true, writable: true,
            value: function (o)
            {
                var t = this, s = sombra(t);
                if (s && s.activeElement) return;   // el foco ya está dentro de la tabla
                var td = null;
                if (s && typeof t.CellFocus === 'function') seguro(function ()
                {
                    var r = t.CurrentRowIndex(), c = t.CurrentColIndex();
                    var tr = r >= 0 && typeof t.GetTrByIndex === 'function' ? t.GetTrByIndex(r) : null;
                    if (tr && tr.offsetParent !== null)
                    {
                        var tds = tr.querySelectorAll('td:not(.et-sel-col)');
                        td = c >= 0 && tds[c] && !tds[c].classList.contains('hidde-col') ? tds[c] : tr.querySelector('td:not(.et-sel-col):not(.hidde-col)');
                    }
                    if (!td) td = s.querySelector('tbody tr td:not(.et-sel-col):not(.hidde-col)');
                    if (td) t.CellFocus(td);
                });
                if (!(s && s.activeElement)) nativo.call(t, o);
            }
        });
    }
    if (w.customElements)
    {
        if (w.customElements.get('edit-table')) instalarFoco();
        else w.customElements.whenDefined('edit-table').then(instalarFoco);
    }

    InduxsoftOffice._module('tables', 40, function install(app, def, api)
    {
        var regs = new Map();          // edit-table -> opciones
        var excluidas = new WeakSet(); // quitadas con unregister (también para auto)
        var enganchadas = new WeakMap();
        var auto = true;
        var activa = null;
        var vivo = true;
        var dt = def.tables;
        if (dt && typeof dt === 'object' && !Array.isArray(dt) && dt.auto === false) auto = false;

        // ------------------------------------------------------------------ registro y tabla activa
        function resolver(el) { return typeof el === 'string' ? (d.getElementById(el) || d.querySelector(el)) : el; }
        function elegible(t) { return !!t && !excluidas.has(t) && (regs.has(t) || auto); }
        function opciones(t) { return (t && regs.get(t)) || {}; }
        function visible(t) { return !!(t && t.isConnected && t.getClientRects().length); }

        function hayFiltro(t)
        {
            if (!t) return false;
            if (fn(t, '_f8Activo')) return seguro(function () { return t._f8Activo(); }, false);
            return seguro(function () { return fn(t, 'getFilteredIndices') && t.getFilteredIndices().length !== (t.DataArray || []).length; }, false);
        }
        function seleccion(t) { return fn(t, 'getSelectedRows') ? seguro(function () { return t.getSelectedRows(); }, []) : []; }
        function editando(t)
        {
            if (t && t.Editing === true) return true;
            return api.isTyping(api.deepActive());
        }
        function actualizarContextos()
        {
            app.context.set('table.active', !!activa);
            app.context.set('table.selection', !!activa && seleccion(activa).length > 0);
        }

        // Encadena un manejador de edit-table (Events admite uno solo) sin quitar el del consumidor.
        function encadenar(objs, nombre, mio)
        {
            objs.forEach(function (evs)
            {
                if (!evs || typeof evs !== 'object') return;
                var marca = evs.__oxTablas;
                if (!marca) { marca = {}; try { Object.defineProperty(evs, '__oxTablas', { value: marca, enumerable: false }); } catch (e) { return; } }
                if (marca[nombre]) return;
                var suyo = evs[nombre];
                var junto = function (args)
                {
                    var r;
                    if (typeof suyo === 'function') r = suyo.apply(this, arguments);
                    try { mio(args); } catch (e) { console.error('[ox] tablas', e); }
                    return r;
                };
                try
                {
                    Object.defineProperty(evs, nombre, { configurable: true, enumerable: true, get: function () { return junto; }, set: function (v) { suyo = v; } });
                    marca[nombre] = true;
                }
                catch (e) { }
            });
        }
        function aviso() { if (!vivo) return; actualizarContextos(); api.invalidate(); }
        function enganchar(t)
        {
            var objs = [t.Events];
            var cur = seguro(function () { return fn(t, '_getCurren') ? t._getCurren().Events : null; }, null);
            if (cur && cur !== t.Events) objs.push(cur);
            ['selectionchanged', 'filterchanged', 'searchchanged', 'groupchanged'].forEach(function (n) { encadenar(objs, n, aviso); });
            if (enganchadas.has(t)) return;
            enganchadas.set(t, true);
            ['datachange', 'click', 'keyup'].forEach(function (n) { t.addEventListener(n, aviso); });
        }
        function fijarActiva(t)
        {
            if (t === activa) return;
            var antes = activa;
            activa = t || null;
            if (activa) enganchar(activa);
            actualizarContextos();
            api.emit('tablechange', { table: activa, previous: antes });
            api.invalidate();
        }

        app.tables = {
            register: function (el, opts)
            {
                el = resolver(el);
                if (!esTabla(el)) { api.warn('tables.register: no es una edit-table'); return null; }
                regs.set(el, Object.assign({}, opts || {}));
                excluidas.delete(el);
                enganchar(el);
                api.invalidate();
                return el;
            },
            unregister: function (el)
            {
                el = resolver(el);
                if (!el) return;
                regs.delete(el);
                excluidas.add(el);
                if (activa === el) fijarActiva(null);
            },
            get auto() { return auto; },
            set auto(v) { auto = !!v; if (!auto && activa && !regs.has(activa)) fijarActiva(null); },
            get active() { return activa; },
            list: function ()
            {
                var out = [];
                regs.forEach(function (_, t) { if (!excluidas.has(t)) out.push(t); });
                if (auto) Array.prototype.forEach.call(d.querySelectorAll('edit-table'), function (t) { if (!excluidas.has(t) && out.indexOf(t) < 0) out.push(t); });
                return out;
            },
            options: function (el) { return Object.assign({}, opciones(resolver(el))); }
        };
        // def.tables (opcional): { auto, register: [ { id, …opciones } ] }
        if (dt && Array.isArray(dt.register)) api.ready(function ()
        {
            dt.register.forEach(function (x) { if (x && x.id) { var o = Object.assign({}, x); delete o.id; app.tables.register(x.id, o); } });
        });

        function onFocusIn(e)
        {
            var t = tablaDe(e);
            if (t && elegible(t)) fijarActiva(t);
        }
        d.addEventListener('focusin', onFocusIn, true);
        api.onRefresh(function ()
        {
            if (activa && (!visible(activa) || !elegible(activa))) { fijarActiva(null); return; }
            actualizarContextos();
        });

        // ------------------------------------------------------------------ utilidades de comandos
        function T(ctx) { return (ctx && ctx.table) || activa; }
        function editable(t) { return !!t && !t.ReadOnly; }
        function campoActual(t)
        {
            var c = seguro(function () { return t.CurrentColIndex(); }, -1);
            var col = c >= 0 && t.Columns ? t.Columns[c] : null;
            return col && col.field != null ? col.field : null;
        }
        function nombreArchivo(t)
        {
            var o = opciones(t);
            var n = o.exportName || t.getAttribute('export-name') || o.name || t.id || 'tabla';
            return String(n).replace(/[\\/:*?"<>|]+/g, '-').trim() || 'tabla';
        }
        function columnaEditable(t, c)
        {
            var col = t.Columns && t.Columns[c];
            if (fn(t, '_f11Editable')) return t._f11Editable(col);
            if (!col || col.field == null || col.template) return false;
            if (col.readonly && String(col.readonly).toLowerCase() !== 'false') return false;
            var ty = tipo(col);
            return ty !== 'noeditable' && ty !== 'custom' && ty !== 'badges';
        }
        function leerPortapapeles()
        {
            var cb = navigator.clipboard;
            var p = (cb && typeof cb.readText === 'function') ? seguro(function () { return cb.readText(); }, null) : null;
            var ad = window.appdesk && window.appdesk.clipboard;
            var respaldo = function () { return (ad && typeof ad.readText === 'function') ? Promise.resolve(seguro(function () { return ad.readText(); }, null)) : null; };
            if (!p) return Promise.resolve(respaldo());
            return p.then(function (x) { return x; }, function () { return respaldo(); });
        }
        function avisar(texto, kind)
        {
            if (app.statusbar && typeof app.statusbar.message === 'function') app.statusbar.message(texto, { kind: kind || 'info', timeout: 5000 });
            else api.warn(texto);
        }
        // Pegar sin la mejora de edit-table (versiones sin 'paste'): por posición, con UpdateDataMember y UpdateRow.
        function pegarRespaldo(t, texto, at)
        {
            var filas = String(texto).replace(/\r\n?/g, '\n').replace(/\n$/, '').split('\n').map(function (l) { return l.split('\t'); });
            var r0 = at && at.row != null ? Number(at.row) : t.CurrentRowIndex();
            var c0 = at && at.col != null ? Number(at.col) : t.CurrentColIndex();
            if (!(r0 >= 0)) r0 = 0;
            if (!(c0 >= 0)) c0 = 0;
            var vis = [];
            (t.Columns || []).forEach(function (c, i) { if (c && i >= c0 && !(t.hideColumns || []).includes(i)) vis.push(i); });
            var celdas = 0;
            filas.forEach(function (vals, k)
            {
                var r = r0 + k;
                if (r >= (t.DataArray || []).length) return;
                vals.forEach(function (v, j)
                {
                    var ci = vis[j];
                    if (ci == null || !columnaEditable(t, ci)) return;
                    t.UpdateDataMember(r, t.Columns[ci].field, v);
                    celdas++;
                });
                if (fn(t, 'UpdateRow')) t.UpdateRow(r);
            });
            return { rows: filas.length, cells: celdas, skipped: 0, added: 0 };
        }
        function pegar(t, texto, at)
        {
            if (fn(t, 'pasteText')) return t.pasteText(texto, at ? { at: at } : undefined);
            return pegarRespaldo(t, texto, at);
        }
        // Pone la celda activa en (fila de DataArray, índice de Columns), si se puede.
        function enfocarCelda(t, r, c)
        {
            if (!(r >= 0) || !(c >= 0) || !fn(t, 'CellFocus')) return;
            seguro(function ()
            {
                var tr = t.GetTrByIndex(r);
                var td = tr && tr.querySelectorAll('td:not(.et-sel-col)')[c];
                if (td && !td.classList.contains('hidde-col')) t.CellFocus(td);
            });
        }
        function ordenar(t, field, desc)
        {
            // Como Excel: la celda activa sigue en el mismo registro después de ordenar.
            var r0 = seguro(function () { return t.CurrentRowIndex(); }, -1), c0 = seguro(function () { return t.CurrentColIndex(); }, -1);
            var obj = r0 >= 0 ? (t.DataArray || [])[r0] : null;
            hacerOrden(t, field, desc);
            if (obj) enfocarCelda(t, t.DataArray.indexOf(obj), c0);
            return true;
        }
        function hacerOrden(t, field, desc)
        {
            if (fn(t, '_f3AplicarOrden'))
            {
                t._f3AplicarOrden(field, desc);
                if (fn(t, '_f3Ordenado')) t._f3Ordenado(field, desc);
            }
            else
            {
                t.Sort(t.DataArray, field, desc);
                if (fn(t, '_printRows')) t._printRows();
            }
            return true;
        }
        function grupos(t) { return fn(t, 'getGroups') ? seguro(function () { return t.getGroups() || []; }, []) : []; }
        function anclaDe(ctx, t)
        {
            var c = ctx && ctx.control;
            if (c && c.getBoundingClientRect) return c;
            var r = t.getBoundingClientRect();
            return { x: r.right - 8, y: r.top + 4 };
        }
        function selectorColumnas(t, ctx)
        {
            var a = anclaDe(ctx, t);
            if (t.ColumnChooser && fn(t, '_f3AbrirMenu'))
            {
                var r = a.getBoundingClientRect ? a.getBoundingClientRect() : { right: a.x, bottom: a.y };
                t._f3AbrirMenu(r.right, r.bottom + 2, null, true);
                return 'nativo';
            }
            var items = [{ type: 'header', label: 'Columnas visibles' }];
            (t.Columns || []).forEach(function (c)
            {
                if (!c || c.field == null || String(c.chooser || '').toLowerCase() === 'false') return;
                var vis = fn(t, 'IsColumnVisible') ? t.IsColumnVisible(c.field) : !(t.hideColumns || []).includes(t.Columns.indexOf(c));
                items.push({ id: 'col-' + c.field, label: String(c.title || c.field), checked: vis, run: function ()
                {
                    if (fn(t, 'ShowColumn')) { if (vis) t.HideColumn(c.field); else t.ShowColumn(c.field); }
                    else t.hideColumn(c.field, vis);
                    api.invalidate();
                } });
            });
            if (fn(t, 'ResetLayout')) items.push('-', { command: 'table.layout.reset' });
            api.openMenu(items, a, { place: a.getBoundingClientRect ? 'below' : 'point', align: 'right', focusFirst: true, source: 'context' });
            return 'menu';
        }
        // HTML de la tabla para imprimir (columnas visibles, filas visibles, pie de totales).
        function htmlImpresion(t)
        {
            var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
            var cols, filas = fn(t, 'getFilteredIndices') ? t.getFilteredIndices() : (t.DataArray || []).map(function (_, i) { return i; });
            var texto;
            if (fn(t, '_f4Columnas') && fn(t, '_f4Texto'))
            {
                cols = t._f4Columnas({ sinImpresion: true }).map(function (x) { return x.col; });
                texto = function (c, r) { return t._f4Texto(c, t.DataArray[r], false); };
            }
            else
            {
                cols = (t.Columns || []).filter(function (c, i) { return c && c.field != null && !(t.hideColumns || []).includes(i); });
                texto = function (c, r) { var v = (t.DataArray[r] || {})[c.field]; return v == null ? '' : v; };
            }
            var num = function (c) { var ty = tipo(c); return ty === 'number' || (ty === 'noeditable' && String(c.format) === 'true'); };
            var tot = fn(t, 'getSummaries') ? seguro(function () { return t.getSummaries() || {}; }, {}) : {};
            var hayTot = cols.some(function (c) { return tot[c.field] != null; });
            var nf = new Intl.NumberFormat('es-MX', { maximumFractionDigits: 2 });
            var titulo = opciones(t).name || t.getAttribute('export-name') || d.title || 'Tabla';
            var h = '<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>' + esc(titulo) + '</title><style>' +
                '@page{margin:12mm}body{font:10pt "Segoe UI Variable Text","Segoe UI",system-ui,sans-serif;color:#000;margin:0}' +
                'h1{font-size:13pt;font-weight:600;margin:0 0 8px}table{border-collapse:collapse;width:100%}' +
                'th,td{border:1px solid #bfbfbf;padding:3px 6px;text-align:left;vertical-align:top}' +
                'thead th{background:#f2f2f2;font-weight:600}thead{display:table-header-group}tfoot td{font-weight:600;background:#f2f2f2}' +
                'tr{break-inside:avoid}.n{text-align:right;font-variant-numeric:tabular-nums}</style></head><body>' +
                '<h1>' + esc(titulo) + '</h1><table><thead><tr>' +
                cols.map(function (c) { return '<th' + (num(c) ? ' class="n"' : '') + '>' + esc(String(c.title || c.field || '').trim()) + '</th>'; }).join('') +
                '</tr></thead><tbody>' +
                filas.map(function (r) { return '<tr>' + cols.map(function (c) { return '<td' + (num(c) ? ' class="n"' : '') + '>' + esc(texto(c, r)) + '</td>'; }).join('') + '</tr>'; }).join('') +
                '</tbody>' + (hayTot ? '<tfoot><tr>' + cols.map(function (c)
                {
                    var v = tot[c.field];
                    if (v == null) return '<td></td>';
                    var s = (fn(t, '_withFormat') && t._withFormat(c, v)) ? t._aplyFormat(c, v) : (isFinite(Number(v)) ? nf.format(Number(v)) : v);
                    return '<td class="n">' + esc(s) + '</td>';
                }).join('') + '</tr></tfoot>' : '') + '</table></body></html>';
            return h;
        }
        function imprimir(t)
        {
            var html = htmlImpresion(t);
            var f = d.createElement('iframe');
            f.setAttribute('aria-hidden', 'true');
            f.setAttribute('tabindex', '-1');
            f.className = 'ox-table-print';
            f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
            d.body.appendChild(f);
            var doc = f.contentDocument;
            doc.open(); doc.write(html); doc.close();
            var quitar = function () { setTimeout(function () { f.remove(); }, 500); };
            try { f.contentWindow.addEventListener('afterprint', quitar); f.contentWindow.focus(); f.contentWindow.print(); }
            catch (e) { console.error('[ox] imprimir tabla', e); }
            setTimeout(function () { if (f.isConnected) f.remove(); }, 60000);
            return html;
        }
        function mostrarBusqueda(t, texto)
        {
            var abrio = false;
            if (!t.SearchBar) { t.SearchBar = true; abrio = true; }
            var sh = sombra(t);
            var inp = sh && sh.querySelector('.et-search-bar input');
            if (texto != null && fn(t, 'Search')) t.Search(String(texto));
            if (!inp) return false;
            if (abrio && !inp.__oxEsc)
            {
                inp.__oxEsc = true;
                // Esc con la caja vacía la cierra si la abrió la biblioteca.
                inp.addEventListener('keydown', function (e)
                {
                    if (e.key !== 'Escape' || inp.value !== '' || !inp.__oxAbierta) return;
                    setTimeout(function () { inp.__oxAbierta = false; t.SearchBar = false; var s = t.EdiTable && t.EdiTable.GetSelector && t.EdiTable.GetSelector(); if (s) s.focus(); else t.focus(); }, 0);
                }, true);
            }
            if (abrio) inp.__oxAbierta = true;
            inp.focus();
            inp.select();
            return true;
        }

        // ------------------------------------------------------------------ comandos
        var C = {
            'table.copy': {
                label: 'Copiar', icon: 'copiar', shortcut: 'Ctrl+C', description: 'Copia las filas seleccionadas (con encabezados) o la celda activa.',
                enabled: function (a, ctx) { return fn(T(ctx), 'copySelection'); },
                run: function (a, ctx) { return T(ctx).copySelection(a && typeof a === 'object' ? a : undefined); }
            },
            'table.copyWithHeaders': {
                label: 'Copiar con encabezados', icon: 'copiar',
                enabled: function (a, ctx) { return fn(T(ctx), 'copySelection'); },
                run: function (a, ctx) { return T(ctx).copySelection({ headers: true }); }
            },
            'table.cut': {
                label: 'Cortar', icon: 'cortar', shortcut: 'Ctrl+X', description: 'Copia la celda activa y la deja vacía.',
                enabled: function (a, ctx)
                {
                    var t = T(ctx);
                    if (!editable(t) || !fn(t, 'copySelection') || seleccion(t).length) return false;
                    var c = seguro(function () { return t.CurrentColIndex(); }, -1), r = seguro(function () { return t.CurrentRowIndex(); }, -1);
                    return c >= 0 && r >= 0 && columnaEditable(t, c);
                },
                run: function (a, ctx)
                {
                    var t = T(ctx), r = t.CurrentRowIndex(), c = t.CurrentColIndex();
                    return Promise.resolve(t.copySelection()).then(function (ok)
                    {
                        if (ok === false) return false;
                        if (fn(t, '_f11Pegar')) t._f11Pegar(r, c, '');
                        else { t.UpdateDataMember(r, t.Columns[c].field, ''); if (fn(t, 'UpdateRow')) t.UpdateRow(r); }
                        return true;
                    });
                }
            },
            'table.paste': {
                label: 'Pegar', icon: 'pegar', shortcut: 'Ctrl+V', description: 'Pega texto copiado de Excel o de otra tabla a partir de la celda activa.',
                enabled: function (a, ctx) { var t = T(ctx); return editable(t) && (fn(t, 'pasteText') || fn(t, 'UpdateDataMember')); },
                run: function (a, ctx)
                {
                    var t = T(ctx);
                    var texto = typeof a === 'string' ? a : (a && typeof a.text === 'string' ? a.text : null);
                    var at = a && typeof a === 'object' ? a.at : undefined;
                    var p = texto != null ? Promise.resolve(texto) : leerPortapapeles();
                    return p.then(function (x)
                    {
                        if (x == null) { avisar('No se pudo leer el portapapeles: use Ctrl+V con la tabla seleccionada.', 'warn'); return null; }
                        var r = pegar(t, x, at);
                        api.invalidate();
                        return r;
                    });
                }
            },
            'table.selectAll': {
                label: 'Seleccionar todo', icon: 'seleccionar-todo', shortcut: 'Ctrl+A',
                enabled: function (a, ctx) { var t = T(ctx); return fn(t, 'SelectAll') && !!(t._f4Modo || t.hasAttribute('multi-select')); },
                run: function (a, ctx) { var r = T(ctx).SelectAll(); aviso(); return r; }
            },
            'table.clearSelection': {
                label: 'Quitar selección', icon: 'cancelar',
                enabled: function (a, ctx) { var t = T(ctx); return fn(t, 'ClearSelection') && seleccion(t).length > 0; },
                run: function (a, ctx) { var r = T(ctx).ClearSelection(); aviso(); return r; }
            },
            'table.find': {
                label: 'Buscar', icon: 'buscar', shortcut: 'Ctrl+F', description: 'Muestra la barra de búsqueda de la tabla.',
                enabled: function (a, ctx) { var t = T(ctx); return fn(t, 'Search') && 'SearchBar' in t; },
                run: function (a, ctx) { return mostrarBusqueda(T(ctx), typeof a === 'string' ? a : null); }
            },
            'table.filter.byValue': {
                label: 'Filtrar por este valor', icon: 'filtrar',
                enabled: function (a, ctx) { var t = T(ctx); var f = (a && a.field) || campoActual(t); return fn(t, 'Filter') && f != null; },
                run: function (a, ctx)
                {
                    var t = T(ctx), field = (a && a.field) || campoActual(t), v;
                    if (a && 'value' in a) v = a.value;
                    else { var r = t.CurrentRowIndex(); v = r >= 0 ? (t.DataArray[r] || {})[field] : undefined; }
                    var src = t._f8Filtro && t._f8Filtro.src, f = {};
                    if (src && typeof src === 'object' && !Array.isArray(src)) for (var k in src) f[k] = src[k];
                    f[field] = (v == null || String(v).trim() === '') ? { op: 'empty' } : v;
                    var n = t.Filter(f);
                    aviso();
                    return n;
                }
            },
            'table.filter.clear': {
                label: 'Quitar filtro', icon: 'filtro-quitar',
                enabled: function (a, ctx) { var t = T(ctx); return fn(t, 'ClearFilter') && hayFiltro(t); },
                run: function (a, ctx)
                {
                    var t = T(ctx), n = t.ClearFilter();
                    if (hayFiltro(t) && fn(t, 'ClearSearch')) n = t.ClearSearch();
                    aviso();
                    return n;
                }
            },
            'table.sortAsc': {
                label: 'Orden ascendente', icon: 'ordenar-asc',
                enabled: function (a, ctx) { var t = T(ctx); return !!t && t._sorTable !== false && (fn(t, '_f3AplicarOrden') || fn(t, 'Sort')) && (a || campoActual(t)) != null; },
                checked: function (a, ctx) { var t = T(ctx), o = t && t._f3Orden; return !!o && o.dir === 'ASC' && o.field === (a || campoActual(t)); },
                run: function (a, ctx) { var t = T(ctx); return ordenar(t, a || campoActual(t), false); }
            },
            'table.sortDesc': {
                label: 'Orden descendente', icon: 'ordenar-desc',
                enabled: function (a, ctx) { var t = T(ctx); return !!t && t._sorTable !== false && (fn(t, '_f3AplicarOrden') || fn(t, 'Sort')) && (a || campoActual(t)) != null; },
                checked: function (a, ctx) { var t = T(ctx), o = t && t._f3Orden; return !!o && o.dir === 'DESC' && o.field === (a || campoActual(t)); },
                run: function (a, ctx) { var t = T(ctx); return ordenar(t, a || campoActual(t), true); }
            },
            'table.groupBy': {
                label: 'Agrupar', icon: 'agrupar', description: 'Agrupa por la columna; sin columna muestra el panel para arrastrar encabezados.',
                enabled: function (a, ctx)
                {
                    var t = T(ctx);
                    if (!fn(t, 'GroupBy') || t.ShowAsTree) return false;
                    if (a) return fn(t, '_f6Agrupable') ? t._f6Agrupable(a) : true;
                    return fn(t, '_f6AplicarPanel');
                },
                checked: function (a, ctx) { var t = T(ctx); if (!t) return false; return a ? grupos(t).indexOf(a) >= 0 : !!t.GroupPanel; },
                run: function (a, ctx)
                {
                    var t = T(ctx);
                    if (a)
                    {
                        var g = grupos(t);
                        if (g.indexOf(a) >= 0) return false;
                        var r = t.GroupBy(g.concat([a]));
                        aviso();
                        return r;
                    }
                    t.GroupPanel = !t.GroupPanel;
                    t._f6AplicarPanel();
                    return t.GroupPanel;
                }
            },
            'table.ungroup': {
                label: 'Desagrupar', icon: 'desagrupar',
                enabled: function (a, ctx) { var t = T(ctx); return fn(t, 'Ungroup') && grupos(t).length > 0; },
                run: function (a, ctx) { var r = T(ctx).Ungroup(); aviso(); return r; }
            },
            'table.columns': {
                label: 'Columnas…', icon: 'columnas', description: 'Elige qué columnas se ven.',
                enabled: function (a, ctx) { var t = T(ctx); return fn(t, 'hideColumn') || fn(t, 'HideColumn'); },
                run: function (a, ctx) { return selectorColumnas(T(ctx), ctx); }
            },
            'table.layout.reset': {
                label: 'Restablecer diseño', icon: 'actualizar',
                enabled: function (a, ctx) { var t = T(ctx); return fn(t, 'ResetLayout') && !!t._f3Declarado; },
                run: function (a, ctx) { var r = T(ctx).ResetLayout(); aviso(); return r; }
            },
            'table.rowAdd': {
                label: 'Insertar fila', icon: 'fila-insertar', shortcut: 'Ctrl+Insert',
                enabled: function (a, ctx) { var t = T(ctx); return editable(t) && fn(t, 'InsertRow'); },
                run: function (a, ctx)
                {
                    var t = T(ctx), i = t.CurrentRowIndex();
                    if (i >= 0) t.InsertRow(i); else t.AddRow();
                    aviso();
                    return true;
                }
            },
            'table.rowDelete': {
                label: 'Eliminar fila', icon: 'fila-eliminar', shortcut: 'Ctrl+Supr',
                enabled: function (a, ctx)
                {
                    var t = T(ctx);
                    return editable(t) && fn(t, 'DeleteRow') && (seleccion(t).length > 0 || seguro(function () { return t.CurrentRowIndex(); }, -1) >= 0);
                },
                run: function (a, ctx)
                {
                    var t = T(ctx), sel = seleccion(t), filas = sel.length ? sel.slice() : [t.CurrentRowIndex()];
                    var col = Math.max(0, seguro(function () { return t.CurrentColIndex(); }, 0));
                    var msg = filas.length === 1 ? '¿Eliminar la fila?' : '¿Eliminar ' + filas.length + ' filas?';
                    var pide = isFnSafe(app.confirm) ? Promise.resolve(app.confirm(msg, { danger: true, title: 'Eliminar filas', okLabel: 'Eliminar' })) : Promise.resolve(window.confirm(msg));
                    return pide.then(function (si)
                    {
                        if (!si) return 0;
                        var n = 0;
                        filas.sort(function (x, y) { return y - x; }).forEach(function (r) { if (t.DeleteRow(r)) n++; });
                        var quedan = (t.DataArray || []).length;
                        if (quedan) enfocarCelda(t, Math.min(filas[filas.length - 1], quedan - 1), col);
                        aviso();
                        return n;
                    });
                }
            },
            'table.export.csv': {
                label: 'CSV', icon: 'csv', description: 'Descarga las filas visibles como CSV.',
                enabled: function (a, ctx) { return fn(T(ctx), 'downloadCSV'); },
                run: function (a, ctx) { var t = T(ctx); var n = nombreArchivo(t) + '.csv'; t.downloadCSV(n, { visibleOnly: true }); return n; }
            },
            'table.export.xlsx': {
                label: 'Excel', icon: 'excel', description: 'Descarga las filas visibles como libro de Excel.',
                enabled: function (a, ctx) { var X = window.InduxsoftExcel; return !!T(ctx) && !!X && typeof X.download === 'function'; },
                run: function (a, ctx)
                {
                    var t = T(ctx), n = nombreArchivo(t) + '.xlsx', o = opciones(t);
                    window.InduxsoftExcel.download(t, n, { visibleOnly: true, sheetName: o.name || undefined });
                    return n;
                }
            },
            'table.print': {
                label: 'Imprimir tabla', icon: 'imprimir',
                enabled: function (a, ctx) { return !!T(ctx); },
                run: function (a, ctx) { return imprimir(T(ctx)); }
            }
        };
        function isFnSafe(f) { return typeof f === 'function'; }
        Object.keys(C).forEach(function (id)
        {
            var cd = C[id], sc = cd.shortcut;
            delete cd.shortcut;            // el atajo no se registra global: solo con el foco en la tabla (abajo)
            app.commands.register(id, cd);
            if (sc) cd.shortcut = sc;      // pero se muestra en menús y descripciones
        });

        // ------------------------------------------------------------------ atajos
        function cuando(id)
        {
            return function (e)
            {
                var t = tablaDe(e);
                if (!t || !elegible(t) || editando(t)) return false;
                if ((id === 'table.rowAdd' || id === 'table.rowDelete') && t.AutoDelRow === false) return false;
                if (t !== activa) fijarActiva(t);
                return true;
            };
        }
        [['Ctrl+C', 'table.copy'], ['Ctrl+V', 'table.paste'], ['Ctrl+A', 'table.selectAll'], ['Ctrl+F', 'table.find'],
         ['Ctrl+X', 'table.cut'], ['Ctrl+Insert', 'table.rowAdd'], ['Ctrl+Supr', 'table.rowDelete']].forEach(function (p)
        {
            api.shortcuts.add(p[0], p[1], undefined, { when: cuando(p[1]), source: 'tables' });
        });
        var comboDe = InduxsoftOffice._util && InduxsoftOffice._util.comboOfEvent;
        // edit-table detiene (stopPropagation) Ctrl+letra, Ctrl+Insert y Ctrl+Supr dentro de su selector; se atienden en
        // captura, antes que ella. Ctrl+C lo hace la propia tabla (copySelection) y Ctrl+V llega como evento 'paste'.
        function onKeyCapture(e)
        {
            if (!vivo || e.defaultPrevented || !comboDe) return;
            var combo = comboDe(e), id = CAPTURA[combo];
            if (!id) return;
            if (!cuando(id)(e)) return;
            if (!app.commands.state(id).enabled) return;
            e.preventDefault();
            e.stopPropagation();
            app.commands.run(id, undefined, { source: 'shortcut' });
        }
        function onPaste(e)
        {
            if (!vivo || e.defaultPrevented) return;
            var t = tablaDe(e);
            if (!t || !elegible(t) || editando(t)) return;
            var cd = e.clipboardData, texto = cd ? cd.getData('text/plain') : null;
            if (texto == null || texto === '') return;
            if (t !== activa) fijarActiva(t);
            if (!app.commands.state('table.paste').enabled) return;
            e.preventDefault();
            e.stopPropagation();
            app.commands.run('table.paste', { text: texto }, { source: 'shortcut' });
        }
        d.addEventListener('keydown', onKeyCapture, true);
        d.addEventListener('paste', onPaste, true);

        // Submenús (Ordenar ▸, Exportar ▸): el cierre por clic fuera del menú raíz (dismissOnOutside del núcleo) no
        // reconoce los submenús como parte del menú y lo cerraba todo en el pointerdown, antes del clic. Mientras el
        // núcleo no lo resuelva, un pointerdown dentro de un submenú no sigue a los escuchas de cierre.
        function onPointerMenu(e)
        {
            var p = e.composedPath ? e.composedPath() : [];
            var m = null;
            for (var i = 0; i < p.length; i++) if (p[i] && p[i].classList && p[i].classList.contains('ox-menu')) { m = p[i]; break; }
            if (!m || m.parentNode !== api.regions.overlay) return;
            var menus = api.regions.overlay.querySelectorAll(':scope > .ox-menu');
            if (menus.length > 1 && menus[0] !== m) e.stopImmediatePropagation();
        }
        d.addEventListener('pointerdown', onPointerMenu, true);

        // ------------------------------------------------------------------ menú contextual
        function itemsPorOmision(t, info)
        {
            var f = info.field, col = info.column;
            var ty = tipo(col), esNum = ty === 'number' || ty === 'date' || ty === 'datetime';
            var editableT = editable(t);
            return [
                { command: 'table.cut', label: 'Cortar', icon: 'cortar', shortcut: 'Ctrl+X', visible: editableT },
                { command: 'table.copy', label: 'Copiar', icon: 'copiar', shortcut: 'Ctrl+C' },
                { command: 'table.paste', label: 'Pegar', icon: 'pegar', shortcut: 'Ctrl+V', visible: editableT },
                { command: 'table.copyWithHeaders', label: 'Copiar con encabezados' },
                '-',
                { id: 'ordenar', label: 'Ordenar', icon: 'ordenar', items: [
                    { command: 'table.sortAsc', arg: f, label: esNum ? 'Ordenar de menor a mayor' : 'Ordenar de A a Z', icon: 'ordenar-asc' },
                    { command: 'table.sortDesc', arg: f, label: esNum ? 'Ordenar de mayor a menor' : 'Ordenar de Z a A', icon: 'ordenar-desc' }
                ], enabled: !!f && t._sorTable !== false },
                { command: 'table.filter.byValue', arg: { field: f, value: info.value }, label: 'Filtrar por este valor', icon: 'filtrar', visible: info.row >= 0 && f != null },
                { command: 'table.filter.clear', label: 'Quitar filtro', icon: 'filtro-quitar' },
                { command: 'table.groupBy', arg: f, label: 'Agrupar por esta columna', icon: 'agrupar', visible: f != null && fn(t, 'GroupBy') },
                { command: 'table.columns', label: 'Columnas…', icon: 'columnas' },
                '-',
                { command: 'table.rowAdd', label: 'Insertar fila', icon: 'fila-insertar', shortcut: 'Ctrl+Insert', visible: editableT },
                { command: 'table.rowDelete', label: 'Eliminar fila', icon: 'fila-eliminar', shortcut: 'Ctrl+Supr', visible: editableT },
                { id: 'exportar', label: 'Exportar', icon: 'exportar', items: [
                    { command: 'table.export.csv', label: 'CSV (.csv)', icon: 'csv' },
                    { command: 'table.export.xlsx', label: 'Excel (.xlsx)', icon: 'excel' }
                ] }
            ];
        }
        function limpiar(items)
        {
            // Quita separadores al principio, al final o repetidos (después de filtrar los no visibles).
            var vis = items.filter(function (it) { return it === '-' || !it || it.visible === undefined || api.val(it.visible); });
            var out = [];
            vis.forEach(function (it) { if (it === '-' && (!out.length || out[out.length - 1] === '-')) return; out.push(it); });
            while (out.length && out[out.length - 1] === '-') out.pop();
            return out;
        }
        function infoDeEvento(e, t)
        {
            var p = e.composedPath(), td = null, th = null;
            for (var i = 0; i < p.length && p[i] !== t; i++)
            {
                var n = p[i];
                if (!n || n.nodeType !== 1) continue;
                if (n.id === '__table_input' || /^(INPUT|TEXTAREA|SELECT)$/.test(n.tagName)) return null;   // editor o barra de búsqueda: menú nativo
                if (n.classList && (n.classList.contains('et-chooser') || n.classList.contains('et-group-panel'))) return null;
                if (!td && n.tagName === 'TD') td = n;
                if (!th && n.tagName === 'TH') th = n;
            }
            var info = { table: t, row: -1, col: -1, field: null, value: undefined, column: null, cell: td || th || null };
            if (td)
            {
                info.row = seguro(function () { return t.RowIndexOfTd(td); }, -1);
                info.col = seguro(function () { return t.ColIndexOfTd(td); }, -1);
            }
            else if (th)
            {
                var f = th.getAttribute('field');
                info.col = (t.Columns || []).findIndex(function (c) { return c && c.field === f; });
            }
            info.column = info.col >= 0 ? t.Columns[info.col] : null;
            info.field = info.column && info.column.field != null ? info.column.field : null;
            if (info.row >= 0 && info.field != null) info.value = (t.DataArray[info.row] || {})[info.field];
            return info;
        }
        function onContextMenu(e)
        {
            if (!vivo || e.defaultPrevented) return;
            var t = tablaDe(e);
            if (!t || !elegible(t)) return;
            var o = opciones(t);
            if (o.contextMenu === false) return;
            if (t.Editing === true) return;
            var info = infoDeEvento(e, t);
            if (!info) return;
            // Como Excel: el clic derecho mueve la celda activa a la celda del clic.
            if (info.cell && info.cell.tagName === 'TD' && info.row >= 0 && info.col >= 0 && fn(t, 'CellFocus') && t.CurrentTd() !== info.cell)
                seguro(function () { t.CellFocus(info.cell); });
            fijarActiva(t);
            var base = itemsPorOmision(t, info), items;
            var cm = o.contextMenu;
            if (Array.isArray(cm)) items = cm;
            else if (typeof cm === 'function') items = cm(api.ctx({ source: 'context', table: t, row: info.row, col: info.col, field: info.field, value: info.value, cell: info.cell, defaultItems: base }));
            else items = base;
            if (!items || !items.length) return;
            var donde = e;
            if (!e.clientX && !e.clientY)
            {
                // Tecla de menú o Mayús+F10: junto a la celda activa.
                var ref = info.cell || seguro(function () { return t.CurrentTd(); }, null) || t;
                var rc = ref.getBoundingClientRect();
                e.preventDefault();
                donde = { x: rc.left + Math.min(24, rc.width / 2), y: rc.bottom };
            }
            app.contextMenu(donde, limpiar(items));
        }
        d.addEventListener('contextmenu', onContextMenu);
        // Mayús+F10 con el foco en la tabla: edit-table consume la tecla y el navegador no genera contextmenu.
        function onShiftF10(e)
        {
            if (!vivo || e.key !== 'F10' || !e.shiftKey || e.ctrlKey || e.altKey || e.metaKey) return;
            var t = activa;
            if (!t || !elegible(t) || t.Editing === true) return;
            var path = e.composedPath ? e.composedPath() : [e.target];
            if (path.indexOf(t) < 0) return;
            e.preventDefault(); e.stopPropagation();
            t.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, composed: true, cancelable: true, clientX: 0, clientY: 0 }));
        }
        w.addEventListener('keydown', onShiftF10, true);
        api.cleanup.push(function () { w.removeEventListener('keydown', onShiftF10, true); });

        // ------------------------------------------------------------------ barra de estado: 'table-summary'
        var nfCache = {};
        function nf(dec)
        {
            var k = dec == null ? 'x' : dec;
            if (!nfCache[k]) nfCache[k] = new Intl.NumberFormat('es-MX', dec == null ? { maximumFractionDigits: 2 } : { minimumFractionDigits: dec, maximumFractionDigits: dec });
            return nfCache[k];
        }
        function columnasResumen(t)
        {
            var o = opciones(t), cols = t.Columns || [];
            var lista = Array.isArray(o.summary) ? o.summary : null;
            return cols.filter(function (c)
            {
                if (!c || c.field == null) return false;
                if (lista) return lista.indexOf(c.field) >= 0;
                var ty = tipo(c);
                var numerica = ty === 'number' || (ty === 'noeditable' && String(c.format) === 'true') || String(c.valueType || c['value-type'] || '').toLowerCase() === 'number';
                return numerica && (!fn(t, 'IsColumnVisible') || t.IsColumnVisible(c.field));
            });
        }
        function numero(t, v, c)
        {
            if (v == null || v === '') return null;
            if (typeof v === 'number') return isFinite(v) ? v : null;
            if (typeof v === 'boolean') return null;
            var s = String(v).trim();
            if (!s) return null;
            if (fn(t, '_f2Canonico'))
            {
                var can = seguro(function () { return t._f2Canonico(s, c); }, null);
                return can == null || can === '' ? null : Number(can);
            }
            var n = Number(s.replace(/[^0-9.\-]+/g, ''));
            return isFinite(n) && /\d/.test(s) ? n : null;
        }
        /** Cifras de la tabla activa: {filtro:{n,total}|null, modo:'sel'|'celda'|null, count, numCount, sum, avg, min, max, dec}. */
        function calcular(t)
        {
            if (!t) return null;
            var datos = t.DataArray || [], total = datos.length;
            var fi = fn(t, 'getFilteredIndices') ? seguro(function () { return t.getFilteredIndices(); }, null) : null;
            var filtro = (fi && hayFiltro(t)) ? { n: fi.length, total: total } : null;
            var cols = columnasResumen(t);
            var sel = seleccion(t), filas, usar = cols, modo = null;
            if (sel.length)
            {
                var vis = filtro ? new Set(fi) : null;
                filas = vis ? sel.filter(function (i) { return vis.has(i); }) : sel;
                modo = 'sel';
            }
            else
            {
                var r = seguro(function () { return t.CurrentRowIndex(); }, -1), c = seguro(function () { return t.CurrentColIndex(); }, -1);
                var col = c >= 0 ? (t.Columns || [])[c] : null;
                filas = [];
                if (r >= 0 && col && cols.indexOf(col) >= 0) { filas = [r]; usar = [col]; modo = 'celda'; }
            }
            var res = { filtro: filtro, modo: modo, count: modo === 'sel' ? filas.length : 0, numCount: 0, sum: 0, avg: null, min: null, max: null, dec: null };
            var decs = {};
            filas.forEach(function (i)
            {
                var o = datos[i];
                if (!o) return;
                usar.forEach(function (c)
                {
                    var n = numero(t, o[c.field], c);
                    if (n == null) return;
                    res.numCount++;
                    res.sum += n;
                    res.min = res.min == null ? n : Math.min(res.min, n);
                    res.max = res.max == null ? n : Math.max(res.max, n);
                });
            });
            usar.forEach(function (c) { decs[c.decs == null ? 'x' : String(c.decs)] = 1; });
            var ks = Object.keys(decs);
            if (ks.length === 1 && ks[0] !== 'x') res.dec = Number(ks[0]);
            if (modo === 'celda') { if (!res.numCount) res.modo = null; else res.count = 1; }
            if (res.numCount) res.avg = res.sum / res.numCount;
            res.sum = Math.round(res.sum * 1e10) / 1e10;
            res.columns = usar.map(function (c) { return String(c.title || c.field); });
            return res;
        }
        function textoCifra(id, r)
        {
            switch (id)
            {
                case 'avg': return r.avg == null ? null : nf(r.dec == null ? null : Math.max(r.dec, 2)).format(r.avg);
                case 'count': return nf(0).format(r.count);
                case 'numCount': return nf(0).format(r.numCount);
                case 'min': return r.min == null ? null : nf(r.dec).format(r.min);
                case 'max': return r.max == null ? null : nf(r.dec).format(r.max);
                case 'sum': return r.numCount ? nf(r.dec).format(r.sum) : null;
            }
            return null;
        }
        function cifrasElegidas()
        {
            var v = api.store.get('tableSummary', CIFRAS_OMISION);
            return Array.isArray(v) ? v : CIFRAS_OMISION.slice();
        }
        api.statusTypes['table-summary'] = function (el, item)
        {
            el.classList.add('ox-tsum');
            el.setAttribute('data-ox-status', 'table-summary');
            if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '0');
            el.setAttribute('aria-label', 'Resumen de la tabla');
            var ultimo = '';
            var quitarRefresco = null;
            function update()
            {
                if (!el.isConnected && quitarRefresco && el.__oxVisto) { quitarRefresco(); quitarRefresco = null; return; }
                if (el.isConnected) el.__oxVisto = true;
                var r = calcular(activa);
                var partes = [];
                if (r && r.filtro) partes.push({ id: 'filtro', t: nf(0).format(r.filtro.n) + ' de ' + nf(0).format(r.filtro.total) + ' filas' });
                if (r && r.modo)
                {
                    var eleg = cifrasElegidas();
                    CIFRAS.forEach(function (c)
                    {
                        if (eleg.indexOf(c.id) < 0) return;
                        var v = textoCifra(c.id, r);
                        if (v != null) partes.push({ id: c.id, label: c.label, t: v });
                    });
                }
                var clave = JSON.stringify(partes);
                if (clave === ultimo) return;
                ultimo = clave;
                el.textContent = '';
                partes.forEach(function (p, i)
                {
                    if (i) el.append(api.h('span', { class: 'ox-tsum-sep', 'aria-hidden': 'true' }, '·'));
                    el.append(api.h('span', { class: 'ox-tsum-part', 'data-cifra': p.id }, p.label ? p.label + ': ' : '', p.label ? api.h('span', { class: 'ox-tsum-val' }, p.t) : p.t));
                });
                el.classList.toggle('is-empty', !partes.length);
                el.title = r && r.modo && r.columns && r.columns.length ? 'Columnas: ' + r.columns.join(', ') + ' · Clic derecho: elegir cifras' : 'Clic derecho: elegir cifras';
            }
            function menu(e)
            {
                e.preventDefault();
                e.stopPropagation();
                var eleg = cifrasElegidas();
                var donde = (e.clientX || e.clientY) ? { x: e.clientX, y: e.clientY } : el;
                var items = [{ type: 'header', label: 'Cifras de la tabla' }].concat(CIFRAS.map(function (c)
                {
                    return { id: 'tsum-' + c.id, label: c.label, checked: eleg.indexOf(c.id) >= 0, run: function ()
                    {
                        var a = cifrasElegidas().slice(), k = a.indexOf(c.id);
                        if (k >= 0) a.splice(k, 1); else a.push(c.id);
                        api.store.set('tableSummary', CIFRAS.map(function (x) { return x.id; }).filter(function (x) { return a.indexOf(x) >= 0; }));
                        ultimo = '';
                        update();
                    } };
                }));
                api.openMenu(items, donde, { place: donde === el ? 'below' : 'point', focusFirst: true, source: 'context' });
            }
            el.addEventListener('contextmenu', menu);
            quitarRefresco = api.onRefresh(update);
            update();
            return { update: update };
        };

        // ------------------------------------------------------------------ paleta de la tabla
        function ajustarPaleta()
        {
            var Th = window.InduxsoftTheme;
            if (!Th || typeof Th.define !== 'function' || typeof Th.theme !== 'function') return;
            Object.keys(PALETA).forEach(function (n)
            {
                var actual = seguro(function () { return Th.theme(n); }, null);
                if (!actual || actual.__oxTablas) return;
                var p = {};
                for (var k in actual) if (k !== '__oxTablas') p[k] = actual[k];
                var extra = PALETA[n];
                for (var j in extra) p[j] = extra[j];
                seguro(function () { Th.define(n, p, { base: n === 'office-oscuro' ? 'oscuro' : 'claro' }); });
            });
        }
        ajustarPaleta();

        api.cleanup.push(function ()
        {
            vivo = false;
            d.removeEventListener('focusin', onFocusIn, true);
            d.removeEventListener('keydown', onKeyCapture, true);
            d.removeEventListener('paste', onPaste, true);
            d.removeEventListener('contextmenu', onContextMenu);
            d.removeEventListener('pointerdown', onPointerMenu, true);
        });
    });
})();
