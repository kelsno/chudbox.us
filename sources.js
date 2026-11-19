/* sources: the folders the station reads from.
   "shows & movies" folders feed the media pool on the times page,
   "ads" folders are where the ad breaks will come from (picking the actual ads comes later).
   saved in this browser (see store.js). */
(function () {
    var S = window.chudStore, KINDS = { media: "shows & movies", ads: "ads" };
    var list = document.getElementById("list"), hint = document.getElementById("hint"),
        form = document.getElementById("add"), path = document.getElementById("path"),
        kind = document.getElementById("kind"), msg = document.getElementById("amsg"),
        cancel = document.getElementById("acancel");

    function el(tag, cls, text) {
        var n = document.createElement(tag);
        if (cls) n.className = cls;
        if (text != null) n.textContent = text;
        return n;
    }
    function log(m) { if (window.chudLog) window.chudLog(m); }

    function render() {
        var a = S.sources(), media = S.media(), openNow = !form.hidden;
        list.textContent = "";
        a.forEach(function (src) {
            var li = el("li"), row = el("div", "srow"), rm = el("button", "sq"),
                n = media.filter(function (m) { return m.source === src.id; }).length;
            row.appendChild(el("span", "sp", src.path));
            row.appendChild(el("span", "tag", (KINDS[src.kind] || src.kind) + (src.kind === "media" ? " \u00b7 " + n + " item" + (n === 1 ? "" : "s") : "")));
            rm.type = "button";
            rm.title = "remove this source";
            rm.setAttribute("aria-label", "remove " + src.path);
            rm.addEventListener("click", function () {
                if (!confirm("remove " + src.path + " from your sources?")) return;
                S.saveSources(S.sources().filter(function (x) { return x.id !== src.id; }));
                log("removed source " + src.path + " (" + (KINDS[src.kind] || src.kind) + ")");
                msg.textContent = "";
                render();
            });
            row.appendChild(rm);
            li.appendChild(row);
            list.appendChild(li);
        });

        var li = el("li"), add = el("button", "srow add", "select a new source");
        add.type = "button";
        add.setAttribute("aria-expanded", String(openNow));
        add.addEventListener("click", function () {
            form.hidden = !form.hidden;
            add.setAttribute("aria-expanded", String(!form.hidden));
            msg.textContent = "";
            if (!form.hidden) path.focus();
        });
        li.appendChild(add);
        list.appendChild(li);

        var hasMedia = a.some(function (s) { return s.kind === "media"; }),
            hasAds = a.some(function (s) { return s.kind === "ads"; });
        hint.textContent = !a.length ? "add a folder with your shows and movies, and a folder with your ads. the times page uses both."
            : !hasMedia ? "no shows and movies folder yet."
                : !hasAds ? "no ads folder yet. ad breaks on the times page stay empty until you add one."
                    : "";
    }

    form.addEventListener("submit", function (ev) {
        ev.preventDefault();
        var p = path.value.trim(), k = kind.value, a = S.sources();
        if (!p) { msg.textContent = "enter a folder path."; return; }
        if (a.some(function (s) { return s.path === p && s.kind === k; })) { msg.textContent = "that folder is already listed for " + KINDS[k] + "."; return; }
        a.push({ id: S.uid(), path: p, kind: k });
        if (!S.saveSources(a)) { msg.textContent = "could not save. this browser is blocking storage."; return; }
        log("added source " + p + " (" + KINDS[k] + ")");
        path.value = "";
        form.hidden = true;
        msg.textContent = "added " + p + ".";
        render();
    });

    cancel.addEventListener("click", function () {
        form.hidden = true;
        msg.textContent = "";
        render();
    });

    render();
})();
