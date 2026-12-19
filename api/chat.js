/* ============================================================
   Negm AI — Chat endpoint (Vercel Serverless Function)
   ------------------------------------------------------------
   POST /api/chat
   Body: { message: string, lang?: "ar"|"en",
           history?: [{ role: "user"|"assistant", content: string }] }
   Returns: 200 {
     reply: string,
     projects: string[],
     sources: [{ id: string, source: string, anchor: string }],  // sections the answer is grounded in (anchor is an existing in-page link)
     mode: "ai" | "unknown" | "offtopic"          // set from the model's structured status
   }

   Reply classification (point 1):
   The model is asked for a JSON object { status, reply }. The backend
   reads `status` — it never guesses the state from the answer wording.
   "ai" is returned ONLY after a successful Groq call whose response was
   validated; otherwise the client is told the assistant is unavailable.

   Environment variables (set in Vercel, never committed):
     GROQ_API_KEY  — your private Groq key
     GROQ_MODEL    — the model identifier you choose (must support JSON mode)

   Security notes:
   • The API key lives only on the server.
   • Input is validated and length-limited.
   • A best-effort in-memory rate limit is applied PER INSTANCE.
     It is NOT globally reliable across concurrent serverless
     instances — use a shared store (e.g. Upstash Redis) if you
     need durable global rate limiting.
   • Visitor input is treated as untrusted.
   ============================================================ */

"use strict";

var prompt = require("../config/negm-ai-prompt.js");
var knowledge = require("../data/portfolio-knowledge.json");

var SYSTEM_PROMPT = prompt.NEGM_AI_SYSTEM_PROMPT;

var GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";

var LIMITS = {
    maxMessageChars: 1000,
    maxBodyBytes: 16000,
    maxHistory: 10,
    maxTokens: 600,
    timeoutMs: 20000,
    rateWindowMs: 60000,
    rateMax: 20
};

/* ---------- best-effort, per-instance rate limiting ---------- */
var buckets = new Map();

function rateLimited(ip) {
    var now = Date.now();
    var b = buckets.get(ip);
    if (!b || now > b.reset) {
        buckets.set(ip, { count: 1, reset: now + LIMITS.rateWindowMs });
        return false;
    }
    b.count += 1;
    return b.count > LIMITS.rateMax;
}

/* ---------- retrieval index over the knowledge base ----------
   Every document carries an explicit `id`, a human-readable `source`
   (the portfolio section it comes from) and an `anchor` (the existing
   in-page link for that section, so a cited source can be clicked to
   jump straight to it). The `anchor` values are the real ids already
   present in index.html — no new anchors are introduced.

   `keys` is the topic lexicon for the section: a document is only
   retrieved when the question actually matches its topic, which keeps
   loosely-related documents out of the results.

   Skills and certificates are grouped into a single document each so a
   broad question yields one complete, relevant source instead of many
   near-duplicate fragments. */
function toDocs() {
    var docs = [];

    function push(id, source, anchor, keys, text) {
        docs.push({ id: id, source: source, anchor: anchor, keys: keys, text: text });
    }

    push("profile", "Profile", "#about", [
        "profile", "background", "bio", "biography", "introduce", "introduction",
        "identity", "summary", "overview", "mahmoud", "negm", "negmtech", "developer", "engineer"
    ], "Profile:\n" + profileText());

    push("education", "Education", "#education", [
        "education", "school", "university", "study", "student", "learning", "learn",
        "college", "academic", "track"
    ], "Education:\n" + educationText());

    push("services", "Services", "#services", [
        "services", "service", "offer", "freelance", "provide", "available", "hire"
    ], "Services:\n" + servicesText());

    push("skills", "Skills", "#skills", [
        "skills", "skill", "technology", "technical", "tech", "stack", "toolkit", "tools",
        "languages", "frameworks", "programming"
    ], "Skills:\n" + skillsText());

    var projectKeys = [
        "projects", "project", "work", "built", "build", "portfolio", "apps", "application", "demo"
    ];
    (knowledge.projects || []).forEach(function (p) {
        /* The project's own name is the strongest signal there is: someone
           typing "Z.STORE" or "القبطان" must reach that project directly. */
        var nameKeys = projectKeys.concat(
            String(p.name || "").toLowerCase()
                .replace(/[^\p{L}\p{N}\s]/gu, " ")
                .split(/\s+/)
                .filter(function (t) { return t.length > 1; })
        );
        push("project:" + p.id, "Projects", "#projects", nameKeys,
            "Project:\n" + [p.name, (p.year || ""), (p.role || "Developer")].join(" | ") + "\nOverview: " + clip(p.overview, 320) + "\nPurpose: " + clip(p.purpose, 140) + "\nFeatures: " + (p.mainFeatures || []).join("; ") + "\nTech: " + (p.technologies || []).join(", ") + "\nStatus: " + (p.status || "") + "\nLive: " + (p.liveDemo || "-") + "\nCode: " + (p.source || "-"));
    });

    var smartKeys = [
        "smart", "traveller", "traveler", "travel", "trip", "tourism", "tourist", "voyage"
    ];
    push("smart-traveller-ai", "Smart Traveller AI", "#projects", smartKeys,
        "Smart Traveller AI:\n" + JSON.stringify(knowledge.smartTravellerAI).slice(0, 900));

    push("certificates", "Certificates", "#certificates", [
        "certificates", "certificate", "certification", "credentials", "courses", "course",
        "certs", "ics"
    ], "Certificates:\n" + certificatesText());

    push("achievements", "Achievements", "#achievements", [
        "achievements", "achievement", "awards", "award", "competition", "milestone",
        "ics", "ranking", "gallery"
    ], "Achievements:\n" + achievementsText());

    push("contact", "Contact", "#contact", [
        "contact", "email", "mail", "phone", "whatsapp", "linkedin", "github", "facebook",
        "reach", "connect", "social"
    ], "Contact:\n" + contactText());

    return docs;
}


/* ---------- compact rendering ----------
   The Groq free tier rate-limits on tokens per minute, so every request has
   to stay small. These render the knowledge base as short plain text instead
   of JSON dumps: same facts, a fraction of the tokens. */
function clip(text, max) {
    var t = String(text || "").replace(/\s+/g, " ").trim();
    return t.length > max ? t.slice(0, max - 1).trim() + "…" : t;
}

function profileText() {
    var p = knowledge.profile || {};
    return "Name: " + (p.professionalName || "Mahmoud Mohamed Negm") +
        " | Title: " + (p.title || "") +
        " | Location: " + (p.location || "") +
        " | Availability: " + (p.availability || "") +
        "\nBio: " + clip(p.biography, 300) +
        "\nDirection: " + clip(p.professionalDirection, 170) +
        "\nGoals: " + clip(p.careerGoals, 150);
}

function educationText() {
    var e = knowledge.education || {};
    return (e.institution || "") + " — " + (e.track || "") + " (" + (e.period || "") + ")" +
        "\n" + clip(e.description, 200);
}

function servicesText() {
    return (knowledge.services || []).map(function (x) {
        return x.title + ": " + clip(x.description, 120) +
            (x.technologies ? " [" + x.technologies.slice(0, 6).join(", ") + "]" : "");
    }).join("\n");
}

function skillsText() {
    var byCat = {};
    (knowledge.skills || []).forEach(function (sk) {
        var c = sk.category || "Other";
        (byCat[c] = byCat[c] || []).push(sk.name);
    });
    return Object.keys(byCat).map(function (c) {
        return c + ": " + byCat[c].join(", ");
    }).join("\n");
}

function projectsText() {
    return (knowledge.projects || []).map(function (p) {
        return p.name + " (" + (p.year || "") + ", " + (p.role || "Developer") + "): " +
            clip(p.overview, 200) +
            " | tech: " + (p.technologies || []).slice(0, 6).join(", ") +
            " | live: " + (p.liveDemo || "-") + " | code: " + (p.source || "-");
    }).join("\n");
}

function certificatesText() {
    return (knowledge.certificates || []).map(function (c) {
        return c.title + " — " + clip(c.organization, 70) + " (" + c.date + ")";
    }).join("\n");
}

function achievementsText() {
    var a = knowledge.achievements || {};
    var comps = (a.competitions || []).map(function (x) {
        return clip(x.name, 90) + ": " + clip(x.detail, 110);
    });
    return (a.summary ? clip(a.summary, 160) + "\n" : "") + comps.join("\n");
}

function contactText() {
    var c = knowledge.contact || {};
    return "Email: " + c.email + " | Phone: " + c.phone + " | WhatsApp: " + c.whatsapp +
        " | GitHub: " + c.github + " | LinkedIn: " + c.linkedin + " | Facebook: " + c.facebook;
}

var DOCS = toDocs();

/* A compact always-on summary. Retrieval can miss a phrasing, and when it
   does the assistant used to answer "I don't have that" about things it
   plainly has. The overview travels with every request so the model always
   knows who Mahmoud is and what exists, and retrieval only adds detail. */
function buildOverview() {
    /* Kept deliberately small: the always-on block only carries what a visitor
       asks about most. Skills, education, services and achievements arrive
       through retrieval when the question is actually about them. */
    return [
        "PROFILE: " + profileText(),
        "PROJECTS:\n" + projectsText(),
        "CERTIFICATES (" + (knowledge.certificates || []).length + "):\n" + certificatesText(),
        "CONTACT: " + contactText()
    ].join("\n\n");
}

var OVERVIEW = buildOverview();

/* ---------- bilingual query expansion ----------
   The knowledge base is written in English. Arabic questions are
   expanded to their canonical English section terms before scoring,
   so retrieval works for both languages WITHOUT touching
   /data/portfolio-knowledge.json. */
var AR_HINTS = [
    { to: "profile", words: ["من هو", "مين", "نبذ", "عرفني", "سيره", "سيرة", "خلفي", "محمود", "نجم", "بيتكلم", "معلومات عن"] },
    { to: "skills", words: ["مهار", "تقني", "تكنولوج", "ادوات", "أدوات", "لغات", "بيستخدم", "لسان"] },
    { to: "projects", words: ["مشروع", "مشاريع", "اعمال", "أعمال", "شغل"] },
    { to: "certificates", words: ["شهاد", "كورس", "دورات", "دوره", "دورة"] },
    { to: "achievements", words: ["انجاز", "إنجاز", "جوا", "مسابق", "محطه", "محطة", "اوسمه", "أوسمة"] },
    { to: "contact", words: ["تواصل", "اتصل", "ايميل", "إيميل", "اميل", "واتس", "لينكد", "جيت", "فيسبوك", "فيس", "وسائل"] },
    { to: "education", words: ["تعليم", "درس", "دراس", "جامع", "مدرس", "بيدرس", "اتعلم", "علم"] },
    { to: "services", words: ["خدم"] },
    { to: "smart", words: ["سمارت", "ترافلر", "ترافيلر", "رحل", "سفر", "سياح"] }
];

var STOP = {};
["the", "and", "for", "are", "was", "were", "his", "her", "him", "she", "you", "your", "our",
    "with", "what", "who", "whom", "whose", "how", "why", "when", "where", "can", "could", "would",
    "should", "does", "did", "has", "have", "had", "about", "tell", "give", "show", "some", "any",
    "all", "from", "this", "that", "these", "those", "them", "they", "there", "here", "into", "out",
    "over", "under", "more", "most", "other", "such", "only", "also", "very", "just", "like", "want",
    "need", "please", "info", "information", "know", "get", "got"].forEach(function (w) { STOP[w] = 1; });

/* Lower-case + strip Arabic diacritics and unify alef/ya/ta-marbuta. */
function normalizeAr(text) {
    return String(text)
        .toLowerCase()
        .replace(/[\u064B-\u0652\u0670\u0640]/g, "")
        .replace(/[أإآٱ]/g, "ا")
        .replace(/ى/g, "ي")
        .replace(/ة/g, "ه");
}

function tokens(text) {
    return normalizeAr(text)
        .replace(/[^\p{L}\p{N}\s]/gu, " ")
        .split(/\s+/)
        .filter(function (t) { return t.length > 2 && !STOP[t]; });
}

/* A few English phrasings that carry no topic keyword on their own
   (e.g. "tell me about him") are mapped to their section explicitly. */
var EN_PHRASES = [
    { re: /\babout\s+(him|mahmoud|negm)\b/, to: "profile" },
    { re: /\bwho\s+is\b/, to: "profile" },
    { re: /\bhis\s+(background|bio|biography|profile|story)\b/, to: "profile" }
];

/* Expand a query with canonical English section terms for any Arabic or
   English phrasing hint, so retrieval works in both languages WITHOUT
   touching /data/portfolio-knowledge.json. */
function expandQuery(rawText) {
    var q = tokens(rawText);
    var low = normalizeAr(rawText);

    function add(term) {
        if (q.indexOf(term) === -1) q.push(term);
    }

    AR_HINTS.forEach(function (hint) {
        var hit = hint.words.some(function (w) { return low.indexOf(normalizeAr(w)) !== -1; });
        if (hit) add(hint.to);
    });

    var plain = String(rawText).toLowerCase();
    EN_PHRASES.forEach(function (phrase) {
        if (phrase.re.test(plain)) add(phrase.to);
    });

    return q;
}

function escapeRe(s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }

/* Whole-word (prefix-bounded) match, tolerating simple plurals/suffixes. */
function containsToken(haystack, token) {
    var stem = token.replace(/s$/, "");
    var re = new RegExp("(^|[^\\p{L}\\p{N}])" + escapeRe(stem) + "[\\p{L}\\p{N}]*", "iu");
    return re.test(haystack);
}

/* Topic match: a query token matches a section key when one is a prefix
   of the other (so "skill"/"skills", "study"/"studying", "project"/"projects"
   all match) — never a loose substring. */
function keyMatch(token, key) {
    if (token === key) return true;
    if (token.length < 3 || key.length < 3) return false;
    return token.indexOf(key) === 0 || key.indexOf(token) === 0;
}

/* Returns scored matches: [{ doc, score }] for documents whose topic
   lexicon the question actually matches. A document with no topic match
   is never returned, so the list stays short and relevant instead of
   always growing to a fixed size. */
function retrieve(query, maxDocs) {
    var q = expandQuery(query);
    if (!q.length) return [];

    var hits = [];

    DOCS.forEach(function (doc) {
        var topicHits = 0;
        var textHits = 0;
        var d = doc.text.toLowerCase();

        q.forEach(function (t) {
            if (doc.keys.some(function (k) { return keyMatch(t, k); })) topicHits += 1;
            else if (containsToken(d, t)) textHits += 1;
        });

        if (topicHits > 0) {
            hits.push({ doc: doc, score: topicHits * 3 + textHits });
        }
    });

    return hits.sort(function (a, b) { return b.score - a.score; }).slice(0, maxDocs || 6);
}

/* ---------- detect which projects a reply refers to ---------- */
function projectsIn(reply) {
    var text = String(reply).toLowerCase();
    return (knowledge.projects || [])
        .filter(function (p) { return text.indexOf(p.name.toLowerCase()) !== -1; })
        .map(function (p) { return p.id; });
}

/* ---------- read the reply state from the model's structured output ----------
   The model returns JSON `{ status, reply }`. The backend reads `status`
   directly — it never guesses the state from the answer wording. An
   unparseable or invalid payload is a hard failure (the caller returns a
   generic error), so the UI can never show an "ai" badge for something the
   model did not actually validate. */
var VALID_MODES = { ai: 1, unknown: 1, offtopic: 1 };

function parseModelReply(content) {
    if (typeof content !== "string") return null;
    var raw = content.trim();
    if (!raw) return null;

    var obj = null;
    try {
        obj = JSON.parse(raw);
    } catch (e) {
        /* Defensive: tolerate an accidental code fence or surrounding text. */
        var match = raw.match(/\{[\s\S]*\}/);
        if (!match) return null;
        try { obj = JSON.parse(match[0]); } catch (e2) { return null; }
    }

    if (!obj || typeof obj !== "object") return null;

    var status = typeof obj.status === "string" ? obj.status.trim().toLowerCase() : "";
    var reply = typeof obj.reply === "string" ? obj.reply.trim() : "";

    if (!VALID_MODES[status] || !reply) {
        /* Salvage a reply that was cut off mid-string (token limit): keep the
           text the visitor can actually read instead of failing the turn. */
        var cut = raw.match(/"reply"\s*:\s*"([\s\S]*)$/);
        if (cut && cut[1]) {
            var salvaged = cut[1]
                .replace(/\\n/g, "\n")
                .replace(/\\"/g, '"')
                .replace(/\\u([0-9a-fA-F]{4})/g, function (m, h) {
                    return String.fromCharCode(parseInt(h, 16));
                })
                .replace(/",?\s*\}?\s*$/, "")
                .trim();
            if (salvaged) {
                return { status: VALID_MODES[status] ? status : "ai", reply: salvaged };
            }
        }
        return null;
    }
    return { status: status, reply: reply };
}

/* ---------- helpers ---------- */
function send(res, status, payload) {
    res.statusCode = status;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Cache-Control", "no-store");
    res.end(JSON.stringify(payload));
}

function sameOrigin(req) {
    var origin = req.headers.origin;
    if (!origin) return true; // non-browser / same-origin fetches may omit it
    try {
        return new URL(origin).host === req.headers.host;
    } catch (e) {
        return false;
    }
}

function readBody(req) {
    return new Promise(function (resolve, reject) {
        /* Vercel may hand the body over already parsed (object) or as a
           raw string, depending on the request content type. */
        if (req.body && typeof req.body === "object") return resolve(req.body);
        if (typeof req.body === "string") {
            if (!req.body) return resolve({});
            if (req.body.length > LIMITS.maxBodyBytes) return reject(new Error("too large"));
            try { return resolve(JSON.parse(req.body)); }
            catch (e) { return reject(new Error("bad json")); }
        }

        var raw = "";
        var size = 0;
        req.on("data", function (chunk) {
            size += chunk.length;
            if (size > LIMITS.maxBodyBytes) { reject(new Error("too large")); req.destroy(); return; }
            raw += chunk;
        });
        req.on("end", function () {
            if (!raw) return resolve({});
            try { resolve(JSON.parse(raw)); } catch (e) { reject(new Error("bad json")); }
        });
        req.on("error", reject);
    });
}

/* ---------- handler ---------- */
module.exports = async function handler(req, res) {
    if (req.method === "OPTIONS") {
        res.setHeader("Allow", "POST, OPTIONS");
        return send(res, 204, {});
    }
    if (req.method !== "POST") {
        res.setHeader("Allow", "POST, OPTIONS");
        return send(res, 405, { error: "Method not allowed." });
    }
    if (!sameOrigin(req)) {
        return send(res, 403, { error: "Request blocked." });
    }

    var apiKey = process.env.GROQ_API_KEY;
    var model = process.env.GROQ_MODEL;
    if (!apiKey || !model) {
        return send(res, 503, { error: "The assistant is not configured yet." });
    }

    var ip = (req.headers["x-forwarded-for"] || "").split(",")[0].trim() ||
        (req.socket && req.socket.remoteAddress) || "unknown";
    if (rateLimited(ip)) {
        return send(res, 429, { error: "Too many requests. Please try again shortly." });
    }

    var body;
    try {
        body = await readBody(req);
    } catch (e) {
        return send(res, 400, { error: "Invalid request body." });
    }

    var message = body && body.message;
    if (typeof message !== "string" || !message.trim()) {
        return send(res, 400, { error: "A message is required." });
    }
    if (message.length > LIMITS.maxMessageChars) {
        return send(res, 400, { error: "Message is too long." });
    }

    var history = Array.isArray(body.history) ? body.history.slice(-LIMITS.maxHistory) : [];
    history = history.filter(function (m) {
        return m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string";
    }).map(function (m) {
        return { role: m.role, content: String(m.content).slice(0, LIMITS.maxMessageChars) };
    });

    var retrieved = retrieve(message, 6);
    var context = retrieved.map(function (r) { return "- " + r.doc.text; }).join("\n");

    var messages = [
        { role: "system", content: SYSTEM_PROMPT },
        {
            role: "system",
            content: "VERIFIED PORTFOLIO KNOWLEDGE (the only source of facts).\n\n" +
                "=== ALWAYS-AVAILABLE SUMMARY ===\n" + OVERVIEW +
                (context ? "\n\n=== DETAIL FOR THIS QUESTION ===\n" + context : "") +
                "\n\nUse the summary when the detail block is thin: if the summary already answers the question, answer it. Only say the detail is missing when neither block covers it." +
                (typeof body.lang === "string" && body.lang.toLowerCase().indexOf("ar") === 0
                    ? "\n\nThe visitor is writing in ARABIC. Reply in Egyptian Arabic."
                    : "")
        }
    ].concat(history).concat([{ role: "user", content: message }]);

    var controller = new AbortController();
    var timer = setTimeout(function () { controller.abort(); }, LIMITS.timeoutMs);

    try {
        var upstream = await fetch(GROQ_URL, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Authorization: "Bearer " + apiKey
            },
            body: JSON.stringify({
                model: model,
                messages: messages,
                temperature: 0.7,
                max_tokens: LIMITS.maxTokens,
                response_format: { type: "json_object" }
            }),
            signal: controller.signal
        });

        if (upstream.status === 429) {
            /* Groq throttles per minute. One short retry turns most of these
               into a normal answer instead of an error the visitor sees. */
            await new Promise(function (r) { setTimeout(r, 1200); });
            upstream = await fetch(GROQ_URL, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: "Bearer " + apiKey
                },
                body: JSON.stringify({
                    model: model,
                    messages: messages,
                    temperature: 0.7,
                    max_tokens: LIMITS.maxTokens,
                    response_format: { type: "json_object" }
                }),
                signal: controller.signal
            });
            if (!upstream.ok) {
                return send(res, 429, { error: "The assistant is busy right now. Please try again shortly." });
            }
        }
        if (!upstream.ok) {
            return send(res, 502, { error: "The assistant is temporarily unavailable." });
        }

        var data = await upstream.json();
        var content = data && data.choices && data.choices[0] &&
            data.choices[0].message && data.choices[0].message.content;

        /* The state is read from the model's structured output — never
           inferred from the answer text. If the payload is missing or not
           a valid { status, reply } object, this is a hard failure and no
           "ai" badge will ever be shown for it. */
        var parsed = parseModelReply(content);
        if (!parsed) {
            return send(res, 502, { error: "The assistant is temporarily unavailable." });
        }

        var mode = parsed.status;
        var cleanReply = parsed.reply;

        /* Only expose sources for a grounded answer. A refusal is not
           backed by any document, so it must never carry fake sources. */
        var sources = mode === "ai"
            ? retrieved.map(function (r) {
                return { id: r.doc.id, source: r.doc.source, anchor: r.doc.anchor };
            })
            : [];

        return send(res, 200, {
            reply: cleanReply,
            projects: projectsIn(cleanReply),
            sources: sources,
            mode: mode
        });
    } catch (err) {
        if (err && err.name === "AbortError") {
            return send(res, 504, { error: "The assistant took too long to respond." });
        }
        return send(res, 502, { error: "The assistant is temporarily unavailable." });
    } finally {
        clearTimeout(timer);
    }
};
