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
- ⚡ **Real-time** - Live updates via Supabase subscriptions (coming soon)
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
  - **Auth ONLY** - Email/password authentication
  - **PostgreSQL** - Database configured but NOT used
  - **No RLS policies** - No data stored in Supabase
  - **No server actions** - Pure client-side auth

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
│   ├── login/               # Login page (Supabase auth)
│   ├── signup/              # Signup page (Supabase auth)
│   ├── dashboard/           # Protected dashboard
│   ├── files/               # File manager (UI only)
│   ├── copilot/             # AI assistant (UI only)
│   ├── projects/            # Projects hub (UI only)
│   ├── tasks/               # Task manager (UI only)
│   ├── analytics/           # Analytics dashboard (UI only)
│   ├── automation/          # Automation (placeholder)
│   ├── calendar/            # Calendar (placeholder)
│   ├── profile/             # User profile (UI only)
│   ├── config/              # System config (UI only)
│   ├── design/              # Design library
│   ├── design-preview/      # The frame each example renders in
│   ├── onboarding/          # Onboarding flow
│   ├── layout.tsx           # Root layout with providers
│   └── globals.css          # Global styles + themes
├── lib/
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
├── middleware.ts            # Route protection + session refresh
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

## 🛣️ Routes (18 Total)

### Public

- `/` - Splash screen
- `/onboarding/*` - Onboarding flow (welcome, features, cta)

### Auth (redirect if authenticated)

- `/login` - Login page
- `/signup` - Signup page

### Protected (require authentication)

- `/dashboard` - Main dashboard with motherboard visualization
- `/files` - File manager (UI only, no upload)
- `/copilot` - AI assistant (UI only, no real AI)
- `/projects` - Projects hub (UI only, no data)
- `/tasks` - Task manager with Kanban board (UI only, no persistence)
- `/analytics` - Tasks finished each week, and where the open work sits
- `/automation` - Automation hub (placeholder)
- `/calendar` - Tasks by due date; drag one to move it
- `/profile` - User profile (UI only)
- `/config` - Board colour, effect switches, account
- `/design` - Design library (see [Design Library](#-design-library))

## 📊 Backend Status Report

### ✅ IMPLEMENTED (Supabase Auth Only)

- **Authentication**: Email/password signup, login, logout
- **Session Management**: Cookie-based sessions with middleware validation
- **User State**: Synced to Zustand for UI reactivity

### ❌ NOT IMPLEMENTED (Pure Frontend)

All modules are **UI-only** with **mock/hardcoded data**:

| Module     | Status      | Data Source                      |
| ---------- | ----------- | -------------------------------- |
| Files      | UI only     | Hardcoded file list in component |
| Co-Pilot   | UI only     | Mock AI responses                |
| Projects   | UI only     | Hardcoded project cards          |
| Tasks      | UI only     | Hardcoded tasks/notes in state   |
| Analytics  | UI only     | Mock metrics and charts          |
| Automation | Placeholder | Coming soon                      |
| Calendar   | Placeholder | Coming soon                      |
| Profile    | UI only     | No user data stored              |
| Config     | UI only     | Settings not persisted           |

### 🗄️ Database Usage

- **Supabase PostgreSQL**: Configured but **NOT USED**
- **No tables created**
- **No RLS policies**
- **No server actions**
- **No API routes**
- **No data persistence** (except auth sessions in cookies)

### 🔌 Backend Architecture

- **100% Client-Side** (except auth)
- **No server components** fetching data
- **No database queries** outside auth
- **No file uploads** to storage
- **No real-time subscriptions**

## 📦 Scripts

```bash
yarn dev          # Start development server
yarn build        # Build for production
yarn start        # Start production server
yarn lint         # Run ESLint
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

## 🔮 Future Backend Integration

To add real backend functionality:

1. **Create Supabase Tables** for projects, tasks, files, etc.
2. **Add RLS Policies** for row-level security
3. **Replace Mock Data** with Supabase queries
4. **Add Server Actions** for mutations
5. **Enable Storage** for file uploads
6. **Add Real-Time** subscriptions for live updates

## 📝 License

MIT

## 🙏 Acknowledgments

- [Next.js](https://nextjs.org)
- [Supabase](https://supabase.com)
- [Vercel](https://vercel.com)
- [Framer Motion](https://www.framer.com/motion/)

---

**Built with ❤️ by developers, for developers**
