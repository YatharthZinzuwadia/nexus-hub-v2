<!-- THIS IS THE MASTER DOCUMENTATION. DO NOT MAINTAIN OR MAKE ANY OTHER DOCUMENTATION IN THE WHOLE PROJECT -->

# NexusHub v2 | Developer Operating System

> Your unified developer workspace with AI-powered intelligence

URL : https://nexus-hub-rho.vercel.app/

![Next.js](https://img.shields.io/badge/Next.js-16.0.10-black?style=flat-square&logo=next.js)
![React](https://img.shields.io/badge/React-19.2.1-61DAFB?style=flat-square&logo=react)
![Supabase](https://img.shields.io/badge/Supabase-Full_Backend-3ECF8E?style=flat-square&logo=supabase)
![TypeScript](https://img.shields.io/badge/TypeScript-5.0-3178C6?style=flat-square&logo=typescript)
![TailwindCSS](https://img.shields.io/badge/TailwindCSS-4.0-38B2AC?style=flat-square&logo=tailwind-css)

## ✨ Features

- 🔐 **Authentication** - Supabase Auth (email/password + OAuth ready)
- 🗄️ **Database** - PostgreSQL with full CRUD operations
- 📦 **File Storage** - Supabase Storage with CDN delivery
- ⚡ **Real-time** - Open screens follow the database as it changes
- 🔁 **Automation** - When, If, Then rules and agents that run inside Postgres, with approval and undo
- 🎨 **Three board colours** - Black, red and white solder masks
- 🎭 **Heavy Animations** - Framer Motion powered interactions
- 🛡️ **Route Protection** - Middleware-based auth guards
- 📦 **State Management** - Zustand for auth and theme
- 🎯 **The interface is a circuit board** - Projects are chips, tasks are solder pads, titles are traces
- 🚀 **Fully Typed** - TypeScript throughout
- 📱 **Responsive** - Mobile-first design

## 🚀 Quick Start

### 1. Install Dependencies

```bash
yarn install
```

### 2. Set Up Supabase

1. Create a Supabase project at [supabase.com](https://supabase.com)
2. Copy your project URL and anon key
3. Create `.env.local`:

```env
NEXT_PUBLIC_SUPABASE_URL=your_supabase_project_url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
```

4. Apply the migrations in `supabase/migrations/`, in order:

```bash
npx supabase link --project-ref your_project_ref
npx supabase db push
```

5. For guest mode, switch on **Authentication › Sign In / Providers › Allow anonymous sign-ins**

To work without a hosted project, run Supabase on your machine (needs Docker). It applies the
migrations itself and prints the URL and anon key to put in `.env.local`:

```bash
yarn db:start
```

### 3. Run Development Server

```bash
yarn dev
```

Open [http://localhost:3000](http://localhost:3000)

## 🏗️ Tech Stack

### Core

- **Next.js 16** - React framework with App Router
- **React 19** - Latest React with Server Components
- **TypeScript** - Type safety
- **TailwindCSS v4** - Utility-first CSS

### Authentication & Database

- **Supabase** - Backend as a Service
  - **Auth** - Email and password, plus anonymous guests
  - **PostgreSQL** - All data, with row-level security on every table
  - **Storage** - Files, avatars and project assets
  - **Realtime** - Tasks, projects, automations, runs and messages
  - **pg_cron and pg_net** - The automation clock and outgoing webhooks

### State Management

- **Zustand** - Lightweight state management
  - Auth state (mirrors Supabase session)
  - Theme state (persisted to localStorage)

### Animations

- **Framer Motion** - Production-ready animations
  - Page transitions
  - Micro-interactions
  - Gesture handling

### UI/UX

- **Lucide React** - Icon library
- **Sonner** - Toast notifications
- **NexusHub Trace** - Our own title typeface (`lib/type/trace-glyphs.json`, built by `scripts/build-trace-font.py`)
- **Archivo** - Headings, reading text and controls
- **IBM Plex Mono** - Code and commands

## 📁 Project Structure

```
nexus-hub-v2/
├── app/                      # Next.js App Router
│   ├── (workspace)/         # Every signed-in screen
│   ├── api/hooks/[token]/   # Address other services call to set off an automation
│   ├── login/, signup/      # Supabase auth
│   ├── onboarding/          # Onboarding flow
│   ├── design-preview/      # The frame each design library example renders in
│   ├── components/          # UI, grouped by feature
│   ├── layout.tsx           # Root layout with providers
│   └── globals.css          # Global styles + themes
├── lib/
│   ├── api/                 # Reads and writes, one file per table
│   ├── automation/          # What the automation editor offers, and its queries
│   ├── supabase/
│   │   ├── client.ts        # Browser Supabase client
│   │   └── server.ts        # Server Supabase client
│   ├── store/
│   │   ├── auth-store.ts    # Auth state (Zustand)
│   │   └── theme-store.ts   # Theme state (Zustand)
│   └── providers/
│       ├── auth-provider.tsx    # Auth sync provider
│       └── theme-provider.tsx   # Theme application
├── stories/                 # Examples for /design and Storybook
├── .storybook/              # Storybook setup
├── supabase/
│   ├── migrations/          # The database, in order
│   ├── tests/               # Automation engine tests
│   └── scripts/             # drop-everything.sql erases all data. Never part of a push
├── proxy.ts                 # Route protection + session refresh
└── .env.local              # Environment variables
```

## 🔐 Authentication Flow

```
User signs up/logs in
    ↓
Supabase creates session
    ↓
Session stored in httpOnly cookies
    ↓
Middleware validates on every request
    ↓
AuthProvider syncs to Zustand
    ↓
Components access user state
```

**Files with Supabase Integration:**

- `app/login/page.tsx` - Login form (auth.signInWithPassword)
- `app/signup/page.tsx` - Signup form (auth.signUp)
- `app/components/layout/DashboardShell.tsx` - Logout button (auth.signOut)
- `app/components/screens/MainDashboard.tsx` - Logout button (auth.signOut)
- `lib/providers/auth-provider.tsx` - Session sync (auth.onAuthStateChange)

## 🎨 Theme System

A theme is the colour of the board's solder mask:

- **Black** (`dark`, default) - Black board, red plate, gold contacts
- **Red** (`red`) - Red board, black plate, copper buttons
- **White** (`light`) - White board, red plate
- **System** (`system`) - Black or white, following the OS

The design rules for new screens are in `PROJECT_DOCUMENTATION.md`, under "The interface is the circuit board".

Toggle theme:

```typescript
import { useThemeStore } from "@/lib/store/theme-store";

const { theme, setTheme } = useThemeStore();
setTheme("red"); // or 'dark', 'light', 'system'
```

## 🛣️ Routes

### Public

- `/` - Splash screen
- `/onboarding/*` - Onboarding flow (welcome, features, cta)

### Auth (redirect if authenticated)

- `/login` - Login page
- `/signup` - Signup page

### Protected (require authentication)

- `/dashboard` - Main dashboard with motherboard visualization
- `/files` - Upload, folders, move, share links
- `/copilot` - AI assistant (sample replies, no model connected yet)
- `/projects` - Projects and their tasks
- `/tasks` - Kanban board and notes
- `/analytics` - Tasks finished each week, and where the open work sits
- `/agents` - Automation (see [Automation](#-automation))
- `/calendar` - Tasks by due date; drag one to move it
- `/profile` - User profile and recent activity
- `/config` - Board colour, effect switches, account
- `/design` - Design library (see [Design Library](#-design-library))

## 🔁 Automation

An automation is **When** something happens, **If** these checks pass, **Then** do these steps.

- **When**: a schedule, a new task, a task changing stage, a new project, an upload, a webhook, or by hand
- **Then**: change tasks and projects, add a task, send a message to the inbox, call a webhook, or run an agent
- **Agents**: Triage my board, Plan my week, Audit my projects, Storage report. Plain SQL rules, no AI model

Everything runs in the database (`supabase/migrations/20261223000001_automation_engine.sql`), so
automations work with the site closed. Each change is written down before it is made, which is how
"Ask me first", the history and Undo work.

**Incoming webhooks.** An automation set off by a webhook gets its own address. Send it JSON:

```bash
curl -X POST https://your-site/api/hooks/<token> \
  -H "Content-Type: application/json" -d '{"title": "Server is down"}'
```

Steps can use the data: `{{payload.title}}`. GitHub's form-encoded webhooks work too. Anyone with
the address can set it off, so treat it like a password.

**Limits.** 50 automations per person, 200 runs and 60 outgoing calls an hour, 100 records per run.
An automation that fails five times in a row switches itself off. Guests can't call webhooks.

**Tests** run against the local database: `yarn db:start`, then `yarn db:test`.

## 📦 Scripts

```bash
yarn dev          # Start development server
yarn build        # Build for production
yarn start        # Start production server
yarn lint         # Run ESLint
yarn db:start     # Run Supabase locally (needs Docker)
yarn db:stop      # Stop it
yarn db:test      # Test the automation engine
yarn storybook        # Open Storybook on port 6006
yarn storybook:build  # Build Storybook to storybook-static/
```

## 🧩 Design Library

The components live in one set of story files that feeds two places:

- **`/design`** - the Design System tab, for browsing the library inside the app
- **Storybook** - the same examples with docs pages and accessibility checks

```
stories/
├── foundations/     # Color, typography, shape and depth
├── components/      # Buttons, fields, dialogs, cards, tiles
├── animation/       # Easing, loading, entrances
├── 3d/              # The dashboard's motherboard
├── flows/           # User flow diagrams
├── micro/           # Hover, press and focus
├── responsive/      # Breakpoints and page frame
└── notifications/   # Toasts and confirms
```

To add a component:

1. Write `stories/<section>/<Name>.stories.tsx` with the title `<Section>/<Name>`.
2. Import it in `lib/design/library.ts`, which sets the order in `/design`. Storybook finds it by itself.

Rules that keep both places in step:

- Use plain `args`, `argTypes` and `render`. `/design` does not run decorators, loaders or play functions.
- With more than one story in a file, export `__namedExportsOrder`.
- Report callbacks with `argTypes.<name>.action`, not `fn()`.
- Set `parameters.source` (component name and import path) to get the copyable snippet, or `parameters.code` to write it by hand.

## 🚀 Deployment

### Vercel (Recommended)

1. Push to GitHub
2. Import project to Vercel
3. Add environment variables:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
4. Deploy

### Other Platforms

Ensure Node.js 18+ and set environment variables.

## 📝 License

MIT

## 🙏 Acknowledgments

- [Next.js](https://nextjs.org)
- [Supabase](https://supabase.com)
- [Vercel](https://vercel.com)
- [Framer Motion](https://www.framer.com/motion/)

---

**Built with ❤️ by developers, for developers**
