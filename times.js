/* times: pick a channel, then set its daily timetable.
   - the channels come from the channels page, the media pool and ad folders from the sources page
     (saved data is described in store.js)
   - the timetable repeats every day: each programme starts on a half hour and takes a whole number of
     half hours. the time the show does not use is filled with ad breaks, like on real tv.
   - ad rule: standard broadcast slots (30-min blocks get ~22 min show + 8 min ads, 60-min blocks get ~48 min show + 12 min ads).
     ad breaks are spread through the show, one roughly every 11 min for shows and 15 min for movies. */
(function () {
    var S = window.chudStore, STEP = 30, DAY = 1440, GAP = { show: 11, movie: 15 };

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

    /* ---------- time and ad planning ---------- */
    function pad(n) { return ("0" + n).slice(-2); }
    function h12(h) { return h % 12 || 12; }
    function clock(m) { m = m % DAY; var h = Math.floor(m / 60); return h12(h) + ":" + pad(m % 60) + " " + (h < 12 ? "am" : "pm"); }
    function hms(s) {
        s = s % 86400;
        var h = Math.floor(s / 3600);
        return h12(h) + ":" + pad(Math.floor(s % 3600 / 60)) + ":" + pad(s % 60) + " " + (h < 12 ? "am" : "pm");
    }
    function mmss(s) { return Math.floor(s / 60) + ":" + pad(s % 60); }
    function rowLabel(m) { var h = Math.floor(m / 60); return m % 60 ? ":30" : h12(h) + " " + (h < 12 ? "am" : "pm"); }
    function plural(n, word) { return n + " " + word + (n === 1 ? "" : "s"); }

    function plan(m) {
        var totalMins = m.mins;
        var slot = Math.ceil(totalMins / 30) * 30;
        if (slot < 30) slot = 30;

        // 1990s broadcast TV standard ratios: 30-min block = ~22 min show + 8 min ads; 60-min block = ~48 min show + 12 min ads
        var ads, run;
        if (slot === 30) {
            ads = 8;
            run = 22;
        } else if (slot === 60) {
            ads = 12;
            run = 48;
        } else {
            ads = Math.round(slot * 0.2);
            run = slot - ads;
        }

        var n = Math.max(1, Math.round(run / GAP[m.kind === "movie" ? "movie" : "show"])),
            each = Math.floor(ads * 60 / n), total = run * 60, segs = [], i;
        for (i = 1; i <= n; i++) {
            segs.push({ type: "show", part: i, sec: Math.round(total * i / n) - Math.round(total * (i - 1) / n) });
            segs.push({ type: "ads", sec: i === n ? ads * 60 - each * (n - 1) : each });
        }
        return { run: run, slot: slot, ads: ads, breaks: n, segs: segs };
    }

    /* ---------- state ---------- */
    var channels, media, times, sources, cur = null, sel = null, draft = null;

    var pick = $("pick"), cards = $("cards"), nochan = $("nochan"), day = $("day"), dh = $("dh"),
        dtag = $("dtag"), tt = $("tt"), ttg = $("ttg"), side = $("side"), back = $("back");

    function reload() {
        channels = S.channels();
        media = S.media();
        times = S.times();
        sources = S.sources();
    }
    function byId(list, id) {
        for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
        return null;
    }
    function chan(n) {
        for (var i = 0; i < channels.length; i++) if (channels[i].ch === n) return channels[i];
        return null;
    }
    function mlabel(m) { return m.kind === "movie" ? m.title + " (" + m.year + ")" : m.title + " \u2013 " + m.episode + " (" + m.year + ")"; }

    /* programmes of the current channel, with their media and ad plan, in time order */
    function items(ch) {
        return (times[ch == null ? cur : ch] || []).map(function (t) {
            var m = byId(media, t.media);
            return m ? { t: t, m: m, p: plan(m) } : null;
        }).filter(Boolean).sort(function (a, b) { return a.t.start - b.t.start; });
    }

    /* why a programme cannot go here (empty text = it fits) */
    function clash(start, slot, ignoreId) {
        if (start + slot > DAY) return "that runs past midnight. start it earlier.";
        var o = items().filter(function (i) {
            return i.t.id !== ignoreId && start < i.t.start + i.p.slot && start + slot > i.t.start;
        })[0];
        return o ? "that overlaps " + o.m.title + " (" + clock(o.t.start) + ")." : "";
    }

    /* ---------- step 1: the channels ---------- */
    function card(c) {
        var n = items(c.ch).length, art = el("article", "ch"), a = el("a", "card"), nm = el("p", "nm"), ic = el("div", "ic");
        a.href = "#channel-" + c.ch;
        a.setAttribute("aria-label", "set times for channel " + c.ch + ", " + c.name);
        nm.appendChild(el("span", null, c.name));
        if (c.icon) {
            var img = el("img");
            img.src = c.icon;
            img.alt = "";
            ic.appendChild(img);
        }
        a.appendChild(nm);
        a.appendChild(el("p", "ty", c.type));
        a.appendChild(ic);
        a.appendChild(el("p", "st", n ? plural(n, "show") : "no shows"));
        art.appendChild(el("h2", "d", "channel " + c.ch));
        art.appendChild(a);
        return art;
    }

    function showPick() {
        cur = null; sel = null; draft = null;
        day.hidden = true;
        back.setAttribute("href", "index.html");
        if (!channels.length) { pick.hidden = true; nochan.hidden = false; return; }
        nochan.hidden = true;
        pick.hidden = false;
        cards.textContent = "";
        channels.forEach(function (c) { cards.appendChild(card(c)); });
        var r = Math.ceil(channels.length / 4);
        cards.style.height = r <= 2 ? "57.24cqw" : "";
        cards.style.overflow = r <= 2 ? "hidden" : "";
    }

    /* ---------- step 2: one channel's timetable ---------- */
    function showDay(c) {
        cur = c.ch; sel = null; draft = null;
        pick.hidden = true;
        nochan.hidden = true;
        day.hidden = false;
        back.setAttribute("href", "#"); // back to the channels
        dh.textContent = "channel " + c.ch;
        dtag.textContent = c.name + (c.type ? " \u00b7 " + c.type : "");
        drawTable();
        drawSide();
        var first = items()[0], per = ttg.scrollHeight / 48 || 0;
        tt.scrollTop = Math.max(0, (first ? first.t.start : 18 * 60) / STEP - 1) * per;
    }

    function drawTable() {
        var its = items(), covered = {}, i;
        ttg.textContent = "";
        its.forEach(function (x) {
            for (var s = x.t.start; s < x.t.start + x.p.slot; s += STEP) covered[s] = true;
        });
        for (i = 0; i < 48; i++) {
            (function (m0) {
                var hr = m0 % 60 === 0, tm = el("div", "tm" + (hr ? " hr" : ""), rowLabel(m0));
                tm.style.gridRow = String(m0 / STEP + 1);
                ttg.appendChild(tm);
                if (covered[m0]) return;
                var sl = el("button", "sl" + (hr ? " hr" : ""), "+ set a show");
                sl.type = "button";
                sl.setAttribute("aria-label", "set a show at " + clock(m0));
                sl.style.gridRow = String(m0 / STEP + 1);
                sl.addEventListener("click", function () { openSet(m0, null); });
                ttg.appendChild(sl);
            })(i * STEP);
        }
        its.forEach(function (x) {
            var b = el("button", "pb" + (sel === x.t.id ? " on" : "")), l1 = el("div", "l1");
            b.type = "button";
            b.style.gridRow = (x.t.start / STEP + 1) + " / span " + (x.p.slot / STEP);
            l1.appendChild(el("span", null, x.m.title));
            l1.appendChild(el("span", null, "+" + x.p.ads + " min ads"));
            b.appendChild(l1);
            b.appendChild(el("div", "l2", (x.m.kind === "movie" ? "movie" : x.m.episode) + " (" + x.m.year + ")"));
            b.addEventListener("click", function () { sel = x.t.id; draft = null; drawTable(); drawSide(); });
            ttg.appendChild(b);
        });
    }

    function openSet(start, editId) {
        sel = editId;
        draft = { start: start, edit: editId };
        drawTable();
        drawSide();
    }

    /* ---------- the side panel ---------- */
    function adsNote() {
        var a = sources.filter(function (s) { return s.kind === "ads"; }), p = el("p", "note");
        if (a.length) {
            p.textContent = "ad breaks will play from: " + a.map(function (s) { return s.path; }).join(", ") + ".";
        } else {
            var l = el("a", null, "sources page");
            l.href = "sources.html";
            p.appendChild(document.createTextNode("no ads folder yet. add one on the "));
            p.appendChild(l);
            p.appendChild(document.createTextNode(". the breaks are still planned, they just stay empty."));
        }
        return p;
    }

    function button(text, fn, type) {
        var b = el("button", null, text);
        b.type = type || "button";
        if (fn) b.addEventListener("click", fn);
        return b;
    }

    function drawSide() {
        side.textContent = "";
        if (draft) return setForm();
        var x = sel && items().filter(function (i) { return i.t.id === sel; })[0];
        if (x) return details(x);
        side.appendChild(el("h3", null, "daily timetable"));
        side.appendChild(el("p", "note", "this schedule repeats every day. click an open time to set a show or movie, or click a show to see its ad breaks."));
        side.appendChild(adsNote());
    }

    function details(x) {
        var m = x.m, p = x.p, t = x.t, ul = el("ul", "run"), at = t.start * 60, acts = el("div", "acts2");
        side.appendChild(el("h3", null, m.title));
        side.appendChild(el("p", "note", (m.kind === "movie" ? "movie" : m.episode) + " \u00b7 " + m.year));
        side.appendChild(el("p", "note", clock(t.start) + " \u2013 " + clock(t.start + p.slot) + ": " + p.run + " min " +
            (m.kind === "movie" ? "movie" : "show") + " + " + p.ads + " min of ads in " + plural(p.breaks, "break") + "."));
        p.segs.forEach(function (s) {
            var li = el("li", s.type === "ads" ? "ad" : "");
            li.appendChild(el("span", null, hms(at)));
            li.appendChild(el("span", null, s.type === "ads" ? "ads" : "part " + s.part));
            li.appendChild(el("span", null, mmss(s.sec)));
            at += s.sec;
            ul.appendChild(li);
        });
        side.appendChild(ul);
        side.appendChild(adsNote());
        acts.appendChild(button("change", function () { openSet(t.start, t.id); }));
        acts.appendChild(button("remove", function () { removeProgramme(x); }));
        side.appendChild(acts);
    }

    function removeProgramme(x) {
        times[cur] = (times[cur] || []).filter(function (t) { return t.id !== x.t.id; });
        S.saveTimes(times);
        log("channel " + cur + ": removed \u201c" + x.m.title + "\u201d from " + clock(x.t.start));
        sel = null;
        drawTable();
        drawSide();
    }

    function setForm() {
        var edit = draft.edit && items().filter(function (i) { return i.t.id === draft.edit; })[0],
            f = el("form"), when = el("select"), pickm = el("select"), kind = el("select"), src = el("select"),
            title = el("input"), ep = el("input"), year = el("input"), mins = el("input"),
            newm = el("div", "newm"), note = el("p", "note"), msg = el("p", "msg"), acts = el("div", "acts2"),
            ms = sources.filter(function (s) { return s.kind === "media"; }), m, epl;

        function fld(text, ctl) {
            var l = el("label");
            l.appendChild(document.createTextNode(text));
            l.appendChild(ctl);
            return l;
        }

        side.appendChild(el("h3", null, edit ? "change this show" : "set a show"));

        for (m = 0; m < DAY; m += STEP) when.appendChild(opt(String(m), clock(m)));
        when.value = String(draft.start);

        pickm.appendChild(opt("", "choose a show or movie..."));
        var gs = el("optgroup"), gm = el("optgroup");
        gs.label = "shows";
        gm.label = "movies";
        media.slice().sort(function (a, b) { return (a.title + a.episode).localeCompare(b.title + b.episode); }).forEach(function (x) {
            (x.kind === "movie" ? gm : gs).appendChild(opt(x.id, mlabel(x)));
        });
        if (gs.children.length) pickm.appendChild(gs);
        if (gm.children.length) pickm.appendChild(gm);
        pickm.appendChild(opt("new", "+ add new media..."));
        pickm.value = edit ? edit.m.id : media.length ? "" : "new";

        kind.appendChild(opt("show", "show"));
        kind.appendChild(opt("movie", "movie"));
        if (ms.length) ms.forEach(function (s) { src.appendChild(opt(s.id, s.path)); });
        else src.appendChild(opt("", "no sources yet"));
        title.maxLength = 40; title.placeholder = "title";
        ep.maxLength = 40; ep.placeholder = "episode name";
        year.type = "number"; year.min = "1900"; year.max = "2100"; year.placeholder = "year";
        mins.type = "number"; mins.min = "1"; mins.max = "600"; mins.placeholder = "minutes";
        epl = fld("episode", ep);

        var c1 = el("div", "cols"), c2 = el("div", "cols"), c3 = el("div", "cols");
        c1.appendChild(fld("type", kind)); c1.appendChild(fld("source folder", src));
        c2.appendChild(fld("title", title)); c2.appendChild(epl);
        c3.appendChild(fld("year", year)); c3.appendChild(fld("runtime (min)", mins));
        newm.appendChild(c1); newm.appendChild(c2); newm.appendChild(c3);
        if (!ms.length) {
            var nl = el("a", null, "sources page");
            nl.href = "sources.html";
            var np = el("p", "note");
            np.appendChild(document.createTextNode("add a folder for your shows and movies on the "));
            np.appendChild(nl);
            np.appendChild(document.createTextNode(" first."));
            newm.appendChild(np);
        }

        /* the media being set: a saved one, or the new one as far as it is filled in */
        function candidate() {
            if (pickm.value === "new") {
                var n = Math.round(+mins.value);
                return n >= 1 ? { kind: kind.value, mins: n } : null;
            }
            return byId(media, pickm.value);
        }
        function refresh() {
            newm.hidden = pickm.value !== "new";
            epl.hidden = kind.value === "movie";
            var c = candidate(), st = +when.value;
            if (!c) { note.textContent = "pick media to see how long it runs and how much ad time it needs."; return; }
            var p = plan(c), bad = clash(st, p.slot, draft.edit);
            note.textContent = clock(st) + " \u2013 " + clock(st + p.slot) + ": " + p.run + " min show + " + p.ads +
                " min of ads (" + plural(p.breaks, "break") + ")." + (bad ? " " + bad : "");
        }
        [when, pickm, kind, title, mins].forEach(function (c) {
            c.addEventListener("change", refresh);
            c.addEventListener("input", refresh);
        });

        f.addEventListener("submit", function (ev) {
            ev.preventDefault();
            var st = +when.value, fresh = false, x;
            if (!pickm.value) { msg.textContent = "choose a show or movie, or add a new one."; return; }
            if (pickm.value === "new") {
                var t = title.value.trim(), e = ep.value.trim(), y = Math.round(+year.value), n = Math.round(+mins.value);
                if (!ms.length) { msg.textContent = "add a folder for your shows and movies on the sources page first."; return; }
                if (!t) { msg.textContent = "enter a title."; return; }
                if (kind.value === "show" && !e) { msg.textContent = "enter the episode name."; return; }
                if (!(y >= 1900 && y <= 2100)) { msg.textContent = "enter a year between 1900 and 2100."; return; }
                if (!(n >= 1 && n <= 600)) { msg.textContent = "enter the runtime in minutes (1 to 600)."; return; }
                // Create media object with raw minutes; plan() will compute broadcast show/ad split
                x = { id: S.uid(), kind: kind.value, title: t, episode: kind.value === "movie" ? "" : e, year: y, mins: n, source: src.value };
                fresh = true;
            } else {
                x = byId(media, pickm.value);
            }
            var p = plan(x), bad = clash(st, p.slot, draft.edit);
            if (bad) { msg.textContent = bad; return; }
            if (fresh) {
                media.push(x);
                if (!S.saveMedia(media)) { msg.textContent = "could not save. this browser is blocking storage."; return; }
                log("added media: " + mlabel(x) + ", " + x.mins + " min");
            }
            var list = (times[cur] || []).slice(), id = draft.edit;
            if (id) {
                list.forEach(function (z) { if (z.id === id) { z.start = st; z.media = x.id; } });
            } else {
                id = S.uid();
                list.push({ id: id, start: st, media: x.id });
            }
            times[cur] = list;
            if (!S.saveTimes(times)) { msg.textContent = "could not save. this browser is blocking storage."; return; }
            log("channel " + cur + ": " + (draft.edit ? "changed" : "scheduled") + " \u201c" + x.title + "\u201d at " +
                clock(st) + " (" + p.run + " min show + " + p.ads + " min of ads)");
            sel = id;
            draft = null;
            drawTable();
            drawSide();
        });

        acts.appendChild(button(edit ? "save" : "set", null, "submit"));
        acts.appendChild(button("cancel", function () { draft = null; drawTable(); drawSide(); }));

        f.appendChild(fld("starts at", when));
        f.appendChild(fld("media", pickm));
        f.appendChild(newm);
        f.appendChild(note);
        f.appendChild(msg);
        f.appendChild(acts);
        side.appendChild(f);
        refresh();
    }

    /* ---------- which screen ---------- */
    function route() {
        reload();
        var m = /^#channel-(\d+)$/.exec(location.hash), c = m && chan(+m[1]);
        if (c) showDay(c); else showPick();
    }

    window.addEventListener("hashchange", route);
    route();
})();