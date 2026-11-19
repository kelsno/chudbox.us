/* tv guide: add shows (channel 1-11, name, date, start, end), then export the guide as a pdf
   laid out like an old printed tv guide. shows are kept in this browser (localStorage).
   the pdf is made with the print dialog: choose "save as pdf" as the destination. */
(function () {
    var KEY = "chud.guide";
    var f = document.getElementById("f"), list = document.getElementById("ents"),
        msg = document.getElementById("msg"), pdf = document.getElementById("pdf"),
        clr = document.getElementById("clear"), out = document.getElementById("print");

    function el(tag, cls, text) {
        var n = document.createElement(tag);
        if (cls) n.className = cls;
        if (text != null) n.textContent = text;
        return n;
    }
    function log(m) { if (window.chudLog) window.chudLog(m); }
    function say(t) { msg.textContent = t; }

    function load() {
        try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) { return []; }
    }
    function save(a) {
        try { localStorage.setItem(KEY, JSON.stringify(a)); }
        catch (e) { say("could not save. this browser is blocking storage."); }
    }

    /* ---- populate channel dropdown from chud.channels ---- */
    function populateChannels() {
        var select = f.querySelector('select[name="ch"]') || f.querySelector('select');
        if (!select) return;
        select.textContent = "";

        try {
            var raw = localStorage.getItem("chud.channels");
            var data = raw ? JSON.parse(raw) : null;
            var channels = data && Array.isArray(data.channels) ? data.channels : [];

            if (channels.length > 0) {
                channels.sort(function (a, b) { return (+a.ch || 0) - (+b.ch || 0); }).forEach(function (c) {
                    var opt = document.createElement("option");
                    opt.value = c.ch;
                    opt.textContent = "channel " + c.ch + (c.name ? " \u2013 " + c.name : "");
                    select.appendChild(opt);
                });
                return;
            }
        } catch (e) {}

        /* fallback if no channels are set up yet */
        for (var i = 1; i <= 11; i++) {
            var opt = document.createElement("option");
            opt.value = i;
            opt.textContent = "channel " + i;
            select.appendChild(opt);
        }
    }

    function mins(v) { var p = v.split(":"); return +p[0] * 60 + +p[1]; }
    function fmt(m) {
        var h = Math.floor(m / 60), n = m % 60;
        return (h % 12 || 12) + (n ? ":" + ("0" + n).slice(-2) : "") + " " + (h < 12 ? "am" : "pm");
    }
    function dateOf(s) { var p = s.split("-"); return new Date(+p[0], p[1] - 1, +p[2]); }
    function shortDate(s) {
        return dateOf(s).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }).toLowerCase();
    }
    function order(a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : (a.s - b.s) || (a.ch - b.ch); }

    /* ---- the list on screen ---- */
    function render() {
        var a = load().sort(order);
        list.textContent = "";
        pdf.disabled = clr.disabled = !a.length;
        if (!a.length) { list.appendChild(el("p", "none", "no shows yet. add one to start your guide.")); return; }
        a.forEach(function (e) {
            var row = el("div", "ent"), x = el("button", "x", "x");
            row.setAttribute("role", "listitem");
            row.appendChild(el("span", "chn", "ch " + e.ch));
            row.appendChild(el("span", "sh", e.show));
            row.appendChild(el("span", "when", shortDate(e.date) + " \u00b7 " + fmt(e.s) + " \u2013 " + fmt(e.e)));
            x.type = "button";
            x.setAttribute("aria-label", "remove " + e.show);
            x.addEventListener("click", function () {
                save(load().filter(function (y) { return y.id !== e.id; }));
                log("removed \u201c" + e.show + "\u201d from tv guide");
                say("removed \u201c" + e.show + "\u201d.");
                render();
            });
            row.appendChild(x);
            list.appendChild(row);
        });
    }

    f.addEventListener("submit", function (ev) {
        ev.preventDefault();
        var d = new FormData(f), show = String(d.get("show")).trim(), ch = +d.get("ch"),
            date = d.get("date"), s = mins(d.get("start")), e = mins(d.get("end"));
        if (!show) return say("enter a show name.");
        if (e <= s) return say("the end time must be later than the start time.");
        var a = load(), clash = a.filter(function (x) { return x.ch === ch && x.date === date && s < x.e && e > x.s; })[0];
        if (clash) return say("channel " + ch + " already has \u201c" + clash.show + "\u201d at that time.");
        a.push({ id: Date.now(), ch: ch, show: show, date: date, s: s, e: e });
        save(a);
        log("added \u201c" + show + "\u201d to tv guide: channel " + ch + ", " + shortDate(date) + " " + fmt(s) + " \u2013 " + fmt(e));
        f.elements["show"].value = "";
        f.elements["show"].focus();
        say("added \u201c" + show + "\u201d.");
        render();
    });

    clr.addEventListener("click", function () {
        if (!confirm("remove every show from the guide?")) return;
        save([]);
        log("cleared tv guide");
        say("guide cleared.");
        render();
    });

    /* ---- the printable guide: old tv guide pages, 3 hours per page ----
       - shows snap to half-hour columns; an odd start time is added in brackets, e.g. "Weather (6:15)"
       - a show that started on an earlier page is marked "(Cont.)"
       - a show typed as "Movie: name" gets a bold "Movie:" like the print guide */
    var PARTS = [[0, "Late Night"], [360, "Morning"], [720, "Afternoon"], [1080, "Evening"]];
    var ROW = 15; // mm per channel row (keep in step with the stripe in style.css)

    function part(m) {
        var n = PARTS[0][1];
        PARTS.forEach(function (p) { if (m >= p[0]) n = p[1]; });
        return n;
    }
    function hm(m) { return (Math.floor(m / 60) % 12 || 12) + ":" + ("0" + (m % 60)).slice(-2); }

    function label(e, w0) {
        var box = el("div", "gn"), name = e.show, mv = /^movie:\s*/i.exec(name);
        if (mv) { box.appendChild(el("b", null, "Movie:")); name = " " + name.slice(mv[0].length); }
        box.appendChild(document.createTextNode(name + (e.s < w0 ? " (Cont.)" : e.s % 30 ? " (" + hm(e.s) + ")" : "")));
        return box;
    }

    function page(date, w0, es, n) {
        var w1 = w0 + 180, d = dateOf(date), odd = n % 2, chans = [], k;
        var pg = el("section", "pg " + (odd ? "odd" : "even")), box = el("div", "tvc"), head = el("div", "thead"),
            prime = el("div", "tprime"), g = el("div", "tg"), strip = el("div", "tstripe"), foot = el("div", "tfoot");

        head.appendChild(el("h2", "ttitle", d.toLocaleDateString("en-US", { weekday: "long" }) + " " + part(w0)));
        head.appendChild(el("p", "tdate", d.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })));

        var pa = Math.max(1200, w0), pb = Math.min(1380, w1); // prime time = 8 to 11 pm
        if (pa < pb) {
            var pl = el("div", "tpl", "Prime Time");
            pl.style.gridColumn = ((pa - w0) / 30 + 2) + " / " + ((pb - w0) / 30 + 2);
            prime.appendChild(pl);
        }

        es.forEach(function (e) { if (chans.indexOf(e.ch) < 0) chans.push(e.ch); });
        chans.sort(function (x, y) { return x - y; });
        g.style.gridTemplateRows = "7mm repeat(" + chans.length + ", " + ROW + "mm)";
        g.appendChild(el("div", "gh0"));
        for (k = 0; k < 6; k++) {
            var h = el("div", "gh", hm(w0 + k * 30));
            h.style.gridColumn = String(k + 2);
            g.appendChild(h);
        }

        chans.forEach(function (ch, i) {
            var r = String(i + 2), lab = el("div", "gc"), bg = el("div", "gr"), end = 0, cells = [];
            lab.appendChild(el("span", "gb", String(ch)));
            lab.style.gridRow = r; bg.style.gridRow = r;
            g.appendChild(lab); g.appendChild(bg);
            es.filter(function (e) { return e.ch === ch; }).sort(function (x, y) { return x.s - y.s; }).forEach(function (e) {
                var a = Math.max(Math.floor((e.s - w0) / 30), end),
                    b = Math.max(Math.ceil((Math.min(e.e, w1) - w0) / 30), a + 1);
                if (a > 5) return;
                b = Math.min(b, 6); end = b;
                cells.push({ e: e, a: a, b: b });
            });
            cells.forEach(function (p, j) {
                var nx = cells[j + 1], cell = el("div", "gs" + (p.b < 6 && !(nx && nx.a === p.b) ? " ge" : ""));
                cell.style.gridRow = r;
                cell.style.gridColumn = (p.a + 2) + " / " + (p.b + 2);
                cell.appendChild(label(p.e, w0));
                g.appendChild(cell);
            });
        });

        strip.style.height = chans.length * ROW + "mm";
        box.appendChild(head); box.appendChild(prime); box.appendChild(g); box.appendChild(strip);
        pg.appendChild(box);

        if (odd) {
            var rt = el("span");
            rt.appendChild(document.createTextNode("TV GUIDE "));
            rt.appendChild(el("b", null, String(n)));
            foot.appendChild(el("span", null, "CHUDBOX.US"));
            foot.appendChild(rt);
        } else {
            var lt = el("span");
            lt.appendChild(el("b", null, String(n)));
            lt.appendChild(document.createTextNode("/TV GUIDE"));
            foot.appendChild(lt);
            foot.appendChild(el("span", null, "CHUDBOX.US"));
        }
        pg.appendChild(foot);
        return pg;
    }

    function build(a) {
        var days = {}, n = 0;
        out.textContent = "";
        a.forEach(function (e) { (days[e.date] = days[e.date] || []).push(e); });
        Object.keys(days).sort().forEach(function (date) {
            for (var w = 0; w < 8; w++) {
                var w0 = w * 180, es = days[date].filter(function (e) { return e.s < w0 + 180 && e.e > w0; });
                if (es.length) out.appendChild(page(date, w0, es, ++n));
            }
        });
        return Object.keys(days).length;
    }

    pdf.addEventListener("click", function () {
        var a = load(), days, title = document.title;
        if (!a.length) return;
        days = build(a);
        log("made tv guide pdf: " + a.length + " show" + (a.length > 1 ? "s" : "") + " across " + days + " day" + (days > 1 ? "s" : ""));
        document.title = "TV GUIDE"; // becomes the suggested pdf file name
        window.addEventListener("afterprint", function r() {
            document.title = title;
            window.removeEventListener("afterprint", r);
        });
        window.print();
    });

    var t = new Date();
    f.elements["date"].value = t.getFullYear() + "-" + ("0" + (t.getMonth() + 1)).slice(-2) + "-" + ("0" + t.getDate()).slice(-2);
    populateChannels();
    render();
})();