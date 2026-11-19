/* channels: first-run setup, saved channels, on/off switches.
   everything is saved in this browser (localStorage "chud.channels") as
     { channels: [ { ch, name, type, icon, on }, ... ] }
   ch = the real channel number (1 to 11), type = the genre, icon = the uploaded picture
   (shrunk to fit and stored as a data url), on = the switch.
   with nothing saved yet (first run) the setup shows. once saved, the cards show and the
   setup can only be reopened with the folder tab on the side of the panel. */
(function () {
    var KEY = "chud.channels", MAX = 11, ICON_PX = 192, ICON_MAX_BYTES = 10 * 1024 * 1024;

    var GENRES = ["movies", "tv shows", "cartoons", "kids", "comedy", "drama", "news", "sports",
        "music", "documentary", "classic tv", "variety", "other"];

    /* ---- hardware hook ----
       called every time a channel is switched. n = channel number, on = true or false.
       return a promise: if it rejects, the switch snaps back and nothing is saved.
       replace the body when the real hardware is ready, for example on the pi:
         return fetch("/api/channel", { method: "POST", headers: { "Content-Type": "application/json" },
                                        body: JSON.stringify({ ch: n, on: on }) })
           .then(function (r) { if (!r.ok) throw new Error("hardware said no"); });  */
    function hardware(n, on) {
        return Promise.resolve();
    }

    function $(id) { return document.getElementById(id); }
    function el(tag, cls, text) {
        var n = document.createElement(tag);
        if (cls) n.className = cls;
        if (text != null) n.textContent = text;
        return n;
    }
    function opt(value, text) {
        var o = document.createElement("option");
        o.value = value;
        o.textContent = text;
        return o;
    }
    function log(m) { if (window.chudLog) window.chudLog(m); }

    function load() {
        try {
            var c = JSON.parse(localStorage.getItem(KEY));
            if (!c || !Array.isArray(c.channels) || !c.channels.length) return null;
            c.channels = c.channels.map(function (x, i) {
                return {
                    ch: +x.ch || i + 1,
                    name: String(x.name || ""),
                    type: String(x.type || ""),
                    icon: /^data:image\//.test(x.icon || "") ? x.icon : "",
                    on: x.on !== false
                };
            }).sort(function (a, b) { return a.ch - b.ch; });
            return c;
        } catch (e) { return null; }
    }
    function save(c) {
        try { localStorage.setItem(KEY, JSON.stringify({ channels: c.channels })); return true; } catch (e) { return false; }
    }
    function find(cfg, ch) {
        for (var i = 0; i < cfg.channels.length; i++) if (cfg.channels[i].ch === ch) return cfg.channels[i];
        return null;
    }

    var view = $("view"), grid = $("grid"), tab = $("tab"), form = $("setup"), numsBox = $("nums"),
        picksBox = $("picks"), pickl = $("pickl"), rowsBox = $("rows"), smsg = $("smsg"), cancel = $("cancel");
    var countBoxes = [], pickBoxes = [], rowsMap = {}, seed = {}, count = 0;
    var hint = el("p", "hint", "pick your channels above.");
    rowsBox.appendChild(hint);

    /* ---------- the channel cards ---------- */
    function paint(btn, on) {
        btn.className = "st " + (on ? "on" : "off");
        btn.textContent = on ? "on" : "off";
        btn.setAttribute("aria-checked", String(on));
    }

    function toggle(ch, btn) {
        var cfg = load(), c = cfg && find(cfg, ch);
        if (!c) return;
        var name = c.name, want = !c.on;
        btn.disabled = true;
        Promise.resolve().then(function () { return hardware(ch, want); }).then(function () {
            var fresh = load(), f = fresh && find(fresh, ch);
            if (f) { f.on = want; save(fresh); }
            paint(btn, want);
            log("channel " + ch + " (" + name + ") switched " + (want ? "on" : "off"));
        }, function () {
            log("could not switch channel " + ch + " (" + name + ") " + (want ? "on" : "off"));
        }).then(function () { btn.disabled = false; });
    }

    function card(c) {
        var art = el("article", "ch"), box = el("div", "card"), nm = el("p", "nm"), btn = el("button"),
            ic = el("div", "ic");
        nm.appendChild(el("span", null, c.name));
        if (c.icon) {
            var img = el("img");
            img.src = c.icon;
            img.alt = "";
            ic.appendChild(img);
        }
        btn.type = "button";
        btn.setAttribute("role", "switch");
        btn.setAttribute("aria-label", "channel " + c.ch);
        paint(btn, c.on);
        btn.addEventListener("click", function () { toggle(c.ch, btn); });
        box.appendChild(nm);
        box.appendChild(el("p", "ty", c.type));
        box.appendChild(ic);
        box.appendChild(btn);
        art.appendChild(el("h2", "d", "channel " + c.ch));
        art.appendChild(box);
        return art;
    }

    function showView(cfg) {
        var r = Math.ceil(cfg.channels.length / 4);
        grid.textContent = "";
        cfg.channels.forEach(function (c) { grid.appendChild(card(c)); });
        // one or two rows fit the panel exactly, so no scrollbar then
        grid.style.height = r <= 2 ? "57.24cqw" : "";
        grid.style.overflow = r <= 2 ? "hidden" : "";
        form.hidden = true;
        view.hidden = false;
        tab.hidden = false;
        view.scrollTop = 0;
    }

    /* ---------- icon upload: shrink the picture so it stays small ---------- */
    function shrink(file, done) {
        if (!/^image\//.test(file.type)) return done("that file is not an image.");
        if (file.size > ICON_MAX_BYTES) return done("that image is too big (10 MB at most).");
        var url = URL.createObjectURL(file), img = new Image();
        img.onload = function () {
            var w = img.naturalWidth || ICON_PX, h = img.naturalHeight || ICON_PX,
                s = Math.min(1, ICON_PX / Math.max(w, h)), cv = document.createElement("canvas");
            cv.width = Math.max(1, Math.round(w * s));
            cv.height = Math.max(1, Math.round(h * s));
            cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
            URL.revokeObjectURL(url);
            done(null, cv.toDataURL("image/png"));
        };
        img.onerror = function () { URL.revokeObjectURL(url); done("could not read that image."); };
        img.src = url;
    }

    /* ---------- the setup ---------- */
    function buildRow(ch, c) {
        var row = el("div", "row"), name = el("input"), type = el("select"), ics = el("div", "ics"),
            up = el("label", "up"), file = el("input"), pv = el("span", "pv"), rm = el("button", "xi", "x"),
            icon = c.icon || "";
        name.type = "text";
        name.required = true;
        name.maxLength = 16;
        name.placeholder = "name";
        name.value = c.name || "";
        name.setAttribute("aria-label", "channel " + ch + " name");
        GENRES.forEach(function (g) { type.appendChild(opt(g, g)); });
        if (c.type && GENRES.indexOf(c.type) < 0) type.appendChild(opt(c.type, c.type)); // keep an older value
        type.value = c.type || GENRES[0];
        type.setAttribute("aria-label", "channel " + ch + " genre");

        file.type = "file";
        file.accept = "image/*";
        file.setAttribute("aria-label", "channel " + ch + " icon picture");
        up.appendChild(file);
        up.appendChild(el("span", null, "choose image"));
        rm.type = "button";
        rm.setAttribute("aria-label", "remove channel " + ch + " icon");

        function preview() {
            pv.textContent = "";
            if (icon) {
                var img = el("img");
                img.src = icon;
                img.alt = "";
                pv.appendChild(img);
            }
            rm.hidden = !icon;
        }
        file.addEventListener("change", function () {
            var f = file.files && file.files[0];
            if (!f) return;
            shrink(f, function (err, url) {
                if (err) { smsg.textContent = err; } else { icon = url; smsg.textContent = ""; preview(); }
                file.value = "";
            });
        });
        rm.addEventListener("click", function () { icon = ""; preview(); });
        preview();

        ics.appendChild(up);
        ics.appendChild(pv);
        ics.appendChild(rm);
        row.appendChild(el("span", "rl", "channel " + ch));
        row.appendChild(name);
        row.appendChild(type);
        row.appendChild(ics);
        row.get = function () { return { ch: ch, name: name.value.trim(), type: type.value, icon: icon }; };
        return row;
    }

    function picked() {
        return pickBoxes.filter(function (b) { return b.checked; }).map(function (b) { return +b.value; });
    }

    function syncRows(p) {
        Object.keys(rowsMap).forEach(function (k) {
            if (p.indexOf(+k) < 0) { rowsBox.removeChild(rowsMap[k]); delete rowsMap[k]; }
        });
        p.forEach(function (ch) {
            if (!rowsMap[ch]) rowsMap[ch] = buildRow(ch, seed[ch] || {});
            rowsBox.appendChild(rowsMap[ch]); // appended in order, so rows stay sorted by channel
        });
        hint.hidden = p.length > 0;
    }

    function syncPicks() {
        var p = picked();
        pickBoxes.forEach(function (b) { b.disabled = !count || (!b.checked && p.length >= count); });
        pickl.textContent = !count ? "which channels? pick how many above first"
            : p.length < count ? "which channels? pick " + (count - p.length) + " more"
                : "which channels? " + count + " picked";
        syncRows(p);
    }

    function onCount(ev) {
        count = +ev.target.value;
        var p = picked();
        for (var i = p.length - 1; i >= count; i--) pickBoxes[p[i] - 1].checked = false; // drop the highest extras
        syncPicks();
    }

    for (var k = 1; k <= MAX; k++) {
        var lc = el("label"), rc = el("input"), lp = el("label"), cb = el("input");
        rc.type = "radio";
        rc.name = "count";
        rc.value = String(k);
        rc.required = true;
        rc.addEventListener("change", onCount);
        lc.appendChild(rc);
        lc.appendChild(el("span", null, String(k)));
        numsBox.appendChild(lc);
        countBoxes.push(rc);

        cb.type = "checkbox";
        cb.value = String(k);
        cb.addEventListener("change", syncPicks);
        lp.appendChild(cb);
        lp.appendChild(el("span", null, String(k)));
        picksBox.appendChild(lp);
        pickBoxes.push(cb);
    }

    function openSetup(cfg) {
        Object.keys(rowsMap).forEach(function (key) { rowsBox.removeChild(rowsMap[key]); });
        rowsMap = {};
        seed = {};
        count = cfg ? cfg.channels.length : 0;
        if (cfg) cfg.channels.forEach(function (c) { seed[c.ch] = c; });
        countBoxes.forEach(function (rd) { rd.checked = count > 0 && +rd.value === count; });
        pickBoxes.forEach(function (b) { b.checked = !!seed[+b.value]; });
        syncPicks();
        cancel.hidden = !cfg; // only leave without saving when there is already a saved setup
        smsg.textContent = "";
        view.hidden = true;
        tab.hidden = true;
        form.hidden = false;
    }

    form.addEventListener("submit", function (ev) {
        ev.preventDefault();
        var p = picked();
        if (!count) { smsg.textContent = "pick how many channels first."; return; }
        if (p.length !== count) {
            smsg.textContent = "pick " + count + " channel" + (count > 1 ? "s" : "") + " (" + p.length + " picked).";
            return;
        }
        var old = load(), list = p.map(function (ch) {
            var c = rowsMap[ch].get(), before = old && find(old, ch);
            c.on = before ? before.on : true; // keep the switch of a channel that already existed
            return c;
        });
        if (list.some(function (c) { return !c.name; })) { smsg.textContent = "every channel needs a name."; return; }
        var cfg = { channels: list };
        if (!save(cfg)) { smsg.textContent = "could not save. the browser is blocking storage or is out of room."; return; }
        log((old ? "changed the channel setup: channels " : "channel setup finished: channels ") + p.join(", "));
        showView(cfg);
    });

    tab.addEventListener("click", function () { openSetup(load()); });
    cancel.addEventListener("click", function () { var c = load(); if (c) showView(c); });

    var saved = load();
    if (saved) showView(saved); else openSetup(null);
})();
