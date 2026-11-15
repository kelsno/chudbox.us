/* shared event log: any page can call chudLog("message"); the dashboard shows the list.
   entries are kept in this browser (localStorage), newest first, last 200 only. */
(function () {
    var KEY = "chud.log";

    function read() {
        try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) { return []; }
    }

    window.chudLog = function (msg) {
        var a = read();
        a.push([Date.now(), msg]);
        try { localStorage.setItem(KEY, JSON.stringify(a.slice(-200))); } catch (e) {}
    };

    var box = document.querySelector(".logs");
    if (!box) {
        window.chudLog("opened " + document.title.replace(/^project chud - /, ""));
        return;
    }

    function render() {
        var a = read().reverse();
        box.textContent = "";
        if (!a.length) { box.textContent = "nothing has happened yet."; return; }
        a.forEach(function (e) {
            var d = new Date(e[0]), p = document.createElement("p"), t = document.createElement("time");
            t.dateTime = d.toISOString();
            t.textContent = d.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).toLowerCase();
            p.appendChild(t);
            p.appendChild(document.createTextNode(" " + e[1]));
            box.appendChild(p);
        });
    }

    render();
    window.addEventListener("storage", render); // updates when another tab logs something
})();
