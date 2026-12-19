/* ============================================================
   Negm AI — Portfolio Assistant
   Front-end widget
   ------------------------------------------------------------
   • Lazy-loaded: the launcher renders on load, the chat window
     is built on first open and the knowledge base is fetched
     only when it is actually needed.
   • Talks to POST /api/chat when the backend is available and
     falls back to a local, knowledge-base-driven responder so
     the widget stays fully functional without a server.
   • Bilingual (Arabic / English), theme-aware, RTL for Arabic.
   • Never injects raw HTML from responses — all content is
     escaped and rendered with a small, safe markdown subset.

   Backend contract
   -----------------
   POST /api/chat
   { "message": string, "lang": "ar" | "en",
     "history": [{ "role": "user" | "assistant", "content": string }] }
   -> 200 { "reply": string, "projects": ["project-id", ...],
            "sources": [{ "id": string, "source": section, "anchor": "#section" }],
            "mode": "ai" | "unknown" | "offtopic" }
   -> 4xx/5xx { "error": string }

   `mode` comes from the backend only. It is never derived from the answer
   text here, and an "ai" badge is shown only for a validated backend
   response carrying mode === "ai".

   Reply states shown to the user (never blurred):
   • AI        — a real answer from Groq, grounded in retrieved sections.
   • Local     — an answer from the local knowledge base (no AI involved).
   • Unknown   — in scope, but the portfolio has no verified information.
   • Off-topic — outside the portfolio scope (standard scope refusal).
   When the backend fails, the error is surfaced and the local answer is
   labelled as Local — never presented as an AI answer.
   ============================================================ */
(function () {
    "use strict";

    var Kb = {
        url: "data/portfolio-knowledge.json",
        data: null,
        promise: null
    };

    var CONFIG = {
        endpoint: "/api/chat",
        backend: "auto",          // "auto" | "on" | "off"
        maxChars: 1000,
        historyTurns: 6
    };

    /* Fallback map from a source name to an existing in-page anchor, used
       only when the backend does not send one. These are the section ids
       already present in index.html. */
    var SECTION_ANCHOR = {
        "Profile": "#about",
        "Skills": "#skills",
        "Services": "#services",
        "Projects": "#projects",
        "Smart Traveller AI": "#projects",
        "Certificates": "#certificates",
        "Achievements": "#achievements",
        "Education": "#education",
        "Contact": "#contact"
    };

    var STRINGS = {
        en: {
            dir: "ltr",
            subtitle: "Your guide to my portfolio",
            tooltip: "Ask Negm AI",
            status: "Online",
            welcome: "Hi! I'm Negm AI.\n\nI can help you explore Mahmoud Negm's background, skills, projects, certificates, and achievements.\n\nWhat would you like to know?",
            placeholder: "Ask about Mahmoud…",
            hint: "Enter to send · Shift + Enter for a new line",
            clear: "Clear chat",
            minimize: "Minimize",
            close: "Close",
            language: "Switch language",
            send: "Send message",
            copy: "Copy response",
            copied: "Copied",
            typing: "Negm AI is typing",
            live: "Live Demo",
            source: "Source",
            suggestions: [
                "Who is Mahmoud Negm?",
                "What are his technical skills?",
                "Explore his projects.",
                "Tell me about Smart Traveller AI.",
                "What certificates has he earned?",
                "What are his main achievements?",
                "How can I contact him?"
            ],
            offTopic: "I'm Negm AI, Mahmoud Negm's personal portfolio assistant. I can help you explore his background, technical skills, projects, certificates, and achievements. What would you like to know about his work?",
            unknown: "I don't have verified information about that in Mahmoud's portfolio. Try asking about his **skills**, **projects**, **certificates**, **education** or **achievements**.",
            aiOffline: "The AI assistant couldn't be reached right now — showing a local answer from the portfolio knowledge base instead.",
            sourcesTitle: "Based on",
            sourceLink: "Go to this section",
            badge: { ai: "AI", local: "Local", unknown: "No verified info", offtopic: "Off-topic" },
            error: "Sorry, something went wrong while reaching the assistant. Please try again."
        },
        ar: {
            dir: "rtl",
            subtitle: "مرشدك في بورتفوليو محمود",
            tooltip: "اسأل Negm AI",
            status: "متصل",
            welcome: "أهلاً! أنا Negm AI.\n\nأقدر أساعدك تستكشف خلفية محمود نجم، مهاراته، مشاريعه، شهاداته وإنجازاته.\n\nعايز تعرف إيه؟",
            placeholder: "اسأل عن محمود…",
            hint: "Enter للإرسال · Shift + Enter لسطر جديد",
            clear: "مسح المحادثة",
            minimize: "تصغير",
            close: "إغلاق",
            language: "تغيير اللغة",
            send: "إرسال",
            copy: "نسخ الرد",
            copied: "تم النسخ",
            typing: "Negm AI بيكتب",
            live: "المعاينة المباشرة",
            source: "الكود المصدري",
            suggestions: [
                "من هو محمود نجم؟",
                "إيه مهاراته التقنية؟",
                "اعرض مشاريعه.",
                "احكيلي عن Smart Traveller AI.",
                "إيه الشهادات اللي حصل عليها؟",
                "إيه أهم إنجازاته؟",
                "إزاي أتواصل معاه؟"
            ],
            offTopic: "أنا Negm AI، المساعد الشخصي لبورتفوليو محمود نجم. أقدر أساعدك تستكشف خلفيته، مهاراته التقنية، مشاريعه، شهاداته وإنجازاته. تحب تعرف إيه عن شغله؟",
            unknown: "مش عندي معلومات موثّقة عن النقطة دي في بورتفوليو محمود. جرّب تسأل عن **مهاراته**، **مشاريعه**، **شهاداته**، **تعليمه** أو **إنجازاته**.",
            aiOffline: "تعذّر الوصول للمساعد الذكي حاليًا — بنعرض رد محلي من قاعدة بيانات البورتفوليو بدلًا منه.",
            sourcesTitle: "استنادًا إلى",
            sourceLink: "انتقل إلى هذا القسم",
            badge: { ai: "AI", local: "محلي", unknown: "غير موثّق", offtopic: "خارج النطاق" },
            error: "آسف، حصلت مشكلة أثناء الوصول للمساعد. جرّب تاني من فضلك."
        }
    };

    /* ---------- Local intents (bilingual) ---------- */
    var INTENTS = [
        {
            id: "greeting",
            kw: {
                en: ["hi", "hello", "hey", "good morning", "good evening", "salam"],
                ar: ["السلام", "مرحبا", "اهلا", "أهلا", "هاي", "ازيك", "صباح"]
            },
            reply: {
                en: "Hi! I'm **Negm AI**, Mahmoud Negm's portfolio assistant.\n\nAsk me about his **background**, **skills**, **projects**, **certificates** or **achievements**.",
                ar: "أهلاً! أنا **Negm AI**، مساعد بورتفوليو محمود نجم.\n\nاسألني عن **خلفيته**، **مهاراته**، **مشاريعه**، **شهاداته** أو **إنجازاته**."
            }
        },
        {
            id: "who",
            kw: {
                en: ["who is", "biography", "bio", "introduce", "introduction", "about mahmoud", "about him", "yourself"],
                ar: ["من هو", "مين", "نبذه", "نبذة", "عرفني", "معلومات عن", "السيره", "السيرة", "بيتكلم عن"]
            },
            reply: {
                en: "**Mahmoud Mohamed Negm** — also known professionally as **Mahmoud Negm** — is a **Full-Stack Web Developer** from **Egypt**, building his work under his personal brand **NegmTech**.\n\n- Web Programming student at **WE School of Applied Technology**\n- Focused on full-stack web development: front-end, back-end and APIs\n- Especially interested in **Artificial Intelligence** and integrating it into practical web experiences\n- Based in Egypt · speaks **Arabic & English**\n\nWould you like to see his **skills** or **projects**?",
                ar: "**محمود محمد نجم** — المعروف مهنياً بـ **محمود نجم** — مطوّر ويب **Full-Stack** من **مصر**، بيشتغل تحت برانده الشخصي **NegmTech**.\n\n- طالب برمجة ويب في **WE School of Applied Technology**\n- متخصص في تطوير الويب Full-Stack: فرونت إند، باك إند وواجهات API\n- مهتم بشكل خاص بـ **الذكاء الاصطناعي** ودمجه في تجارب ويب عملية\n- موجود في مصر · بيتكلم **العربي والإنجليزي**\n\nتحب تشوف **مهاراته** ولا **مشاريعه**؟"
            }
        },
        {
            id: "skills",
            kw: {
                en: ["skill", "skills", "technology", "technologies", "technical", "stack", "toolkit", "techs"],
                ar: ["مهارات", "مهاره", "مهارة", "تقنيات", "تقنية", "تكنولوجيا", "بيستخدم", "لغات"]
            },
            reply: {
                en: "Mahmoud's technical toolkit:\n\n**Front-end**\n- HTML5, CSS3, JavaScript\n- Bootstrap, React, TypeScript\n\n**Back-end**\n- PHP, Laravel\n- RESTful APIs, JSON, Postman\n\n**Database**\n- MySQL\n\n**Tooling**\n- Git & GitHub\n\n**Used in projects**\n- Python & Flask (Smart Traveller AI)\n\nWant to see the [projects](#projects) where these are used?",
                ar: "الأدوات التقنية لمحمود:\n\n**الفرونت إند**\n- HTML5, CSS3, JavaScript\n- Bootstrap, React, TypeScript\n\n**الباك إند**\n- PHP, Laravel\n- RESTful APIs, JSON, Postman\n\n**قواعد البيانات**\n- MySQL\n\n**الأدوات**\n- Git & GitHub\n\n**مستخدمة في المشاريع**\n- Python & Flask (Smart Traveller AI)\n\nتحب تشوف [المشاريع](#projects) اللي بيستخدمها فيها؟"
            }
        },
        {
            id: "projects",
            kw: {
                en: ["project", "projects", "portfolio", "work", "built", "build", "explore"],
                ar: ["مشاريع", "مشروع", "اعمال", "أعمال", "بورتفوليو", "شغله", "شغل"]
            },
            reply: {
                en: "Here are Mahmoud's selected projects:\n\n- **Z.STORE** — store management system for mobile shops: storefront, point of sale, IMEI inventory, invoices, repairs and reports (React, Node.js, Express, MySQL)\n- **Al-Qoptan Learning Platform** — Laravel platform with a student account and a teacher dashboard\n- **Smart Traveller AI** — AI travel platform with a trip planner, smart search and a community (Python, Flask, MongoDB)\n\nOpen a card below for the live demo or the source code.",
                ar: "دي مشاريع محمود المختارة:\n\n- **Z.STORE** — نظام إدارة لمحلات الموبايلات: واجهة عملاء، نقطة بيع، مخزون بأرقام IMEI، فواتير، صيانة وتقارير (React, Node.js, Express, MySQL)\n- **Al-Qoptan Learning Platform** — منصة Laravel فيها حساب طالب ولوحة تحكم للمستر\n- **Smart Traveller AI** — منصة سفر بالذكاء الاصطناعي فيها مخطط رحلات وبحث ذكي ومجتمع (Python, Flask, MongoDB)\n\nافتح كارت من اللي تحت للمعاينة المباشرة أو الكود المصدري.",
            },
            projects: ["zstore", "al-qoptan", "smart-traveller-ai"]
        },
        {
            id: "smart",
            kw: {
                en: ["smart traveller", "smart traveler", "traveller", "traveler", "travel"],
                ar: ["سمارت", "ترافلر", "ترافيلر", "السفر", "سياحه", "سياحة", "رحله", "رحلة"]
            },
            reply: {
                en: "**Smart Traveller AI** is an AI travel platform for Egypt.\n\n- **Trip planner:** destination, dates and budget in, a day-by-day itinerary out\n- **Smart search:** destinations and places, with opening hours and ticket prices\n- **Community:** accounts, posts, stories, private groups and messaging\n- **Built with:** Python, Flask, MongoDB, REST API\n- **Status:** Live\n\nLive demo: https://smart-ai.runasp.net/",
                ar: "**Smart Traveller AI** منصة سفر بالذكاء الاصطناعي لمصر.\n\n- **مخطط الرحلات:** الوجهة والتواريخ والميزانية يدخلوا، ويطلع جدول رحلة يوم بيوم\n- **بحث ذكي:** وجهات وأماكن مع مواعيد العمل وأسعار التذاكر\n- **مجتمع:** حسابات، بوستات، ستوريز، جروبات خاصة ورسائل\n- **مبني بـ:** Python, Flask, MongoDB, REST API\n- **الحالة:** مباشر (Live)\n\nالمعاينة المباشرة: https://smart-ai.runasp.net/",
            },
            projects: ["smart-traveller-ai"]
        },
        {
            id: "certificates",
            kw: {
                en: ["certificate", "certificates", "certification", "credentials", "coursera", "course", "courses"],
                ar: ["شهاده", "شهادة", "شهادات", "شهاداته", "دورات", "كورسات", "كورس"]
            },
            reply: {
                en: "Mahmoud's verified credentials:\n\n- **Introduction to Git and GitHub** — Google · Coursera (Nov 2026)\n- **Object-Oriented Design** — University of Alberta · Coursera (Nov 2026)\n- **Introduction to Software Engineering** — IBM · Coursera (Oct 2026)\n- **Web Development Fundamentals** — IBM SkillsBuild (May 2026)\n- **ICS 2026 — Qualification Round** — Jul 2026\n- **Global Logic & Reasoning Competition 2026** — Sep 2026\n- **Web Master - Full Stack** — IT Share (Nov 2024 - Jun 2025)\n- **Frontend Development Basics - Level Course** — Egyptian Council for Training & Development (Apr - Jun 2024)\n- **Front-End Developer** — ECST (2024)\n- **Front-End Web Development** — Digital Pathways for Employment (Feb - May 2024)\n- **Skill-Up: AI & Business** — Microsoft Egypt & Ministry of Youth and Sports (Aug 2025)\n- **HerWILL AI Workshop** — 2026\n- **One Million Prompters** — Dubai Centre for AI\n- **Digital Egypt Cups Initiative (DECI - Level 2)** — Ministry of Communications and IT (Sep 2026)\n\nOpen any of them full size in the [Certificates section](#certificates).",
                ar: "شهادات محمود الموثّقة:\n\n- **Introduction to Git and GitHub** — Google · Coursera (نوفمبر 2026)\n- **Object-Oriented Design** — University of Alberta · Coursera (نوفمبر 2026)\n- **Introduction to Software Engineering** — IBM · Coursera (أكتوبر 2026)\n- **Web Development Fundamentals** — IBM SkillsBuild (مايو 2026)\n- **ICS 2026 — التصفية** — يوليو 2026\n- **Global Logic & Reasoning Competition 2026** — سبتمبر 2026\n- **Web Master - Full Stack** — IT Share (نوفمبر 2024 - يونيو 2025)\n- **Frontend Development Basics - Level Course** — Egyptian Council for Training & Development (أبريل - يونيو 2024)\n- **Front-End Developer** — ECST (2024)\n- **Front-End Web Development** — Digital Pathways for Employment (فبراير - مايو 2024)\n- **Skill-Up: AI & Business** — Microsoft Egypt ووزارة الشباب والرياضة (أغسطس 2025)\n- **HerWILL AI Workshop** — 2026\n- **One Million Prompters** — Dubai Centre for AI\n- **Digital Egypt Cups Initiative (DECI - Level 2)** — وزارة الاتصالات وتكنولوجيا المعلومات (سبتمبر 2026)\n\nتقدر تفتح أي واحدة بالحجم الكامل من [قسم الشهادات](#certificates).",
            }
        },
        {
            id: "achievements",
            kw: {
                en: ["achievement", "achievements", "award", "awards", "competition", "competitions", "milestone", "milestones", "ics", "ranking"],
                ar: ["انجاز", "إنجاز", "انجازات", "إنجازات", "جوائز", "جائزه", "جائزة", "مسابقات", "مسابقه", "مسابقة"]
            },
            reply: {
                en: "Mahmoud's documented milestones:\n\n- **ICS 2026** — International Computer Science Competition: participation certificate for the qualification round (Jul 2026).\n- **Global Logic & Reasoning Competition 2026** — participation certificate for the qualification round (Sep 2026).\n- A gallery of competition and event moments in the [Achievements section](#achievements).\n\nNote: the gallery images are presented as visual milestones; no additional written details are documented on the site.",
                ar: "أهم محطات محمود الموثّقة:\n\n- **ICS 2026** — مسابقة علوم الحاسب الدولية: شهادة مشاركة في التصفية (يوليو 2026).\n- **Global Logic & Reasoning Competition 2026** — شهادة مشاركة في التصفية (سبتمبر 2026).\n- معرض صور للمسابقات والفعاليات في [قسم الإنجازات](#achievements).\n\nملاحظة: صور المعرض بتُعرض كإنجازات بصرية، ومفيش تفاصيل مكتوبة إضافية موثّقة على الموقع.",
            }
        },
        {
            id: "contact",
            kw: {
                en: ["contact", "email", "e-mail", "mail", "phone", "whatsapp", "linkedin", "github", "facebook", "reach", "hire", "connect"],
                ar: ["تواصل", "اتصل", "ايميل", "إيميل", "اميل", "واتس", "واتساب", "لينكد", "جيت هاب", "فيسبوك", "فيس"]
            },
            reply: {
                en: "Here's how to reach Mahmoud:\n\n- **Email:** mahmoud.mohammed.24117@gmail.com\n- **Phone:** +20 100 582 4568\n- **WhatsApp:** https://wa.me/201005824568\n- **LinkedIn:** https://www.linkedin.com/in/mahmoud-mohamed-841476434\n- **GitHub:** https://github.com/mahmoudnegm-dev\n- **Facebook:** https://www.facebook.com/mahmoud.negm.tech\n\nHe's open to freelance work, internships and full-time opportunities.",
                ar: "تقدر تتواصل مع محمود من هنا:\n\n- **الإيميل:** mahmoud.mohammed.24117@gmail.com\n- **الهاتف:** +20 100 582 4568\n- **واتساب:** https://wa.me/201005824568\n- **لينكدإن:** https://www.linkedin.com/in/mahmoud-mohamed-841476434\n- **جيت هاب:** https://github.com/mahmoudnegm-dev\n- **فيسبوك:** https://www.facebook.com/mahmoud.negm.tech\n\nوهو منفتح على العمل الحر، التدريب والفرص الكاملة."
            }
        },
        {
            id: "education",
            kw: {
                en: ["education", "school", "university", "study", "studies", "studying", "learning", "learn"],
                ar: ["تعليم", "دراسه", "دراسة", "بيتعلم", "مدرسه", "مدرسة", "جامعه", "جامعة", "اتعلم"]
            },
            reply: {
                en: "**WE School for Applied Technology** (2024 — 2027)\n**Programming & Web Development Track**\n\nStudying software engineering fundamentals, web technologies and applied computer science — including object-oriented programming, databases, REST API design and modern web development practices, applied to real shipped projects.",
                ar: "**WE School for Applied Technology** (2024 — 2027)\n**مسار البرمجة وتطوير الويب**\n\nبيدرس أساسيات هندسة البرمجيات، تقنيات الويب وعلوم الحاسب التطبيقية — بما فيها البرمجة كائنية التوجه، قواعد البيانات، تصميم REST API وممارسات تطوير الويب الحديثة، مطبّقة على مشاريع حقيقية."
            }
        },
        {
            id: "services",
            kw: {
                en: ["service", "services", "offer", "freelance", "provide", "available"],
                ar: ["خدمات", "خدمه", "خدمة", "بيقدم", "بتقدم", "متاح"]
            },
            reply: {
                en: "Mahmoud offers three main services:\n\n- **Full-Stack Web Development** (core service) — PHP, Laravel, MySQL, React, TypeScript, JavaScript, HTML, CSS, Bootstrap\n- **AI & Smart Solutions** — integrating AI-powered features through APIs\n- **Workflow Automation & API Integration** — automating tasks and connecting services through APIs\n\nSee the [Services section](#services).",
                ar: "محمود بيقدّم ثلاث خدمات أساسية:\n\n- **تطوير ويب Full-Stack** (الخدمة الأساسية) — PHP, Laravel, MySQL, React, TypeScript, JavaScript, HTML, CSS, Bootstrap\n- **حلول الذكاء الاصطناعي** — دمج مزايا مدعومة بالذكاء الاصطناعي عبر واجهات API\n- **أتمتة سير العمل ودمج الـ APIs** — أتمتة المهام وربط الخدمات عبر واجهات API\n\nشوف [قسم الخدمات](#services)."
            }
        },
        {
            id: "ai",
            kw: {
                en: ["ai", "artificial intelligence", "role", "contribution", "contributed", "experience"],
                ar: ["ذكاء اصطناعي", "ذكاء", "مساهمه", "مساهمة", "دور", "خبره", "خبرة"]
            },
            reply: {
                en: "Mahmoud's AI work is best shown by **Smart Traveller AI** — an AI travel platform for Egypt with a trip planner, smart search and a community, built with Python, Flask and MongoDB. He's especially interested in **Artificial Intelligence** and in building modern websites that integrate it in useful, practical ways.\n\nHis portfolio documents him as the developer of his own projects under **NegmTech**.",
                ar: "أبرز شغل محمود في الذكاء الاصطناعي هو **Smart Traveller AI** — منصة سفر بالذكاء الاصطناعي لمصر فيها مخطط رحلات وبحث ذكي ومجتمع، مبنية بـ Python و Flask و MongoDB. وهو مهتم بشكل خاص بـ **الذكاء الاصطناعي** وبناء مواقع حديثة تدمجه بطرق عملية مفيدة.\n\nبورتفوليوه بيوثّق إنه مطوّر مشاريعه بنفسه تحت **NegmTech**.",
            },
            projects: ["smart-traveller-ai"]
        }
    ];

    var state = {
        lang: "en",
        open: false,
        busy: false,
        built: false,
        backendUsable: CONFIG.backend !== "off",
        history: [],
        started: false
    };

    var el = {};
    var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    /* ---------- helpers ---------- */
    function $(sel, ctx) { return (ctx || document).querySelector(sel); }

    function normalize(text) {
        return String(text)
            .toLowerCase()
            .replace(/[\u064B-\u0652\u0670\u0640]/g, "")
            .replace(/[أإآٱ]/g, "ا")
            .replace(/ى/g, "ي")
            .replace(/ة/g, "ه")
            .trim();
    }

    function detectLang(text) {
        return /[\u0600-\u06FF]/.test(text) ? "ar" : "en";
    }

    function escapeHtml(s) {
        return String(s).replace(/[&<>"']/g, function (c) {
            return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
        });
    }

    function safeUrl(u) {
        return /^(https?:\/\/|mailto:|tel:|#)/i.test(u) ? u : "#";
    }

    /* ---------- safe markdown subset ---------- */
    function renderMarkdown(src) {
        var text = escapeHtml(src);

        text = text.replace(/\[([^\]]+)\]\(([^\s)]+)\)/g, function (m, label, url) {
            var href = safeUrl(url);
            var ext = /^https?:/i.test(href);
            return '<a href="' + href + '"' + (ext ? ' target="_blank" rel="noopener noreferrer"' : "") + ">" + label + "</a>";
        });

        text = text.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
        text = text.replace(/`([^`]+)`/g, "<code>$1</code>");

        text = text.replace(/(^|[\s(])(https?:\/\/[^\s<)]+)/g, function (m, pre, url) {
            return pre + '<a href="' + safeUrl(url) + '" target="_blank" rel="noopener noreferrer">' + url + "</a>";
        });

        var lines = text.split(/\n/);
        var html = "";
        var list = null;
        var buf = [];

        function flushParagraph() {
            if (buf.length) {
                html += "<p>" + buf.join("<br>") + "</p>";
                buf = [];
            }
        }
        function closeList() {
            if (list) { html += "</" + list + ">"; list = null; }
        }

        lines.forEach(function (line) {
            var trimmed = line.trim();
            var ul = trimmed.match(/^[-*]\s+(.*)$/);
            var ol = trimmed.match(/^\d+\.\s+(.*)$/);

            if (ul) {
                flushParagraph();
                if (list !== "ul") { closeList(); html += "<ul>"; list = "ul"; }
                html += "<li>" + ul[1] + "</li>";
            } else if (ol) {
                flushParagraph();
                if (list !== "ol") { closeList(); html += "<ol>"; list = "ol"; }
                html += "<li>" + ol[1] + "</li>";
            } else if (trimmed === "") {
                flushParagraph();
                closeList();
            } else {
                closeList();
                buf.push(line);
            }
        });

        flushParagraph();
        closeList();
        return html || "<p></p>";
    }

    /* ---------- knowledge base ---------- */
    function loadKb() {
        if (Kb.promise) return Kb.promise;
        Kb.promise = window.fetch(Kb.url, { cache: "force-cache" })
            .then(function (res) {
                if (!res.ok) throw new Error("kb");
                return res.json();
            })
            .then(function (data) { Kb.data = data; return data; })
            .catch(function () { return null; });
        return Kb.promise;
    }

    /* ---------- local responder ---------- */
    function scoreIntent(intent, msg, lang) {
        var words = intent.kw[lang] || [];
        var score = 0;
        words.forEach(function (w) {
            if (/[a-z]/i.test(w)) {
                var re = new RegExp("\\b" + w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\b", "i");
                if (re.test(msg)) score += w.indexOf(" ") !== -1 ? 2 : 1;
            } else if (msg.indexOf(w) !== -1) {
                score += 1;
            }
        });
        return score;
    }

    /* Portfolio-scope keywords (normalized). Used to tell an in-scope
       question ("unknown") apart from a genuinely off-topic one. */
    var SCOPE_KW = [
        "mahmoud", "negm", "negmtech", "portfolio", "skill", "project", "certificat", "achievement",
        "education", "stud", "service", "contact", "email", "e-mail", "mail", "phone", "whatsapp",
        "linkedin", "github", "facebook", "coursera", "experience", "technolog", "tech", "react",
        "laravel", "php", "python", "javascript", "typescript", "mysql", "bootstrap", "api", "web",
        "frontend", "backend", "ics", "we school", "smart", "traveller", "traveler",
        "his", "him",
        "محمود", "نجم", "بورتفوليو", "مهار", "مشروع", "مشاريع", "شهاد", "إنجاز", "انجاز", "تعليم",
        "درس", "دراس", "خدم", "تواصل", "اتصل", "ايميل", "إيميل", "اميل", "واتس", "لينكد", "جيت",
        "فيسبوك", "فيس", "ذكاء", "خبر", "تقني", "تكنولوج", "ويب", "موقع", "سمارت", "ترافلر"
    ];

    function inScope(normalizedMsg) {
        return SCOPE_KW.some(function (w) { return normalizedMsg.indexOf(w) !== -1; });
    }

    function localRespond(rawMessage) {
        var lang = detectLang(rawMessage);
        var msg = normalize(rawMessage);
        var best = null;
        var bestScore = 0;

        INTENTS.forEach(function (intent) {
            var s = scoreIntent(intent, msg, lang);
            if (s > bestScore) { bestScore = s; best = intent; }
        });

        if (!best) {
            return { reply: STRINGS[lang].offTopic, projects: [], lang: lang, fallback: true };
        }
        return {
            reply: best.reply[lang],
            projects: best.projects || [],
            lang: lang
        };
    }

    /* Build a clearly-labelled local answer. `offline` marks the case where
       the backend failed, so the UI can warn instead of passing this off
       as an AI reply. */
    function localResult(rawMessage, offline) {
        var r = localRespond(rawMessage);
        var mode = r.fallback
            ? (inScope(normalize(rawMessage)) ? "unknown" : "offtopic")
            : "local";

        var reply = r.reply;
        if (mode === "unknown") reply = STRINGS[r.lang].unknown;
        else if (mode === "offtopic") reply = STRINGS[r.lang].offTopic;

        return {
            reply: reply,
            projects: r.projects,
            sources: [],
            lang: r.lang,
            mode: mode,
            notice: offline ? STRINGS[r.lang].aiOffline : null
        };
    }

    /* ---------- backend ---------- */
    function callBackend(rawMessage, lang) {
        if (!state.backendUsable) return Promise.reject(new Error("off"));
        return window.fetch(CONFIG.endpoint, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                message: rawMessage,
                lang: lang,
                history: state.history.slice(-CONFIG.historyTurns)
            })
        }).then(function (res) {
            if (!res.ok) throw new Error("http " + res.status);
            return res.json();
        }).then(function (data) {
            if (!data || typeof data.reply !== "string") throw new Error("shape");

            /* The reply state is taken from the backend only, and must be
               one of the known values. Anything else is treated as an
               invalid response and falls back to the local answer. */
            var mode = typeof data.mode === "string" ? data.mode : "";
            if (["ai", "unknown", "offtopic"].indexOf(mode) === -1) throw new Error("mode");

            return {
                reply: data.reply,
                projects: Array.isArray(data.projects) ? data.projects : [],
                sources: Array.isArray(data.sources) ? data.sources : [],
                mode: mode,
                lang: data.lang || lang
            };
        });
    }

    function ask(rawMessage, lang) {
        if (CONFIG.backend === "off") {
            return Promise.resolve(localResult(rawMessage, false));
        }
        return callBackend(rawMessage, lang).catch(function () {
            /* The AI could not be reached. Surface it and answer from the
               local knowledge base — explicitly labelled as Local. */
            state.backendUsable = false;
            return localResult(rawMessage, true);
        });
    }

    /* ---------- DOM building ---------- */
    function icon(name) {
        return '<i class="bi bi-' + name + '" aria-hidden="true"></i>';
    }

    function buildLauncher() {
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "ngai-launcher";
        btn.id = "ngaiLauncher";
        btn.setAttribute("aria-label", "Open Negm AI chat");
        btn.setAttribute("aria-expanded", "false");
        btn.setAttribute("aria-controls", "ngaiWindow");
        btn.innerHTML =
            '<span class="ngai-launcher__tip">Ask Negm AI</span>' +
            '<span class="ngai-launcher__badge" aria-hidden="true">AI</span>' +
            '<span class="ngai-launcher__dot" aria-hidden="true"></span>' +
            '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" ' +
            'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
            '<rect x="4" y="8.5" width="16" height="11" rx="3.5"/>' +
            '<path d="M12 8.5V5.2"/>' +
            '<circle cx="12" cy="4" r="1.3"/>' +
            '<circle cx="9.2" cy="13.2" r="1.15" fill="currentColor" stroke="none"/>' +
            '<circle cx="14.8" cy="13.2" r="1.15" fill="currentColor" stroke="none"/>' +
            '<path d="M9.6 16.6h4.8"/>' +
            '<path d="M2.6 12.4v3.2M21.4 12.4v3.2"/></svg>';
        document.body.appendChild(btn);
        el.launcher = btn;
    }

    function buildWindow() {
        var win = document.createElement("section");
        win.className = "ngai-window";
        win.id = "ngaiWindow";
        win.setAttribute("role", "dialog");
        win.setAttribute("aria-label", "Negm AI chat");
        win.setAttribute("aria-hidden", "true");

        win.innerHTML =
            '<header class="ngai-head">' +
                '<span class="ngai-head__avatar" aria-hidden="true">&lt;/&gt;</span>' +
                '<span class="ngai-head__meta">' +
                    '<span class="ngai-head__name">Negm AI</span>' +
                    '<span class="ngai-head__sub"><span class="ngai-head__status" aria-hidden="true"></span>' +
                        '<span class="ngai-head__subtext"></span></span>' +
                "</span>" +
                '<span class="ngai-head__actions">' +
                    '<button class="ngai-iconbtn" type="button" data-act="lang" aria-label="Switch language">' + icon("translate") + "</button>" +
                    '<button class="ngai-iconbtn" type="button" data-act="min" aria-label="Minimize">' + icon("dash-lg") + "</button>" +
                    '<button class="ngai-iconbtn" type="button" data-act="close" aria-label="Close">' + icon("x-lg") + "</button>" +
                "</span>" +
            "</header>" +
            '<div class="ngai-body" id="ngaiBody" role="log" aria-live="polite" aria-label="Conversation"></div>' +
            '<footer class="ngai-foot">' +
                '<div class="ngai-inputrow">' +
                    '<textarea class="ngai-input" id="ngaiInput" rows="1" maxlength="1000" ' +
                    'placeholder="Ask about Mahmoud…" aria-label="Message"></textarea>' +
                    '<button class="ngai-send" type="button" id="ngaiSend" aria-label="Send message">' + icon("send-fill") + "</button>" +
                "</div>" +
                '<div class="ngai-foot__meta">' +
                    '<span class="ngai-foot__hint" id="ngaiHint"></span>' +
                    '<button class="ngai-clear" type="button" id="ngaiClear">' + icon("trash") + "<span></span></button>" +
                "</div>" +
            "</footer>";

        document.body.appendChild(win);

        el.win = win;
        el.body = $("#ngaiBody", win);
        el.input = $("#ngaiInput", win);
        el.send = $("#ngaiSend", win);
        el.hint = $("#ngaiHint", win);
        el.clear = $("#ngaiClear", win);
        el.subtext = $(".ngai-head__subtext", win);

        el.input.addEventListener("input", autoGrow);
        el.input.addEventListener("keydown", function (e) {
            if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                submit();
            }
        });
        el.send.addEventListener("click", submit);
        el.clear.addEventListener("click", reset);

        win.addEventListener("click", function (e) {
            var btn = e.target.closest("[data-act]");
            if (!btn) return;
            var act = btn.getAttribute("data-act");
            if (act === "close" || act === "min") close();
            if (act === "lang") setLanguage(state.lang === "ar" ? "en" : "ar");
        });

        state.built = true;
        applyStrings();
        renderWelcome();
    }

    function autoGrow() {
        el.input.style.height = "auto";
        el.input.style.height = Math.min(el.input.scrollHeight, 96) + "px";
    }

    function applyStrings() {
        var s = STRINGS[state.lang];
        el.win.setAttribute("dir", s.dir);
        el.input.setAttribute("placeholder", s.placeholder);
        el.hint.textContent = s.hint;
        el.send.setAttribute("aria-label", s.send);
        el.subtext.textContent = s.status + " · " + STRINGS[state.lang].subtitle;
        $('[data-act="min"]', el.win).setAttribute("aria-label", s.minimize);
        $('[data-act="close"]', el.win).setAttribute("aria-label", s.close);
        $('[data-act="lang"]', el.win).setAttribute("aria-label", s.language);
        el.clear.setAttribute("aria-label", s.clear);
        el.clear.lastElementChild.textContent = s.clear;
        el.launcher.querySelector(".ngai-launcher__tip").textContent = s.tooltip;
    }

    /* ---------- rendering messages ---------- */
    function scrollToEnd() {
        if (reduceMotion) {
            el.body.scrollTop = el.body.scrollHeight;
        } else {
            el.body.scrollTo({ top: el.body.scrollHeight, behavior: "smooth" });
        }
    }

    function appendMessage(role, rawText, opts) {
        opts = opts || {};
        var row = document.createElement("div");
        row.className = "ngai-msg ngai-msg--" + role;

        if (role === "assistant") {
            var av = document.createElement("span");
            av.className = "ngai-msg__avatar";
            av.setAttribute("aria-hidden", "true");
            av.textContent = "</>";
            row.appendChild(av);
        }

        var bubble = document.createElement("div");
        bubble.className = "ngai-bubble";
        bubble.innerHTML = renderMarkdown(rawText);
        row.appendChild(bubble);

        /* Honest origin badge: AI / Local / Unknown / Off-topic */
        if (role === "assistant" && opts.mode) {
            var meta = document.createElement("div");
            meta.className = "ngai-bubble__meta";
            var badge = document.createElement("span");
            badge.className = "ngai-badge ngai-badge--" + opts.mode;
            var labels = STRINGS[state.lang].badge || {};
            badge.textContent = labels[opts.mode] || opts.mode;
            meta.appendChild(badge);
            bubble.insertBefore(meta, bubble.firstChild);
        }

        if (role === "assistant" && opts.copy !== false) {
            var copyBtn = document.createElement("button");
            copyBtn.type = "button";
            copyBtn.className = "ngai-msg__copy";
            copyBtn.innerHTML = icon("clipboard");
            copyBtn.setAttribute("aria-label", STRINGS[state.lang].copy);
            copyBtn.addEventListener("click", function () {
                copyText(rawText).then(function () {
                    copyBtn.innerHTML = icon("check2");
                    setTimeout(function () { copyBtn.innerHTML = icon("clipboard"); }, 1400);
                });
            });
            bubble.appendChild(copyBtn);
        }

        if (opts.projects && opts.projects.length) {
            bubble.classList.add("ngai-bubble--rich");
            var cards = renderCards(opts.projects);
            if (cards) bubble.appendChild(cards);
        }

        /* Grounding: show which portfolio sections the answer came from.
           Only ever attached to a real (AI/local) answer, never a refusal.
           Each source is a link to the matching section of the portfolio. */
        if (role === "assistant" && opts.sources && opts.sources.length) {
            var srcWrap = document.createElement("div");
            srcWrap.className = "ngai-sources";
            var srcLabel = document.createElement("span");
            srcLabel.className = "ngai-sources__label";
            srcLabel.textContent = STRINGS[state.lang].sourcesTitle;
            srcWrap.appendChild(srcLabel);

            var seenSections = {};
            opts.sources.forEach(function (src) {
                if (!src || !src.source || seenSections[src.source]) return;
                seenSections[src.source] = 1;

                var anchor = (typeof src.anchor === "string" && src.anchor.charAt(0) === "#")
                    ? src.anchor
                    : (SECTION_ANCHOR[src.source] || null);

                if (!anchor) {
                    var tag = document.createElement("span");
                    tag.className = "ngai-sources__tag";
                    tag.textContent = src.source;
                    srcWrap.appendChild(tag);
                    return;
                }

                var link = document.createElement("a");
                link.className = "ngai-sources__tag";
                link.href = anchor;
                link.textContent = src.source;
                link.title = STRINGS[state.lang].sourceLink;
                link.addEventListener("click", function () {
                    /* On small screens the chat covers the whole page, so
                       close it first to reveal the target section. The
                       anchor itself scrolls (html has scroll-behavior +
                       scroll-padding-top), so no scrolling is done here. */
                    if (window.matchMedia("(max-width: 480px)").matches) {
                        setTimeout(close, 0);
                    }
                });
                srcWrap.appendChild(link);
            });
            if (srcWrap.children.length > 1) bubble.appendChild(srcWrap);
        }

        el.body.appendChild(row);
        scrollToEnd();
        return row;
    }

    function appendNotice(text) {
        var row = document.createElement("div");
        row.className = "ngai-notice";
        row.setAttribute("role", "status");
        row.innerHTML = icon("exclamation-triangle") + "<span>" + escapeHtml(text) + "</span>";
        el.body.appendChild(row);
        scrollToEnd();
        return row;
    }

    function appendTyping() {
        var row = document.createElement("div");
        row.className = "ngai-msg ngai-msg--assistant";
        row.setAttribute("data-typing", "1");
        row.innerHTML =
            '<span class="ngai-msg__avatar" aria-hidden="true">&lt;/&gt;</span>' +
            '<div class="ngai-bubble"><span class="ngai-typing" role="status" ' +
            'aria-label="' + STRINGS[state.lang].typing + '"><span></span><span></span><span></span></span></div>';
        el.body.appendChild(row);
        scrollToEnd();
        return row;
    }

    function renderCards(ids) {
        if (!Kb.data || !Array.isArray(Kb.data.projects)) return null;
        var wrap = document.createElement("div");
        wrap.className = "ngai-cards";
        var s = STRINGS[state.lang];

        ids.forEach(function (id) {
            var p = Kb.data.projects.filter(function (x) { return x.id === id; })[0];
            if (!p) return;

            var img = (p.images && p.images[0]) ? p.images[0] : null;

            var card = document.createElement("div");
            card.className = "ngai-card";

            if (img) {
                var media = document.createElement("div");
                media.className = "ngai-card__media";
                var image = document.createElement("img");
                image.src = img.path;
                image.alt = img.description || p.name;
                image.loading = "lazy";
                image.decoding = "async";
                image.addEventListener("error", function () { media.remove(); });
                media.appendChild(image);
                card.appendChild(media);
            }

            var body = document.createElement("div");
            body.className = "ngai-card__body";

            var title = document.createElement("div");
            title.className = "ngai-card__title";
            title.textContent = p.name;

            var desc = document.createElement("div");
            desc.className = "ngai-card__desc";
            desc.textContent = p.year ? p.year + " · " + p.overview : p.overview;

            var links = document.createElement("div");
            links.className = "ngai-card__links";
            if (p.liveDemo) {
                links.appendChild(extLink(p.liveDemo, icon("box-arrow-up-right") + " " + s.live));
            }
            if (p.source) {
                links.appendChild(extLink(p.source, icon("github") + " " + s.source));
            }

            body.appendChild(title);
            body.appendChild(desc);
            body.appendChild(links);
            card.appendChild(body);
            wrap.appendChild(card);
        });

        return wrap.children.length ? wrap : null;
    }

    function extLink(href, html) {
        var a = document.createElement("a");
        a.href = safeUrl(href);
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        a.innerHTML = html;
        return a;
    }

    function renderSuggestions() {
        var wrap = document.createElement("div");
        wrap.className = "ngai-suggest";
        STRINGS[state.lang].suggestions.forEach(function (q) {
            var chip = document.createElement("button");
            chip.type = "button";
            chip.className = "ngai-chip";
            chip.textContent = q;
            chip.addEventListener("click", function () {
                el.input.value = q;
                submit();
            });
            wrap.appendChild(chip);
        });
        return wrap;
    }

    function renderWelcome() {
        el.body.innerHTML = "";
        appendMessage("assistant", STRINGS[state.lang].welcome, { copy: false });
        el.body.appendChild(renderSuggestions());
        scrollToEnd();
    }

    function copyText(text) {
        if (navigator.clipboard && navigator.clipboard.writeText) {
            return navigator.clipboard.writeText(text).catch(function () { });
        }
        return Promise.resolve();
    }

    /* ---------- conversation flow ---------- */
    function submit() {
        if (state.busy) return;
        var raw = el.input.value.trim();
        if (!raw) return;

        if (raw.length > CONFIG.maxChars) raw = raw.slice(0, CONFIG.maxChars);

        var lang = detectLang(raw);
        if (lang !== state.lang && !state.started) {
            setLanguage(lang);
        }

        el.input.value = "";
        autoGrow();

        var suggest = $(".ngai-suggest", el.body);
        if (suggest) suggest.remove();

        state.started = true;
        appendMessage("user", raw, { copy: false });
        state.history.push({ role: "user", content: raw });

        state.busy = true;
        el.send.disabled = true;
        el.input.disabled = true;

        var typing = appendTyping();

        Promise.all([ask(raw, lang), loadKb()]).then(function (results) {
            var answer = results[0];
            typing.remove();

            if (answer.notice) appendNotice(answer.notice);

            appendMessage("assistant", answer.reply, {
                projects: answer.projects,
                mode: answer.mode,
                sources: answer.sources
            });
            state.history.push({ role: "assistant", content: answer.reply });

            state.busy = false;
            el.send.disabled = false;
            el.input.disabled = false;
            el.input.focus();
        });
    }

    function reset() {
        state.history = [];
        state.started = false;
        renderWelcome();
        el.input.focus();
    }

    function setLanguage(lang) {
        if (lang !== "ar" && lang !== "en") return;
        state.lang = lang;
        if (!state.built) return;
        applyStrings();
        if (!state.started) renderWelcome();
    }

    function open() {
        if (!state.built) buildWindow();
        el.win.classList.add("is-open");
        el.win.setAttribute("aria-hidden", "false");
        el.launcher.setAttribute("aria-expanded", "true");
        el.launcher.setAttribute("aria-label", "Close Negm AI chat");
        el.launcher.classList.add("is-open");
        if (el.navBtn) el.navBtn.setAttribute("aria-expanded", "true");
        state.open = true;
        setTimeout(function () { el.input.focus(); }, 120);
        scrollToEnd();
    }

    function close() {
        if (!state.built) return;
        el.win.classList.remove("is-open");
        el.win.setAttribute("aria-hidden", "true");
        el.launcher.setAttribute("aria-expanded", "false");
        el.launcher.setAttribute("aria-label", "Open Negm AI chat");
        el.launcher.classList.remove("is-open");
        if (el.navBtn) el.navBtn.setAttribute("aria-expanded", "false");
        state.open = false;
        el.launcher.focus();
    }

    /* ---------- init ---------- */
    function init() {
        buildLauncher();
        loadKb();

        el.navBtn = document.getElementById("ngaiNavBtn");
        if (el.navBtn) {
            el.navBtn.addEventListener("click", function () {
                state.open ? close() : open();
            });
        }

        el.launcher.addEventListener("click", function () {
            state.open ? close() : open();
        });
        document.addEventListener("keydown", function (e) {
            if (e.key === "Escape" && state.open) close();
        });
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", init);
    } else {
        init();
    }

    window.NegmAI = {
        open: open,
        close: close,
        reset: reset,
        setLanguage: setLanguage,
        config: CONFIG
    };
})();
