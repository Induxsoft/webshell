/*
    Cinta de opciones del entorno (webshell), solo en pantalla ancha: cuando hay pestañas (WebShellTabs.enabled).
    En móvil y en la vista de impresión sigue la barra de siempre (#nav_main).

    - Los datos vienen en #ws_ribbon_data (_lib/ribbon.dk): los ribbon.json de los paquetes y las acciones del rayito.
    - Un botón hace lo mismo que elegir la acción en el rayito: top_screen.select_action().
    - Casa, rayito, notificaciones, ayuda y usuario son los mismos elementos de #nav_main, cambiados de lugar.
    - El dibujo es de InduxsoftOffice (Induxsoft/webcomponents, src/office), incrustado sobre las pestañas.
    - Si algo falla, se queda la barra de siempre.

    Reglas de fusión (paquetes en orden alfabético): mismo id = misma pestaña o sección; título y order, del primero
    que los traiga; sin order, 60; una acción que no está en la lista del rayito no se dibuja; las secciones y
    pestañas vacías tampoco. El id «app» se dibuja como el menú Aplicación, a pantalla completa.
*/
(function (global) {
    'use strict';

    var d = document;
    var Ribbon = { app: null, enabled: false, keys: keys, merge: merge };
    global.WebShellRibbon = Ribbon;

    var RES = (d.currentScript && d.currentScript.src || '').replace(/js\/webshell\.ribbon\.js.*$/, '');
    var VER = (d.currentScript && d.currentScript.src || '').replace(/^[^?]*/, '');
    var data = null;
    try { data = JSON.parse(d.getElementById('ws_ribbon_data').textContent); } catch (e) { }
    if (!data || !global.WebShellTabs || !WebShellTabs.enabled) return;

    // ---------------------------------------------------------------- fusión
    function byOrder(a, b) { return (a.order == null ? 60 : a.order) - (b.order == null ? 60 : b.order); }
    function take(map, x) {
        var y = map.get(x.id);
        if (!y) map.set(x.id, y = { id: x.id });
        if (y.title == null && x.title != null) y.title = x.title;
        if (y.order == null && x.order != null) y.order = x.order;
        return y;
    }
    // files: [{pack, text}] -> [{id, title, order, groups: [{id, title, order, items: […]}]}]
    function merge(files) {
        var tabs = new Map();
        files.slice().sort(function (a, b) { return a.pack < b.pack ? -1 : a.pack > b.pack ? 1 : 0; }).forEach(function (f) {
            var def;
            try { def = JSON.parse(f.text.replace(/^\uFEFF/, '')); }
            catch (e) { console.warn('ribbon.json de ' + f.pack + ': ' + e.message); return; }
            (def.tabs || []).forEach(function (t) {
                if (!t || !t.id) return;
                var T = take(tabs, t);
                T.groups = T.groups || new Map();
                (t.groups || []).forEach(function (g) {
                    if (!g || !g.id) return;
                    var G = take(T.groups, g);
                    G.items = (G.items || []).concat((g.items || []).filter(Boolean));
                });
            });
        });
        return Array.from(tabs.values()).map(function (t) {
            return { id: t.id, title: t.title || t.id, order: t.order,
                groups: Array.from(t.groups.values()).sort(byOrder).map(function (g) {
                    return { id: g.id, title: g.title || '', order: g.order, items: g.items.slice().sort(byOrder) };
                }) };
        }).sort(byOrder);
    }

    // ---------------------------------------------------------------- acciones (las del rayito)
    var actions = {};
    (data.actions || []).forEach(function (a) {
        // Un acceso directo y una acción pueden compartir id (p. ej. VC10): gana el acceso directo, que trae ícono
        if (!actions[a.id] || a.act_type === 'shortcut') actions[a.id] = a;
    });

    // Acción propia del entorno: la casa. No está en el rayito porque no es una página, sino la pestaña de inicio
    actions.home = { id: 'home', title: 'Página de inicio' };

    var svgs = 0;
    // icon: nombre de la biblioteca o un <svg> escrito en el JSON; si falta, la imagen registrada de la acción
    function iconOf(it, a) {
        var ic = it.icon;
        if (ic && /^\s*<svg/i.test(ic)) { var n = 'ws-svg-' + (++svgs); InduxsoftOffice.icons.add(n, ic.trim()); return n; }
        if (ic) return ic;
        return a && a.icon ? 'img("' + a.icon + '")' : 'documento';
    }
    function control(it, pre) {
        if (it.menu) {
            var list = (it.actions || []).filter(function (id) { return actions[id]; });
            return list.length ? { type: 'menu', id: pre + it.menu, label: it.menu, icon: iconOf(it), size: it.size || 'medium',
                items: list.map(function (id) { return { label: actions[id].title, command: 'v12.open', arg: id }; }) } : null;
        }
        var a = actions[it.action];
        return a ? { id: pre + it.action, label: it.title || a.title, icon: iconOf(it, a), size: it.size || 'medium', command: 'v12.open', arg: it.action,
            tooltip: { title: a.title } } : null;
    }
    function ribbonTabs(tabs) {
        return tabs.filter(function (t) { return t.id !== 'app'; }).map(function (t) {
            return { id: t.id, label: t.title, groups: t.groups.map(function (g) {
                return { id: t.id + '-' + g.id, label: g.title, controls: g.items.map(function (i) { return control(i, t.id + '-' + g.id + '-'); }).filter(Boolean) };
            }).filter(function (g) { return g.controls.length; }) };
        }).filter(function (t) { return t.groups.length; });
    }
    function appItems(tabs) {
        var app = tabs.filter(function (t) { return t.id === 'app'; })[0], out = [];
        (app ? app.groups : []).forEach(function (g) {
            var list = g.items.filter(function (i) { return actions[i.action]; });
            if (!list.length) return;
            if (out.length) out.push('-');
            list.forEach(function (i) { out.push({ id: 'app-' + i.action, label: i.title || actions[i.action].title, icon: iconOf(i, actions[i.action]), command: 'v12.open', arg: i.action }); });
        });
        return out;
    }

    // ---------------------------------------------------------------- colores
    function rgb(c) {
        var e = d.createElement('i');
        e.style.color = c || '';
        if (!e.style.color) return null;
        d.body.appendChild(e);
        var m = getComputedStyle(e).color.match(/[\d.]+/g);
        e.remove();
        return m ? m.slice(0, 3).map(Number) : null;
    }
    function lum(c) {
        var v = c.map(function (x) { x /= 255; return x <= .03928 ? x / 12.92 : Math.pow((x + .055) / 1.055, 2.4); });
        return .2126 * v[0] + .7152 * v[1] + .0722 * v[2];
    }
    function contrast(a, b) { var x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); }
    function css(c) { return 'rgb(' + c.map(Math.round).join(',') + ')'; }
    // El color de la marca como texto e íconos: se oscurece (o se aclara, con tema oscuro) hasta que se lea
    function legible(c, dark) {
        var bg = dark ? [41, 41, 41] : [255, 255, 255], to = dark ? 255 : 0;
        for (var i = 0; i < 20 && contrast(c, bg) < 4.5; i++) c = c.map(function (x) { return x + (to - x) * .12; });
        return c;
    }
    function paint(host, dark) {
        var nav = getComputedStyle(d.getElementById('nav_main'));
        var bar = rgb(nav.backgroundColor) || [0, 0, 0], text = rgb(nav.color) || [255, 255, 255];
        var mode = /^(marca|suave|acento)$/.test(data.color) ? data.color : 'marca';
        host.dataset.color = mode;
        host.style.setProperty('--ws-bar', css(bar));
        host.style.setProperty('--ws-bar-text', css(text));
        var h = d.documentElement.style, ac = css(legible(bar, dark));
        h.setProperty('--ox-accent', ac);
        h.setProperty('--ox-accent-hover', 'color-mix(in srgb, ' + ac + ' 85%, #000)');
        h.setProperty('--ox-accent-soft', 'color-mix(in srgb, ' + ac + ' 10%, var(--ox-surface))');
        h.setProperty('--ox-accent-soft-2', 'color-mix(in srgb, ' + ac + ' 20%, var(--ox-surface))');
        // La barra de estado acompaña: con el color de la marca solo si la barra superior lo lleva
        var sb = d.getElementById('ws_statusbar');
        if (sb && mode !== 'marca') { sb.removeAttribute('style'); sb.classList.add('ws-sb-neutra'); }
    }

    // ---------------------------------------------------------------- armado
    // Si el logotipo configurado no carga (p. ej. el de un paquete que no está instalado), se usa el de V12
    function logoFallback(img, def) {
        if (def) img.addEventListener('error', function () { img.src = def; }, { once: true });
    }
    function about(el, title, logo, def) {
        var user = d.querySelector('#nav_user a:first-child');
        var box = d.createElement('div');
        box.className = 'ws-about';
        box.innerHTML = '<div class="ws-about-brand"><img alt=""><span></span></div><dl><dt>Servicio</dt><dd></dd><dt>Usuario</dt><dd></dd><dt>Versión del entorno</dt><dd></dd></dl><p></p>';
        logoFallback(box.querySelector('img'), def);
        box.querySelector('img').src = logo;
        box.querySelector('span').textContent = title;
        var dd = box.querySelectorAll('dd');
        dd[0].textContent = location.host;
        dd[1].textContent = user ? user.textContent.trim() : '';
        dd[2].textContent = data.version;
        box.querySelector('p').textContent = (d.querySelector('#nav_footer .flex-grow-1') || {}).textContent || '';
        el.appendChild(box);
    }
    // Cambia el dibujo del botón por el de la biblioteca, sin tocar lo demás (contador, eventos)
    function redraw(btn, name) {
        var s = btn && btn.querySelector('svg');
        if (s) s.replaceWith(InduxsoftOffice.icon(name, 16));
    }

    function build(host) {
        var nav = d.getElementById('nav_main'), by = function (id) { return d.getElementById(id); };
        var tabs = merge(data.files || []), rt = ribbonTabs(tabs);
        if (!rt.length) throw new Error('sin pestañas');
        var brand = nav.querySelector('#nav_brand img'), logo = brand.getAttribute('src'), logoDef = brand.getAttribute('data-fallback'), title = nav.querySelector('.text-logo').textContent.trim();
        var dark = d.documentElement.getAttribute('data-et-theme') === 'oscuro';
        var help = by('btn_navbar_help'), user = nav.querySelector('#nav_user a:first-child'), exit = nav.querySelector('#nav_user a[href*="logout="]');

        InduxsoftOffice.icons.add('ws-estrellas', '<svg viewBox="0 0 16 16"><path fill="currentColor" d="M6.3 2.6C6.9 6.3 8 7.4 11.7 8 8 8.6 6.9 9.7 6.3 13.4 5.7 9.7 4.6 8.6.9 8 4.6 7.4 5.7 6.3 6.3 2.6z"/><path fill="currentColor" d="M12.4.9c.3 1.7.8 2.2 2.5 2.5-1.7.3-2.2.8-2.5 2.5-.3-1.7-.8-2.2-2.5-2.5 1.7-.3 2.2-.8 2.5-2.5z"/><path fill="currentColor" d="M12.7 10.6c.25 1.4.65 1.8 2.05 2.05-1.4.25-1.8.65-2.05 2.05-.25-1.4-.65-1.8-2.05-2.05 1.4-.25 1.8-.65 2.05-2.05z"/></svg>');
        InduxsoftOffice.icons.add('ws-rayo', '<svg viewBox="0 0 20 20"><path fill="currentColor" d="M11.2 1.8 4 11.4h4.6l-1.3 6.8 7.7-10h-4.8z"/></svg>');
        paint(host, dark);

        var app = InduxsoftOffice.createApp(host, {
            id: 'v12.webshell', title: title, appMark: { src: logo }, theme: dark ? 'oscuro' : 'claro', density: 'normal',
            embedded: true, corners: 'square', tables: { auto: false },
            backstage: { title: 'Aplicación', items: [
                { id: 'ws-about', label: 'Acerca de', icon: 'informacion', position: 'bottom', page: { type: 'custom', render: function (el) { about(el, title, logo, logoDef); } } }
            ].concat(appItems(tabs), [
                { id: 'ws-user', label: 'Mi usuario', icon: 'usuario', command: 'v12.user', position: 'bottom' },
                { id: 'ws-help', label: 'Ayuda', icon: 'ayuda', command: 'v12.help', position: 'bottom', visible: !!help && !help.classList.contains('d-none') },
                { id: 'ws-exit', label: 'Salir', icon: 'cerrar', command: 'v12.exit', position: 'bottom' }
            ]) },
            ribbon: { tabs: rt },
            commands: {
                'v12.open': { label: 'Abrir', run: function (id) { if (id === 'home') { WebShellTabs.home(); return; } var a = actions[id]; if (a) top_screen.select_action(a); } },
                'v12.user': { label: 'Mi usuario', run: function () { user.click(); } },
                'v12.help': { label: 'Ayuda', run: function () { help.click(); } },
                'v12.exit': { label: 'Salir', run: function () { exit.click(); } }
            }
        });

        // Los botones de siempre, junto al logotipo; el usuario y Salir, a la derecha
        var start = host.querySelector('.ox-titlebar-start'), end = host.querySelector('.ox-titlebar-end');
        ['btn_navbar_home', 'btn_navbar_lightning', 'dropdown-notis', 'ws_asistentes', 'btn_navbar_help'].forEach(function (id) { if (by(id)) start.appendChild(by(id)); });
        end.appendChild(by('nav_user'));
        redraw(by('btn_navbar_home'), 'inicio');
        redraw(by('btn_navbar_lightning'), 'ws-rayo');
        redraw(by('btn_notis'), 'notificacion');
        redraw(by('ws_asistentes'), 'ws-estrellas');
        redraw(help, 'ayuda');
        redraw(exit, 'cerrar');
        exit.append('Salir');
        user.prepend(InduxsoftOffice.icon('usuario', 16));
        var mark = host.querySelector('.ox-app-mark');
        mark.title = 'Inicio';
        if (mark.querySelector('img')) logoFallback(mark.querySelector('img'), logoDef);
        mark.addEventListener('click', function () { WebShellTabs.home(); });
        var line = by('loading_line');
        if (line) host.appendChild(line);

        d.body.classList.add('ws-ribbon');
        Ribbon.app = app;
        Ribbon.enabled = true;

        app.on('backstage', function (e) { d.body.classList.toggle('ws-ribbon-menu', !!e.open); });

        // Al cerrar las letras de Alt se regresa a la página donde se estaba
        app.on('keytips', function (e) {
            if (e.open || !fromFrame) return;
            fromFrame = false;
            setTimeout(function () {
                var a = d.activeElement, f = WebShellTabs.activeFrame();
                if (f && !app.context.get('backstage.open') && (!a || a === d.body || host.contains(a))) try { f.contentWindow.focus(); } catch (x) { }
            }, 0);
        });
    }

    // ---------------------------------------------------------------- páginas (iframes)
    var fromFrame = false;
    // Lo llama webshell.tabs.js con cada documento que carga en una pestaña
    function keys(doc) {
        var alt = false;
        doc.addEventListener('keydown', function (e) {
            if (!Ribbon.app) return;
            if (e.key === 'Alt') { if (!e.repeat) alt = !e.ctrlKey && !e.shiftKey && !e.metaKey; return; }
            alt = false;   // Alt+164 y Alt+1..9 no muestran las letras
            if (e.key === 'F1' && e.ctrlKey && !e.altKey && !e.shiftKey) { e.preventDefault(); Ribbon.app.commands.run('ox.ribbon.toggle'); }
        }, true);
        doc.addEventListener('keyup', function (e) {
            if (e.key !== 'Alt' || !alt || !Ribbon.app || (global.WebShell && WebShell.showingModal)) return;
            alt = false;
            e.preventDefault();
            fromFrame = true;
            global.focus();
            Ribbon.app.commands.run('ox.keytips');
        }, true);
        if (doc.defaultView) doc.defaultView.addEventListener('blur', function () { alt = false; });
        // Un clic en la página cierra los menús de la cinta y las notificaciones (el shell no lo ve: es otro documento)
        doc.addEventListener('pointerdown', function () {
            alt = false;
            if (!Ribbon.app) return;
            d.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
            if (d.querySelector('#notis_container.show')) top_screen.close_notis();
        }, true);
    }

    // ---------------------------------------------------------------- carga
    function start() {
        var nav = d.getElementById('nav_main');
        if (!nav || !(data.files || []).length) return;
        var host = d.createElement('div');
        host.id = 'ws_ribbon';
        nav.after(host);
        var fail = function (e) { host.remove(); d.body.classList.remove('ws-ribbon-loading', 'ws-ribbon'); console.warn('Cinta de opciones: ', e); };
        d.body.classList.add('ws-ribbon-loading');
        ['css/induxsoft.office.css', 'css/webshell.ribbon.css'].forEach(function (f) {
            var l = d.createElement('link');
            l.rel = 'stylesheet'; l.href = RES + f + VER;
            d.head.appendChild(l);
        });
        var s = d.createElement('script');
        s.src = RES + 'js/induxsoft.office.js' + VER;
        s.onload = function () { try { build(host); d.body.classList.remove('ws-ribbon-loading'); } catch (e) { fail(e); } };
        s.onerror = function () { fail('no se pudo cargar induxsoft.office.js'); };
        d.head.appendChild(s);
    }
    // Después de webshell.tabs.js, que engancha los botones de #nav_main en DOMContentLoaded
    if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', start); else start();
})(window);
