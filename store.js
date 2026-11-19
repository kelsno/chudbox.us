/* shared saved data. everything lives in this browser (localStorage), one key per kind:
     chud.channels  { channels: [ { ch, name, type, icon, on } ] }        written by channels.js
     chud.sources   { sources:  [ { id, path, kind } ] }                  kind = "media" (shows and movies) or "ads"
     chud.media     { media:    [ { id, kind, title, episode, year, mins, source } ] }
                                kind = "show" or "movie", mins = runtime in minutes, source = a sources id
     chud.times     { times: { "3": [ { id, start, media } ], ... } }     start = minutes after midnight, media = a media id
   the uploads page should add its shows to chud.media, and the ads folder(s) are the sources with kind "ads". */
(function () {
    function get(name, field, fallback) {
        try {
            var c = JSON.parse(localStorage.getItem("chud." + name));
            return c && c[field] != null ? c[field] : fallback;
        } catch (e) { return fallback; }
    }
    function set(name, field, value) {
        var o = {};
        o[field] = value;
        try { localStorage.setItem("chud." + name, JSON.stringify(o)); return true; } catch (e) { return false; }
    }

    window.chudStore = {
        channels: function () {
            return get("channels", "channels", []).map(function (c, i) {
                return {
                    ch: +c.ch || i + 1,
                    name: String(c.name || ""),
                    type: String(c.type || ""),
                    icon: /^data:image\//.test(c.icon || "") ? c.icon : "",
                    on: c.on !== false
                };
            }).sort(function (a, b) { return a.ch - b.ch; });
        },
        sources: function () { return get("sources", "sources", []); },
        saveSources: function (a) { return set("sources", "sources", a); },
        media: function () { return get("media", "media", []); },
        saveMedia: function (a) { return set("media", "media", a); },
        times: function () { return get("times", "times", {}); },
        saveTimes: function (o) { return set("times", "times", o); },
        uid: function () { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
    };
})();
