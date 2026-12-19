# NegmTech — Personal Portfolio

Personal portfolio of **Mahmoud Mohamed Negm**, a full-stack web developer from Egypt.
It presents his projects, technical skills, certificates and contact details, and includes
**Negm AI**, a small assistant that answers visitor questions from a verified knowledge base.

## Live site

Deployed on Vercel. The address is added here once the first deployment is done.

## Tech

- HTML5, CSS3 and vanilla JavaScript (no framework, no build step)
- Bootstrap Icons
- Custom design tokens with a light and a dark theme
- `api/chat.js` — optional Vercel serverless function that proxies Negm AI to Groq

## Sections

Home · About · Skills · Services · Projects · Certificates · Achievements · Contact

## Run locally

The site is static, so any static file server works:

```bash
python3 -m http.server 8080
# open http://localhost:8080
```

The assistant works without a backend: `js/negm-ai.js` falls back to local intent
matching over `data/portfolio-knowledge.json`. The `/api/chat` function is only used
when the site is deployed on Vercel with the environment variables below.

## Environment variables (Vercel)

| Name | Purpose |
| --- | --- |
| `GROQ_API_KEY` | API key for the Negm AI backend. Server-side only, never shipped to the browser. |
| `GROQ_MODEL` | Model identifier that supports JSON mode. |

Without them the site still works; the assistant simply stays in local mode.

## Project structure

```
index.html                     single-page site
css/style.css                  layout and theme
css/negm-ai.css                assistant widget
js/script.js                   navigation, carousel, lightbox, theme, form
js/negm-ai.js                  assistant (local intents + backend call)
api/chat.js                    serverless function for the assistant
config/negm-ai-prompt.js       system prompt for the assistant
data/portfolio-knowledge.json  verified content used by the assistant
assets/                        certificates, projects, achievements, CV
images/                        portrait and social preview images
```

## Deploy

Import the repository in Vercel, framework preset **Other**, no build command,
output directory = repository root. Add the environment variables above, then deploy.
