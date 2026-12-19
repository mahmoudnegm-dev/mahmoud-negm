/* ============================================================
   Mahmoud Mohamed Negm — Portfolio
   All interactions
   ------------------------------------------------------------
   1.  Theme (light / dark)
   2.  Navigation (scroll state, scroll spy, mobile menu)
   3.  Scroll progress + back-to-top
   4.  Reveal on scroll
   5.  Hero typing effect
   6.  Skills marquee (infinite loop)
   7.  Certificates carousel (autoplay, dots, arrows, swipe)
   8.  Lightbox
   9.  Contact form
   ============================================================ */
(function () {
    "use strict";

    var root = document.documentElement;
    var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    /* ============ 1. Theme ============ */
    var themeToggle = document.getElementById("themeToggle");
    var metaTheme = document.querySelector('meta[name="theme-color"]');

    function setTheme(theme) {
        root.setAttribute("data-theme", theme);
        try { localStorage.setItem("mn-theme", theme); } catch (e) { /* ignore */ }

        if (themeToggle) {
            themeToggle.innerHTML = theme === "dark"
                ? '<i class="bi bi-sun-fill"></i>'
                : '<i class="bi bi-moon-stars-fill"></i>';
            themeToggle.setAttribute("aria-label",
                theme === "dark" ? "Switch to light theme" : "Switch to dark theme");
        }
        if (metaTheme) metaTheme.setAttribute("content", theme === "dark" ? "#070b14" : "#0d6efd");
    }

    (function initTheme() {
        var saved = null;
        try { saved = localStorage.getItem("mn-theme"); } catch (e) { /* ignore */ }
        if (saved) {
            setTheme(saved);
        } else {
            setTheme(window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
        }
    })();

    if (themeToggle) {
        themeToggle.addEventListener("click", function () {
            setTheme(root.getAttribute("data-theme") === "dark" ? "light" : "dark");
        });
    }

    /* ============ 2. Navigation ============ */
    var nav = document.getElementById("mainNav");
    var navMenu = document.getElementById("navMenu");
    var navLinks = Array.prototype.slice.call(document.querySelectorAll(".app-nav .nav-link"));
    var sections = Array.prototype.slice.call(document.querySelectorAll("main section[id], header[id]"));

    navLinks.forEach(function (link) {
        link.addEventListener("click", function () {
            if (navMenu && navMenu.classList.contains("show")) {
                var toggler = document.querySelector(".navbar-toggler");
                if (toggler) toggler.click();
            }
        });
    });

    function setActiveLink(offset) {
        if (!sections.length) return;
        var marker = offset + window.innerHeight * 0.3;
        var currentId = sections[0].id;

        sections.forEach(function (section) {
            if (section.offsetTop <= marker) currentId = section.id;
        });

        var atBottom = window.innerHeight + offset >= document.documentElement.scrollHeight - 4;
        if (atBottom) currentId = sections[sections.length - 1].id;

        navLinks.forEach(function (link) {
            link.classList.toggle("active", link.getAttribute("href") === "#" + currentId);
        });
    }

    /* ============ 3. Scroll progress + back to top ============ */
    var progress = document.querySelector(".scroll-progress");
    var toTop = document.getElementById("toTop");

    function onScroll() {
        var y = window.scrollY || window.pageYOffset;
        var max = document.documentElement.scrollHeight - window.innerHeight;
        var pct = max > 0 ? (y / max) * 100 : 0;

        if (progress) progress.style.width = pct + "%";
        if (nav) nav.classList.toggle("scrolled", y > 24);
        if (toTop) toTop.classList.toggle("show", y > 520);

        setActiveLink(y);
    }

    window.addEventListener("scroll", onScroll, { passive: true });

    if (toTop) {
        toTop.addEventListener("click", function () {
            window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
        });
    }

    /* ============ 4. Reveal on scroll ============ */
    var revealItems = Array.prototype.slice.call(document.querySelectorAll(".reveal"));

    if ("IntersectionObserver" in window && !reduceMotion) {
        var revealObserver = new IntersectionObserver(function (entries, observer) {
            entries.forEach(function (entry) {
                if (!entry.isIntersecting) return;
                var el = entry.target;
                var siblings = el.parentElement ? Array.prototype.slice.call(el.parentElement.children) : [];
                var order = siblings.indexOf(el);
                el.style.transitionDelay = (order > 0 ? Math.min(order, 5) * 80 : 0) + "ms";
                el.classList.add("is-visible");
                observer.unobserve(el);
            });
        }, { threshold: 0.12, rootMargin: "0px 0px -50px 0px" });

        revealItems.forEach(function (el) { revealObserver.observe(el); });
    } else {
        revealItems.forEach(function (el) { el.classList.add("is-visible"); });
    }

    /* ============ 5. Hero typing ============ */
    (function typing() {
        var el = document.getElementById("typedTitle");
        if (!el) return;

        var titles = [
            "Full-Stack Web Developer",
            "PHP & Laravel Developer",
            "Back-End Developer",
            "Front-End Developer",
            "React & TypeScript Developer"
        ];

        var titleIndex = 0;
        var charIndex = 0;
        var deleting = false;

        function step() {
            var current = titles[titleIndex];

            if (!deleting) {
                charIndex += 1;
                el.textContent = current.slice(0, charIndex);
                if (charIndex === current.length) {
                    deleting = true;
                    window.setTimeout(step, 1800);
                    return;
                }
                window.setTimeout(step, 70);
                return;
            }

            charIndex -= 1;
            el.textContent = current.slice(0, charIndex);
            if (charIndex === 0) {
                deleting = false;
                titleIndex = (titleIndex + 1) % titles.length;
                window.setTimeout(step, 320);
                return;
            }
            window.setTimeout(step, 34);
        }

        window.setTimeout(step, 500);
    })();

    /* ============ 6. Skills marquee ============ */
    (function marquee() {
        var tracks = Array.prototype.slice.call(document.querySelectorAll(".marquee-track"));

        tracks.forEach(function (track) {
            var group = track.querySelector(".marquee-group");
            if (!group) return;

            var clone = group.cloneNode(true);
            clone.setAttribute("aria-hidden", "true");
            clone.querySelectorAll(".skill-pill").forEach(function (pill) {
                pill.removeAttribute("href");
                pill.setAttribute("tabindex", "-1");
            });
            track.appendChild(clone);
        });
    })();

    /* ============ 7. Independent certificate and achievement carousels ============ */
    (function carousels() {
        Array.prototype.slice.call(document.querySelectorAll("[data-carousel]")).forEach(function (carousel) {
            var viewport = carousel.querySelector(".cert-viewport");
            var track = carousel.querySelector(".cert-track");
            var slides = Array.prototype.slice.call(track.querySelectorAll(".cert-slide"));
            var dotsWrap = carousel.querySelector(".cert-dots");
            var prevBtn = carousel.querySelector(".cert-nav.prev");
            var nextBtn = carousel.querySelector(".cert-nav.next");
            if (!slides.length) return;

            var index = 0;
            var position = 1;
            var timer = null;
            var interval = Number(carousel.getAttribute("data-autoplay")) || 4500;
            var hovering = false;
            var touching = false;
            var visible = false;

            function makeClone(slide) {
                var clone = slide.cloneNode(true);
                clone.setAttribute("data-carousel-clone", "true");
                clone.setAttribute("aria-hidden", "true");
                clone.querySelectorAll("a, button, input, select, textarea, [tabindex]").forEach(function (el) {
                    el.setAttribute("tabindex", "-1");
                });
                return clone;
            }

            track.prepend(makeClone(slides[slides.length - 1]));
            track.appendChild(makeClone(slides[0]));

            var dots = [];
            if (dotsWrap) {
                dotsWrap.textContent = "";
                slides.forEach(function (_, i) {
                    var dot = document.createElement("button");
                    dot.type = "button";
                    dot.className = "cert-dot";
                    dot.setAttribute("aria-label", "Go to " + (carousel.id === "certCarousel" ? "certificate " : "achievement ") + (i + 1));
                    dot.addEventListener("click", function () {
                        goTo(i);
                        restart();
                    });
                    dotsWrap.appendChild(dot);
                    dots.push(dot);
                });
            }

            function updateDots() {
                dots.forEach(function (dot, i) {
                    dot.classList.toggle("is-active", i === index);
                    dot.setAttribute("aria-current", i === index ? "true" : "false");
                });
            }

            // Eager-load the image of a given slide so neighbours are ready
            // before they scroll into view (prevents blank/flashing slides).
            function warm(i) {
                var slide = slides[(i + slides.length) % slides.length];
                var im = slide && slide.querySelector("img[loading='lazy']");
                if (im) im.loading = "eager";
            }

            function placeTrack(animate) {
                track.style.transition = animate ? "" : "none";
                track.style.transform = "translate3d(-" + (position * 100) + "%, 0, 0)";
                if (!animate) {
                    track.offsetHeight;
                    track.style.transition = "";
                }
            }

            function goTo(requestedIndex) {
                index = (requestedIndex + slides.length) % slides.length;
                if (requestedIndex < 0) position = 0;
                else if (requestedIndex >= slides.length) position = slides.length + 1;
                else position = index + 1;
                warm(index + 1);
                warm(index - 1);
                updateDots();
                placeTrack(true);
            }

            function stop() {
                if (!timer) return;
                window.clearInterval(timer);
                timer = null;
            }

            function start() {
                stop();
                if (!visible || document.hidden || hovering || touching) return;
                timer = window.setInterval(function () {
                    if (!document.getElementById("lightbox").classList.contains("open")) {
                        goTo(index + 1);
                    }
                }, interval);
            }

            function restart() {
                stop();
                start();
            }

            track.addEventListener("transitionend", function (event) {
                if (event.target !== track || event.propertyName !== "transform") return;
                if (position === 0) {
                    position = slides.length;
                    index = slides.length - 1;
                    placeTrack(false);
                } else if (position === slides.length + 1) {
                    position = 1;
                    index = 0;
                    placeTrack(false);
                }
            });

            if (prevBtn) prevBtn.addEventListener("click", function () {
                goTo(index - 1);
                restart();
            });
            if (nextBtn) nextBtn.addEventListener("click", function () {
                goTo(index + 1);
                restart();
            });

            carousel.addEventListener("mouseenter", function () {
                hovering = true;
                stop();
            });
            carousel.addEventListener("mouseleave", function () {
                hovering = false;
                start();
            });
            carousel.addEventListener("keydown", function (event) {
                if (event.key === "ArrowLeft") {
                    goTo(index - 1);
                    restart();
                } else if (event.key === "ArrowRight") {
                    goTo(index + 1);
                    restart();
                }
            });

            var startX = 0;
            var startY = 0;
            viewport.addEventListener("touchstart", function (event) {
                if (event.touches.length !== 1) return;
                startX = event.touches[0].clientX;
                startY = event.touches[0].clientY;
                touching = true;
                stop();
            }, { passive: true });
            viewport.addEventListener("touchend", function (event) {
                if (!touching) return;
                var touch = event.changedTouches[0];
                var dx = touch.clientX - startX;
                var dy = touch.clientY - startY;
                touching = false;
                if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) {
                    goTo(dx < 0 ? index + 1 : index - 1);
                }
                start();
            }, { passive: true });
            viewport.addEventListener("touchcancel", function () {
                touching = false;
                start();
            }, { passive: true });

            document.addEventListener("visibilitychange", function () {
                if (document.hidden) stop();
                else start();
            });

            window.addEventListener("resize", function () {
                position = index + 1;
                placeTrack(false);
            });

            updateDots();
            placeTrack(false);

            // Only autoplay / warm neighbour images while the carousel is on
            // screen — avoids off-screen animation and needless image loads.
            if ("IntersectionObserver" in window) {
                new IntersectionObserver(function (entries) {
                    entries.forEach(function (entry) {
                        visible = entry.isIntersecting;
                        if (visible) {
                            warm(index + 1);
                            start();
                        } else {
                            stop();
                        }
                    });
                }, { threshold: 0 }).observe(carousel);
            } else {
                visible = true;
                warm(1);
            }

            start();
        });
    })();

    /* ============ 8. Lightbox ============ */
    (function lightbox() {
        var box = document.getElementById("lightbox");
        if (!box) return;

        var imgEl = box.querySelector("#lbImage");
        var captionEl = box.querySelector("#lbCaption");
        var collection = [];
        var index = 0;

        function collect() {
            collection = Array.prototype.slice.call(document.querySelectorAll("[data-lb-src]"))
                .filter(function (trigger) {
                    return !trigger.closest("[data-carousel-clone='true']");
                });
        }

        function show(i) {
            if (!collection.length) return;
            index = (i + collection.length) % collection.length;
            var trigger = collection[index];
            imgEl.src = trigger.getAttribute("data-lb-src");
            imgEl.alt = trigger.getAttribute("data-lb-caption") || "Preview";
            captionEl.textContent = trigger.getAttribute("data-lb-caption") || "";
        }

        function open(i) {
            show(i);
            box.classList.add("open");
            box.setAttribute("aria-hidden", "false");
            document.body.style.overflow = "hidden";
        }

        function close() {
            box.classList.remove("open");
            box.setAttribute("aria-hidden", "true");
            document.body.style.overflow = "";
        }

        collect();

        document.addEventListener("click", function (e) {
            var trigger = e.target.closest("[data-lb-src]");
            if (!trigger) return;
            e.preventDefault();
            collect();
            if (trigger.closest("[data-carousel-clone='true']")) {
                var source = collection.find(function (item) {
                    return item.getAttribute("data-lb-src") === trigger.getAttribute("data-lb-src");
                });
                trigger = source || trigger;
            }
            open(collection.indexOf(trigger));
        });

        box.querySelector(".lb-close").addEventListener("click", close);
        box.querySelector(".lb-prev").addEventListener("click", function () { show(index - 1); });
        box.querySelector(".lb-next").addEventListener("click", function () { show(index + 1); });

        box.addEventListener("click", function (e) {
            if (e.target === box) close();
        });

        document.addEventListener("keydown", function (e) {
            if (!box.classList.contains("open")) return;
            if (e.key === "Escape") close();
            if (e.key === "ArrowLeft") show(index - 1);
            if (e.key === "ArrowRight") show(index + 1);
        });
    })();

    /* ============ 9. Graceful image fallback ============ */
    (function imageFallback() {
        document.addEventListener("error", function (event) {
            var el = event.target;
            if (el && el.tagName === "IMG") {
                el.classList.add("img-failed");
            }
        }, true);
    })();

    /* ============ 10. Contact form — real email delivery (EmailJS) ============ */
    (function contactForm() {
        var form = document.getElementById("contactForm");
        if (!form) return;

        /* ------------------------------------------------------------
           EmailJS configuration
           ------------------------------------------------------------
           Create a free account at https://emailjs.com, connect your
           email service, create a template, then paste the three values
           below from https://dashboard.emailjs.com/admin:

             serviceId  → Email Services  → your service
             templateId → Email Templates → your template
             publicKey  → Account → General → API Keys → Public Key

           The Public Key is *designed* to live in front-end code: it
           only allows sending through your own pre-configured service
           and template. It is NOT a password and gives no access to
           your mailbox or account.

           Never put SMTP credentials, mailbox passwords or private API
           keys in this file — this file is public.
           ------------------------------------------------------------ */
        var EMAIL_CONFIG = {
            serviceId: "service_1s3hz3p",
            templateId: "template_6p71kkd",
            publicKey: "kD1eWqFL4nx6JnjFo",
            recipient: "mahmoud.mohammed.24117@gmail.com"
        };

        var ENDPOINT = "https://api.emailjs.com/api/v1.0/email/send";

        var submitBtn = document.getElementById("cfSubmit");
        var statusEl = document.getElementById("formStatus");

        var fields = [
            form.elements.name,
            form.elements.email,
            form.elements.subject,
            form.elements.message
        ];

        var sending = false;
        var cooldownUntil = 0;
        var COOLDOWN_MS = 10000;

        function isConfigured() {
            return [EMAIL_CONFIG.serviceId, EMAIL_CONFIG.templateId, EMAIL_CONFIG.publicKey]
                .every(function (value) {
                    return value && value.indexOf("YOUR_EMAILJS") !== 0;
                });
        }

        /* strip control characters, collapse whitespace, cap length */
        function clean(value, maxLength) {
            return String(value == null ? "" : value)
                .replace(/[\u0000-\u001f\u007f<>]/g, " ")
                .replace(/\s{2,}/g, " ")
                .trim()
                .slice(0, maxLength);
        }

        function formatTimestamp(date) {
            function pad(n) { return (n < 10 ? "0" : "") + n; }
            var offset = -date.getTimezoneOffset();
            var abs = Math.abs(offset);
            return date.getFullYear() + "-" + pad(date.getMonth() + 1) + "-" + pad(date.getDate())
                + " " + pad(date.getHours()) + ":" + pad(date.getMinutes()) + ":" + pad(date.getSeconds())
                + " (UTC" + (offset >= 0 ? "+" : "-") + pad(Math.floor(abs / 60)) + ":" + pad(abs % 60) + ")";
        }

        function setStatus(type, icon, html) {
            if (!statusEl) return;
            statusEl.className = "form-status" + (type ? " is-" + type : "");
            statusEl.innerHTML = type
                ? '<i class="bi ' + icon + '" aria-hidden="true"></i><span>' + html + "</span>"
                : "";
        }

        function clearStatus() {
            setStatus("", "", "");
        }

        function setFieldState(field, valid) {
            if (!field) return;
            field.classList.toggle("is-invalid", !valid);
            field.setAttribute("aria-invalid", valid ? "false" : "true");
        }

        function isValidEmail(value) {
            return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value);
        }

        /* returns the first invalid field, or null when the form is valid */
        function validate() {
            var name = fieldValue(form.elements.name);
            var email = fieldValue(form.elements.email);
            var subject = fieldValue(form.elements.subject);
            var message = fieldValue(form.elements.message);

            var checks = [
                [form.elements.name, name.length >= 2],
                [form.elements.email, isValidEmail(email)],
                [form.elements.subject, subject.length >= 3],
                [form.elements.message, message.length >= 10]
            ];

            var firstInvalid = null;
            checks.forEach(function (check) {
                setFieldState(check[0], check[1]);
                if (!check[1] && !firstInvalid) firstInvalid = check[0];
            });
            return firstInvalid;
        }

        function fieldValue(field) {
            return field ? clean(field.value, 2000) : "";
        }

        function setLoading(state) {
            sending = state;
            if (!submitBtn) return;
            submitBtn.disabled = state;
            submitBtn.classList.toggle("is-loading", state);
            submitBtn.setAttribute("aria-busy", state ? "true" : "false");
        }

        /* waits for the real response from the email service */
        function deliver(payload) {
            return window.fetch(ENDPOINT, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    service_id: EMAIL_CONFIG.serviceId,
                    template_id: EMAIL_CONFIG.templateId,
                    user_id: EMAIL_CONFIG.publicKey,
                    template_params: payload
                })
            }).then(function (response) {
                if (response.ok) return true;
                return response.text().then(function (text) {
                    throw new Error(text || ("Email service responded with status " + response.status));
                });
            });
        }

        function resetForm() {
            form.reset();
            fields.forEach(function (field) { setFieldState(field, true); });
        }

        form.addEventListener("input", function (event) {
            var field = event.target;
            if (field && field.classList.contains("form-control") && field.checkValidity()) {
                setFieldState(field, true);
            }
        });

        form.addEventListener("submit", function (event) {
            event.preventDefault();

            if (sending) return;
            if (Date.now() < cooldownUntil) return;

            /* spam honeypot — real visitors never fill this field */
            if (form.elements.company && form.elements.company.value !== "") {
                setStatus("error", "bi-exclamation-triangle-fill",
                    "Your message could not be sent. Please try again.");
                return;
            }

            clearStatus();

            var firstInvalid = validate();
            if (firstInvalid) {
                setStatus("error", "bi-exclamation-triangle-fill",
                    "Please complete the highlighted fields, including a valid email address.");
                if (firstInvalid.focus) firstInvalid.focus();
                return;
            }

            if (!isConfigured()) {
                setStatus("error", "bi-exclamation-triangle-fill",
                    'The email service is not connected yet, so this form cannot send messages right now. '
                    + 'Please email me directly at <a href="mailto:' + EMAIL_CONFIG.recipient + '">'
                    + EMAIL_CONFIG.recipient + "</a>.");
                if (window.console) {
                    window.console.warn("[contact form] EmailJS is not configured — fill in EMAIL_CONFIG in js/script.js.");
                }
                return;
            }

            var submittedAt = formatTimestamp(new Date());
            var subjectValue = fieldValue(form.elements.subject);
            var payload = {
                name: fieldValue(form.elements.name),
                email: fieldValue(form.elements.email),
                subject: subjectValue,
                title: subjectValue,
                time: submittedAt,
                message: clean(form.elements.message.value, 5000),
                reply_to: fieldValue(form.elements.email),
                to_email: EMAIL_CONFIG.recipient,
                submitted_at: submittedAt,
                page_url: window.location.href
            };

            setLoading(true);
            setStatus("", "", "");

            deliver(payload).then(function () {
                setLoading(false);
                cooldownUntil = Date.now() + COOLDOWN_MS;
                resetForm();
                setStatus("success", "bi-check-circle-fill",
                    "Your message has been sent successfully! I'll get back to you soon.");
            }).catch(function (error) {
                setLoading(false);
                if (window.console) window.console.error("[contact form] send failed:", error);
                setStatus("error", "bi-exclamation-triangle-fill",
                    "Sorry, your message could not be sent. Your details are still here — please try again, "
                    + 'or email me directly at <a href="mailto:' + EMAIL_CONFIG.recipient + '">'
                    + EMAIL_CONFIG.recipient + "</a>.");
            });
        });
    })();

    /* ============ init ============ */
    var yearEl = document.getElementById("year");
    if (yearEl) yearEl.textContent = new Date().getFullYear();

    window.addEventListener("load", onScroll);
    onScroll();
})();
